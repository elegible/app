// Práctica diaria: 15 preguntas al día según las áreas débiles, con repaso espaciado.
// Las preguntas y respuestas correctas viven en Supabase; la app solo recibe la correcta después de responder.

export const LETRAS = 'ABCD';

// Orden de opciones estable a partir de una semilla (así no cambia al recargar)
export function permutacion(semilla) {
  let h = 2166136261;
  for (const c of semilla) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const p = [0, 1, 2, 3];
  for (let k = 3; k > 0; k--) { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; const j = h % (k + 1); [p[k], p[j]] = [p[j], p[k]]; }
  return p;
}

// Las explicaciones antiguas citan "la opción 2"; se traduce a la letra que ve el usuario
export function explicarCon(esc, txt, pm) {
  if (!txt) return '';
  if (!/opci/i.test(txt)) return esc(txt);
  const letra = n => { const k = pm.indexOf(+n - 1); return k >= 0 ? LETRAS[k] : n; };
  return esc(txt)
    .replace(/(opci(?:ón|ones)\s+)((?:[1-4](?:\s*(?:,|y)\s*)?)+)/gi, (m, a, nums) => a + nums.replace(/[1-4]/g, letra))
    .replace(/(;\s*la|,\s*la|\.\s*La)\s+([1-4])\b/g, (m, a, n) => a + ' ' + letra(n));
}

export function iniciarPractica(sb, $, esc, ver, alVolver, CONV = 'procuraduria', laEli = () => null) {
  let preguntas = [], i = 0, t0 = 0, perm = [];

  const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });

  const explicar = (txt, pm) => explicarCon(esc, txt, pm);

  async function cargar() {
    const { data, error } = await sb.rpc('practica_hoy', { p_conv: CONV });
    if (error) throw error;
    preguntas = data || [];
    return preguntas;
  }

  // ---------- Tarjeta del inicio ----------
  async function pintarTarjeta(esAdmin) {
    const c = $('c-practica');
    c.classList.remove('hidden');
    c.innerHTML = '<p class="muted">Cargando tu práctica…</p>';
    try {
      const [lista, { data: dom }, { data: racha }, { data: vacias }] = await Promise.all([cargar(), sb.rpc('mi_dominio', { p_conv: CONV }), sb.rpc('mi_racha'), sb.rpc('mi_dominio_sin_datos', { p_conv: CONV })]);
      const sinDatos = new Set(Array.isArray(vacias) ? vacias : []);
      if (!lista.length) {
        c.innerHTML = `<h2>Práctica diaria<span class="dot">.</span></h2>
          <p class="muted">Aún no hay preguntas disponibles para tu convocatoria. Te avisaremos cuando tu práctica esté lista.</p>`;
        return;
      }
      const hechas = lista.filter(p => p.respondida).length, total = lista.length;
      const boton = hechas === 0 ? 'Empezar la práctica de hoy' : hechas < total ? 'Continuar' : 'Ver mis respuestas de hoy';
      const areas = (dom || []).slice().sort((a, b) => sinDatos.has(a.area) - sinDatos.has(b.area)).map(a => sinDatos.has(a.area)
        ? `<div class="row"><div class="lab"><span>${esc(a.area)}</span><span class="muted small">Sin datos todavía</span></div><div class="track"></div></div>`
        : `<div class="row"><div class="lab"><span>${esc(a.area)}</span><span>${Math.round(a.puntaje)}</span></div>
        <div class="track"><i class="${a.puntaje < 50 ? 'lo' : a.puntaje < 70 ? 'mid' : ''}" style="width:${Math.max(a.puntaje, 3)}%"></i></div>
        <div class="muted small">${a.respondidas ? `${a.aciertos} de ${a.respondidas} correctas` : 'Aún sin práctica'}</div></div>`).join('');
      c.innerHTML = `<div class="cab"><h2 style="margin:0">Práctica de hoy<span class="dot">.</span></h2>${racha ? `<span class="pill">Racha: ${racha} ${racha === 1 ? 'día' : 'días'}</span>` : ''}</div>
        <p class="muted small">${hechas} de ${total} preguntas respondidas</p>
        <div class="track" style="margin-bottom:14px"><i style="width:${Math.max(hechas / total * 100, 0)}%"></i></div>
        <button class="btn" id="ir-practica">${boton}</button>
        ${esAdmin ? '<p class="muted small" style="margin-top:8px">Modo administrador: incluye preguntas en revisión y borradores.</p>' : ''}
        <h3 style="margin:18px 0 4px">Tu dominio por área</h3>
        <p class="muted small">${(dom || []).length && sinDatos.size === dom.length ? 'Se llena con tu diagnóstico y con cada respuesta.' : 'Empieza con tu diagnóstico y se ajusta con cada respuesta.'}</p>${areas}`;
      $('ir-practica').addEventListener('click', abrir);
    } catch (e) {
      console.warn(e);
      c.innerHTML = '<p class="err">No pudimos cargar tu práctica. Recarga la página.</p>';
    }
  }

  // ---------- Vista de práctica ----------
  function abrir() {
    if (!preguntas.length) return;
    const pendiente = preguntas.findIndex(p => !p.respondida);
    i = pendiente < 0 ? 0 : pendiente;
    ver('practica');
    pintar();
  }

  function pintar() {
    const p = preguntas[i], total = preguntas.length;
    perm = permutacion(p.pregunta_id + hoy());
    $('pr-progreso').textContent = `Pregunta ${i + 1} de ${total}`;
    $('pr-barra').style.width = Math.max((preguntas.filter(x => x.respondida).length) / total * 100, 2) + '%';
    const etiqueta = p.origen === 'repaso' ? 'Repaso' : esc(p.area);
    $('pr-card').innerHTML = `<span class="chip${p.origen === 'repaso' ? ' low' : ''}">${etiqueta}</span>
      <p class="pregunta">${esc(p.enunciado)}</p>
      <div class="opciones">${perm.map((orig, k) => `<button class="opcion" data-orig="${orig}"><b>${LETRAS[k]}</b><span>${esc(p.opciones[orig])}</span></button>`).join('')}</div>
      <div id="pr-feedback"></div>`;
    $('pr-card').querySelectorAll('.opcion').forEach(b => b.addEventListener('click', () => responder(+b.dataset.orig)));
    $('pr-siguiente').classList.add('hidden');
    $('pr-anterior').classList.toggle('hidden', i === 0);
    if (p.respondida) mostrarResultado(p);
    else t0 = Date.now();
    window.scrollTo(0, 0);
  }

  async function responder(orig) {
    const p = preguntas[i];
    if (p.respondida) return;
    $('pr-card').querySelectorAll('.opcion').forEach(b => b.disabled = true);
    const { data, error } = await sb.rpc('responder_practica', { p_pregunta: p.pregunta_id, p_elegida: orig, p_segundos: Math.round((Date.now() - t0) / 1000) });
    if (error || !data || !data.length) {
      console.warn(error);
      $('pr-feedback').innerHTML = '<p class="err">No se pudo guardar tu respuesta. Revisa tu conexión e inténtalo de nuevo.</p>';
      $('pr-card').querySelectorAll('.opcion').forEach(b => b.disabled = false);
      return;
    }
    const r = data[0];
    Object.assign(p, { respondida: true, elegida: orig, acerto: r.acerto, correcta: r.correcta, explicacion: r.explicacion, fuente: r.fuente });
    mostrarResultado(p);
    $('pr-barra').style.width = Math.max(preguntas.filter(x => x.respondida).length / preguntas.length * 100, 2) + '%';
  }

  function mostrarResultado(p) {
    $('pr-card').querySelectorAll('.opcion').forEach(b => {
      const o = +b.dataset.orig;
      b.disabled = true;
      if (o === p.correcta) b.classList.add('bien');
      else if (o === p.elegida) b.classList.add('mal');
    });
    const conEli = !!(laEli() && laEli().lista());
    const letraCorrecta = LETRAS[perm.indexOf(p.correcta)];
    $('pr-feedback').innerHTML = `<div class="feedback ${p.acerto ? 'ok' : 'no'}">
      <b>${p.acerto ? '¡Correcto!' : `La respuesta correcta es la ${letraCorrecta}.`}</b>
      <p>${explicar(p.explicacion, perm)}</p>
      ${p.fuente ? `<p class="muted small">Fuente: ${esc(p.fuente)}</p>` : ''}
      <p class="small">${conEli ? '<button class="link" type="button" id="pr-eli">No entendí. Pregúntale a Eli</button>' : ''}<a${conEli ? ' class="hidden"' : ''} href="https://wa.me/573001387025?text=${encodeURIComponent(`Hola, tengo una duda con la pregunta ${p.pregunta_id} de la práctica: `)}" target="_blank" rel="noopener">¿Dudas con esta pregunta? Pregúntale a Eli</a></p></div>`;
    if (conEli) $('pr-eli').addEventListener('click', () => laEli().abrir('pregunta', { pregunta: p.pregunta_id, enunciado: p.enunciado, volver: 'practica' }));
    const ultima = i === preguntas.length - 1;
    $('pr-siguiente').textContent = ultima ? 'Ver mi resumen' : 'Siguiente';
    $('pr-siguiente').classList.remove('hidden');
  }

  function resumen() {
    const total = preguntas.length, ok = preguntas.filter(p => p.acerto).length, hechas = preguntas.filter(p => p.respondida).length;
    const porArea = {};
    preguntas.filter(p => p.respondida).forEach(p => { const a = porArea[p.area] = porArea[p.area] || { n: 0, ok: 0 }; a.n++; if (p.acerto) a.ok++; });
    $('pr-progreso').textContent = 'Resumen de hoy';
    $('pr-barra').style.width = '100%';
    $('pr-card').innerHTML = `<div class="big">${ok}<span class="muted small" style="font-family:Archivo"> de ${hechas} correctas</span></div>
      ${hechas < total ? `<p class="muted">Te faltan ${total - hechas} preguntas por responder hoy.</p>` : '<p>¡Terminaste la práctica de hoy! Mañana tendrás preguntas nuevas y el repaso de las que fallaste.</p>'}
      ${Object.entries(porArea).map(([a, v]) => `<div class="row"><div class="lab"><span>${esc(a)}</span><span>${v.ok}/${v.n}</span></div><div class="track"><i class="${v.ok / v.n < .5 ? 'lo' : v.ok / v.n < .7 ? 'mid' : ''}" style="width:${Math.max(v.ok / v.n * 100, 3)}%"></i></div></div>`).join('')}`;
    $('pr-siguiente').classList.add('hidden');
    $('pr-anterior').classList.add('hidden');
  }

  $('pr-siguiente').addEventListener('click', () => {
    if (i < preguntas.length - 1) { i++; pintar(); }
    else resumen();
  });
  $('pr-anterior').addEventListener('click', () => { if (i > 0) { i--; pintar(); } });
  $('pr-salir').addEventListener('click', alVolver);

  return { pintarTarjeta };
}
