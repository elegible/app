// Entrada desde el botón de WhatsApp: app/#entrar=XXXX
// El enlace sirve una vez y vence en 24 horas. La primera vez pide cargo y convocatoria; después entra directo.
const BOT = '573001387025';
export const WA_ENTRAR = `https://wa.me/${BOT}?text=ENTRAR`;
export const esWa = correo => /@wa\.elegible\.invalid$/i.test(correo || '');
export const correoVisible = correo => esWa(correo) ? 'Entra por WhatsApp' : (correo || '');

// Se lee antes de crear la sesión y se quita de la dirección para que no quede en el historial
export function tomarEnlace() {
  const m = location.hash.match(/^#entrar=([\w-]{32})$/);
  if (!m) return null;
  history.replaceState(null, '', location.pathname + location.search);
  return m[1];
}

// Si la app ya estaba abierta en esa pestaña, tocar el enlace solo cambia el #: se recarga para atenderlo
addEventListener('hashchange', () => { if (/^#entrar=/.test(location.hash)) location.reload(); });

export async function activar({ sb, $, esc, token, sesion, url, llave, alEntrar }) {
  const c = $('v-activar');
  const titulo = t => `<h1 tabindex="-1" style="outline:0">${t}<span class="dot">.</span></h1>`;
  const pedirOtro = t => { c.innerHTML = titulo(t) + `<p>Escríbele ENTRAR a Eli y te envía un enlace nuevo. El mensaje ya va escrito.</p><p><a class="btn" href="${WA_ENTRAR}">Pedir mi enlace por WhatsApp</a></p>`; };
  const falla = reintentar => { c.innerHTML = titulo('No pudimos abrir tu enlace') + '<p>Revisa tu conexión e inténtalo de nuevo. Tu enlace sigue sirviendo.</p><p><button class="btn" id="ac-otra" type="button">Intentar de nuevo</button></p>'; $('ac-otra').addEventListener('click', reintentar); };

  async function entrar(numero) {
    let d = null;
    try {
      const r = await fetch(url + '/functions/v1/entrar-wa', { method: 'POST', headers: { apikey: llave, 'Content-Type': 'application/json' }, body: JSON.stringify({ token, numero }) });
      d = await r.json();
    } catch (e) { console.warn(e); }
    if (d && d.ok) {
      const { error } = await sb.auth.verifyOtp({ token_hash: d.hash, type: d.tipo });
      if (!error) { await alEntrar(); return 'ok'; }
      console.warn(error); pedirOtro('Tu enlace ya se usó'); return 'fin';   // la cuenta ya quedó lista; solo falta un enlace nuevo
    }
    const e = d && d.error;
    if (e === 'usado' || e === 'vencido' || e === 'no') { pedirOtro(e === 'vencido' ? 'Tu enlace venció' : 'Tu enlace ya se usó'); return 'fin'; }
    if (e === 'correo') { c.innerHTML = titulo('Ya tienes una cuenta') + '<p>Entra con el correo que registraste.</p><p><a class="btn" href="./?src=app">Entrar con mi correo</a></p>'; return 'fin'; }
    return 'falla';
  }

  async function abrir() {
    c.innerHTML = '<p class="muted">Abriendo tu enlace…</p>';
    const { data: v, error } = await sb.rpc('embudo_ver', { p_token: token });
    if (error || !v) return falla(abrir);
    if (v.estado !== 'ok') { if (sesion) return alEntrar();   // ya había entrado en este celular
      return pedirOtro(v.estado === 'vencido' ? 'Tu enlace venció' : 'Tu enlace ya se usó'); }
    if (sesion && !esWa(sesion.user.email)) {   // hay otra cuenta abierta en este celular
      c.innerHTML = titulo('Ya hay una cuenta abierta') + `<p>En este celular está abierta la cuenta <b>${esc(sesion.user.email)}</b>.</p>
        <p><button class="btn" id="ac-seguir" type="button">Seguir con esa cuenta</button></p><p><button class="btn ghost" id="ac-cambiar" type="button">Entrar con mi enlace de WhatsApp</button></p>`;
      $('ac-seguir').addEventListener('click', alEntrar); $('ac-cambiar').addEventListener('click', () => seguir(v)); return;
    }
    seguir(v);
  }
  async function seguir(v) {
    if (v.activa) { c.innerHTML = '<p class="muted">Entrando…</p>'; if (await entrar(null) === 'falla') falla(() => seguir(v)); return; }
    formulario(v);
  }

  async function formulario(v) {
    c.innerHTML = titulo('Activa tu Semana 1 gratis') + `<p>Armamos tu plan con tu inscripción y tu resultado${v.aciertos == null ? '' : ': acertaste ' + v.aciertos + ' de 6'}.</p>
      <div class="card"><div id="ac-insc"></div>
      <div id="ac-no" class="hidden" style="margin-top:14px"><p>Las inscripciones de este concurso cerraron el 18 de septiembre de 2026 y la Semana 1 es para inscritos. Si quieres, te avisamos por WhatsApp cuando abra un nuevo concurso.</p><button class="btn" type="button" id="ac-avisar">Avísenme del próximo concurso</button></div>
      <p class="err" id="ac-e" role="alert" style="margin:10px 0 0"></p>
      <div id="ac-si"><button class="btn" type="button" id="ac-ok" disabled style="margin-top:10px">Activar mi semana gratis</button>
      <p class="muted small" style="margin:12px 0 0">Al activar, autorizas a Elegible a guardar tu cargo y tu convocatoria para armar tu plan.</p></div></div>
      <div id="ac-fallas"></div>`;
    window.scrollTo(0, 0);
    let numero = null;
    const montar = () => window.Inscripcion.montar($('ac-insc'), {
      conv: v.numero || '',
      elegida: d => { numero = d ? +d.numero : null; $('ac-ok').disabled = !d; },
      noInscrito: no => { $('ac-no').classList.toggle('hidden', !no); $('ac-si').classList.toggle('hidden', no); }
    });
    if (window.Inscripcion) montar();
    else { const s = document.createElement('script'); s.src = '/elegible/inscripcion.js?v=2'; s.onload = montar; s.onerror = () => { $('ac-e').textContent = 'No pudimos cargar las convocatorias. Revisa tu conexión y vuelve a tocar el botón de WhatsApp.'; }; document.head.appendChild(s); }
    $('ac-avisar').addEventListener('click', async () => {
      $('ac-avisar').disabled = true;
      const { data } = await sb.rpc('embudo_no_inscrito', { p_token: token });
      $('ac-no').innerHTML = data ? '<p style="margin:0"><b>Listo.</b> Te avisamos por WhatsApp cuando abra un nuevo concurso.</p>' : '<p class="err">No se pudo guardar. Escríbele a Eli por WhatsApp.</p>';
    });
    $('ac-ok').addEventListener('click', async () => {
      if (!numero) return;
      $('ac-ok').disabled = true; $('ac-ok').textContent = 'Activando…'; $('ac-e').textContent = '';
      if (await entrar(numero) === 'falla') { $('ac-ok').disabled = false; $('ac-ok').textContent = 'Activar mi semana gratis'; $('ac-e').textContent = 'No se pudo activar. Revisa tu conexión e inténtalo de nuevo.'; }
    });
    // Lo que falló, con su explicación
    try {
      const { PREGUNTAS } = await import('/elegible/gratis/preguntas.js?v=1');
      const F = PREGUNTAS.map((q, i) => [q, (v.respuestas || [])[i]]).filter(x => x[1] > 0);
      if (F.length && $('ac-fallas')) $('ac-fallas').innerHTML = '<h2>Lo que fallaste<span class="dot">.</span></h2>' + F.map(([q, k]) =>
        `<details class="card" style="padding:14px 16px"><summary style="cursor:pointer;font-weight:600">${esc(q.t)}</summary><p style="margin:12px 0 8px"><b>Elegiste:</b> ${esc(q.o[k])}</p><p style="margin:0 0 8px"><b>Mejor respuesta:</b> ${esc(q.o[0])}</p><p class="muted" style="margin:0">${esc(q.e)}</p></details>`).join('');
    } catch (e) { console.warn(e); }
  }
  abrir();
}

// Correo de respaldo: se ofrece una vez, cuando ya compró el plan
export async function tarjetaCorreo(sb, $, esc, info) {
  const c = $('c-respaldo');
  if (!info || info.correo) return c.classList.add('hidden');
  c.innerHTML = `<h2>Deja un correo de respaldo<span class="dot">.</span></h2><p class="muted">Nos sirve para ubicarte si cambias de número. Seguirás entrando por WhatsApp.</p>
    <form id="f-respaldo" novalidate><label>Tu correo<input id="r-correo" type="email" autocomplete="email" placeholder="nombre@correo.com"></label><p class="err" id="e-respaldo" role="alert"></p><button class="btn" type="submit">Guardar mi correo</button></form>`;
  c.classList.remove('hidden');
  $('f-respaldo').addEventListener('submit', async e => {
    e.preventDefault(); $('e-respaldo').textContent = '';
    const { data, error } = await sb.rpc('mi_entrada_wa', { p_correo: $('r-correo').value });
    if (error || !data || data.error) { $('e-respaldo').textContent = error ? 'No se pudo guardar. Inténtalo de nuevo.' : 'Escribe un correo válido.'; return; }
    c.innerHTML = '<p style="margin:0"><b>Listo.</b> Guardamos tu correo de respaldo.</p>';
  });
}
