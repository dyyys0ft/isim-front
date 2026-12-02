const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

async function verificarTurnstile(request, env) {
  const secret = env.TURNSTILE_SECRET;
  // Sin secreto configurado el captcha queda desactivado (útil en pruebas).
  if (!secret) return json({ ok: true, omitido: true });
  let token = '';
  try {
    const cuerpo = await request.json();
    token = String(cuerpo?.token || '');
  } catch {
    return json({ ok: false, error: 'Solicitud inválida.' }, 400);
  }
  if (!token) return json({ ok: false, error: 'Falta el token del captcha.' }, 400);

  const datos = new URLSearchParams({ secret, response: token });
  const ip = request.headers.get('CF-Connecting-IP');
  if (ip) datos.set('remoteip', ip);

  let resultado;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: datos,
    });
    resultado = await res.json();
  } catch {
    return json({ ok: false, error: 'No se pudo validar el captcha. Intente de nuevo.' }, 502);
  }
  if (!resultado.success) {
    return json({ ok: false, error: 'Captcha inválido o vencido. Intente de nuevo.' }, 403);
  }
  return json({ ok: true });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/turnstile') {
      if (request.method !== 'POST') return json({ ok: false, error: 'Método no permitido.' }, 405);
      return verificarTurnstile(request, env);
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Método no permitido', { status: 405 });
    }

    const respuesta = await env.ASSETS.fetch(request);
    if (respuesta.status === 404) {
      const indice = new URL('/index.html', url);
      return env.ASSETS.fetch(new Request(indice, request));
    }
    return respuesta;
  },
};
