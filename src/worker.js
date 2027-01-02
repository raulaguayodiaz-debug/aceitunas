// API de Gestión del Campo: acceso con sesión y campañas guardadas en D1.
const DIAS = 180, enc = new TextEncoder();
const json = (d, status = 200, h = {}) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...h } });
const hmac = async (key, txt) => {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(txt)))].map(b => b.toString(16).padStart(2, '0')).join('');
};
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % b.length); return d === 0; };
const cookie = (v, age) => ({ 'set-cookie': `s=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}` });
// La firma incluye la contraseña: al cambiarla se cierran todas las sesiones.
const firma = (env, exp) => hmac(env.SESSION_KEY, `${exp}|${env.APP_EMAIL}|${env.APP_PASSWORD}`);
async function sesion(req, env) {
  const m = (req.headers.get('cookie') || '').match(/(?:^|; )s=(\d+)\.([0-9a-f]{64})/);
  return !!m && +m[1] > Date.now() && same(m[2], await firma(env, m[1]));
}
/* ---- Precio del aceite: se lee a diario (ver "triggers" en wrangler.jsonc) ---- */
const BASE = 'https://www.agroclm.com';
const UA = 'Mozilla/5.0 (compatible; campana-aceituna/1.0; uso personal)';
const TITLE = /precio medio en origen del aceite de oliva/i;
const MESES = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };

const get = async (url, json) => {
  const r = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'es-ES,es;q=0.9' }, signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw new Error(url + ' → HTTP ' + r.status);
  return json ? r.json() : r.text();
};

const decode = s => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

const toText = h => decode(
  h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
   .replace(/<\/?(p|br|h\d|li|div|tr|td|ul|ol)\b[^>]*>/gi, '\n')
   .replace(/<[^>]+>/g, ' ')
).replace(/[ \t\u00a0]+/g, ' ').replace(/\s*\n\s*/g, '\n');

const rss = xml => [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => {
  const tag = t => {
    const x = new RegExp('<' + t + '>\\s*(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?\\s*</' + t + '>').exec(m[1]);
    return x ? decode(x[1].trim()) : '';
  };
  return { title: tag('title'), link: tag('link'), date: tag('pubDate'), html: '' };
});

// Busca las entradas "Precio medio en origen del aceite de oliva (dd-mes-aaaa)", de la más nueva a la más antigua.
// Prueba varias vías por si alguna falla.
async function candidates() {
  const q = encodeURIComponent('precio medio en origen del aceite de oliva');
  const vias = [
    async () => (await get(`${BASE}/wp-json/wp/v2/posts?search=${q}&per_page=10&orderby=date&order=desc&_fields=link,title,date,content`, true))
      .map(p => ({ title: decode(p.title.rendered.replace(/<[^>]+>/g, '')), link: p.link, date: p.date, html: p.content && p.content.rendered })),
    async () => rss(await get(`${BASE}/?s=${q}&feed=rss2`)),
    async () => rss(await get(`${BASE}/categoria/agricultura/olivar/feed/`)),
    async () => rss(await get(`${BASE}/feed/`)),
  ];
  for (const via of vias) {
    try {
      const c = (await via()).filter(x => TITLE.test(x.title));
      if (c.length) return c.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
    } catch (e) { console.warn('aviso:', e.message); }
  }
  return [];
}

const num = s => (/sin/i.test(s) ? null : parseFloat(s.replace(',', '.')));

function parse(html) {
  const t = toText(html);
  const N = String.raw`(\d+[.,]\d+|sin cotizaci[oó]n)`;
  const re = new RegExp(String.raw`campa[ñn]a\s*\d{4}/\d{2,4}\s*,?\s*[uú]ltim[ao]\s+(semana|mes)\s*(Espa[ñn]a|Ja[eé]n)[\s\S]{0,200}?Virgen\s+Extra:\s*${N}[\s\S]{0,80}?Virgen:\s*${N}[\s\S]{0,80}?Lampante:\s*${N}`, 'gi');
  const d = {};
  for (const m of t.matchAll(re)) {
    const k = m[1].toLowerCase() + '_' + (/^ja/i.test(m[2]) ? 'jaen' : 'esp');
    if (!d[k]) d[k] = { pVE: num(m[3]), pV: num(m[4]), pL: num(m[5]) };
  }
  const rs = /esta semana \((del[^)]+)\)/i.exec(t), rm = /este mes \((del[^)]+)\)/i.exec(t);
  return { d, semanaTxt: rs && rs[1], mesTxt: rm && rm[1] };
}

// Usa Jaén; si Jaén no tiene cotización de una calidad, la media de España.
function pick(d, per) {
  const j = d[per + '_jaen'], e = d[per + '_esp'];
  const out = {}, origen = {};
  for (const k of ['pVE', 'pV', 'pL']) {
    if (j && j[k] > 0) { out[k] = j[k]; origen[k] = 'Jaén'; }
    else if (e && e[k] > 0) { out[k] = e[k]; origen[k] = 'media España'; }
  }
  return Object.keys(out).length ? { ...out, origen } : null;
}

function fmtRange(s, year) {
  const m = /del\s+(\d{1,2})(?:\s+de\s+([a-záéíóú]+))?\s+al\s+(\d{1,2})\s+de\s+([a-záéíóú]+)/i.exec(s || '');
  if (!m) return null;
  const m2 = m[4].slice(0, 3).toLowerCase(), m1 = (m[2] || m[4]).slice(0, 3).toLowerCase();
  const txt = m[2] ? `${m[1]} ${m1}-${m[3]} ${m2}` : `${m[1]}-${m[3]} ${m2}`;
  return year ? txt + ' ' + year : txt;
}

function titleDate(t) {
  const m = /\((\d{1,2})-([a-záéíóú]+)-(\d{4})\)/i.exec(t || '');
  const mes = m && MESES[m[2].toLowerCase()];
  return mes ? `${m[3]}-${String(mes).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}

const valido = s => s && s.pVE >= 0.8 && s.pVE <= 8 && s.pL >= 0.8 && s.pL <= 8;

async function leerPrecios() {
  const cands = await candidates();
  if (!cands.length) throw new Error('No encuentro ninguna entrada de precios en AgroCLM');
  let res = null, primerError = null;
  for (const c of cands.slice(0, 3)) {
    try {
      const { d, semanaTxt, mesTxt } = parse(c.html || await get(c.link));
      const semana = pick(d, 'semana'), mes = pick(d, 'mes');
      if (!valido(semana)) throw new Error('No he podido leer los precios de la última semana');
      const fecha = titleDate(c.title) || new Date(c.date).toISOString().slice(0, 10);
      const edad = (Date.now() - Date.parse(fecha + 'T12:00:00Z')) / 864e5;
      if (edad > 30) throw new Error(`La última entrada es del ${fecha} (hace ${Math.round(edad)} días)`);
      res = {
        fecha,
        fuente: 'Poolred · COAG Jaén',
        url: c.link,
        semana: { txt: fmtRange(semanaTxt, fecha.slice(0, 4)) || fecha, ...semana },
        ...(valido(mes) ? { mes: { txt: fmtRange(mesTxt) || '', ...mes } } : {}),
      };
      break;
    } catch (e) { primerError = primerError || e; console.warn('aviso:', c.link, '→', e.message); }
  }
  if (!res) throw primerError || new Error('Sin datos');

  return res;
}


// Notas semanales de ASAJA Jaén en AgroCLM: texto corrido, primero España y después Jaén.
function parseAsaja(html, publicado) {
  const t = toText(html).replace(/\s+/g, ' ');
  const ini = /del (\d{1,2})(?: de ([a-z]+))? al (\d{1,2}) de ([a-z]+)(?: de \d{4})?\s*,[^.]{0,40}precio en origen/i.exec(t);
  const mes = ini && MESES[ini[4].toLowerCase()];
  if (!mes) return null;
  const pub = new Date(publicado);
  const anio = pub.getUTCFullYear() - (mes === 12 && pub.getUTCMonth() === 0 ? 1 : 0);
  const fecha = `${anio}-${String(mes).padStart(2, '0')}-${ini[3].padStart(2, '0')}`;
  const [esp, jaen = ''] = t.slice(ini.index, ini.index + 900).split(/caso del aceite de Ja[eé]n/i);
  const leer = s => {
    const f = re => { const m = re.exec(s); return m ? num(m[1]) : null; };
    return { pVE: f(/virgen extra\D{0,30}?(\d,\d+)/i), pV: f(/virgen(?! extra)\D{0,30}?(\d,\d+)/i), pL: f(/lampante\D{0,30}?(\d,\d+)/i) };
  };
  const corto = s => s.slice(0, 3).toLowerCase();
  const txt = (ini[2] ? `${ini[1]} ${corto(ini[2])}-` : `${ini[1]}-`) + `${ini[3]} ${corto(ini[4])} ${anio}`;
  const semana = pick({ semana_esp: leer(esp), semana_jaen: leer(jaen.split(/En este caso/i)[0]) }, 'semana');
  return semana && { fecha, txt, semana };
}

async function leerAsaja() {
  const q = encodeURIComponent('PoolRed ASAJA Jaén');
  const vias = [
    async () => (await get(`${BASE}/wp-json/wp/v2/posts?search=${q}&per_page=8&orderby=date&order=desc&_fields=link,title,date,content`, true))
      .map(p => ({ title: decode(p.title.rendered), link: p.link, date: p.date, html: p.content && p.content.rendered })),
    async () => rss(await get(`${BASE}/?s=${q}&feed=rss2`)),
    async () => rss(await get(`${BASE}/categoria/agricultura/olivar/feed/`))
  ];
  for (const via of vias) {
    try {
      const c = (await via()).filter(x => /aceite/i.test(x.title)).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
      for (const x of c.slice(0, 6)) {
        const r = parseAsaja(x.html || await get(x.link), x.date);
        const edad = r && (Date.now() - Date.parse(r.fecha + 'T12:00:00Z')) / 864e5;
        if (r && edad > -2 && edad <= 30 && (r.semana.pVE || r.semana.pV || r.semana.pL)) return { ...r, url: x.link };
      }
    } catch (e) { console.warn('aviso:', e.message); }
  }
  return null;
}

// Se queda con la fuente más reciente; si le falta una calidad, la completa con la otra.
async function leerMasReciente(prev) {
  let coag = null, error = null;
  try { coag = await leerPrecios(); } catch (e) { error = e; }
  const a = await leerAsaja();
  if (!a || (coag && coag.fecha >= a.fecha)) { if (coag) return coag; throw error; }
  const base = coag || prev, semana = { txt: a.txt, ...a.semana, origen: { ...a.semana.origen } };
  for (const k of ['pVE', 'pV', 'pL']) {
    if (!semana[k] && base && base.semana[k]) { semana[k] = base.semana[k]; semana.origen[k] = 'dato anterior'; }
  }
  return { fecha: a.fecha, fuente: 'Poolred · ASAJA Jaén', url: a.url, semana, ...(base && base.mes ? { mes: base.mes } : {}) };
}

// Guarda el precio en D1 si es igual de reciente o más que el guardado.
async function actualizarPrecios(env) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS precios (id INTEGER PRIMARY KEY, data TEXT NOT NULL)').run();
  const prev = await leerGuardado(env);
  const res = await leerMasReciente(prev);
  if (!prev || prev.fecha <= res.fecha) await env.DB.prepare('INSERT OR REPLACE INTO precios VALUES (1, ?)').bind(JSON.stringify(res)).run();
  return res;
}
async function leerGuardado(env) {
  try { const d = await env.DB.prepare('SELECT data FROM precios WHERE id=1').first('data'); return d ? JSON.parse(d) : null; }
  catch { return null; }
}

/* ---- Seguridad Social por jornada (peón eventual del olivar): se revisa los lunes ---- */
const URL_SS = 'https://www.seg-social.es/wps/portal/wss/internet/Trabajadores/10777/36537';
const AT_OLIVAR = 2.6; // accidentes, CNAE 01: no figura en esa página
async function actualizarSS(env) {
  const t = toText(await get(URL_SS)).replace(/[|*#]/g, ' ').replace(/\s+/g, ' ');
  const n = (re, s) => { const m = re.exec(s); if (!m) throw new Error('La página de la Seguridad Social ha cambiado'); return parseFloat(m[1].replace(',', '.')); };
  const i = t.search(/COTIZACIÓN EN PERÍODOS DE ACTIVIDAD/i);
  if (i < 0) throw new Error('No encuentro el apartado agrario');
  const s = t.slice(i, i + 9000);
  const anio = n(/AÑO (\d{4})/i, t.slice(Math.max(0, i - 60), i));
  const base = n(/JORNADAS REALES.*?\b10 Peones (\d+,\d+)/i, s);
  const minima = n(/inferior a [\d.,]+ euros mensuales o (\d+,\d+) euros por jornada/i, s);
  const paro = n(/car[aá]cter eventual (\d+,\d+)/i, s);
  const fogasa = n(/FOGASA (\d,\d+)/, s);
  const fp = n(/FORMACIÓN PROFESIONAL (\d,\d+)/i, s);
  const mei = n(/Equidad Intergeneracional.{0,250}?del que el (\d,\d+) por ciento será a cargo del empleador/i, t);
  const cuota = Math.round((minima + base * (AT_OLIVAR + paro + fogasa + fp + mei) / 100) * 100) / 100;
  if (!(cuota > 8 && cuota < 30)) throw new Error('Cuota fuera de lo normal: ' + cuota);
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS cuotas (anio INTEGER PRIMARY KEY, cuota REAL NOT NULL)').run();
  await env.DB.prepare('INSERT OR REPLACE INTO cuotas VALUES (?, ?)').bind(anio, cuota).run();
  return { anio, cuota, base };
}

let tablas; // se crean una sola vez por instancia: menos consultas en cada petición
const preparar = env => tablas || (tablas = env.DB.batch([
  env.DB.prepare('CREATE TABLE IF NOT EXISTS campanas (id TEXT PRIMARY KEY, data TEXT NOT NULL)'),
  env.DB.prepare('CREATE TABLE IF NOT EXISTS fallos (ip TEXT, t INTEGER)'),
  env.DB.prepare('CREATE TABLE IF NOT EXISTS historial (id TEXT, dia TEXT, data TEXT NOT NULL, PRIMARY KEY (id, dia))'),
  env.DB.prepare('CREATE TABLE IF NOT EXISTS tickets (id TEXT PRIMARY KEY, tipo TEXT NOT NULL, data BLOB NOT NULL)')
]).catch(e => { tablas = null; throw e; }));
// Antes del primer cambio de cada día guarda cómo estaba la campaña. Se conservan 30 días.
const guardarCopia = (env, id) => env.DB.batch([
  env.DB.prepare("INSERT OR IGNORE INTO historial SELECT id, date('now'), data FROM campanas WHERE id=?").bind(id),
  env.DB.prepare("DELETE FROM historial WHERE dia < date('now','-30 day')")
]);
async function copiaDe(env, dia) {
  const actual = await env.DB.prepare('SELECT id, data FROM campanas').all();
  const antes = await env.DB.prepare('SELECT id, data FROM historial WHERE dia>=? ORDER BY dia DESC').bind(dia).all();
  const m = new Map(actual.results.map(r => [r.id, r.data]));
  for (const r of antes.results) m.set(r.id, r.data); // se queda la más cercana a ese día
  return [...m.values()].map(d => JSON.parse(d));
}

/* ---- Terreno y clima de las parcelas (antes parcelas.mjs en GitHub) ---- */
const Geo = (() => {
const UA = 'campana-aceituna/1.0 (uso personal; parcelas)';
const URLS = {
  sigpac: 'https://sigpac-hubcloud.es/servicioconsultassigpac/query/recinfoparc',
  soil: 'https://rest.isric.org/soilgrids/v2.0/properties/query',
  era5: 'https://archive-api.open-meteo.com/v1/archive',
  miteco: 'https://gis.miteco.gob.es/geoserver/agua/Demarcaciones_ET/wms',
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sum = (a, f = x => x) => a.reduce((s, x) => s + f(x), 0);
const num = v => { const x = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : null; };
const r1 = x => (x == null ? null : Math.round(x * 10) / 10);
const r2 = x => (x == null ? null : Math.round(x * 100) / 100);

async function http(url, { timeout = 40000, retries = 1, text = false } = {}) {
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
function parseWkt(wkt) {
  const nums = [...String(wkt || '').matchAll(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g)].map(m => [+m[1], +m[2]]);
  if (!nums.length) return null;
  // España: latitud 35-44, longitud -10..5. Detecta el orden de los ejes.
  const [a, b] = nums[0], latFirst = a >= 25 && a <= 45 && b >= -20 && b <= 6;
  const pts = nums.map(([x, y]) => (latFirst ? { lat: x, lon: y } : { lat: y, lon: x }));
  return { lat: sum(pts, p => p.lat) / pts.length, lon: sum(pts, p => p.lon) / pts.length };
}
function resumenSigpac(arr) {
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
async function sigpac(p) {
  const arr = await http(`${URLS.sigpac}/${p.pr}/${p.mu}/${p.ag ?? 0}/${p.zo ?? 0}/${p.po}/${p.pa}.json`);
  return resumenSigpac(arr);
}

/* ---------- SoilGrids ---------- */
const SG_PROPS = ['clay', 'sand', 'silt', 'phh2o', 'soc', 'cfvo', 'bdod'];
const SG_DEF = { clay: 10, sand: 10, silt: 10, phh2o: 10, soc: 10, cfvo: 10, bdod: 100 };
const SG_W = { '0-5cm': 5, '5-15cm': 10, '15-30cm': 15 };
function textura(clay, sand, silt) { // clasificación USDA simplificada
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
function resumenSuelo(j) {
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
async function suelo(lat, lon) {
  const u = `${URLS.soil}?lon=${lon.toFixed(5)}&lat=${lat.toFixed(5)}&${SG_PROPS.map(p => 'property=' + p).join('&')}&depth=0-5cm&depth=5-15cm&depth=15-30cm&value=mean`;
  return resumenSuelo(await http(u, { timeout: 90000, retries: 1 }));
}

/* ---------- ERA5-Land (vía Open-Meteo): últimos 10 años completos ---------- */
const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function statsClima(daily, y0, y1) {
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
async function clima(lat, lon, y0, y1) {
  const u = `${URLS.era5}?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&start_date=${y0}-01-01&end_date=${y1}-12-31&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum&models=era5_land&timezone=Europe%2FMadrid`;
  const j = await http(u, { timeout: 90000, retries: 1 });
  return { ...statsClima(j.daily, y0, y1), altitud: j.elevation == null ? null : Math.round(j.elevation) };
}

/* ---------- Cuenca hidrográfica (MITECO) ---------- */
const DEMARC_POR_PROVINCIA = { 23: 'Guadalquivir' };
function nombreDeFeature(f) {
  const p = (f && f.properties) || {};
  const keys = Object.keys(p).filter(k => typeof p[k] === 'string' && p[k].trim().length > 2);
  const k = keys.find(k => /^(nom|nombre|name|demarc|nom_dh|nomdemarca|nom_demarcacion)/i.test(k)) || keys.find(k => /nom|name|demarc/i.test(k)) || keys[0];
  return k ? p[k].trim() : null;
}
async function cuenca(lat, lon, prov) {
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

return { sigpac, suelo, clima, cuenca };
})();

const CADA_DIAS = 10;
const filasExtra = async env => {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS extras (nombre TEXT PRIMARY KEY, def TEXT NOT NULL)').run();
  return (await env.DB.prepare('SELECT nombre, def FROM extras').all()).results.map(r => JSON.parse(r.def));
};
const delSecreto = env => { try { const l = JSON.parse(env.PARCELAS_JSON || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
// Las del secreto PARCELAS_JSON más las que se dan de alta desde la app.
async function listaParcelas(env) {
  const m = new Map([...delSecreto(env), ...(await filasExtra(env))].map(p => [String(p.nombre || '').trim(), p]));
  const l = [...m].map(([nombre, p]) => ({ nombre, pr: +p.pr, mu: +p.mu, ag: +(p.ag || 0), zo: +(p.zo || 0), po: +p.po, pa: +p.pa })).filter(p => p.nombre && p.pr && p.mu && p.po && p.pa);
  if (!l.length) throw new Error('No hay parcelas: falta el secreto PARCELAS_JSON o no es válido');
  return l;
}
const filasGeo = async env => {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS geo (nombre TEXT PRIMARY KEY, fecha TEXT, data TEXT NOT NULL)').run();
  return (await env.DB.prepare('SELECT nombre, fecha, data FROM geo').all()).results;
};
// Una parcela por llamada, la más atrasada: así no se agotan los límites de Cloudflare.
// SIGPAC se renueva cada 10 días; suelo, cuenca y clima solo si faltan (o hay un año nuevo).
async function actualizarParcela(env, solo) {
  const lista = await listaParcelas(env), filas = new Map((await filasGeo(env)).map(r => [r.nombre, r]));
  const limite = new Date(Date.now() - CADA_DIAS * 864e5).toISOString().slice(0, 10);
  const pend = lista.filter(p => !filas.has(p.nombre) || filas.get(p.nombre).fecha <= limite)
    .sort((a, b) => ((filas.get(a.nombre) || {}).fecha || '').localeCompare((filas.get(b.nombre) || {}).fecha || ''));
  const p = solo ? lista.find(x => x.nombre === solo) : pend[0];
  if (!p) return { parcela: null, faltan: 0 };
  const ant = filas.has(p.nombre) ? JSON.parse(filas.get(p.nombre).data) : {}, out = { ...ant }, errores = {};
  delete out.errores; delete out.obsoleto;
  const y1 = new Date().getUTCFullYear() - 1, y0 = y1 - 9;
  const prueba = async (k, f) => { try { return await f(); } catch (e) { errores[k] = String(e.message).slice(0, 160); return null; } };
  const sg = await prueba('sigpac', () => Geo.sigpac(p));
  if (sg) { out.sigpac = sg.resumen; if (sg.punto) out.punto_ = sg.punto; } else if (ant.sigpac) out.obsoleto = ['sigpac'];
  const pt = (sg && sg.punto) || ant.punto_;
  if (pt) {
    if (!out.suelo) { const s = await prueba('suelo', () => Geo.suelo(pt.lat, pt.lon)); if (s) out.suelo = s; }
    if (!out.clima || out.clima.anios[1] !== y1) {
      const c = await prueba('clima', () => Geo.clima(pt.lat, pt.lon, y0, y1));
      if (c) { out.altitud = c.altitud; delete c.altitud; out.clima = c; }
    }
    if (!out.cuenca || out.cuenca.aprox) { const q = await prueba('cuenca', () => Geo.cuenca(pt.lat, pt.lon, p.pr)); if (q) out.cuenca = q; }
  }
  if (Object.keys(errores).length) out.errores = errores;
  // Si no ha respondido nada no se marca como hecha: se reintenta la próxima vez.
  const fecha = sg ? new Date().toISOString().slice(0, 10) : limite;
  await env.DB.prepare('INSERT OR REPLACE INTO geo VALUES (?, ?, ?)').bind(p.nombre, fecha, JSON.stringify(out)).run();
  return { parcela: p.nombre, errores, faltan: pend.length - 1 };
}
async function geoGuardada(env) {
  try {
    const filas = await filasGeo(env); if (!filas.length) return null;
    const y1 = new Date().getUTCFullYear() - 1;
    return { generado: filas.map(r => r.fecha).sort().pop(), anios: [y1 - 9, y1], fuentes: { sigpac: 'SIGPAC · FEGA / MAPA', suelo: 'SoilGrids 2.0 · ISRIC (CC BY 4.0), 250 m', clima: 'ERA5-Land · Copernicus C3S, vía Open-Meteo (CC BY 4.0), celda ~9 km', cuenca: 'MITECO' },
      parcelas: Object.fromEntries(filas.map(r => { const d = JSON.parse(r.data); delete d.punto_; return [r.nombre, d]; })) }; // las coordenadas no salen del servidor
  } catch { return null; }
}

export default {
  async scheduled(event, env) {
    if (event.cron === '0 6 * * MON') return void await actualizarSS(env);
    try { await actualizarPrecios(env); } catch (e) { console.warn('precio:', e.message); }
    try { await actualizarParcela(env); } catch (e) { console.warn('parcelas:', e.message); }
  },
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname;
    if (p === '/precios.json') {
      const d = await leerGuardado(env);
      return d ? json(d) : env.ASSETS.fetch(req);
    }
    if (p === '/parcelas_geo.json') {
      const d = await geoGuardada(env);
      return d ? json(d) : env.ASSETS.fetch(req);
    }
    if (p === '/cuotas.json') {
      try {
        const { results } = await env.DB.prepare('SELECT anio, cuota FROM cuotas').all();
        return json(Object.fromEntries(results.map(r => [r.anio, r.cuota])));
      } catch { return json({}); }
    }
    if (!p.startsWith('/api/')) return env.ASSETS.fetch(req);
    if (!env.APP_EMAIL || !env.APP_PASSWORD || !env.SESSION_KEY) return json({ error: 'sin-configurar' }, 500);
    const origin = req.headers.get('origin');
    if (origin && origin !== url.origin) return json({ error: 'origen' }, 403);
    await preparar(env);
    if (p === '/api/login' && req.method === 'POST') {
      const ip = req.headers.get('cf-connecting-ip') || '-', desde = Date.now() - 15 * 60000;
      const n = await env.DB.prepare('SELECT COUNT(*) n FROM fallos WHERE ip=? AND t>?').bind(ip, desde).first('n');
      if (n >= 8) return json({ error: 'demasiados' }, 429);
      const b = await req.json().catch(() => ({}));
      const okE = same(await hmac(env.SESSION_KEY, String(b.email || '').toLowerCase()), await hmac(env.SESSION_KEY, env.APP_EMAIL.toLowerCase()));
      const okP = same(await hmac(env.SESSION_KEY, String(b.password || '')), await hmac(env.SESSION_KEY, env.APP_PASSWORD));
      if (!okE || !okP) {
        await env.DB.prepare('INSERT INTO fallos VALUES (?,?)').bind(ip, Date.now()).run();
        return json({ error: 'credenciales' }, 401);
      }
      await env.DB.prepare('DELETE FROM fallos WHERE ip=? OR t<?').bind(ip, desde).run();
      const exp = String(Date.now() + DIAS * 864e5);
      return json({ uid: 'yo', email: env.APP_EMAIL }, 200, cookie(`${exp}.${await firma(env, exp)}`, DIAS * 86400));
    }
    if (p === '/api/logout' && req.method === 'POST') return json({}, 200, cookie('', 0));
    if (!(await sesion(req, env))) return json({ error: 'sesion' }, 401);
    if (p === '/api/actualizar-precios') {
      try { return json({ ok: true, ...(await actualizarPrecios(env)) }); }
      catch (e) { return json({ ok: false, error: e.message }, 502); }
    }
    if (p === '/api/actualizar-ss') {
      try { return json({ ok: true, ...(await actualizarSS(env)) }); }
      catch (e) { return json({ ok: false, error: e.message }, 502); }
    }
    // Alta de un pedazo por polígono y parcela: consulta el SIGPAC y lo deja para actualizarse solo.
    if (p === '/api/parcela' && req.method === 'POST') {
      const b = await req.json().catch(() => ({}));
      const nombre = String(b.nombre || '').trim().slice(0, 60), po = Math.trunc(+b.po), pa = Math.trunc(+b.pa);
      if (!nombre || !(po > 0 && po < 100000) || !(pa > 0 && pa < 100000)) return json({ ok: false, error: 'Faltan el nombre, el polígono o la parcela' }, 400);
      const pr = Math.trunc(+b.pr), mu = Math.trunc(+b.mu), ag = Math.trunc(+b.ag) || 0, zo = Math.trunc(+b.zo) || 0;
      if (!(pr > 0 && pr < 100) || !(mu > 0 && mu < 1000)) return json({ ok: false, error: 'Faltan la provincia o el municipio' }, 400);
      const def = { nombre, pr, mu, ag, zo, po, pa };
      let sg;
      try { sg = (await Geo.sigpac(def)).resumen; } catch (e) { return json({ ok: false, error: 'SIGPAC no ha devuelto esa parcela: ' + String(e.message).slice(0, 120) }, 502); }
      await filasExtra(env);
      await env.DB.prepare('INSERT OR REPLACE INTO extras VALUES (?, ?)').bind(nombre, JSON.stringify(def)).run();
      await filasGeo(env); await env.DB.prepare('DELETE FROM geo WHERE nombre=?').bind(nombre).run(); // puede haber cambiado de sitio
      try { await actualizarParcela(env, nombre); } catch (e) { console.warn('parcelas:', e.message); }
      return json({ ok: true, sup: sg.sup, ref: `${def.pr}/${def.mu} · Pol. ${po} · Parc. ${pa}` });
    }
    if (p === '/api/actualizar-parcelas') {
      try { return json({ ok: true, ...(await actualizarParcela(env)) }); }
      catch (e) { return json({ ok: false, error: e.message }, 502); }
    }
    // Tickets de la almazara: foto o PDF, guardados en D1.
    if (p === '/api/tickets' && req.method === 'POST') {
      if (+req.headers.get('content-length') > 1_800_000) return json({ error: 'grande' }, 413);
      const buf = await req.arrayBuffer(), h = new Uint8Array(buf.slice(0, 4));
      if (buf.byteLength > 1_800_000) return json({ error: 'grande' }, 413);
      // Se mira el contenido real, no lo que diga la cabecera.
      const tipo = h[0] === 0xff && h[1] === 0xd8 ? 'image/jpeg' : h[0] === 0x89 && h[1] === 0x50 ? 'image/png' : h[0] === 0x25 && h[1] === 0x50 && h[2] === 0x44 && h[3] === 0x46 ? 'application/pdf' : '';
      if (!tipo) return json({ error: 'tipo' }, 415);
      const id = crypto.randomUUID();
      await env.DB.prepare('INSERT INTO tickets VALUES (?, ?, ?)').bind(id, tipo, buf).run();
      return json({ id });
    }
    const tk = p.match(/^\/api\/tickets\/([0-9a-f-]{36})$/);
    if (tk && req.method === 'GET') {
      const r = await env.DB.prepare('SELECT tipo, data FROM tickets WHERE id=?').bind(tk[1]).first();
      if (!r) return json({ error: 'no-existe' }, 404);
      return new Response(new Uint8Array(r.data), { headers: { 'content-type': r.tipo, 'content-disposition': `inline; filename="ticket.${r.tipo === 'application/pdf' ? 'pdf' : r.tipo === 'image/png' ? 'png' : 'jpg'}"`, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
    }
    if (tk && req.method === 'DELETE') {
      await env.DB.prepare('DELETE FROM tickets WHERE id=?').bind(tk[1]).run();
      return json({});
    }
    if (p === '/api/copias') {
      const { results } = await env.DB.prepare('SELECT DISTINCT dia FROM historial ORDER BY dia DESC').all();
      return json(results.map(r => `${url.origin}/api/copia?dia=${r.dia}`));
    }
    if (p === '/api/copia') {
      const dia = url.searchParams.get('dia') || '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return json({ error: 'dia' }, 400);
      const camps = await copiaDe(env, dia);
      return json({ cur: camps[0] && camps[0].id, camps }, 200, { 'content-disposition': `attachment; filename="copia_${dia}.json"` });
    }
    if (p === '/api/campanas' && req.method === 'GET') {
      const { results } = await env.DB.prepare('SELECT data FROM campanas').all();
      return json(results.map(r => JSON.parse(r.data)));
    }
    const m = p.match(/^\/api\/campanas\/([\w-]{1,64})$/);
    if (m && req.method === 'DELETE') {
      await guardarCopia(env, m[1]);
      await env.DB.prepare('DELETE FROM campanas WHERE id=?').bind(m[1]).run();
      return json({});
    }
    if (m && req.method === 'PUT') {
      const txt = await req.text();
      if (enc.encode(txt).length > 1_000_000) return json({ error: 'grande' }, 413);
      let c; try { c = JSON.parse(txt); } catch { return json({ error: 'json' }, 400); }
      if (!c || c.id !== m[1]) return json({ error: 'datos' }, 400);
      await guardarCopia(env, m[1]);
      await env.DB.prepare('INSERT INTO campanas VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').bind(m[1], txt).run();
      return json({});
    }
    return json({ error: 'no-existe' }, 404);
  }
};
