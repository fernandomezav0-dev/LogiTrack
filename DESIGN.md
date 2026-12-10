# DESIGN.md · LogiTrack 2.0

Sistema de diseño editorial operativo compartido entre la aplicación web React, la aplicación Android híbrida y la interfaz de seguimiento público.

## 1. Dirección visual y superficies

- **Superficie editorial clara (Torre de Control, WebTracker y secciones informativas):** Fondo crema `#EFECE6` con paneles `#FFFFFF` y arena `#E4DFD4`, filetes de `1px` en `#D5CEC2` y tipografía principal azul marino `#1B283C`.
- **Superficie operativa oscura (Hero Web, Simulador sincronizado, App Repartidor Dark Mode y Footer):** Fondo `#111B2B` / `#1B283C`, tarjetas elevadas `#1F2F47`, bordes `#314563`, texto `#F4F1EA` y contraste amplio (`>= 48px` táctil en controles críticos).
- **Acento principal y señales:** Vermellón `#C43D2B` (acciones principales y alertas críticas), Teal operativo `#0E8A84` / `#2DD4BF` (rutas CWS consolidadas y estado conectado) y Ámbar `#C87A19` / `#F0A53A` (tráfico DVRP, validaciones pendientes y módulos en construcción).

## 2. Tipografía

- **Display / Titulares Web:** `'Barlow Condensed'`, `'Segoe UI', sans-serif` (tracking `-0.025em`, `text-wrap: balance`).
- **UI Web y Android:** `'Plus Jakarta Sans'` (Web) / `'Manrope'` (Android), tamaño base `15px` en web e inputs `>= 16px` en móvil.
- **Datos tabulares, placas, tiempos y soles:** `'JetBrains Mono'`, `ui-monospace, monospace` con `font-variant-numeric: tabular-nums`.

## 3. Movimiento e interacción

- `--ease-out`: `cubic-bezier(0.23, 1, 0.32, 1)` (`150ms`–`240ms`, solo `transform` y `opacity`).
- Respuesta táctil con `scale(0.97)` en `:active` y estados hover protegidos bajo `@media (hover: hover) and (pointer: fine)`.
- Respeto estricto de `@media (prefers-reduced-motion: reduce)` y alternativa accesible sin gestos para todos los controles deslizables.

## 4. Redacción directa

Toda la interfaz y la documentación se redactan en español directo: sin contrastes artificiales ("no es X, sino Y"), sin em-dashes (`—`), sin promesas infladas y etiquetando con transparencia las integraciones futuras como "Próximamente · En construcción".
