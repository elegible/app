// Simulacro cronometrado: preguntas en proporción a cada área, sin ver respuestas hasta terminar.
import { permutacion, explicarCon, LETRAS } from './practica.js?v=2';

const CONV = 'procuraduria';

export function iniciarSimulacro(sb, $, esc, ver, alVolver) {
  let estado = null, simId = null, preguntas = [], i = 0, limite = 0, reloj = null, terminando = false;
  const explicar = (txt, pm) => explicarCon(esc, txt, pm);
  const perm = p => permutacion(simId + p.pregunta_id);
  const mmss = s => `${Math.floor(s / 60)}:${String(Math.max(s % 60, 0)).padStart(2, '0')}`;
  const fecha = f => new Date(f).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
  const clase = v => v < 50 ? 'lo' : v < 70 ? 'mid' : '';
  const barra = (k, v, extra = '') => `<div class="row"><div class="lab"><span>${esc(k)}</span><span>${Math.round(v)}${extra}</span></div><div class="track"><i class="${clase(v)}" style="width:${Math.max(v, 3)}%"></i></div></div>`;

  // ---------- Tarjeta del inicio ----------
  async function pintarTarjeta() {
    const c = $('c-simulacro');
    c.classList.remove('hidden');
    c.innerHTML = '<p class="muted">Cargando…</p>';
    const { data, error } = await sb.rpc('simulacro_estado', { p_conv: CONV });
    if (error) { console.warn(error); c.innerHTML = '<p class="err">No pudimos cargar tus simulacros.</p>'; return; }
    estado = data;
    const r = estado.reglas, min = Math.round(r.total * r.segundos_por_pregunta / 60);
    let accion;
    if (estado.en_curso) accion = `<p>Tienes un simulacro en curso. Quedan <b>${mmss(estado.en_curso.restantes)}</b>.</p><button class="btn" id="sim-continuar">Continuar el simulacro</button>`;
    else if (!estado.pool_suficiente) accion = `<p class="muted">Los simulacros se habilitan cuando haya al menos ${r.total} preguntas revisadas por nuestra abogada. Te avisaremos.</p>`;
    else if (estado.proximo_disponible) accion = `<p class="muted">Tu próximo simulacro estará disponible el <b>${new Date(estado.proximo_disponible + 'T00:00').toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })}</b>. Mientras tanto, sigue con tu práctica diaria.</p>`;
    else accion = `<p class="muted small">${r.total} preguntas · ${min} minutos · sin ver respuestas hasta terminar.</p><button class="btn" id="sim-nuevo">Presentar un simulacro</button>`;
    const h = estado.historial || [];
    const hist = h.length ? `<h3 style="margin:18px 0 6px">Tus simulacros</h3>` + h.slice(0, 5).map((s, k) => {
      const prev = h[k + 1], dif = prev ? Math.round(s.puntaje - prev.puntaje) : null;
      return `<button class="fila-sim" data-id="${esc(s.id)}"><span>${esc(fecha(s.iniciado))}</span><span><b>${Math.round(s.puntaje)}</b>/100${dif !== null ? ` <span class="${dif >= 0 ? 'sube' : 'baja'}">${dif >= 0 ? '▲' : '▼'} ${Math.abs(dif)}</span>` : ''}</span></button>`;
    }).join('') : '';
    c.innerHTML = `<h2>Simulacro<span class="dot">.</span></h2>${accion}${hist}`;
    $('sim-continuar')?.addEventListener('click', () => abrir(estado.en_curso.id, estado.en_curso.restantes));
    $('sim-nuevo')?.addEventListener('click', confirmarInicio);
    c.querySelectorAll('.fila-sim').forEach(b => b.addEventListener('click', () => verResultado(b.dataset.id)));
  }

  // ---------- Inicio ----------
  function confirmarInicio() {
    const r = estado.reglas, min = Math.round(r.total * r.segundos_por_pregunta / 60);
    ver('simulacro');
    $('sim-barra').classList.add('hidden');
    $('sim-nav').classList.add('hidden');
    $('sim-card').innerHTML = `<h2>Antes de empezar<span class="dot">.</span></h2>
      <ul class="soon">
        <li><b>${r.total} preguntas</b> de las cuatro áreas, en proporción a su peso.</li>
        <li><b>${min} minutos</b>. El tiempo corre aunque cierres la app; al terminar el tiempo se califica solo.</li>
        <li>Puedes cambiar tus respuestas y moverte entre preguntas mientras haya tiempo.</li>
        <li>Verás tu puntaje y la explicación de cada pregunta al terminar.</li>
      </ul>
      <p class="err hidden" id="sim-err" role="alert"></p>
      <div class="acciones"><button class="btn" id="sim-empezar">Empezar ahora</button><button class="btn ghost" id="sim-cancelar">Volver</button></div>`;
    $('sim-cancelar').addEventListener('click', alVolver);
    $('sim-empezar').addEventListener('click', async e => {
      e.target.disabled = true;
      const { data, error } = await sb.rpc('simulacro_iniciar', { p_conv: CONV });
      if (error) { $('sim-err').textContent = error.message || 'No se pudo iniciar el simulacro.'; $('sim-err').classList.remove('hidden'); e.target.disabled = false; return; }
      abrir(data, r.total * r.segundos_por_pregunta);
    });
  }

  async function abrir(id, restantes) {
    simId = id; i = 0; terminando = false;
    ver('simulacro');
    $('sim-card').innerHTML = '<p class="muted">Cargando preguntas…</p>';
    const { data, error } = await sb.rpc('simulacro_preguntas', { p_id: id });
    if (error) { console.warn(error); $('sim-card').innerHTML = '<p class="err">No se pudo cargar el simulacro. Recarga la página.</p>'; return; }
    preguntas = data;
    limite = Date.now() + restantes * 1000;
    const pend = preguntas.findIndex(p => p.elegida === null);
    i = pend < 0 ? 0 : pend;
    $('sim-barra').classList.remove('hidden');
    $('sim-nav').classList.remove('hidden');
    clearInterval(reloj);
    reloj = setInterval(tic, 1000); tic();
    pintar();
  }

  function tic() {
    const s = Math.max(0, Math.round((limite - Date.now()) / 1000));
    $('sim-reloj').textContent = mmss(s);
    $('sim-reloj').classList.toggle('poco', s <= 300);
    if (s <= 0) terminar(true);
  }

  // ---------- Pregunta ----------
  function pintar() {
    const p = preguntas[i], pm = perm(p), total = preguntas.length;
    const resp = preguntas.filter(x => x.elegida !== null).length;
    $('sim-progreso').textContent = `Pregunta ${i + 1} de ${total} · ${resp} respondidas`;
    $('sim-card').innerHTML = `<span class="chip">${esc(p.area)}</span>
      <p class="pregunta">${esc(p.enunciado)}</p>
      <div class="opciones">${pm.map((orig, k) => `<button class="opcion${p.elegida === orig ? ' elegida' : ''}" data-orig="${orig}"><b>${LETRAS[k]}</b><span>${esc(p.opciones[orig])}</span></button>`).join('')}</div>
      <p class="err hidden" id="sim-guardado" role="alert"></p>`;
    $('sim-card').querySelectorAll('.opcion').forEach(b => b.addEventListener('click', () => elegir(+b.dataset.orig)));
    $('sim-anterior').disabled = i === 0;
    $('sim-siguiente').textContent = i === total - 1 ? 'Revisar y terminar' : 'Siguiente';
    $('sim-mapa').innerHTML = preguntas.map((x, k) => `<button class="num${x.elegida !== null ? ' hecha' : ''}${k === i ? ' actual' : ''}" data-k="${k}" aria-label="Pregunta ${k + 1}">${k + 1}</button>`).join('');
    $('sim-mapa').querySelectorAll('.num').forEach(b => b.addEventListener('click', () => { i = +b.dataset.k; pintar(); }));
    window.scrollTo(0, 0);
  }

  async function elegir(orig) {
    const p = preguntas[i], antes = p.elegida;
    p.elegida = orig;
    $('sim-card').querySelectorAll('.opcion').forEach(b => b.classList.toggle('elegida', +b.dataset.orig === orig));
    $('sim-mapa').querySelector(`[data-k="${i}"]`)?.classList.add('hecha');
    $('sim-progreso').textContent = `Pregunta ${i + 1} de ${preguntas.length} · ${preguntas.filter(x => x.elegida !== null).length} respondidas`;
    let { data, error } = await sb.rpc('simulacro_responder', { p_id: simId, p_pregunta: p.pregunta_id, p_elegida: orig });
    if (error) ({ data, error } = await sb.rpc('simulacro_responder', { p_id: simId, p_pregunta: p.pregunta_id, p_elegida: orig }));
    if (error || data === false) {
      p.elegida = antes;
      const e = $('sim-guardado');
      if (e) { e.textContent = data === false ? 'El tiempo del simulacro ya terminó.' : 'No se guardó tu respuesta. Revisa tu conexión y vuelve a tocarla.'; e.classList.remove('hidden'); }
      if (data === false) terminar(true);
    }
  }

  function confirmarFin() {
    const resp = preguntas.filter(x => x.elegida !== null).length, total = preguntas.length;
    $('sim-card').innerHTML = `<h2>¿Terminar el simulacro?<span class="dot">.</span></h2>
      <p>Respondiste <b>${resp} de ${total}</b> preguntas.${resp < total ? ' Las que no respondas cuentan como incorrectas.' : ''}</p>
      <div class="acciones"><button class="btn" id="sim-si">Sí, terminar y ver mi puntaje</button><button class="btn ghost" id="sim-seguir">Seguir respondiendo</button></div>`;
    $('sim-si').addEventListener('click', () => terminar(false));
    $('sim-seguir').addEventListener('click', () => { const pend = preguntas.findIndex(p => p.elegida === null); i = pend < 0 ? i : pend; pintar(); });
  }

  async function terminar(porTiempo) {
    if (terminando) return;
    terminando = true;
    clearInterval(reloj);
    $('sim-card').innerHTML = `<p class="muted">${porTiempo ? 'Se acabó el tiempo. ' : ''}Calificando tu simulacro…</p>`;
    const { error } = await sb.rpc('simulacro_terminar', { p_id: simId });
    if (error) { console.warn(error); $('sim-card').innerHTML = '<p class="err">No se pudo calificar. Recarga la página; tus respuestas están guardadas.</p>'; return; }
    verResultado(simId, porTiempo);
  }

  // ---------- Resultado y revisión ----------
  async function verResultado(id, porTiempo = false) {
    simId = id;
    ver('simulacro');
    $('sim-barra').classList.add('hidden');
    $('sim-nav').classList.add('hidden');
    $('sim-card').innerHTML = '<p class="muted">Cargando resultado…</p>';
    const [{ data: est }, { data: qs, error }] = await Promise.all([sb.rpc('simulacro_estado', { p_conv: CONV }), sb.rpc('simulacro_preguntas', { p_id: id })]);
    if (error) { $('sim-card').innerHTML = '<p class="err">No se pudo cargar el resultado.</p>'; return; }
    estado = est || estado;
    preguntas = qs;
    const h = (estado.historial || []), k = h.findIndex(s => s.id === id), s = h[k], prev = h[k + 1];
    if (!s) { $('sim-card').innerHTML = '<p class="err">Este simulacro aún no está calificado.</p>'; return; }
    const dif = prev ? Math.round(s.puntaje - prev.puntaje) : null;
    const areas = Object.entries(s.puntaje_por_area || {}).sort((a, b) => a[1] - b[1]);
    $('sim-card').innerHTML = `${porTiempo ? '<p class="muted small">Se acabó el tiempo y tu simulacro se calificó automáticamente.</p>' : ''}
      <p class="muted small">Simulacro del ${esc(fecha(s.iniciado))}</p>
      <div class="big">${Math.round(s.puntaje)}<span class="muted small" style="font-family:Archivo"> / 100</span></div>
      <p>${s.aciertos} de ${s.total} correctas${dif !== null ? ` · <span class="${dif >= 0 ? 'sube' : 'baja'}">${dif >= 0 ? '▲ subiste' : '▼ bajaste'} ${Math.abs(dif)} puntos</span> frente al anterior` : ''}.</p>
      <h3 style="margin:16px 0 6px">Por área</h3>${areas.map(([a, v]) => barra(a, v, '%')).join('')}
      <p class="muted small" style="margin-top:10px">Las preguntas que fallaste entran a tu repaso de la práctica diaria.</p>
      <div class="acciones"><button class="btn" id="sim-revisar">Revisar mis respuestas</button><button class="btn ghost" id="sim-inicio">Volver al inicio</button></div>
      <div id="sim-revision"></div>`;
    $('sim-inicio').addEventListener('click', alVolver);
    $('sim-revisar').addEventListener('click', () => {
      $('sim-revisar').remove();
      $('sim-revision').innerHTML = preguntas.map((p, n) => {
        const pm = perm(p);
        const tu = p.elegida === null ? 'Sin responder' : `${LETRAS[pm.indexOf(p.elegida)]}. ${esc(p.opciones[p.elegida])}`;
        return `<div class="e"><div class="a">${n + 1} · ${esc(p.area)}</div><div class="q">${esc(p.enunciado)}</div>
          ${p.acerto ? `<div class="bien">Tu respuesta: ${tu} ✓</div>` : `<div class="mal">Tu respuesta: ${tu}</div><div class="bien">Correcta: ${LETRAS[pm.indexOf(p.correcta)]}. ${esc(p.opciones[p.correcta])}</div>`}
          <div class="muted small">${explicar(p.explicacion, pm)}${p.fuente ? ` · ${esc(p.fuente)}` : ''}</div></div>`;
      }).join('');
    });
    window.scrollTo(0, 0);
  }

  $('sim-anterior').addEventListener('click', () => { if (i > 0) { i--; pintar(); } });
  $('sim-siguiente').addEventListener('click', () => { if (i < preguntas.length - 1) { i++; pintar(); } else confirmarFin(); });
  $('sim-terminar').addEventListener('click', confirmarFin);
  $('sim-salir').addEventListener('click', () => { clearInterval(reloj); alVolver(); });

  return { pintarTarjeta };
}
