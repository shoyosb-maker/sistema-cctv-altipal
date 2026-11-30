# Sistema CCTV · Altipal Girardota

Tablero HMI de monitoreo CCTV para el Centro Logístico Altipal Girardota.
Aplicación web estática (HTML + CSS + JavaScript, sin build) con gemelo digital
3D, simulador de personal, alertas, trazabilidad, informe PDF de marca y
credenciales de acceso modeladas en Blender.

## Estructura

| Ruta | Contenido |
| --- | --- |
| `demo/index.html` | Aplicación completa: estilos y lógica del tablero |
| `demo/plant.js` | Escena 3D del complejo y vigilancia de acceso vehicular |
| `demo/interior.js` | Simulador de las dos plantas, personas, rutas y anomalías |
| `demo/idcard3d.js` | Carné de acceso 3D (modelo glTF + texturas por persona) |
| `demo/report-pdf.js` | Generador del informe diario en PDF (sin dependencias) |
| `demo/brand-logos.js` | Logos de marca embebidos (PDF y pantalla de carga) |
| `demo/assets/` | `card.glb`, retratos de las credenciales, logos y videos de la pantalla de carga |
| `blender/build_card.py` | Modelado del carné y exportación a glTF |
| `blender/build_scene.py` | Modelado del mapa territorial |

Las credenciales usan los retratos de `demo/assets/faces/` (un JPG por
documento) y el logo de ALTIPAL en la cara frontal; la marca de Fundaserinco
está pintada en el parqueadero de la escena 3D (`demo/plant.js`).

## Uso local

Abre `demo/index.html` en el navegador. Requiere conexión para three.js y
ECharts (CDN). Para servir por HTTP:

```powershell
cd demo
python -m http.server 8080
# http://localhost:8080
```

## Modelo del carné

```powershell
blender -b -P blender/build_card.py
```

Regenera `blender/carne_acceso.blend` y `demo/assets/card.glb`. El modelo usa
materiales `CardBody`, `CardFrame`, `CardGlow`, `CardFront` y `CardBack`; las
dos últimas caras llevan UV normalizadas para que `demo/idcard3d.js` pinte
encima la textura de cada persona.

## Publicación

El sitio se sirve desde la raíz del repositorio con GitHub Pages
(*Settings → Pages → Deploy from a branch: `main` / root*). El
[`index.html`](./index.html) de la raíz redirige a [`demo/`](./demo/) y el
archivo `.nojekyll` evita que Jekyll procese los archivos estáticos.

URL: <https://shoyosb-maker.github.io/sistema-cctv-altipal/>
