# Analisis de descompilacion de LogiTrack APK (v1.0.1 a v2.0.0)

El binario base `LogiTrack-1.0.1.apk` se inspecciono con Jadx 1.5.7 para reconstruir el codigo Java y con Apktool 3.0.3 para extraer recursos, manifiesto y bytecode Smali. El objetivo del analisis fue identificar los bloqueos nativos del contenedor Android y definir los parches minimos necesarios para publicar la version 2.0.0 sin reconstruir desde cero el proyecto Gradle.

## Identificacion del paquete

| Atributo | Version 1.0.1 | Version 2.0.0 |
| --- | --- | --- |
| Paquete | `com.logitrack.mobile` | `com.logitrack.mobile` |
| `minSdkVersion` | 26 (Android 8.0) | 26 (Android 8.0) |
| `targetSdkVersion` | 35 (Android 15) | 35 (Android 15) |
| `compileSdkVersion` | 35 | 35 |
| `versionCode` | 2 | 3 |
| `versionName` | `1.0.1` | `2.0.0` |
| Actividad principal | `com.logitrack.mobile.MainActivity` | `com.logitrack.mobile.MainActivity` |
| Esquema de firma | v1 / v2 / v3 | v1 / v2 / v3 (`uber-apk-signer`) |

## Arquitectura del contenedor nativo

`MainActivity` hereda de `android.app.Activity` y monta un unico `WebView` dentro de un `FrameLayout`. En Android 11 o superior (API 30+), desactiva `setDecorFitsSystemWindows` y aplica relleno a partir de `WindowInsets.Type.systemBars()`, `displayCutout()` e `ime()` para evitar que la barra de estado, la muesca o el teclado cubran el contenido.

La carga de archivos locales usa `androidx.webkit.WebViewAssetLoader` montado sobre `https://appassets.androidplatform.net/assets/`. El handler en `MainActivity.lambda$onCreate$1` corrige el tipo MIME de archivos `.js` y `.mjs` a `text/javascript` para que los modulos ES funcionen dentro del WebView. El boton fisico Atras ejecuta `window.logitrackBack ? window.logitrackBack() : false` mediante `evaluateJavascript`; si la aplicacion web devuelve `true`, se consume el evento y la actividad permanece abierta.

Los ajustes de seguridad del WebView mantienen `setAllowFileAccess(false)`, `setAllowContentAccess(false)`, `setJavaScriptEnabled(true)`, `setDomStorageEnabled(true)` y `android:usesCleartextTraffic="false"`.

## Hallazgos nativos y parches aplicados en v2.0.0

### 1. Permisos de red ausentes en `AndroidManifest.xml`

El manifiesto de v1.0.1 no declaraba `android.permission.INTERNET` ni `android.permission.ACCESS_NETWORK_STATE`. Sin esos permisos, el sistema bloquea cualquier peticion saliente y el mapa no puede descargar teselas de detalle (zoom 15 a 17) cuando el equipo tiene conexion.

En v2.0.0 el script `tools/build-apk.ps1` inserta ambos permisos antes de la etiqueta `<application>` y conserva `usesCleartextTraffic="false"` para exigir HTTPS en las cargas externas.

### 2. Bloqueo 404 en `MainActivity$1.shouldInterceptRequest`

En `smali/com/logitrack/mobile/MainActivity$1.smali`, el metodo `shouldInterceptRequest` delegaba primero la URL a `WebViewAssetLoader`. Cuando el recurso no existia en `assets/` (por ejemplo, una tesela remota de CARTO), el codigo construia una respuesta fija `WebResourceResponse` con codigo HTTP `404` y cuerpo vacio.

```java
// Comportamiento en v1.0.1
WebResourceResponse res = loader.shouldInterceptRequest(request.getUrl());
return res != null ? res : new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
```

En v2.0.0 se parchea la rama nula para devolver `null` directamente. Cuando `WebViewClient.shouldInterceptRequest` devuelve `null`, Android WebView continua con la descarga de red normal para URLs permitidas por la politica CSP de `index.html`, mientras que las rutas bajo `https://appassets.androidplatform.net/assets/` siguen resolviendose desde disco sin latencia ni internet.

### 3. Enlaces externos descartados en `MainActivity$1.shouldOverrideUrlLoading`

En v1.0.1, `shouldOverrideUrlLoading` solo devolvia `false` si el host era `appassets.androidplatform.net` con esquema `https`. Para cualquier otro destino devolvia `true` sin ejecutar ninguna accion. Como resultado, tocar un enlace a Google Maps, Waze, telefono (`tel:`) o coordenadas (`geo:`) no abria ninguna aplicacion.

En v2.0.0 el metodo mantiene la navegacion interna dentro del WebView para `https://appassets.androidplatform.net`. Si la URL corresponde a un esquema externo permitido (`https`, `http`, `geo`, `tel`), instancia un `Intent(Intent.ACTION_VIEW, uri)` y llama a `this$0.startActivity(intent)` dentro de un bloque `try/catch` para evitar cierres inesperados si el telefono no tiene una aplicacion asociada a ese esquema.

### 4. Reempaquetado y firma criptografica

El paquete modificado se recompila con `apktool b` actualizando `versionCode` a `3` y `versionName` a `2.0.0` en `apktool.yml`. Despues se firma mediante un script local externo invocando `uber-apk-signer.jar` con un almacen de llaves local fuera del repositorio, generando esquemas v1, v2 y v3 alineados con zipalign. La integridad final se comprueba con `uber-apk-signer.jar --onlyVerify` sobre `entregables\apk\LogiTrack-2.0.0-signed.apk`.

## Cambios en la capa web empaquetada (`assets/`)

La version 1.0.1 usaba un mapa SVG ficticio (`map.js`), fecha fija `30 oct.`, estado de trafico atado al conductor con `id === 3` y dos vistas (Jefe y Conductor en modo claro).

La version 2.0.0 integra el motor compartido en `shared/core/` (`limaData.mjs`, `routingEngine.mjs`, `model.mjs`), Leaflet local (`shared/vendor/leaflet/`) y 110 teselas preempaquetadas de Lima y San Juan de Lurigancho (`shared/tiles/` en temas claro y oscuro para niveles de zoom 11 a 14 generadas desde OpenStreetMap). Sobre esa base incorpora:

- Mapa hibrido (`mapLima.js`) que lee las teselas locales desde `tiles/manifest.json` sin conexion y solicita teselas de detalle en niveles 15 a 17 desde OpenStreetMap cuando hay red, aplicando modo oscuro automatico en la vista del repartidor y un respaldo vectorial local si falla la red.
- Panel del Jefe en modo claro antirreflejo con fecha `12 dic. 2026`, calculo de ahorros Clarke y Wright (`computeFleetOptimization`), validacion de direcciones informales en SJL por WhatsApp Bot y reportes de cuadre contra entrega (COD) y ahorro de CO2.
- Vista del Repartidor en modo oscuro nativo (`#09131A` / `#10202B` / `#2DD4BF`) con control deslizable para iniciar, marcar llegada o confirmar entrega, boton accesible equivalente, enlaces externos a Google Maps y Waze, y registro del cobro contra entrega.
- Vista WebTracker Cliente Final con simulacion del mensaje de WhatsApp, seguimiento en vivo sobre el mapa de Lima, ETA destacado, ficha de seguridad del repartidor y confirmacion de pin GPS para direcciones informales.
