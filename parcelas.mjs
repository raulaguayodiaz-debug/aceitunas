// Reúne, para cada parcela, datos públicos del terreno y el clima y los guarda en public/parcelas_geo.json,
// que es lo que lee la app (Campo → Parcelas). Lo ejecuta GitHub Actions (ver parcelas.yml) cuando tú quieres.
//
//  · SIGPAC (FEGA)        superficie, uso, pendiente y coeficiente de regadío de cada recinto
//  · SoilGrids (ISRIC)    suelo a 0-30 cm (arcilla, arena, limo, pH, materia orgánica, piedras)
//  · CHELSA v2.1          lluvia media anual 1981-2010 (mapa de 1 km)
//  · ERA5-Land (Copernicus, vía Open-Meteo)  temperaturas diarias de los últimos 10 años completos
//  · MITECO               demarcación hidrográfica (cuenca)
//
// El archivo resultante NO lleva coordenadas ni referencias catastrales: solo valores agregados por nombre de parcela.
// Las parcelas se leen de la variable PARCELAS_JSON (secreto de GitHub) o, si no existe, del archivo parcelas.json.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT = process.env.GEO_OUT || 'public/parcelas_geo.json';
const UA = 'campana-aceituna/1.0 (uso personal; parcelas)';
const URLS = {
  sigpac: 'https://sigpac-hubcloud.es/servicioconsultassigpac/query/recinfoparc',
  soil: 'https://rest.isric.org/soilgrids/v2.0/properties/query',
  chelsa: process.env.CHELSA_URL || 'https://os.zhdk.cloud.switch.ch/chelsav2/GLOBAL/climatologies/1981-2010/bio/CHELSA_bio12_1981-2010_V.2.1.tif',
  era5: 'https://archive-api.open-meteo.com/v1/archive',
  miteco: 'https://gis.miteco.gob.es/geoserver/agua/Demarcaciones_ET/wms',
};
export const sleep = ms => new Promise(r => setTimeout(r, ms));
const sum = (a, f = x => x) => a.reduce((s, x) => s + f(x), 0);
const num = v => { const x = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : null; };
const r1 = x => (x == null ? null : Math.round(x * 10) / 10);
const r2 = x => (x == null ? null : Math.round(x * 100) / 100);

async function http(url, { timeout = 40000, retries = 2, text = false } = {}) {
  let err;
  for (let i = 0; i <= retries; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA, accept: text ? '*/*' : 'application/json' }, signal: AbortSignal.timeout(timeout) });
      if (!r.ok) throw new Error('HTTP ' + r.status + ' en ' + new URL(url).host);
      return text ? await r.text() : await r.json();
    } catch (e) { err = e; if (i < retries) await sleep(1500 * (i + 1)); }
  }
  throw err;
}

/* ---------- SIGPAC ---------- */
export function parseWkt(wkt) {
  const nums = [...String(wkt || '').matchAll(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g)].map(m => [+m[1], +m[2]]);
  if (!nums.length) return null;
  // España: latitud 35-44, longitud -10..5. Detecta el orden de los ejes.
  const [a, b] = nums[0], latFirst = a >= 25 && a <= 45 && b >= -20 && b <= 6;
  const pts = nums.map(([x, y]) => (latFirst ? { lat: x, lon: y } : { lat: y, lon: x }));
  return { lat: sum(pts, p => p.lat) / pts.length, lon: sum(pts, p => p.lon) / pts.length };
}
export function resumenSigpac(arr) {
  if (!Array.isArray(arr) || !arr.length) throw new Error('SIGPAC no devuelve recintos para esa referencia');
  const rs = arr.map(r => {
    let pend = num(r.pendiente_media); if (pend != null && pend > 100) pend /= 10; // por si llega en décimas
    return { rec: num(r.recinto), sup: num(r.superficie) || 0, pend, reg: num(r.coef_regadio) || 0, uso: String(r.uso_sigpac || '').slice(0, 3).toUpperCase(), wkt: r.wkt };
  });
  const tot = sum(rs, r => r.sup) || 1, pond = k => { const v = rs.filter(r => r[k] != null); const t = sum(v, r => r.sup) || 1; return sum(v, r => r[k] * r.sup) / t; };
  const usos = {}; rs.forEach(r => { usos[r.uso || '?'] = (usos[r.uso || '?'] || 0) + r.sup });
  const dom = Object.keys(usos).sort((a, b) => usos[b] - usos[a])[0];
  const mayor = [...rs].sort((a, b) => b.sup - a.sup)[0];
  return {
    resumen: { sup: r2(tot), pend: r1(pond('pend')), reg: r1(pond('reg')), uso: dom, usos: Object.fromEntries(Object.entries(usos).map(([k, v]) => [k, r2(v)])),
      recintos: rs.map(r => ({ rec: r.rec, sup: r2(r.sup), pend: r1(r.pend), reg: r1(r.reg), uso: r.uso })) },
    punto: parseWkt(mayor.wkt),
  };
}
export async function sigpac(p) {
  const arr = await http(`${URLS.sigpac}/${p.pr}/${p.mu}/${p.ag ?? 0}/${p.zo ?? 0}/${p.po}/${p.pa}.json`);
  return resumenSigpac(arr);
}

/* ---------- SoilGrids ---------- */
const SG_PROPS = ['clay', 'sand', 'silt', 'phh2o', 'soc', 'cfvo', 'bdod'];
const SG_DEF = { clay: 10, sand: 10, silt: 10, phh2o: 10, soc: 10, cfvo: 10, bdod: 100 };
const SG_W = { '0-5cm': 5, '5-15cm': 10, '15-30cm': 15 };
export function textura(clay, sand, silt) { // clasificación USDA simplificada
  if ([clay, sand, silt].some(v => v == null)) return null;
  if (clay >= 40 && silt < 40 && sand < 45) return 'Arcilloso';
  if (clay >= 40 && silt >= 40) return 'Arcillo-limoso';
  if (clay >= 35 && sand >= 45) return 'Arcillo-arenoso';
  if (clay >= 27) return sand > 20 ? 'Franco-arcilloso' : 'Franco-arcillo-limoso';
  if (clay >= 20 && sand >= 45 && silt < 28) return 'Franco-arcillo-arenoso';
  if (silt >= 80 && clay < 12) return 'Limoso';
  if (silt >= 50 || (silt >= 50 && clay >= 12 && clay < 27)) return 'Franco-limoso';
  if (sand >= 85 && clay <= 10 && silt + 1.5 * clay < 15) return 'Arenoso';
  if (sand >= 70 && silt + 2 * clay <= 30) return 'Franco-arenoso';
  if (sand >= 52 || (sand >= 43 && clay < 20)) return 'Franco-arenoso';
  return 'Franco';
}
export function resumenSuelo(j) {
  const layers = j && j.properties && j.properties.layers;
  if (!Array.isArray(layers) || !layers.length) throw new Error('SoilGrids no devuelve capas (¿parcela fuera de zona de suelo?)');
  const o = {};
  for (const L of layers) {
    const d = num(L.unit_measure && L.unit_measure.d_factor) || SG_DEF[L.name] || 1;
    let s = 0, w = 0;
    for (const dep of L.depths || []) {
      const v = num(dep.values && dep.values.mean), k = SG_W[dep.label]; if (v == null || !k) continue; s += (v / d) * k; w += k;
    }
    if (w) o[L.name] = s / w;
  }
  if (o.clay == null && o.phh2o == null) throw new Error('SoilGrids sin datos en este punto');
  return { clay: r1(o.clay), sand: r1(o.sand), silt: r1(o.silt), ph: r1(o.phh2o), mo: o.soc == null ? null : r2(o.soc * 1.724 / 10), cfvo: r1(o.cfvo), bdod: r2(o.bdod),
    textura: textura(o.clay, o.sand, o.silt), prof: '0-30 cm' };
}
export async function suelo(lat, lon) {
  const u = `${URLS.soil}?lon=${lon.toFixed(5)}&lat=${lat.toFixed(5)}&${SG_PROPS.map(p => 'property=' + p).join('&')}&depth=0-5cm&depth=5-15cm&depth=15-30cm&value=mean`;
  return resumenSuelo(await http(u, { timeout: 90000, retries: 3 }));
}

/* ---------- CHELSA (lluvia media anual, mapa de 1 km) ---------- */
export async function chelsaMm(lat, lon, url = URLS.chelsa, lib) {
  const { fromUrl } = lib || await import('geotiff');
  const tiff = await fromUrl(url), img = await tiff.getImage();
  const [ox, oy] = img.getOrigin(), [rx, ry] = img.getResolution();
  const x = Math.floor((lon - ox) / rx), y = Math.floor((lat - oy) / ry);
  if (x < 0 || y < 0 || x >= img.getWidth() || y >= img.getHeight()) throw new Error('Punto fuera del mapa CHELSA');
  const ras = await img.readRasters({ window: [x, y, x + 1, y + 1], samples: [0] });
  let v = Number(ras[0][0]);
  const nd = img.getGDALNoData(); if (!Number.isFinite(v) || (nd != null && v === Number(nd))) throw new Error('CHELSA sin dato en este punto');
  const md = img.getGDALMetadata(0) || {};
  let k = num(md.SCALE), off = num(md.OFFSET) || 0;
  if (!k) { // sin metadatos: elige la escala que dé una lluvia anual plausible (50-4000 mm)
    k = [1, 0.1].find(c => v * c >= 50 && v * c <= 4000) || 1;
  }
  return Math.round(v * k + off);
}

/* ---------- ERA5-Land (vía Open-Meteo): últimos 10 años completos ---------- */
const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function statsClima(daily, y0, y1) {
  const t = daily && daily.time;
  if (!Array.isArray(t) || !t.length) throw new Error('ERA5-Land sin datos');
  const tmax = daily.temperature_2m_max || [], tmin = daily.temperature_2m_min || [], tmed = daily.temperature_2m_mean || [], pr = daily.precipitation_sum || [];
  const years = {}, mm = Array.from({ length: 12 }, () => ({ min: 0, n: 0, max: 0, nx: 0 }));
  let absMin = Infinity, nMed = 0, sMed = 0;
  const cnt = { h0: 0, h5: 0, c35: 0, feb: 0, mar: 0, abr: 0 };
  t.forEach((d, i) => {
    const y = +d.slice(0, 4), m = +d.slice(5, 7) - 1, lo = num(tmin[i]), hi = num(tmax[i]), me = num(tmed[i]), p = num(pr[i]);
    const Y = years[y] = years[y] || { n: 0, p: 0 }; Y.n++; if (p != null) Y.p += p;
    if (lo != null) { absMin = Math.min(absMin, lo); mm[m].min += lo; mm[m].n++; if (lo < 0) { cnt.h0++; if (m === 1) cnt.feb++; if (m === 2) cnt.mar++; if (m === 3) cnt.abr++; } if (lo <= -5) cnt.h5++; }
    if (hi != null) { mm[m].max += hi; mm[m].nx++; if (hi > 35) cnt.c35++; }
    const med = me != null ? me : (lo != null && hi != null ? (lo + hi) / 2 : null); if (med != null) { sMed += med; nMed++; }
  });
  const full = Object.entries(years).filter(([, v]) => v.n >= 330), ny = full.length || 1;
  const mmin = mm.map(x => (x.n ? x.min / x.n : null)), mmax = mm.map(x => (x.nx ? x.max / x.nx : null));
  const iF = mmin.reduce((b, v, i) => (v != null && (b < 0 || v < mmin[b]) ? i : b), -1), iC = mmax.reduce((b, v, i) => (v != null && (b < 0 || v > mmax[b]) ? i : b), -1);
  const lluvias = full.map(([, v]) => v.p);
  return {
    anios: [y0, y1], tmedia: r1(sMed / (nMed || 1)), mes_frio: iF >= 0 ? MES[iF] : null, tmin_mes_frio: r1(mmin[iF]), mes_calido: iC >= 0 ? MES[iC] : null, tmax_mes_calido: r1(mmax[iC]),
    tmin_abs: absMin === Infinity ? null : r1(absMin), dias_helada: r1(cnt.h0 / ny), dias_helada_fuerte: r1(cnt.h5 / ny), helada_feb: r1(cnt.feb / ny), helada_mar: r1(cnt.mar / ny), helada_abr: r1(cnt.abr / ny),
    dias_calor35: r1(cnt.c35 / ny), lluvia_era5: lluvias.length ? Math.round(sum(lluvias) / lluvias.length) : null,
    lluvia_min: lluvias.length ? Math.round(Math.min(...lluvias)) : null, lluvia_max: lluvias.length ? Math.round(Math.max(...lluvias)) : null,
  };
}
export async function clima(lat, lon, y0, y1) {
  const u = `${URLS.era5}?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&start_date=${y0}-01-01&end_date=${y1}-12-31&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum&models=era5_land&timezone=Europe%2FMadrid`;
  const j = await http(u, { timeout: 90000, retries: 3 });
  return { ...statsClima(j.daily, y0, y1), altitud: j.elevation == null ? null : Math.round(j.elevation) };
}

/* ---------- Cuenca hidrográfica (MITECO) ---------- */
const DEMARC_POR_PROVINCIA = { 23: 'Guadalquivir' };
export function nombreDeFeature(f) {
  const p = (f && f.properties) || {};
  const keys = Object.keys(p).filter(k => typeof p[k] === 'string' && p[k].trim().length > 2);
  const k = keys.find(k => /^(nom|nombre|name|demarc|nom_dh|nomdemarca|nom_demarcacion)/i.test(k)) || keys.find(k => /nom|name|demarc/i.test(k)) || keys[0];
  return k ? p[k].trim() : null;
}
export async function cuenca(lat, lon, prov) {
  try {
    const caps = await http(`${URLS.miteco}?service=WMS&request=GetCapabilities`, { text: true, timeout: 40000, retries: 1 });
    const m = /<Layer[^>]*queryable="1"[^>]*>\s*<Name>([^<]+)<\/Name>/i.exec(caps) || /<Layer[^>]*>\s*<Name>([^<]+)<\/Name>/i.exec(caps);
    if (!m) throw new Error('capa no encontrada');
    const L = encodeURIComponent(m[1]), d = 0.01, bbox = [lon - d, lat - d, lon + d, lat + d].join(',');
    const j = await http(`${URLS.miteco}?service=WMS&version=1.1.1&request=GetFeatureInfo&layers=${L}&query_layers=${L}&styles=&srs=EPSG:4326&bbox=${bbox}&width=101&height=101&x=50&y=50&info_format=application/json&feature_count=3`, { timeout: 40000, retries: 1 });
    const n = nombreDeFeature((j.features || [])[0]);
    if (n) return { nombre: n, fuente: 'MITECO (demarcación hidrográfica)' };
    throw new Error('sin nombre');
  } catch (e) {
    if (DEMARC_POR_PROVINCIA[prov]) return { nombre: DEMARC_POR_PROVINCIA[prov], fuente: 'aproximación por provincia (el servicio del MITECO no respondió)', aprox: true };
    throw e;
  }
}

/* ---------- Orquestación ---------- */
export function leerParcelas() {
  let txt = process.env.PARCELAS_JSON && process.env.PARCELAS_JSON.trim();
  if (!txt && existsSync('parcelas.json')) txt = readFileSync('parcelas.json', 'utf8');
  if (!txt) throw new Error('No hay parcelas: crea el secreto PARCELAS_JSON o el archivo parcelas.json');
  const l = JSON.parse(txt);
  if (!Array.isArray(l) || !l.length) throw new Error('PARCELAS_JSON debe ser una lista con al menos una parcela');
  return l.map(p => ({ nombre: String(p.nombre || '').trim(), pr: +p.pr, mu: +p.mu, ag: +(p.ag || 0), zo: +(p.zo || 0), po: +p.po, pa: +p.pa })).filter(p => p.nombre && p.pr && p.mu && p.po && p.pa);
}
const unaVez = async (nombre, f) => { try { return { v: await f() }; } catch (e) { console.warn(`  ⚠ ${nombre}: ${e.message}`); return { e: String(e.message).slice(0, 160) }; } };

export async function procesar(parcelas, previo = {}, opciones = {}) {
  const hoy = new Date(), y1 = hoy.getUTCFullYear() - 1, y0 = y1 - 9, pausa = opciones.pausaSoilGrids ?? 13000;
  const res = {}; let primero = true;
  for (const p of parcelas) {
    console.log('Parcela', p.nombre);
    const ant = (previo.parcelas || {})[p.nombre] || {}, out = { errores: {} };
    const sg = await unaVez('SIGPAC', () => sigpac(p));
    if (sg.v) out.sigpac = sg.v.resumen; else { out.errores.sigpac = sg.e; if (ant.sigpac) { out.sigpac = ant.sigpac; out.obsoleto = ['sigpac']; } }
    const pt = sg.v && sg.v.punto;
    if (!pt) { out.errores.punto = 'Sin coordenadas: no se pueden consultar suelo, lluvia, clima ni cuenca'; for (const k of ['suelo', 'lluvia', 'clima', 'cuenca', 'altitud']) if (ant[k]) { out[k] = ant[k]; (out.obsoleto = out.obsoleto || []).push(k); } res[p.nombre] = out; continue; }
    if (!primero) await sleep(pausa); primero = false;   // SoilGrids permite 5 consultas por minuto
    const s = await unaVez('SoilGrids', () => suelo(pt.lat, pt.lon));
    const c = await unaVez('CHELSA', () => (opciones.chelsa || chelsaMm)(pt.lat, pt.lon));
    const e = await unaVez('ERA5-Land', () => clima(pt.lat, pt.lon, y0, y1));
    const q = await unaVez('Cuenca', () => cuenca(pt.lat, pt.lon, p.pr));
    for (const [k, r, dest] of [['suelo', s, 'suelo'], ['lluvia', c, 'lluvia'], ['clima', e, 'clima'], ['cuenca', q, 'cuenca']]) {
      if (r.v != null) out[dest] = k === 'lluvia' ? { chelsa_mm: r.v } : r.v;
      else { out.errores[k] = r.e; if (ant[dest]) { out[dest] = ant[dest]; (out.obsoleto = out.obsoleto || []).push(k); } }
    }
    if (out.clima && out.clima.altitud != null) { out.altitud = out.clima.altitud; delete out.clima.altitud; } else if (ant.altitud != null) out.altitud = ant.altitud;
    if (!Object.keys(out.errores).length) delete out.errores;
    res[p.nombre] = out;
  }
  return { generado: hoy.toISOString().slice(0, 10), anios: [y0, y1], fuentes: {
    sigpac: 'SIGPAC · FEGA / MAPA', suelo: 'SoilGrids 2.0 · ISRIC (CC BY 4.0), 250 m', lluvia: 'CHELSA v2.1 · 1981-2010, 1 km (CC0)',
    clima: 'ERA5-Land · Copernicus C3S, vía Open-Meteo (CC BY 4.0), celda ~9 km', cuenca: 'MITECO' }, parcelas: res };
}

export async function main() {
  const parcelas = leerParcelas();
  let previo = {}; try { if (existsSync(OUT)) previo = JSON.parse(readFileSync(OUT, 'utf8')); } catch { /* se rehace */ }
  const r = await procesar(parcelas, previo);
  const hayDatos = Object.values(r.parcelas).some(p => p.sigpac || p.suelo || p.lluvia || p.clima || p.cuenca);
  if (!hayDatos) throw new Error('Ninguna fuente ha respondido. No toco el archivo anterior.');
  const nuevo = JSON.stringify(r, null, 2) + '\n';
  const antes = previo.generado ? JSON.stringify({ ...previo, generado: r.generado }, null, 2) + '\n' : '';
  if (antes === nuevo.replace(/"generado": "[^"]*"/, `"generado": "${r.generado}"`) && previo.generado === r.generado) { console.log('Sin cambios.'); return false; }
  mkdirSync(dirname(OUT), { recursive: true }); writeFileSync(OUT, nuevo);
  const errs = Object.entries(r.parcelas).flatMap(([n, p]) => Object.entries(p.errores || {}).map(([k, m]) => `${n}/${k}: ${m}`));
  console.log('Guardado', OUT, errs.length ? '\nAvisos:\n - ' + errs.join('\n - ') : '(todo correcto)');
  return true;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(e => { console.error('ERROR:', e.message); process.exit(1); });
