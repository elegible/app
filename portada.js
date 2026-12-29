// Portada pública: medición anónima, botón tras la pregunta de ejemplo y precio según la fecha.
// Solo se guarda qué se tocó y desde qué enlace llegó; no se guardan nombres, correos ni teléfonos.
// La primera pregunta de cada línea es la misma con la que empieza su diagnóstico: la respuesta viaja en ?p1= y cuenta en el puntaje.
const LINEAS = {
  procuraduria: {
    titulo: '¿Pasarías hoy la prueba de la Procuraduría?', eti: 'Pregunta 1', url: '/elegible/', total: 12, dos: false,
    q: 'Un conocido te pide agilizar su trámite. ¿Qué es lo más adecuado?',
    o: ['Explicarle que sigue el turno normal y declararte impedido si hay interés', 'Explicarle con amabilidad que su trámite debe seguir el turno normal', 'Remitirlo a la ventanilla de radicación para que haga el trámite allí', 'Orientarlo sobre a quién acudir internamente para que avance más rápido'],
    k: 0, exp: 'Es la opción más completa: respeta el turno de todos y, si tienes un interés en el asunto, te aparta de él. Mide transparencia e imparcialidad.',
    gratis: 'Gratis. 12 preguntas, unos 10 minutos.'
  },
  saber11: {
    titulo: '¿Qué puntaje sacarías hoy en el Saber 11?', eti: 'Pregunta 1 · Matemáticas', url: '/icfes/', total: 5, dos: true,
    q: 'Un producto sube de precio un 20 % y, un mes después, baja un 20 %. ¿Cómo queda frente al precio inicial?',
    o: ['Igual', '2 % menor', '4 % mayor', '4 % menor'],
    k: 3, exp: 'Si costaba $100, sube a $120. El segundo 20 % se calcula sobre $120, es decir, $24. Queda en $96.',
    gratis: 'Gratis. 5 preguntas para empezar.'
  }
};
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');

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

  // ---------- Primera pregunta ----------
  const origen = ('portada' + (src ? '-' + src : '')).slice(0, 20);
  function pregunta(linea) {
    const L = LINEAS[linea];
    document.body.classList.toggle('linea-s11', linea === 'saber11');
    document.querySelectorAll('.lineas button').forEach(b => b.setAttribute('aria-pressed', b.dataset.linea === linea));
    $('g-titulo').textContent = L.titulo; $('g-gratis').textContent = L.gratis;
    $('g-sub').classList.remove('hidden'); $('g-nota').classList.remove('hidden');
    const orden = [0, 1, 2, 3];
    if (!L.dos) for (let j = 3; j > 0; j--) { const r = Math.floor(Math.random() * (j + 1)); [orden[j], orden[r]] = [orden[r], orden[j]]; }
    $('g-caja').innerHTML = `<p class="eti">${L.eti}</p><h2>${esc(L.q)}</h2><div class="g-ops${L.dos ? ' dos' : ''}">${orden.map(k => `<button type="button" data-k="${k}">${esc(L.o[k])}</button>`).join('')}</div>`;
    $('g-caja').querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => respuesta(L, +b.dataset.k)));
  }
  function respuesta(L, k) {
    medir('p_reto');
    const bien = k === L.k;
    $('g-sub').classList.add('hidden'); $('g-nota').classList.add('hidden');
    $('g-gratis').textContent = `Ya llevas 1 de ${L.total}.`;
    $('g-caja').innerHTML = `<h2 class="${bien ? 'acierto' : 'fallo'}">${bien ? '¡Correcto!' : 'Esta no era'}</h2>
      ${bien ? '' : `<p>Elegiste: ${esc(L.o[k])}.</p>`}
      <div class="g-sol"><b>${esc(L.o[L.k])}</b>${esc(L.exp)}</div>
      <a class="btn" id="g-sigue" href="${L.url}?src=${encodeURIComponent(origen)}&p1=${k}">Siguiente pregunta</a>`;
    $('g-sigue').addEventListener('click', () => medir('p_diag'));
    $('g-caja').tabIndex = -1; $('g-caja').focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  document.querySelectorAll('.lineas button').forEach(b => b.addEventListener('click', () => pregunta(b.dataset.linea)));
  // Los enlaces de Saber 11 abren su portada: app/?p=saber11
  pregunta(/^s(aber)?-?11$|^icfes$/i.test(qs.get('p') || '') || /s11|saber|icfes/i.test(src) ? 'saber11' : 'procuraduria');

  if (new Date() >= new Date('2027-01-01T00:00:00-05:00')) {
    $('of-precio').innerHTML = 'COP 149.000'; $('of-nota').textContent = 'Un solo pago por tu preparación hasta la prueba.';
  }
  const v = $('v-login');
  if ('IntersectionObserver' in window) { const o = new IntersectionObserver(([x]) => { if (x.isIntersecting) { medir('p_visita'); o.disconnect(); } }); o.observe(v); }
  else medir('p_visita');
}
