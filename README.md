# Traffic Analytics — Landing page

Sitio estático de presentación de **Traffic Analytics**, un prototipo funcional
venezolano de visión artificial en CPU para convertir video de tráfico en datos
útiles: conteo, clasificación, velocidad y flujo vehicular.

- Landing publicada: <https://daencordova.github.io/traffic-analytics-web/>
- Código de la aplicación: repositorio privado separado (`traffic-analytics`)

## Contenido

- `site/`: HTML, CSS, JavaScript, fuentes, imágenes, Three.js vendorizado y
  pósters de respaldo. No requiere build ni depende de CDN externos.
- `.github/workflows/pages.yml`: publica `site/` en GitHub Pages en cada push a
  `main`.
- `README.md` y `.gitignore`: documentación y limpieza del repositorio.

La landing incluye dos escenas 3D ilustrativas, 100 % procedurales (sin
texturas, HDRIs ni modelos externos):

- **Actual**: avenida costera con vehículos refinados, iluminación PBR con
  environment map procedural, ciclo día/noche procedural en tiempo real
  (ventanas y farolas se encienden, la luna y las estrellas aparecen), puerta
  virtual estilo `ops-demo` (línea de pintura, nodos, ticks de carril, flash y
  pulso al cruzar), cajas de seguimiento (corner ticks, ancla y estela
  coloreadas por velocidad), luces de freno con glow, chips de
  clase/velocidad/estado y un HUD basado en el renderer del core
  (`CARRO MOTO BUS CAMIÓN TOTAL`, filas `IZQ`/`DER`, footer `FLUJO`,
  `VEL. MEDIA`, `P85`, `CRUCES`).
- **Conceptual**: cruce urbano nocturno con semáforos, sombras, calzada
  húmeda, lluvia simulada opcional, peatones y eventos simulados de exceso de
  velocidad, luz roja y motociclista sin casco. Está etiquetada como
  `Conceptual · aún no implementado`.

Ambas escenas incluyen tres ángulos de cámara estilo CCTV (botón «Cámara»),
selector de calidad gráfica (Auto / Calidad / Rendimiento, con tier medio para
tablets) y sonido ambiente opcional generado proceduralmente con WebAudio (sin
assets; se alterna con el botón «Sonido» o la tecla M). Los chips de velocidad se actualizan en vivo con la simulación. En
dispositivos con `Save-Data` o `prefers-reduced-data` se muestra la imagen
estática en lugar de la escena 3D.

Las animaciones son ilustrativas y los datos son simulados. El sitio muestra
imágenes estáticas de respaldo cuando no hay WebGL o el usuario prefiere
movimiento reducido. Los colores de clase, estados y velocidad, la tipografía y
el layout del HUD siguen las constantes de `traffic_analytics/viz/style.py` y
`theme.py` del repositorio core.

## Vista previa local

Desde la raíz del repositorio:

```bash
python3 -m http.server 8000 --directory site
```

Luego abre <http://localhost:8000/>. Para entrar directamente a la escena
conceptual usa `http://localhost:8000/?scene=concept`.

## Verificación local

El repositorio incluye tooling de calidad (solo desarrollo; no forma parte del
sitio publicado). Requiere Node.js >= 22.13:

```bash
npm ci --no-audit --no-fund
npm run check:links          # referencias locales y anclas
npm run lint:js              # ESLint sobre los scripts del sitio
npm run validate:html        # html-validate sobre index.html
python3 -m http.server 8765 --directory site &
npm run audit:a11y           # pa11y (WCAG2AA)
npm run audit:lighthouse     # Lighthouse CI (usa .lighthouserc.json)
```

La auditoría de accesibilidad se ejecuta con `prefers-reduced-motion` forzado
(flag `--force-prefers-reduced-motion` en `.pa11yrc.json`): así pa11y audita la
variante reducida/estática del sitio, que es la ruta accesible por diseño, y la
navegación puede alcanzar quietud de red aunque la escena 3D anime en bucle.

## Publicación

El despliegue usa **GitHub Actions**. En el repositorio:

1. Abre **Settings → Pages**.
2. En **Build and deployment → Source**, selecciona **GitHub Actions**.
3. Haz push a `main` o ejecuta manualmente el workflow **Deploy landing page**
   desde la pestaña **Actions**.

La URL pública es <https://daencordova.github.io/traffic-analytics-web/>. Los
metadatos canónicos y de Open Graph en `site/index.html` apuntan a esa URL.

## Contacto

- Correo: <daencordova@gmail.com>
- WhatsApp: [+58 424-847-9588](https://wa.me/584248479588)
