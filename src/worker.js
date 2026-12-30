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
  env.DB.prepare('CREATE TABLE IF NOT EXISTS historial (id TEXT, dia TEXT, data TEXT NOT NULL, PRIMARY KEY (id, dia))')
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

export default {
  async scheduled(event, env) {
    if (event.cron === '0 6 * * MON') await actualizarSS(env); else await actualizarPrecios(env);
  },
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname;
    if (p === '/precios.json') {
      const d = await leerGuardado(env);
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
