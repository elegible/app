// Portada pública: medición anónima, botón tras la pregunta de ejemplo y precio según la fecha.
// Solo se guarda qué se tocó y desde qué enlace llegó; no se guardan nombres, correos ni teléfonos.
export function iniciarPortada($, url, llave) {
  const qs = new URLSearchParams(location.search), src = (qs.get('src') || '').replace(/[^\w-]/g, '').slice(0, 20);
  const enVivo = location.hostname === 'elegible.github.io';
  let ses; try { ses = sessionStorage.getItem('elegible-portada'); } catch (e) {}
  if (!ses) { ses = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); try { sessionStorage.setItem('elegible-portada', ses); } catch (e) {} }
  const vistos = new Set();
  window.elegibleMedir = t => medir(t);   // pasos después de la portada: código, datos y diagnóstico elegido
  function medir(tipo) {
    if (vistos.has(tipo)) return; vistos.add(tipo);   // una vez por visita
    if (!enVivo) return;
    try { fetch(url + '/rest/v1/eventos', { method: 'POST', keepalive: true, headers: { apikey: llave, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ sesion: ses, tipo, src: src || null }) }).catch(() => {}); } catch (e) {}
  }

  // Se guarda de qué enlace llegó, para que el diagnóstico elegido dentro de la app lo registre
  if (src) { try { localStorage.setItem('elegible-src', src); } catch (e) {} }
  document.querySelectorAll('[data-diag]').forEach(a => { a.href = 'https://elegible.github.io/elegible/?src=portada' + (src ? '-' + src : ''); });
  document.querySelectorAll('[data-s11]').forEach(a => { a.href = 'https://elegible.github.io/icfes/?src=portada' + (src ? '-' + src : ''); });
  document.querySelectorAll('#v-login [data-m]').forEach(a => a.addEventListener('click', () => medir(a.dataset.m)));
  $('correo').addEventListener('focus', () => medir('p_entrar'));

  document.querySelectorAll('.reto [data-r]').forEach(b => b.addEventListener('click', () => { medir('p_reto'); $('reto-sigue').classList.remove('hidden'); }));

  if (new Date() >= new Date('2027-01-01T00:00:00-05:00')) {
    $('of-precio').innerHTML = 'COP 149.000'; $('of-nota').textContent = 'Un solo pago por tu preparación hasta la prueba.';
  }
  const v = $('v-login');
  if ('IntersectionObserver' in window) { const o = new IntersectionObserver(([x]) => { if (x.isIntersecting) { medir('p_visita'); o.disconnect(); } }); o.observe(v); }
  else medir('p_visita');
}
