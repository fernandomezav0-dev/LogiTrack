# LogiTrack 2.0

LogiTrack 2.0 reúne una plataforma web en React y una aplicación Android para organizar el reparto de última milla de micro y pequeñas empresas en Lima Metropolitana, con foco territorial en San Juan de Lurigancho (SJL).

El sistema coordina tres vistas sincronizadas sobre un núcleo común: la Torre de Control para el gestor del almacén, la aplicación en modo oscuro para el repartidor y el enlace web de seguimiento para el comprador final. Incluye optimización de rutas con la heurística de ahorros de Clarke y Wright, desvíos dinámicos DVRP ante congestión, cuadre de caja contra entrega en soles (efectivo y Yape/Plin) y persistencia en Neon PostgreSQL a través de Vercel Functions.

> **Estado de integraciones:** La automatización por Bot de WhatsApp para direcciones sin numeración aparece indicada en la interfaz como **Próximamente / En construcción**; la confirmación de pin GPS puede hacerse manualmente desde la Torre de Control o el WebTracker.

## Estructura del repositorio

```text
LogiTrack/
├── api/                             Vercel Serverless Functions (Neon PostgreSQL + salud)
├── apps/
│   ├── mobile/                      Interfaz híbrida Android y análisis Jadx/Apktool
│   └── web/                         Portal React + Vite + Tailwind CSS y Torre de Control (#torre)
├── entregables/
│   └── apk/
│       └── LogiTrack-2.0.0-signed.apk
├── media/                           Capturas verificadas de Web y APK
├── shared/
│   ├── core/                        Núcleo compartido (limaData.mjs, routingEngine.mjs, model.mjs)
│   ├── tiles/                       110 teselas locales de Lima y SJL (OpenStreetMap z11-z14)
│   └── vendor/leaflet/              Leaflet empaquetado para uso offline/online
├── tools/
│   ├── build-apk.ps1                Parcheo AndroidManifest/Smali con Apktool y firma local
│   └── fetch-lima-tiles.py          Descarga y generación de teselas locales
├── package.json                     Dependencias de funciones serverless (@neondatabase/serverless)
├── vercel.json                      Configuración de build, cabeceras APK y API
└── .env.example                     Nombres de variables esperadas (inyectadas por Vercel)
```

## Cómo levantar la plataforma web en local

Requiere Node.js 20 o superior:

```powershell
cd apps\web
npm install
npm run dev
```

Al iniciar, Vite sincroniza las teselas compartidas, Leaflet y el archivo APK en `apps/web/public/`:

- Portal principal y demo de 3 perfiles: `http://localhost:5173/`
- Torre de Control a pantalla completa: `http://localhost:5173/#torre`
- Rastreo directo de pedido: `http://localhost:5173/#track/LT-1048`

## Base de datos y despliegue en Vercel + Neon

Las variables sensibles como `DATABASE_URL` no se guardan ni se suben al repositorio. En Vercel se configuran mediante la integración oficial de Neon PostgreSQL (plan Free) y quedan accesibles únicamente en el servidor dentro de `api/`:

- `GET /api/health` verifica la conexión activa con Neon PostgreSQL.
- `GET /api/state` devuelve el estado de pedidos, conductores y vehículos persistido en base de datos.
- `PUT /api/state` guarda actualizaciones desde la Torre de Control, el Simulador web o la aplicación móvil.
- `POST /api/state` restablece la jornada inicial de demostración (`{ "action": "reset" }`).

## Aplicativo Android (APK v2.0.0)

El paquete firmado (v1/v2/v3, compatible con Android 8 a 15) está disponible en `entregables/apk/LogiTrack-2.0.0-signed.apk` y desde el botón de descarga del portal web. Para recompilar usando tus herramientas locales de Apktool y firma fuera del repositorio:

```powershell
powershell -ExecutionPolicy Bypass -File tools\build-apk.ps1
```
