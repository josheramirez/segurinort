/* Registro de visitas: guarda IP, fecha, país, página y navegador en D1.
   Borra lo que tenga más de 30 días. Si el registro falla, la página se muestra igual. */
const DIAS = 30;

async function registrar(db, request) {
  const url = new URL(request.url);
  await db.batch([
    db.prepare('INSERT INTO visitas (ip, pais, pagina, navegador) VALUES (?, ?, ?, ?)').bind(
      request.headers.get('CF-Connecting-IP') || '',
      (request.cf && request.cf.country) || '',
      url.pathname.slice(0, 200),
      (request.headers.get('User-Agent') || '').slice(0, 300)
    ),
    db.prepare("DELETE FROM visitas WHERE fecha < datetime('now', ?)").bind(`-${DIAS} days`)
  ]);
}

export function onRequest({ request, env, next, waitUntil }) {
  if (request.method === 'GET' && env.DB) {
    waitUntil(registrar(env.DB, request).catch(e => console.error('Registro de visitas:', e.message)));
  }
  return next();
}
