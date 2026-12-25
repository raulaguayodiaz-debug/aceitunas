# Datos del terreno y clima de tus parcelas

La app muestra, en **Campo → Parcelas**, para cada pedazo:
- **SIGPAC**: superficie del recinto, uso, pendiente media y coeficiente de regadío.
- **Suelo** (SoilGrids): textura, arcilla/arena/limo, pH, materia orgánica y piedras.
- **Lluvia media** (CHELSA, 1981-2010) y **temperaturas de los últimos 10 años** (ERA5-Land de Copernicus): media, mínima absoluta, días de helada, heladas de floración, días de calor.
- **Cuenca hidrográfica** (demarcación, Ministerio para la Transición Ecológica).
- **Qué cultivos le encajan** y un **margen de referencia** para cada uno.

Los datos los reúne un programa que se ejecuta en GitHub. La app solo lee el resultado.

## Puesta en marcha (una vez)

1. **En `public`** sube: `index.html`, `app.js`, `sw.js` y `_headers`.
2. **En la raíz del repositorio** (fuera de `public`) sube `parcelas.mjs`.
3. **Crea el archivo** `.github/workflows/parcelas.yml` (Add file → Create new file; escribe esa ruta entera) y pega el contenido de `parcelas.yml`.
4. **Crea el secreto con tus parcelas** (así no quedan a la vista en un repositorio público):
   Settings → Secrets and variables → Actions → New repository secret
   - Name: `PARCELAS_JSON`
   - Secret: pega el contenido de `parcelas_secreto.json`
   (No subas ese archivo al repositorio.)
5. **Lánzalo**: pestaña Actions → "Datos de parcelas" → Run workflow. Tarda unos minutos (SoilGrids limita las consultas, el programa espera entre una parcela y otra).
6. Abre la app → Campo → Parcelas → despliega **🛰️ Terreno y clima** en una parcela.

## Si algo falla
En Actions, abre la ejecución y copia las líneas que empiezan por `⚠` o `ERROR`. Cada fuente es independiente: si una falla, las demás se guardan igualmente y la app indica qué no se pudo obtener. Mándame esas líneas y lo ajusto.
- "SIGPAC no devuelve recintos": la referencia (provincia, municipio, polígono, parcela) o el agregado/zona no coinciden. En `parcelas_secreto.json` el agregado (`ag`) y la zona (`zo`) están a 0, que es lo habitual.
- Mientras tanto puedes **escribir a mano** los datos del SIGPAC en cada pedazo.

## Privacidad
El archivo que se publica (`public/parcelas_geo.json`) no lleva coordenadas ni referencias catastrales: solo valores por nombre de pedazo. Las referencias viajan en el secreto.

## Límites (importante)
- Es **orientativo**. Usa mapas de baja resolución: suelo 250 m, lluvia 1 km, temperatura celdas de unos 9 km (en sierra puede diferir de tu parcela).
- Las reglas de aptitud son criterios agronómicos generales, no calibrados para tu zona, y no miran la profundidad del suelo, el agua disponible ni las variedades.
- Los márgenes salen de datos públicos (costes de la Junta de Andalucía para el almendro y la cotización de la Lonja de Albacete) y de tus propios datos para el olivar. No incluyen el coste de plantar ni la tierra. Para el pistachero y el cereal no hay cifra fiable cargada.
- Plantar es una inversión a muchos años: antes de decidir, análisis de suelo y estudio de un técnico.

## Fuentes y licencias
SIGPAC (FEGA, Ministerio de Agricultura) · SoilGrids 2.0 (ISRIC, CC BY 4.0) · CHELSA v2.1 (CC0) · ERA5-Land, Copernicus Climate Change Service, servido por Open-Meteo.com (CC BY 4.0; uso no comercial) · Ministerio para la Transición Ecológica.
