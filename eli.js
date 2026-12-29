// Eli, la tutora de estudio dentro de la app (primera versión: pregunta, qué estudio hoy, un tema, dudas del examen)
export function iniciarEli(sb, $, esc, ver) {
  let est = null, conv = 'procuraduria', modo = null, pregunta = null, volverA = 'inicio', ocupada = false, hilo = [];
  const rico = t => esc(t).replace(/\*\*?([^*\n]+)\*\*?/g, '<b>$1</b>').split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
  const quedan = () => est ? Math.max(0, est.limite - est.usadas) : 0;
  const s11 = () => conv === 'icfes-saber11';

  async function cargar() {
    const { data, error } = await sb.rpc('eli_estado');
    est = !error && data && data.disponible ? data : null;
    if (est) { conv = est.conv; if (!hilo.length) hilo = (est.hoy || []).flatMap(m => [{ de: 'yo', t: m.t }, { de: 'ella', t: m.r }]); }
    return !!est;
  }
  const textoQuedan = () => quedan() ? `Te ${quedan() === 1 ? 'queda 1 respuesta' : 'quedan ' + quedan() + ' respuestas'} hoy.` : 'Usaste tus respuestas de hoy.';

  async function pintarTarjeta() {
    const c = $('c-eli');
    if (!await cargar()) { c.classList.add('hidden'); return false; }
    c.innerHTML = `<div class="eli-cab"><img src="eli.webp" alt="" width="52" height="52"><div><h2 style="margin:0">Pregúntale a Eli<span class="dot">.</span></h2><p class="muted small" style="margin:2px 0 0">Tu tutora con IA. ${textoQuedan()}</p></div></div>
      <div class="eli-menu"><button class="eli-op" data-eli="hoy">¿Qué estudio hoy?</button><button class="eli-op" data-eli="tema">Explícame un tema</button><button class="eli-op" data-eli="examen">${s11() ? 'Dudas del examen' : 'Dudas del concurso'}</button></div>`;
    c.querySelectorAll('[data-eli]').forEach(b => b.addEventListener('click', () => abrir(b.dataset.eli)));
    c.classList.remove('hidden');
    return true;
  }

  function burbujas() {
    $('eli-hilo').innerHTML = hilo.map(m => `<div class="eli-b ${m.de}">${m.de === 'ella' ? rico(m.t) : '<p>' + esc(m.t) + '</p>'}</div>`).join('') + (ocupada ? '<div class="eli-b ella pensando" role="status"><p>Eli está escribiendo…</p></div>' : '');
    const u = $('eli-hilo').lastElementChild; if (u) u.scrollIntoView({ block: hilo.length && hilo[hilo.length - 1].de === 'ella' && !ocupada ? 'start' : 'end', behavior: 'smooth' });
  }
  function chips() {
    let L = [];
    if (modo === 'tema') L = (est.debiles || []).map(a => ['tema', 'Explícame lo básico de ' + a.toLowerCase(), a]);
    else if (modo === 'examen') L = (s11() ? ['¿Cuándo es mi examen?', '¿Cómo se calcula el puntaje global?', '¿Hasta cuándo me puedo inscribir?'] : ['¿Con cuánto paso la prueba?', '¿Cuándo es la prueba?', '¿Qué temas entran en mi convocatoria?']).map(t => ['examen', t, t]);
    else L = [['hoy', '¿Qué estudio hoy?', '¿Qué estudio hoy?'], ['m-tema', '', 'Explícame un tema'], ['m-examen', '', s11() ? 'Dudas del examen' : 'Dudas del concurso']];
    $('eli-chips').innerHTML = quedan() && !ocupada ? L.map((x, k) => `<button type="button" class="chip" data-k="${k}">${esc(x[2])}</button>`).join('') : '';
    $('eli-chips').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { const x = L[+b.dataset.k]; if (x[0].startsWith('m-')) { elegir(x[0].slice(2)); $('eli-texto').focus(); } else enviar(x[1], x[0]); }));
  }
  function pie() {
    const hay = quedan() > 0;
    $('eli-form').classList.toggle('hidden', !hay);
    $('eli-quedan').textContent = hay ? textoQuedan() + ' Eli es una IA y puede equivocarse.' : est.tipo === 'gratis' ? 'Usaste tus 5 respuestas de hoy. Mañana tienes 5 más; con el plan completo son 20 al día.' : 'Usaste tus respuestas de hoy. Mañana seguimos.';
    chips();
  }
  function elegir(m) {
    modo = m;
    $('eli-texto').placeholder = m === 'tema' ? 'Escribe el tema que no entiendes' : m === 'examen' ? 'Escribe tu duda del ' + (s11() ? 'examen' : 'concurso') : m === 'pregunta' ? '¿Qué parte no te quedó clara?' : 'Escríbele a Eli';
    chips();
  }

  async function abrir(m, opc = {}) {
    volverA = opc.volver || 'inicio'; pregunta = opc.pregunta || null;
    ver('eli'); elegir(m);
    if (!hilo.length) hilo = [{ de: 'ella', t: '¡Hola! Soy Eli 👋 Te ayudo a estudiar: te explico preguntas y temas, y te digo qué hacer hoy.' }];
    burbujas(); pie();
    if (m === 'hoy') enviar('¿Qué estudio hoy?', 'hoy');
    if (m === 'pregunta') enviar('No entendí esta pregunta: «' + String(opc.enunciado || '').replace(/\s+/g, ' ').slice(0, 110) + '…»', 'pregunta');
  }

  async function enviar(texto, m) {
    texto = String(texto || '').trim(); if (!texto || ocupada || !quedan()) return;
    ocupada = true; hilo.push({ de: 'yo', t: texto }); burbujas(); pie(); $('eli-enviar').disabled = true;
    let d = null;
    try { const r = await sb.functions.invoke('eli-tutor', { body: { modo: m, texto, pregunta: m === 'pregunta' ? pregunta : null } }); d = r.data; if (r.error) console.warn(r.error); } catch (e) { console.warn(e); }
    ocupada = false; $('eli-enviar').disabled = false;
    if (d && d.ok) { hilo.push({ de: 'ella', t: d.respuesta }); est.usadas = est.limite - d.quedan; modo = 'seguir'; $('eli-texto').placeholder = 'Escríbele a Eli'; }
    else if (d && d.motivo === 'limite') { hilo.pop(); est.usadas = est.limite; }
    else { hilo.pop(); hilo.push({ de: 'ella', t: 'Ahora no te pude responder. Intenta otra vez en un momento; esta pregunta no te descontó respuestas.' }); $('eli-texto').value = m === 'pregunta' || m === 'hoy' ? '' : texto; }
    burbujas(); pie();
  }

  $('eli-form').addEventListener('submit', e => { e.preventDefault(); const t = $('eli-texto').value; if (!t.trim()) return; $('eli-texto').value = ''; enviar(t, modo === 'tema' || modo === 'examen' ? modo : 'seguir'); });
  $('eli-volver').addEventListener('click', () => { if (volverA === 'inicio') pintarTarjeta(); ver(volverA); });
  return { pintarTarjeta, abrir, lista: () => !!est };
}

// Panel: qué le preguntan a Eli en la app, cuánto cuesta y qué conviene revisar
export async function panelEli(sb, $, esc) {
  const c = $('c-eli-adm'), { data, error } = await sb.rpc('admin_eli');
  if (error || !data) { console.warn(error); c.classList.add('hidden'); return; }
  const MODO = { pregunta: 'Pregunta', hoy: 'Qué estudio hoy', tema: 'Un tema', examen: 'Examen' }, L = data.ultimos || [], rev = L.filter(m => m.avisar).length;
  c.innerHTML = `<h2>Eli en la app<span class="dot">.</span></h2>
    <p class="muted small">${data.publico === 'si' ? 'Abierta a los estudiantes.' : 'En prueba: solo la ven tú y las cuentas de prueba.'} Últimos 7 días: ${data.semana} respuestas a ${data.personas} ${data.personas === 1 ? 'persona' : 'personas'}, US$${Number(data.costo_usd || 0).toFixed(2)}.${rev ? ` <b>${rev} por revisar.</b>` : ''}</p>
    ${L.map(m => `<details class="sem"><summary><span><b>${esc(m.nombre || 'Sin nombre')}</b>${m.avisar ? ' <span class="chip low">Revisar</span>' : ''}<small>${esc(MODO[m.modo] || m.modo)}${m.pregunta_id ? ' ' + esc(m.pregunta_id) : ''} · ${esc(m.texto.slice(0, 80))}</small></span></summary><p><b>Preguntó:</b> ${esc(m.texto)}</p><p style="white-space:pre-line"><b>Eli:</b> ${esc(m.respuesta)}</p></details>`).join('') || '<p class="muted" style="margin:0">Todavía nadie le ha preguntado.</p>'}`;
  c.classList.remove('hidden');
}
