import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { iniciarLeads } from './leads.js?v=21';
import { iniciarBot } from './bot.js?v=4';
import { iniciarVentas } from './ventas.js?v=1';
import { iniciarPractica } from './practica.js?v=7';
import { iniciarEli, panelEli } from './eli.js?v=1';
import { iniciarSimulacro } from './simulacro.js?v=3';
import { iniciarExperiencia } from './experiencia.js?v=1';
import { iniciarPlan } from './plan.js?v=3';
import { iniciarBienvenida } from './bienvenida.js?v=1';
import { iniciarPortada } from './portada.js?v=5';
import { tomarEnlace, activar, tarjetaCorreo, esWa, correoVisible } from './activar.js?v=1';

// Llaves públicas: pueden ir en el navegador. La llave secreta NUNCA va aquí.
const SB_URL = 'https://wveuoziiscxvokplnvjk.supabase.co';
const SB_KEY = 'sb_publishable_h0h6-uE_0Z7mJTQfRugBcQ_FrS2HkIf';
const DIAGNOSTICO_URL = 'https://elegible.github.io/elegible/';
const WA_ELEGIBLE = '573001348259';

let enlace = tomarEnlace(), activando = false;   // viene del botón de WhatsApp
const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const VISTAS = ['cargando', 'login', 'bienvenida', 'inicio', 'perfil', 'admin', 'leads', 'ventas', 'practica', 'simulacro', 'miplan', 'eli', 'activar'];
const PLANES = { fundador: 'Fundador', basico: 'Básico', premium: 'Premium' };

let usuario = null, perfil = null;
// Acceso directo a la administración: admin.html o la dirección terminada en #admin
try { if (location.hash === '#admin') { localStorage.setItem('elegible-ir-admin', '1'); history.replaceState(null, '', location.pathname); } } catch (e) {}

function ver(v) {
  VISTAS.forEach(x => $('v-' + x).classList.toggle('hidden', x !== v));
  $('nav').classList.toggle('hidden', !(v === 'inicio'));
  document.querySelector('.wrap').classList.toggle('ancho', v === 'leads');
  window.scrollTo(0, 0);
}
function error(id, msg) { const e = $(id); e.textContent = msg; e.classList.toggle('hidden', !msg); }
function ocupado(form, si) { form.querySelectorAll('button[type=submit]').forEach(b => b.disabled = si); }
const waValido = w => /^3\d{9}$/.test(w);

function traducir(err) {
  const m = (err && err.message || '').toLowerCase();
  if (m.includes('email rate limit')) return 'Ya se enviaron varios correos en la última hora. Revisa tu bandeja (y spam) o inténtalo más tarde.';
  if (m.includes('rate') || m.includes('security purposes')) return 'Ya pediste un código hace poco. Espera un minuto e inténtalo de nuevo.';
  if (m.includes('expired') || m.includes('invalid') || m.includes('token')) return 'El código no es válido o ya venció. Pide uno nuevo.';
  if (m.includes('fetch') || m.includes('network')) return 'No hay conexión. Revisa tu internet e inténtalo de nuevo.';
  return 'Algo salió mal. Inténtalo de nuevo en un momento.';
}

// ---------- Login ----------
let correoPendiente = '';
$('f-correo').addEventListener('submit', async e => {
  e.preventDefault();
  const correo = $('correo').value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return error('e-correo', 'Escribe un correo válido.');
  error('e-correo', ''); ocupado(e.target, true);
  const { error: err } = await sb.auth.signInWithOtp({ email: correo, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } });
  ocupado(e.target, false);
  if (err) return error('e-correo', traducir(err));
  correoPendiente = correo;
  try { window.elegibleMedir && window.elegibleMedir('p_codigo'); } catch (e) {}
  $('correo-enviado').textContent = correo;
  $('f-correo').classList.add('hidden'); $('f-codigo').classList.remove('hidden');
  $('codigo').focus();
});
$('f-codigo').addEventListener('submit', async e => {
  e.preventDefault();
  const token = $('codigo').value.replace(/\D/g, '');
  if (token.length < 6) return error('e-codigo', 'Escribe el código completo que te llegó al correo.');
  error('e-codigo', ''); ocupado(e.target, true);
  const { error: err } = await sb.auth.verifyOtp({ email: correoPendiente, token, type: 'email' });
  ocupado(e.target, false);
  if (err) return error('e-codigo', traducir(err));
  // onAuthStateChange se encarga de seguir
});
$('cambiar-correo').addEventListener('click', () => {
  $('f-codigo').classList.add('hidden'); $('f-correo').classList.remove('hidden'); $('codigo').value = '';
});
iniciarBienvenida($);
iniciarPortada($, SB_URL, SB_KEY);
// Ingreso: ocupa toda la pantalla. "nuevo" = viene de hacer el diagnóstico y aún no tiene cuenta.
function modoEntrar(si, nuevo) {
  $('v-login').classList.toggle('entrar', si);
  $('t-registro').innerHTML = (nuevo ? 'Empieza tu Semana 1 gratis' : 'Entra a tu cuenta') + '<span class="dot">.</span>';
  $('t-entrar').textContent = nuevo ? 'Escribe tu correo y te enviamos un código. Usa el mismo del diagnóstico para ver tu resultado.' : 'Escribe tu correo y te enviamos un código. Te llevamos justo a donde ibas.';
  window.scrollTo(0, 0);
}
['hdr-entrar', 'ya-cuenta'].forEach(id => $(id).addEventListener('click', () => { window.elegibleMedir('p_ya_cuenta'); modoEntrar(true, false); $('correo').focus({ preventScroll: true }); }));
$('sin-cuenta').addEventListener('click', () => modoEntrar(false, false));
// Quien vuelve del diagnóstico (o de un enlace del correo vencido) cae directo en el ingreso
if (/^(diag|app)/.test(new URLSearchParams(location.search).get('src') || '') || /error=/.test(location.hash)) modoEntrar(true, /^diag/.test(new URLSearchParams(location.search).get('src') || ''));
['correo', 'codigo'].forEach(id => $(id).addEventListener('input', () => error('e-' + id, '')));

// ---------- Datos del usuario ----------
async function cargarPerfil() {
  const { data, error: err } = await sb.from('perfiles').select('*').eq('id', usuario.id).maybeSingle();
  if (err) throw err;
  return data;
}

async function entrar() {
  document.body.classList.remove('linea-s11');   // los colores de la portada no pasan a la cuenta
  try {
    perfil = await cargarPerfil();
    if (!perfil || !perfil.nombre || !perfil.acepta_datos) {
      $('b-nombre').value = perfil?.nombre || '';
      $('b-wa').value = (perfil?.whatsapp || '').replace(/^57/, '');
      return ver('bienvenida');
    }
    $('go-admin').classList.toggle('hidden', perfil.rol !== 'admin');
    let irAdmin = false;
    try { irAdmin = localStorage.getItem('elegible-ir-admin') === '1'; localStorage.removeItem('elegible-ir-admin'); } catch (e) {}
    await pintarInicio();
    ver('inicio');
    if (irAdmin && perfil.rol === 'admin') abrirPanel();
  } catch (err) {
    console.warn(err);
    $('v-cargando').innerHTML = '<p class="err">No pudimos cargar tu cuenta. Recarga la página.</p>';
    ver('cargando');
  }
}

$('f-bienvenida').addEventListener('submit', async e => {
  e.preventDefault();
  const nombre = $('b-nombre').value.trim(), wa = $('b-wa').value.replace(/\D/g, '');
  if (!nombre) return error('e-bienvenida', 'Escribe tu nombre.');
  if (!waValido(wa)) return error('e-bienvenida', 'Escribe tu celular de 10 dígitos, sin +57.');
  if (!$('b-datos').checked) return error('e-bienvenida', 'Para continuar, autoriza el tratamiento de tus datos.');
  error('e-bienvenida', ''); ocupado(e.target, true);
  const { error: err } = await sb.from('perfiles').update({
    nombre, whatsapp: '57' + wa, minutos_diarios: +$('b-min').value,
    acepta_datos: true, acepta_whatsapp: $('b-wa-ok').checked
  }).eq('id', usuario.id);
  ocupado(e.target, false);
  if (err) { console.warn(err); return error('e-bienvenida', traducir(err)); }
  try { window.elegibleMedir && window.elegibleMedir('p_cuenta'); } catch (e) {}
  entrar();
});

// ---------- Inicio ----------
// El botón abre el bot, que responde con el plan, el precio y el enlace de pago.
const WA_PLAN = 'https://wa.me/573001387025?text=' + encodeURIComponent('Hola, quiero el plan Procuraduría');
const WA_S11 = 'https://wa.me/573001387025?text=' + encodeURIComponent('Hola, Elegible. Hice el diagnóstico Saber 11 y quiero mi plan personalizado.');
const SRC_ELIGE = () => { let x = ''; try { x = localStorage.getItem('elegible-src') || ''; } catch (e) {} return 'app' + (x ? '-' + x : '').slice(0, 16); };
// Los diagnósticos están en el mismo sitio: se les dejan los datos de la cuenta para que no los pidan otra vez
// y el resultado quede unido a este correo.
// Saber 11: plan de la Semana 1 gratis, en las dos áreas más bajas del diagnóstico (página semana1.html)
function semana1Saber(dx) {
  const CLAVE = { 'Matemáticas': 'ma', 'Lectura crítica': 'lc', 'Sociales y ciudadanas': 'sc', 'Ciencias naturales': 'cn', 'Inglés': 'in' };
  const orden = Object.keys(CLAVE), ej = (dx && dx.puntaje_por_eje) || {};
  const bajas = orden.filter(a => ej[a] != null).sort((a, b) => ej[a] - ej[b] || orden.indexOf(a) - orden.indexOf(b)).slice(0, 2);
  const c = $('c-miplan');
  if (bajas.length < 2) { c.classList.add('hidden'); return; }
  const n = perfil.nombre.trim().slice(0, 40).trim(), p = bajas.map(a => CLAVE[a]).join(',');
  let h = 2166136261; for (const ch of 'elegible-s11|' + n.toLowerCase() + '|' + p) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const cod = h.toString(36).slice(0, 6);
  let hechos = 0; try { const st = JSON.parse(localStorage.getItem('s11-sem1-' + cod)) || {}; hechos = Object.values(st).filter(x => x && x.fin).length; } catch (e) {}
  c.innerHTML = `<h2>Tu plan de la Semana 1<span class="dot">.</span></h2>
       <p>Esta semana refuerzas <b>${esc(bajas[0])}</b> ${bajas[1] === 'Inglés' ? 'e' : 'y'} <b>${esc(bajas[1])}</b>. Cada día tienes un repaso corto con preguntas, y el sábado un mini simulacro de 15.</p>
       <p class="muted small">${hechos ? hechos + ' de 6 días terminados' : 'Gratis: unos 45 minutos al día.'}</p>
       <a class="btn" href="https://elegible.github.io/icfes/semana1.html?n=${encodeURIComponent(n)}&p=${p}&c=${cod}&app=1">${hechos ? 'Seguir mi Semana 1' : 'Abrir mi Semana 1'}</a>`;
  c.classList.remove('hidden');
}
// Convocatoria del aspirante: mismo selector del diagnóstico (inscripcion.js)
function pedirInscripcion() {
  $('c-prueba').innerHTML = `<span class="pill">Semana 1 gratis</span>
       <h2 style="margin-top:10px">Elige tu convocatoria<span class="dot">.</span></h2>
       <p class="muted" style="margin:0 0 14px">La Semana 1 es gratis para quienes ya están inscritos en el concurso. Con tu convocatoria la activamos de una vez.</p>
       <div id="insc"></div>
       <p id="insc-no" class="hidden" style="margin:14px 0 0">Las inscripciones de este concurso cerraron el 18 de septiembre de 2026 y la Semana 1 es para inscritos.</p>
       <p class="err" id="e-insc" role="alert" style="margin:10px 0 0"></p>
       <p style="margin:14px 0 0"><button class="btn" type="button" id="insc-ok" disabled style="width:100%">Activar mi Semana 1</button></p>`;
  let numero = null;
  const montar = () => window.Inscripcion.montar($('insc'), {
    elegida: d => { numero = d ? +d.numero : null; $('insc-ok').disabled = !d; },
    noInscrito: no => { $('insc-no').classList.toggle('hidden', !no); $('insc-ok').classList.toggle('hidden', no); }
  });
  if (window.Inscripcion) montar();
  else { const sc = document.createElement('script'); sc.src = '/elegible/inscripcion.js?v=2'; sc.onload = montar; sc.onerror = () => error('e-insc', 'No pudimos cargar las convocatorias. Revisa tu conexión y vuelve a entrar.'); document.head.appendChild(sc); }
  $('insc-ok').addEventListener('click', async () => {
    if (!numero) return;
    $('insc-ok').disabled = true; error('e-insc', '');
    const { data, error: e } = await sb.rpc('guardar_inscripcion', { p_numero: numero });
    if (e || !data || !data.ok) { $('insc-ok').disabled = false; error('e-insc', 'No se pudo guardar tu convocatoria. Intenta de nuevo.'); return; }
    await pintarInicio();
  });
}
function precargarDiagnostico() {
  const wa = (perfil.whatsapp || '').replace(/^57/, '');
  try {
    const d = JSON.parse(localStorage.getItem('elegible-diag') || 'null') || {};
    localStorage.setItem('elegible-diag', JSON.stringify({ ...d, nombre: perfil.nombre, wa, correo: esWa(usuario.email) ? '' : usuario.email, okdatos: !!perfil.acepta_datos, okwa: !!perfil.acepta_whatsapp }));
    localStorage.setItem('dx-s11-contacto', JSON.stringify({ wa, correo: esWa(usuario.email) ? '' : usuario.email, okwa: !!perfil.acepta_whatsapp, ok: !!perfil.acepta_datos, nombre: perfil.nombre }));
  } catch (e) {}
}
const FUNDADOR = () => new Date() < new Date('2027-01-01T00:00:00-05:00');
let practicaConv = null, practica = null, simulacro = null, experiencia = null, plan = null, eli = null;
async function pintarInicio() {
  $('saludo').innerHTML = 'Hola, ' + esc(perfil.nombre.split(' ')[0]) + '<span class="dot">.</span>';

  // Diagnóstico hecho en este celular antes de crear la cuenta (por ejemplo, desde un grupo de Facebook)
  try {
    const p = JSON.parse(localStorage.getItem('elegible-diag-pendiente') || 'null');
    if (p && p.id) { const { error: e } = await sb.rpc('reclamar_diagnostico', { p_id: p.id }); if (!e) localStorage.removeItem('elegible-diag-pendiente'); }
  } catch (e) {}
  const [{ data: subs }, { data: diag }] = await Promise.all([
    sb.from('suscripciones').select('plan,estado,vence,convocatoria_id').eq('user_id', usuario.id).eq('estado', 'activa'),
    sb.rpc('vincular_diagnostico')
  ]);

  const s = (subs || [])[0];
  const porWa = esWa(usuario.email) ? (await sb.rpc('mi_entrada_wa')).data : null;   // entró con su WhatsApp
  tarjetaCorreo(sb, $, esc, s ? porWa : null);
  const wa = `https://wa.me/${WA_ELEGIBLE}?text=` + encodeURIComponent(`Hola Elegible, soy ${perfil.nombre}${esWa(usuario.email) ? '' : ' (' + usuario.email + ')'}. Ya pagué y quiero activar mi cuenta.`);
  const elige = `<h2>Elige tu diagnóstico<span class="dot">.</span></h2>
       <p class="muted small">Es gratis. Al terminar, tu resultado aparece aquí.</p>
       <a class="ruta" href="${DIAGNOSTICO_URL}?src=${SRC_ELIGE()}" data-dx="pgn"><span class="ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/></svg></span><span class="txt"><b>Procuraduría</b><span>Concurso de méritos. Empiezas con 12 preguntas.</span><span class="meta"><em>Gratis</em><em class="oro">10 min</em></span></span><i aria-hidden="true">›</i></a>
       <a class="ruta" href="https://elegible.github.io/icfes/?src=${SRC_ELIGE()}" data-dx="s11"><span class="ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c2 2 10 2 12 0v-5M22 9v6"/></svg></span><span class="txt"><b>Saber 11 (Icfes)</b><span>Para estudiantes. Tu puntaje por área.</span><span class="meta"><em>Gratis</em><em class="oro">50 preguntas</em></span></span><i aria-hidden="true">›</i></a>
       <div class="ruta pronto" aria-disabled="true"><span class="ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span><span class="txt"><b>Más concursos</b><span>Próximamente.</span></span></div>`;
  const dx = (diag || [])[0];
  const s11 = dx && dx.convocatoria_id === 'icfes-saber11';
  // Sin plan: puntaje inicial guardado (12 preguntas) o Semana 1 gratis tras el diagnóstico completo de Procuraduría
  const [{ data: par }, { data: prueba }] = await Promise.all([
    !s && !dx ? sb.rpc('mi_diagnostico_parcial') : Promise.resolve({ data: null }),
    !s && dx && perfil.rol !== 'admin' ? sb.rpc('prueba_semana1', { p_conv: dx.convocatoria_id }) : Promise.resolve({ data: null })
  ]);
  const pz = (par || [])[0];
  const pr = prueba && prueba.elegible ? prueba : null;
  const enPrueba = !!(pr && !pr.terminada);
  const faltaInsc = !!(prueba && prueba.falta_inscripcion);  // Procuraduría: la Semana 1 gratis es para inscritos
  const sigue = pz ? `<h2>Tu puntaje inicial<span class="dot">.</span></h2>
       <p class="muted small">Procuraduría · versión rápida de 12 preguntas</p>
       <div class="big">${Math.round(pz.puntaje)}<span class="muted small" style="font-family:Archivo"> / 100</span></div>
       <p style="margin-top:12px">Te faltan 36 preguntas para ver tu desglose completo por área y saber exactamente qué reforzar.</p>
       <p><a class="btn" href="${DIAGNOSTICO_URL}?${pz.codigo ? 'c=' + encodeURIComponent(pz.codigo) + '&' : ''}src=${SRC_ELIGE()}" data-dx="pgn">Seguir con mi diagnóstico</a></p>
       <p class="muted small" style="text-align:center;margin:0">Al terminarlo tienes tu Semana 1 de práctica gratis.</p>` : '';
  const finPrueba = pr && pr.terminada ? `<span class="pill">Semana 1 terminada</span>
       <p style="margin:10px 0 18px">Terminaste tu Semana 1 gratis. ${s11 ? 'Para seguir practicando con tu plan semana a semana hasta el examen, activa tu plan Saber 11.' : 'Para seguir con la práctica diaria, los simulacros y tu plan semana a semana, activa tu plan.'}</p>` : '';
  const vi = $('v-inicio');
  vi.insertBefore($('c-plan'), s ? $('c-elige') : enPrueba || faltaInsc ? $('c-simulacro') : $('c-miplan'));   // con plan activo, primero lo que toca hoy
  if (enPrueba) vi.insertBefore($('c-miplan'), $('c-practica'));   // Semana 1 gratis: primero el plan, luego la práctica
  else vi.insertBefore($('c-miplan'), $('c-prueba'));
  $('c-prueba').classList.toggle('hidden', !enPrueba && !faltaInsc);
  if (faltaInsc) pedirInscripcion();
  if (enPrueba) $('c-prueba').innerHTML = `<span class="pill">Semana 1 gratis</span>
       <h2 style="margin-top:10px">${pr.dia ? 'Día ' + Math.min(pr.dia, 7) + ' de 7' : 'Empieza tu Semana 1'}<span class="dot">.</span></h2>
       <p class="muted" style="margin:0">Practica 15 preguntas al día${s11 ? ' tipo Icfes' : ''}, armadas con tu diagnóstico, cada una con su explicación. También tienes tu plan de la Semana 1 y un mini simulacro. Son 7 días desde tu primera práctica; después sigues con el plan completo.</p>`;
  const ofertaPGN = `<h2>Activa tu plan Procuraduría<span class="dot">.</span></h2>
       <p>Con el plan tienes:</p>
       <ul class="incluye"><li>Plan de estudio semana a semana hasta la prueba</li><li>15 preguntas diarias con explicación</li><li>Simulacros con tiempo</li><li>Seguimiento por WhatsApp</li></ul>
       ${FUNDADOR() ? '<p><b>COP 99.000</b> hasta el 31 de diciembre; desde el 1 de enero, COP 149.000. También en 2 cuotas: $50.000 hoy y $49.000 el 15 de enero.</p>' : '<p><b>COP 149.000</b></p>'}
       <p class="muted small">Garantía de 14 días: si no te sirve, te devolvemos el 100 %.</p>
       <p><a class="btn" href="${WA_PLAN}" target="_blank" rel="noopener">Quiero el plan</a></p>`;
  const ofertaS11 = `<h2>Activa tu plan Saber 11<span class="dot">.</span></h2>
       <p>Armado con tu diagnóstico:</p>
       <ul class="incluye"><li>Una semana de estudio cada lunes, hasta el examen</li><li>Práctica tipo Icfes con explicación</li><li>Mini simulacro cada sábado</li><li>Seguimiento de Eli por WhatsApp</li></ul>
       <p><b>COP 59.000</b></p>
       <p><a class="btn" href="${WA_S11}" target="_blank" rel="noopener">Quiero el plan</a></p>`;
  $('c-plan').innerHTML = s
    ? `<span class="pill">Plan ${esc(PLANES[s.plan] || s.plan)} activo</span><p style="margin-top:10px">Tienes acceso hasta el <b>${new Date(s.vence + 'T00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })}</b>.</p>`
    : `${dx ? finPrueba + (s11 ? ofertaS11 : ofertaPGN) : (pz ? sigue : elige)}
       <p style="margin:14px 0 0;text-align:center"><a class="link" href="${wa}" target="_blank" rel="noopener">Ya pagué, activar mi cuenta</a></p>`;
  $('c-elige').classList.add('hidden');
  document.querySelectorAll('[data-dx]').forEach(a => a.addEventListener('click', () => { precargarDiagnostico(); try { window.elegibleMedir && window.elegibleMedir('p_elige_' + a.dataset.dx); } catch (e) {} }));

  if (s) {
    if (!plan) plan = iniciarPlan(sb, $, esc, ver, async () => { await pintarInicio(); ver('inicio'); }, `https://wa.me/${WA_ELEGIBLE}?text=` + encodeURIComponent(`Hola Elegible, soy ${perfil.nombre}. Quiero ver mi plan de estudio en la app.`));
    plan.pintarTarjeta();
  } else if (enPrueba && s11) semana1Saber(dx);
  else if (enPrueba) {   // Procuraduría: el plan de la Semana 1 es parte de lo gratis
    if (!plan) plan = iniciarPlan(sb, $, esc, ver, async () => { await pintarInicio(); ver('inicio'); }, '');
    plan.pintarTarjeta();
  } else $('c-miplan').classList.add('hidden');

  if (!eli) eli = iniciarEli(sb, $, esc, ver);
  eli.pintarTarjeta().catch(e => console.warn(e));   // solo aparece a quien tiene acceso
  // Práctica de la convocatoria del plan o, en la Semana 1 gratis, la del diagnóstico (Procuraduría o Saber 11)
  const conv = s ? s.convocatoria_id : (enPrueba ? dx.convocatoria_id : 'procuraduria');
  if (s || perfil.rol === 'admin' || enPrueba) {
    if (!practica || practicaConv !== conv) { practica = iniciarPractica(sb, $, esc, ver, async () => { await pintarInicio(); ver('inicio'); }, conv, () => eli); practicaConv = conv; }
    practica.pintarTarjeta(perfil.rol === 'admin');
  } else $('c-practica').classList.add('hidden');
  if ((s && s.convocatoria_id === 'procuraduria') || perfil.rol === 'admin') {
    if (!simulacro) simulacro = iniciarSimulacro(sb, $, esc, ver, async () => { await pintarInicio(); ver('inicio'); });
    simulacro.pintarTarjeta();
  } else $('c-simulacro').classList.add('hidden');

  $('c-reporte').classList.toggle('hidden', !s);
  if (s) $('t-reporte').textContent = perfil.acepta_whatsapp
    ? 'Los domingos te enviamos por WhatsApp un resumen de tu avance.'
    : 'Si quieres recibir los domingos un resumen de tu avance por WhatsApp, actívalo en Mi perfil.';
  if (!experiencia) experiencia = iniciarExperiencia(sb, $, esc);
  experiencia();

  const d = (diag || [])[0];
  if (d && porWa && porWa.aciertos != null) {   // primer resultado de 6 preguntas: no se muestra como puntaje sobre 100
    $('c-diag').innerHTML = `<h2>Tu primer resultado<span class="dot">.</span></h2><p class="muted small">Hecho el ${new Date(d.creado).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })}</p>
      <p>Acertaste <b>${porWa.aciertos} de 6</b> preguntas. Con tu práctica diaria vas a ver cómo te va en cada área.</p>`;
    $('c-diag').classList.remove('hidden');
  } else if (d && d.puntaje_por_eje) {
    const ejes = Object.entries(d.puntaje_por_eje).sort((a, b) => a[1] - b[1]);
    $('c-diag').innerHTML = `<h2>Tu diagnóstico<span class="dot">.</span></h2>
      <p class="muted small">Hecho el ${new Date(d.creado).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })}</p>
      <div class="big">${Math.round(d.puntaje_total)}<span class="muted small" style="font-family:Archivo"> ${d.convocatoria_id === 'icfes-saber11' ? '/ 500' : '/ 100'}</span></div>
      ${ejes.map(([k, v], i) => `<div class="row"><div class="lab"><span>${esc(k)}${i === 0 ? ' · <b>tu prioridad</b>' : ''}</span><span>${Math.round(v)}</span></div><div class="track"><i class="${v < 50 ? 'lo' : v < 70 ? 'mid' : ''}" style="width:${Math.max(v, 3)}%"></i></div></div>`).join('')}`;
    $('c-diag').classList.remove('hidden');
  } else $('c-diag').classList.add('hidden');
}

// ---------- Perfil ----------
$('go-perfil').addEventListener('click', () => {
  $('p-correo').textContent = esWa(usuario.email) ? 'Entras con tu WhatsApp. Si cierras la sesión, escríbele ENTRAR a Eli y te envía un enlace.' : 'Correo de acceso: ' + usuario.email;
  $('p-nombre').value = perfil.nombre || '';
  $('p-wa').value = (perfil.whatsapp || '').replace(/^57/, '');
  $('p-min').value = String(perfil.minutos_diarios || 30);
  $('p-wa-ok').checked = !!perfil.acepta_whatsapp;
  // Calendario A o B: solo para quien tiene diagnóstico Saber 11
  $('l-cal').classList.add('hidden');
  sb.rpc('mi_calendario').then(({ data, error: err }) => { if (err || data == null) return; $('p-cal').value = data; $('l-cal').classList.remove('hidden'); });
  error('e-perfil', ''); $('ok-perfil').classList.add('hidden');
  ver('perfil');
});
$('f-perfil').addEventListener('submit', async e => {
  e.preventDefault();
  const nombre = $('p-nombre').value.trim(), wa = $('p-wa').value.replace(/\D/g, '');
  if (!nombre) return error('e-perfil', 'Escribe tu nombre.');
  if (!waValido(wa)) return error('e-perfil', 'Escribe tu celular de 10 dígitos, sin +57.');
  error('e-perfil', ''); ocupado(e.target, true);
  const cambios = { nombre, whatsapp: '57' + wa, minutos_diarios: +$('p-min').value, acepta_whatsapp: $('p-wa-ok').checked };
  let { error: err } = await sb.from('perfiles').update(cambios).eq('id', usuario.id);
  if (!err && !$('l-cal').classList.contains('hidden') && $('p-cal').value) ({ error: err } = await sb.rpc('mi_calendario', { p_nuevo: $('p-cal').value }));
  ocupado(e.target, false);
  if (err) { console.warn(err); return error('e-perfil', traducir(err)); }
  Object.assign(perfil, cambios);
  $('ok-perfil').classList.remove('hidden');
});
$('volver').addEventListener('click', async () => { await pintarInicio(); ver('inicio'); });
$('salir').addEventListener('click', async () => { await sb.auth.signOut(); });

// Si el enlace del correo venció o ya se usó, Supabase vuelve con el error en la URL
try {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('error')) {
    error('e-correo', h.get('error_code') === 'otp_expired' ? 'El enlace venció o ya se usó. Pide uno nuevo.' : 'No pudimos iniciar sesión con ese enlace. Pide uno nuevo.');
    history.replaceState(null, '', location.pathname);
  }
} catch (e) {}

// ---------- Administrador ----------
const fecha = d => new Date(d + (String(d).length === 10 ? 'T00:00' : '')).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
async function pintarActivaciones() {
  const { data, error: err } = await sb.rpc('admin_ultimas');
  if (err) { $('a-lista').innerHTML = '<p class="err">No se pudo cargar la lista.</p>'; return; }
  $('a-lista').innerHTML = data.length ? data.map(a => `<div class="act"><b>${esc(a.nombre || a.correo)}</b> · ${esc(correoVisible(a.correo))}<br>
    <span class="muted">${esc(PLANES[a.plan] || a.plan)} · ${a.convocatoria_id === 'icfes-saber11' ? 'Saber 11' : 'Procuraduría'} · hasta ${fecha(a.vence)}${a.referencia_pago ? ' · ref. ' + esc(a.referencia_pago) : ''}</span><br>
    <span class="muted">Activado el ${fecha(a.creado)}</span></div>`).join('') : '<p class="muted">Aún no hay activaciones.</p>';
}
let abrirLeads = null, abrirBot = null;
function abrirPanel() {
  if (!abrirLeads) abrirLeads = iniciarLeads(sb, $, esc);
  if (!abrirBot) abrirBot = iniciarBot(sb, $, esc);
  ver('leads'); abrirBot(); abrirLeads(); panelEli(sb, $, esc);
}
$('go-admin').addEventListener('click', abrirPanel);
let abrirVentas = null;
$('ir-ventas').addEventListener('click', () => { if (!abrirVentas) abrirVentas = iniciarVentas(sb, $, esc); ver('ventas'); abrirVentas(); });
$('volver-ventas').addEventListener('click', abrirPanel);
$('volver-leads').addEventListener('click', async () => { await pintarInicio(); ver('inicio'); });
$('ir-activar').addEventListener('click', () => {
  const d = new Date(); d.setMonth(d.getMonth() + 6);
  if (!$('a-vence').value) $('a-vence').value = d.toISOString().slice(0, 10);
  error('e-admin', ''); $('ok-admin').classList.add('hidden');
  ver('admin'); pintarActivaciones();
});
$('f-admin').addEventListener('submit', async e => {
  e.preventDefault();
  const correo = $('a-correo').value.trim().toLowerCase(), vence = $('a-vence').value;
  $('ok-admin').classList.add('hidden');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return error('e-admin', 'Escribe el correo del comprador.');
  if (!vence) return error('e-admin', 'Elige hasta qué fecha tendrá acceso.');
  error('e-admin', ''); ocupado(e.target, true);
  const { data, error: err } = await sb.rpc('admin_activar', { p_correo: correo, p_convocatoria: $('a-conv').value, p_plan: $('a-plan').value, p_vence: vence, p_referencia: $('a-ref').value });
  ocupado(e.target, false);
  if (err) return error('e-admin', err.message && !/fetch|network/i.test(err.message) ? err.message : traducir(err));
  $('ok-admin').textContent = `Listo: plan activado para ${data}. Avísale que vuelva a abrir la app.`;
  $('ok-admin').classList.remove('hidden');
  $('a-correo').value = ''; $('a-ref').value = '';
  pintarActivaciones();
});
$('volver-admin').addEventListener('click', abrirPanel);

// ---------- Sesión ----------
sb.auth.onAuthStateChange((evento, sesion) => {
  const nuevo = sesion?.user || null;
  if (enlace) {   // primero se resuelve el enlace de WhatsApp; al terminar llama a alEntrar
    const token = enlace; enlace = null; activando = true; ver('activar');
    const alEntrar = async () => { const { data } = await sb.auth.getSession(); activando = false; usuario = data.session.user; entrar(); };
    setTimeout(() => activar({ sb, $, esc, token, sesion, url: SB_URL, llave: SB_KEY, alEntrar }), 0);
  }
  if (activando) return;
  if (nuevo && (!usuario || usuario.id !== nuevo.id)) { usuario = nuevo; setTimeout(entrar, 0); }
  else if (!nuevo) { document.body.classList.toggle('linea-s11', !!document.querySelector('[data-linea=saber11][aria-pressed=true]')); usuario = null; perfil = null; $('f-codigo').classList.add('hidden'); $('f-correo').classList.remove('hidden'); ver('login'); }
});

// App instalable (modo sin conexión básico)
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
