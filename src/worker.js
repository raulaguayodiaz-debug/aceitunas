// API de Gestión del Campo: acceso con sesión y campañas guardadas en D1.
const DIAS = 180, enc = new TextEncoder();
const json = (d, status = 200, h = {}) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });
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
export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname;
    if (!p.startsWith('/api/')) return env.ASSETS.fetch(req);
    if (!env.APP_EMAIL || !env.APP_PASSWORD || !env.SESSION_KEY) return json({ error: 'sin-configurar' }, 500);
    const origin = req.headers.get('origin');
    if (origin && origin !== url.origin) return json({ error: 'origen' }, 403);
    await env.DB.batch([
      env.DB.prepare('CREATE TABLE IF NOT EXISTS campanas (id TEXT PRIMARY KEY, data TEXT NOT NULL)'),
      env.DB.prepare('CREATE TABLE IF NOT EXISTS fallos (ip TEXT, t INTEGER)')
    ]);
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
    if (p === '/api/campanas' && req.method === 'GET') {
      const { results } = await env.DB.prepare('SELECT data FROM campanas').all();
      return json(results.map(r => JSON.parse(r.data)));
    }
    const m = p.match(/^\/api\/campanas\/([\w-]{1,64})$/);
    if (m && req.method === 'DELETE') {
      await env.DB.prepare('DELETE FROM campanas WHERE id=?').bind(m[1]).run();
      return json({});
    }
    if (m && req.method === 'PUT') {
      const txt = await req.text();
      if (enc.encode(txt).length > 1_000_000) return json({ error: 'grande' }, 413);
      let c; try { c = JSON.parse(txt); } catch { return json({ error: 'json' }, 400); }
      if (!c || c.id !== m[1]) return json({ error: 'datos' }, 400);
      await env.DB.prepare('INSERT INTO campanas VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').bind(m[1], txt).run();
      return json({});
    }
    return json({ error: 'no-existe' }, 404);
  }
};
