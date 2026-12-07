/**
 * Contador público do baixarnfsegratis.com: só dois números somados (consultas e notas entregues).
 * Nada de CNPJ, NSU, IP ou qualquer dado de quem consultou.
 *
 *   GET  /api/metricas  -> {"consultas": n, "notas": n}   (público, cache de 60 s na borda)
 *   POST /api/metricas  -> soma {"consultas": a, "notas": b}  (só o servidor, com o token compartilhado)
 */
const CACHE_SEGUNDOS = 60;
const MAX_POR_ENVIO = 100_000;

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname !== '/api/metricas') return new Response('não encontrado', { status: 404 });

    if (req.method === 'POST') {
      if (!env.METRICAS_TOKEN || req.headers.get('authorization') !== `Bearer ${env.METRICAS_TOKEN}`) {
        return new Response('proibido', { status: 403 });
      }
      let corpo;
      try {
        corpo = await req.json();
      } catch {
        return new Response('json inválido', { status: 400 });
      }
      const n = (v) => (Number.isInteger(v) && v >= 0 && v <= MAX_POR_ENVIO ? v : 0);
      const consultas = n(corpo.consultas);
      const notas = n(corpo.notas);
      await env.DB.batch([
        env.DB.prepare('UPDATE contador SET valor = valor + ? WHERE nome = ?').bind(consultas, 'consultas'),
        env.DB.prepare('UPDATE contador SET valor = valor + ? WHERE nome = ?').bind(notas, 'notas'),
      ]);
      return new Response(null, { status: 204 });
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('método não permitido', { status: 405 });

    const cache = caches.default;
    const chave = new Request(url.origin + url.pathname, { method: 'GET' });
    const guardada = await cache.match(chave);
    if (guardada) return guardada;

    const { results } = await env.DB.prepare('SELECT nome, valor FROM contador').all();
    const dados = Object.fromEntries(results.map((r) => [r.nome, r.valor]));
    const resp = new Response(JSON.stringify({ consultas: dados.consultas ?? 0, notas: dados.notas ?? 0 }), {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': `public, max-age=${CACHE_SEGUNDOS}`,
      },
    });
    ctx.waitUntil(cache.put(chave, resp.clone()));
    return resp;
  },
};
