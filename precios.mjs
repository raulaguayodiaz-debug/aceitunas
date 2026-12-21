// Lee el precio del aceite en origen (Poolred · COAG Jaén, publicado por AgroCLM)
// y escribe public/precios.json, que es lo que lee la app.
// Lo ejecuta GitHub Actions cada día (ver precios.yml). A mano: node precios.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const BASE = 'https://www.agroclm.com';
const OUT = process.env.PRECIOS_OUT || 'public/precios.json';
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
export async function candidates() {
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

export function parse(html) {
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

export async function main() {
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
      if (edad > 10) throw new Error(`La última entrada es del ${fecha} (hace ${Math.round(edad)} días)`);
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

  let prev = null;
  try { if (existsSync(OUT)) prev = JSON.parse(readFileSync(OUT, 'utf8')); } catch { /* fichero ilegible: se rehace */ }
  if (prev && prev.fecha > res.fecha) { console.log('Ya hay datos más recientes (' + prev.fecha + '). No toco nada.'); return false; }
  const nuevo = JSON.stringify(res, null, 2) + '\n';
  if (prev && JSON.stringify(prev, null, 2) + '\n' === nuevo) { console.log('Sin cambios (' + res.fecha + ').'); return false; }
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, nuevo);
  console.log('Actualizado:', res.fecha, JSON.stringify(res.semana));
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e => { console.error('ERROR:', e.message); process.exit(1); });
}
