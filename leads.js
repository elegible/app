// Panel de leads del diagnóstico (solo administradores).
// Lee las tablas diagnosticos y eventos; Supabase solo lo permite si el perfil tiene rol admin.

const BANCO_URL = 'https://elegible.github.io/elegible/index.html';
const PASOS = [
  ['visita', 'Entraron a la página'], ['inicio', 'Empezaron el diagnóstico'],
  ['checkpoint', 'Terminaron las 12 preguntas'], ['wa_rapido', 'Pidieron el puntaje rápido por WhatsApp'],
  ['contacto', 'Dejaron sus datos'],
  ['datos', 'Siguieron con las 36 restantes'], ['avance24', 'Llegaron a la pregunta 24'],
  ['fin_preguntas', 'Terminaron las 48']
];

const verCorreo = c => /@wa\.elegible\.invalid$/i.test(c || '') ? 'Entra por WhatsApp' : c;   // cuentas creadas desde el botón de WhatsApp
export function iniciarLeads(sb, $, esc) {
  let BANCO = [], CACHE = [], listo = false;

  const json = v => { if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return {}; } } return v || {}; };
  const fmtF = f => { if (!f) return ''; const d = new Date(f); return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' }) + ' ' + d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }); };
  const mins = s => s == null ? '' : Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s';
  const masBaja = ej => { const ks = Object.keys(ej); return ks.length ? ks.reduce((a, b) => ej[b] < ej[a] ? b : a) : ''; };
  const errorLectura = '<p class="err">No se pudieron leer los datos. Ejecuta el SQL del panel en Supabase (lectura para administradores).</p>';

  // Banco de preguntas: se lee del diagnóstico publicado para mostrar la respuesta correcta y su nota.
  async function cargarBanco() {
    try {
      const h = await (await fetch(BANCO_URL, { cache: 'no-store' })).text();
      const s = h.indexOf('const Q=['), e = h.indexOf('];', s);
      if (s < 0 || e < 0) return;
      BANCO = (new Function('return ' + h.slice(s + 8, e + 1)))();
    } catch (e) { BANCO = []; }
  }
  const correcta = p => { const q = BANCO.find(q => String(q[1]).slice(0, 140) === p); return q ? { txt: q[2][q[3]], nota: q[4] } : null; };

  let CLIENTES = new Set();
  async function recientes() {
    $('l-recientes').innerHTML = '<p class="muted">Cargando…</p>';
    const { data, error } = await sb.from('diagnosticos').select('*').order('creado', { ascending: false }).limit(300);
    if (error) { console.warn(error); $('l-recientes').innerHTML = errorLectura; return; }
    CACHE = data || [];
    const cl = await sb.rpc('admin_diagnosticos_de_clientes');
    if (cl.error) console.warn(cl.error);
    CLIENTES = new Set(cl.data || []);   // ya compraron: no se tratan como leads
    await cargarHistorial();
    seguimiento(); aMedias();
    if (!CACHE.length) { $('l-recientes').innerHTML = '<p class="muted">Todavía no hay diagnósticos guardados.</p>'; return; }
    $('l-recientes').innerHTML = '<div class="tabla"><table><thead><tr><th>Fecha</th><th>Nombre</th><th>WhatsApp</th><th>Diagnóstico</th><th>Puntaje</th><th>Área más baja</th><th>Seguimiento</th></tr></thead><tbody>' +
      CACHE.slice(0, 40).map((r, k) => {
        const x = json(r.respuestas), detalle = r.convocatoria_id === 'icfes-saber11' ? 'Saber 11 · cal. ' + (x.calendario || '') : (x.cargo || '').split(' · ')[0];
        return `<tr class="click" data-k="${k}"><td>${esc(fmtF(r.creado))}</td><td>${esc(r.nombre)}</td><td>${esc(r.whatsapp)}</td><td>${esc(detalle)}</td><td><b>${esc(Math.round(r.puntaje_total))}</b></td><td>${esc(masBaja(json(r.puntaje_por_eje)))}</td><td>${CLIENTES.has(r.id) ? '<b>Cliente</b>' : r.contactado_en ? '<span class="hecho">Contactado</span>' : '<span class="espera">Pendiente</span>'}</td></tr>`;
      }).join('') + '</tbody></table></div>';
    $('l-recientes').querySelectorAll('tr.click').forEach(tr => tr.addEventListener('click', () => mostrar([CACHE[+tr.dataset.k]])));
  }

  // ---------- Seguimiento: a quién escribirle hoy ----------
  const masAlta = ej => { const ks = Object.keys(ej); return ks.length ? ks.reduce((a, b) => ej[b] > ej[a] ? b : a) : ''; };
  const nombreDe = r => String(r.nombre || '').trim().split(/\s+/)[0] || '';
  // WhatsApp a veces entrega un código (CO.123…) en vez del celular: con ese no se puede abrir un chat.
  const sinCel = r => /[a-z]/i.test(String(r.whatsapp || ''));
  const digitos = r => sinCel(r) ? '' : String(r.whatsapp || '').replace(/\D/g, '');
  const AVISO_CEL = 'WhatsApp no nos dio su celular. Se le responde cuando vuelva a escribirle al bot.';
  const waNum = d => d.length === 10 ? '57' + d : d;   // celulares de Colombia sin indicativo
  const hace = f => {
    const h = Math.floor((Date.now() - new Date(f)) / 36e5);
    return h < 1 ? 'hace menos de 1 hora' : h < 24 ? 'hace ' + h + (h === 1 ? ' hora' : ' horas') : 'hace ' + Math.floor(h / 24) + (h < 48 ? ' día' : ' días');
  };

  function mensaje(r) {
    const ej = json(r.puntaje_por_eje), icfes = r.convocatoria_id === 'icfes-saber11';
    const nombre = nombreDe(r);
    const alta = masAlta(ej), baja = masBaja(ej);
    let t = `Hola ${nombre} 👋 Te escribo de Elegible con el resultado de tu diagnóstico${icfes ? ' Saber 11' : ' para el concurso de la Procuraduría'}.\n\n`;
    t += `Obtuviste ${Math.round(r.puntaje_total)} de ${icfes ? 500 : 100}.`;
    if (alta && baja && alta !== baja) t += ` Tu área más fuerte es ${alta} y la que más debes reforzar es ${baja}.`;
    t += icfes ? '\n\n' : '\n\nRecuerda que la prueba de conocimientos es eliminatoria, así que vale la pena enfocar el estudio en lo que más te cuesta.\n\n';
    t += '¿Quieres que te muestre en 5 minutos cómo sería tu plan de estudio con Elegible?';
    return t;
  }

  // ---------- Mensajes de cierre (después de enviar el resultado y el plan) ----------
  const PRECIO = 'COP 99.000', PRECIO_NORMAL = 'COP 149.000';
  // El precio fundador termina a la medianoche del 31 de diciembre (hora de Colombia).
  const FUNDADOR = () => new Date() < new Date('2027-01-01T00:00:00-05:00');
  let ENLACE = '';
  const linkPago = () => ENLACE;
  const lineaPago = () => linkPago() ? `Aquí está tu enlace de pago: ${linkPago()}` : '¿Te reenvío el enlace de pago?';
  // Saber 11 tiene su propio plan, precio y enlace (los mismos que da el bot). El precio fundador va hasta el 31 de enero.
  const esSaber = r => r.convocatoria_id === 'icfes-saber11';
  const SABER_FUNDADOR = () => new Date() < new Date('2027-02-01T00:00:00-05:00');
  const SABER_PAGO = 'https://checkout.wompi.co/l/dPdqcL';
  const SABER = {
    amable: r => {
      const baja = masBaja(json(r.puntaje_por_eje));
      return `Hola ${nombreDe(r)} 👋 ¿Cómo vas con tu preparación para la prueba Saber 11?\n\n` +
        (baja ? `Según tu diagnóstico, el área que más te conviene reforzar es ${baja}. Ahí es donde más puntos puedes ganar.\n\n` : '') +
        'Si tienes alguna duda sobre el plan, escríbeme y te la resuelvo por aquí. 🙌';
    },
    valor: r => `Hola ${nombreDe(r)}, te escribo para no dejar pasar tu preparación 💪\n\nCon el Plan Saber 11 de Elegible tienes:\n✅ Plan de estudio semana a semana hasta tu examen\n✅ Enfocado en las áreas que más te bajan el puntaje (${Math.round(r.puntaje_total)}/500)\n✅ Práctica tipo Icfes y seguimiento por WhatsApp\n\n` +
      (SABER_FUNDADOR() ? `El precio fundador es $59.000, en un solo pago, hasta el 31 de enero.\n\nPuedes pagar aquí: ${SABER_PAGO}\nSi eres menor de edad, pídele a tu papá, mamá o acudiente que haga el pago.\n\n¿Te ayudo con algo?` : '¿Quieres que te cuente cómo funciona y cuánto cuesta?'),
    ultimo: r => `Hola ${nombreDe(r)} 🙂 Este es mi último mensaje sobre el Plan Saber 11, para no incomodarte.\n\n` +
      (SABER_FUNDADOR() ? `Cuesta $59.000 hasta el 31 de enero, en un solo pago: ${SABER_PAGO}\n\n` : '') + 'Si más adelante quieres prepararte, escríbeme por aquí y con gusto te ayudo.\n\n¡Mucho éxito en tu examen! 🍀'
  };
  const SEGUIR = [
    ['amable', 'Recordatorio amable', r => {
      const baja = masBaja(json(r.puntaje_por_eje));
      return `Hola ${nombreDe(r)} 👋 ¿Cómo vas con el plan de la semana 1 que te envié?\n\n` +
        (baja ? `Te lo armé pensando en tu resultado: tu área para reforzar es ${baja}, y ahí es donde más puntos puedes ganar antes de la prueba eliminatoria.\n\n` : '') +
        'Si tienes alguna duda sobre cómo funciona Elegible o sobre el pago, escríbeme y te la resuelvo por aquí. 🙌';
    }],
    ['valor', 'Mostrar el valor', r =>
      `Hola ${nombreDe(r)}, te escribo para no dejar pasar tu preparación 💪\n\nCon Elegible tienes:\n✅ Simulacros tipo concurso\n✅ 15 preguntas diarias con explicación\n✅ Plan de estudio semanal según tu resultado (${Math.round(r.puntaje_total)}/100)\n\n` +
      (FUNDADOR() ? `El precio fundador es ${PRECIO} hasta el 31 de diciembre; después será ${PRECIO_NORMAL}.` : `El plan completo vale ${PRECIO_NORMAL}, en un solo pago, con garantía de 14 días.`) + ` La plataforma ya está activa: si te inscribes hoy, hoy mismo empiezas a practicar.\n\n${lineaPago()}\n¿Te ayudo con algo para que puedas inscribirte hoy?`],
    ['ultimo', 'Último llamado', r => !FUNDADOR() ?
      `Hola ${nombreDe(r)} 🙂 Este es mi último mensaje, para no incomodarte.\n\nSi más adelante quieres prepararte con un plan semana a semana, escríbeme por aquí y con gusto te ayudo.\n\n¡Mucho éxito! 🍀` :
      `Hola ${nombreDe(r)} 🙂 Último recordatorio de mi parte sobre el precio fundador de Elegible.\n\nEl plan cuesta ${PRECIO} hasta el 31 de diciembre; desde el 1 de enero pasa a ${PRECIO_NORMAL}.\n\n` +
      `Si este no es el momento, no hay problema: me dices y no te escribo más.${linkPago() ? ' Y si quieres aprovechar ese precio, este es el enlace: ' + linkPago() : ' Y si quieres aprovechar ese precio, respóndeme y te envío el enlace de pago.'}\n\n¡Mucho éxito en el concurso! 🍀`]
  ];
  // Recordatorios enviados a mano y los que ya envió el bot, por celular (se guardan en la base de datos).
  let HIST = {}, histOk = true, NOMAS = new Set();
  const AVISO_NO = 'Pidió no recibir más mensajes. No le escribas.';
  const pidioNo = r => NOMAS.has(diez(r));
  const BOT = { elegible_seguimiento_diagnostico: 'su resultado', elegible_seguimiento_oferta: 'la oferta', elegible_seguimiento_cierre: 'cierre' };
  const diez = r => digitos(r).slice(-10);
  async function cargarHistorial() {
    const [h, l, n] = await Promise.all([sb.rpc('admin_historial_recordatorios'), sb.rpc('admin_enlace_pago'), sb.rpc('admin_no_contactar')]);
    if (n.error) console.warn(n.error); else NOMAS = new Set(n.data || []);
    if (h.error) console.warn(h.error); if (l.error) console.warn(l.error);
    histOk = !h.error; HIST = {};
    (h.data || []).forEach(x => (HIST[x.num10] = HIST[x.num10] || []).push(x));
    if (!l.error) ENLACE = l.data || '';
  }

  // Agrupa por número de WhatsApp: una persona puede tener varios diagnósticos.
  function grupos() {
    const g = new Map();
    CACHE.filter(r => !CLIENTES.has(r.id)).forEach(r => { const k = digitos(r) || r.id; if (!g.has(k)) g.set(k, []); g.get(k).push(r); });
    return [...g.values()];   // cada grupo viene del más reciente al más antiguo
  }

  function seguimiento() {
    const caja = $('l-seguimiento');
    const todos = grupos();
    const pend = todos.filter(rs => rs.some(r => !r.contactado_en))
      .sort((a, b) => new Date(a[0].creado) - new Date(b[0].creado));
    const hechos = todos.filter(rs => rs.every(r => r.contactado_en))
      .sort((a, b) => new Date(b[0].contactado_en) - new Date(a[0].contactado_en));
    $('l-pend-n').textContent = pend.length ? pend.length + ' pendiente' + (pend.length === 1 ? '' : 's') : 'al día';

    let h = pend.length ? '' : '<p class="muted">No tienes a nadie esperando respuesta. 🎉</p>';
    h += pend.map((rs, k) => {
      const r = rs[0], d = digitos(r), ej = json(r.puntaje_por_eje);
      const no = pidioNo(r), wa = d && !no ? `https://wa.me/${esc(waNum(d))}?text=${encodeURIComponent(mensaje(r))}` : '';
      return `<div class="seg"><div class="quien"><b>${esc(r.nombre)}</b> · ${esc(Math.round(r.puntaje_total))} puntos${masBaja(ej) ? ' · reforzar ' + esc(masBaja(ej)) : ''}
          <div class="muted small">${esc(sinCel(r) ? 'sin celular' : r.whatsapp || 'sin WhatsApp')} · <span class="espera">${esc(hace(r.creado))}</span>${rs.length > 1 ? ' · ' + rs.length + ' diagnósticos' : ''}</div>${no ? `<div class="small"><b>${AVISO_NO}</b></div>` : ''}</div>
        <div class="acciones">${wa ? `<a class="btn" target="_blank" rel="noopener" href="${wa}" data-p="${k}">Escribir por WhatsApp</a>` : ''}
          <button class="btn ghost" type="button" data-hecho="${k}">Marcar contactado</button>
          <button class="btn ghost" type="button" data-ver="${k}">Ver errores</button></div></div>`;
    }).join('');
    if (hechos.length) {
      h += `<h3 style="margin:22px 0 4px">En seguimiento<span class="dot">.</span> <span class="chip">${hechos.length}</span></h3>
        <p class="muted small" style="margin:0">Ya recibieron su resultado. Máximo 3 recordatorios por persona, sumando los tuyos y los del bot, con 2 días entre uno y otro.</p>${histOk ? '' : '<p class="err">No se pudo cargar qué recordatorios se enviaron. Actualiza antes de escribir.</p>'}
        <form id="f-pago" class="fila" style="margin:10px 0" novalidate><label style="flex:1">Enlace de pago (se incluye en los mensajes)<input id="l-pago" placeholder="https://checkout.wompi.co/l/..." value="${esc(linkPago())}"></label><button class="btn ghost" type="submit">Guardar</button></form>` +
        hechos.slice(0, 40).map((rs, k) => {
          const r = rs[0], d = digitos(r), hist = HIST[diez(r)] || [], log = {}, no = pidioNo(r);
          hist.filter(x => x.origen === 'tu').forEach(x => { log[x.clave] = x.creado; });
          const botones = SEGUIR.map(([clave, titulo, fn]) => {
            const f = log[clave];
            return d && !no ? `<a class="btn${f ? ' ghost' : ''}" target="_blank" rel="noopener" data-s="${k}" data-c="${clave}" href="https://wa.me/${esc(waNum(d))}?text=${encodeURIComponent((esSaber(r) ? SABER[clave] : fn)(r))}">${f ? '✓ ' : ''}${titulo}</a>` : '';
          }).join('');
          const falta = SEGUIR.find(([c]) => !log[c]), mios = SEGUIR.filter(([c]) => log[c]).sort((a, b) => new Date(log[b[0]]) - new Date(log[a[0]]));
          const ultimo = Math.max(new Date(r.contactado_en), ...hist.map(x => new Date(x.creado))), libre = ultimo + 2 * 864e5;
          const aviso = hist.length >= 3 ? 'Ya recibió 3 recordatorios. Mejor no escribirle más.' : libre > Date.now() ? 'Espera hasta el ' + fmtF(libre) + ' para escribirle de nuevo.' : 'Ya puedes escribirle.';
          return `<div class="seg"><div class="quien"><b>${esc(r.nombre)}</b> · ${esc(Math.round(r.puntaje_total))} puntos
              <div class="muted small">contactado ${esc(hace(r.contactado_en))}</div>
              ${hist.map(x => `<div class="muted small">${x.origen === 'tu' ? '✓ Tú: ' + esc((SEGUIR.find(([c]) => c === x.clave) || [])[1] || x.clave).toLowerCase() : 'Bot: ' + esc(BOT[x.clave] || x.clave)} · ${esc(fmtF(x.creado))}</div>`).join('')}
              ${no ? `<div class="small"><b>${AVISO_NO}</b></div>` : !d ? `<div class="small"><b>${esc(sinCel(r) ? AVISO_CEL : 'No tenemos su celular.')}</b></div>` : histOk ? `<div class="small"><b>${esc(aviso)}</b></div>` : ''}</div>
            <div class="acciones">${botones}${d && !no && falta ? `<button class="btn ghost" type="button" data-ya="${k}" data-c="${falta[0]}">Marcar «${falta[1]}» como enviado</button>` : ''}${mios.length ? `<button class="btn ghost" type="button" data-quitar="${k}" data-c="${mios[0][0]}">Quitar marca de «${mios[0][1]}»</button>` : ''}<button class="btn ghost" type="button" data-deshacer="${k}">Deshacer contactado</button></div></div>`;
        }).join('');
    }
    h += '<p class="err hidden" id="e-seg" role="alert"></p>';
    caja.innerHTML = h;

    const marcar = async (rs, si, btn) => {
      btn.disabled = true;
      const ids = rs.filter(r => si ? !r.contactado_en : r.contactado_en).map(r => r.id);
      for (const id of ids) {
        const { data, error } = await sb.rpc('admin_marcar_contactado', { p_id: id, p_contactado: si });
        if (error) {
          console.warn(error); btn.disabled = false;
          const e = $('e-seg');
          e.textContent = /function|admin_marcar_contactado|schema cache/i.test(error.message || '')
            ? 'Falta ejecutar en Supabase el SQL del paso 5d (seguimiento).' : 'No se pudo guardar. Revisa la conexión e intenta de nuevo.';
          e.classList.remove('hidden'); return;
        }
        const r = CACHE.find(x => x.id === id); if (r) r.contactado_en = data;
      }
      recientes();
    };
    caja.querySelectorAll('[data-hecho]').forEach(b => b.addEventListener('click', () => marcar(pend[+b.dataset.hecho], true, b)));
    const guardar = async (k, clave, quitar) => {
      const { error } = await sb.rpc('admin_recordatorio', { p_id: hechos[+k][0].id, p_clave: clave, p_quitar: quitar });
      if (error) { console.warn(error); const e = $('e-seg'); if (e) { e.textContent = 'No se guardó la marca del recordatorio. Usa el botón «Marcar como enviado».'; e.classList.remove('hidden'); } return; }
      await cargarHistorial(); seguimiento();
    };
    caja.querySelectorAll('a[data-s]').forEach(a => a.addEventListener('click', () => guardar(a.dataset.s, a.dataset.c, false)));
    caja.querySelectorAll('[data-ya]').forEach(b => b.addEventListener('click', () => { b.disabled = true; guardar(b.dataset.ya, b.dataset.c, false); }));
    caja.querySelectorAll('[data-quitar]').forEach(b => b.addEventListener('click', () => { b.disabled = true; guardar(b.dataset.quitar, b.dataset.c, true); }));
    const fp = $('f-pago');
    if (fp) fp.addEventListener('submit', async e => {
      e.preventDefault();
      const { data, error } = await sb.rpc('admin_enlace_pago', { p_valor: $('l-pago').value.trim() });
      if (error) { const x = $('e-seg'); x.textContent = /https/.test(error.message || '') ? 'El enlace debe empezar por https://' : 'No se pudo guardar el enlace.'; x.classList.remove('hidden'); x.scrollIntoView({ block: 'center' }); return; }
      ENLACE = data || ''; seguimiento();
    });
    caja.querySelectorAll('[data-deshacer]').forEach(b => b.addEventListener('click', () => marcar(hechos[+b.dataset.deshacer], false, b)));
    caja.querySelectorAll('[data-ver]').forEach(b => b.addEventListener('click', () => mostrar(pend[+b.dataset.ver])));
    // Al abrir WhatsApp, el botón de marcar queda resaltado para no olvidarlo.
    caja.querySelectorAll('a[data-p]').forEach(a => a.addEventListener('click', () => {
      const b = caja.querySelector(`[data-hecho="${a.dataset.p}"]`); if (b) { b.classList.remove('ghost'); b.textContent = '¿Ya le escribiste? Marcar contactado'; }
    }));
  }

  // ---------- Dejaron sus datos tras las primeras preguntas y no terminaron ----------
  function mensajeAMedias(r) {
    const s11 = r.convocatoria_id === 'icfes-saber11', quien = String(r.acudiente || r.nombre).trim().split(/\s+/)[0];
    if (s11) {
      const n = Math.round((r.puntaje || 0) / 20), ac = !!r.acudiente;
      return `Hola ${quien} 👋 Te escribo de Elegible por el diagnóstico Saber 11${ac ? ' de ' + r.nombre : ''}.\n\nEn las primeras 5 preguntas ${ac ? 'acertó' : 'acertaste'} ${n}. Faltan 45 para conocer el puntaje estimado en las cinco pruebas. ${ac ? 'Puede seguir en el mismo celular donde empezó' : 'Puedes seguir en el mismo celular donde empezaste'}:\nhttps://elegible.github.io/icfes/?src=WA\n\n¿Te puedo ayudar con alguna duda?`;
    }
    return `Hola ${quien} 👋 Te escribo de Elegible por tu diagnóstico para el concurso de la Procuraduría.\n\nTu puntaje inicial fue ${r.puntaje} de 100. Te faltan 36 preguntas para ver tu resultado por área y saber qué reforzar. Puedes seguir aquí:\nhttps://elegible.github.io/elegible/?${r.codigo ? 'c=' + r.codigo + '&' : ''}src=WA\n\n¿Te puedo ayudar con alguna duda?`;
  }
  async function aMedias() {
    const caja = $('am-lista');
    const { data, error } = await sb.rpc('admin_contactos_a_medias');
    if (error) { console.warn(error); $('am-n').textContent = ''; caja.innerHTML = '<p class="err">No se pudieron leer estos contactos. Toca «Actualizar» en Últimos diagnósticos.</p>'; return; }
    const L = data || [], pend = L.filter(r => !r.contactado_en), ya = L.filter(r => r.contactado_en);
    const porEscribir = pend.filter(r => !pidioNo(r)).length;
    $('am-n').textContent = porEscribir ? porEscribir + ' por escribir' : 'al día';
    const fila = r => {
      const s11 = r.convocatoria_id === 'icfes-saber11', no = pidioNo(r), reciente = Date.now() - new Date(r.creado) < 2 * 36e5;
      const wa = no ? '' : `https://wa.me/${esc(digitos(r))}?text=${encodeURIComponent(mensajeAMedias(r))}`;
      return `<div class="seg"><div class="quien"><b>${esc(r.nombre)}</b> · ${s11 ? 'Saber 11 · ' + Math.round((r.puntaje || 0) / 20) + ' de 5' : 'Procuraduría · ' + esc(r.puntaje) + ' puntos'}
          ${r.acudiente ? `<div class="small">Acudiente: ${esc(r.acudiente)}</div>` : ''}
          <div class="muted small">${esc(s11 ? 'Calendario ' + (r.calendario || '') : (r.cargo || '') + (r.numero_convocatoria ? ' · convocatoria ' + r.numero_convocatoria : ''))}</div>
          <div class="muted small">${esc(r.whatsapp)} · <span class="${r.contactado_en ? '' : 'espera'}">${r.contactado_en ? 'contactado ' + esc(hace(r.contactado_en)) : esc(hace(r.creado))}</span></div>
          ${no ? `<div class="small"><b>${AVISO_NO}</b></div>` : !r.contactado_en && reciente ? '<div class="small"><b>Puede estar respondiendo todavía. Dale un par de horas.</b></div>' : ''}
          ${!no && !r.acepta_whatsapp ? '<div class="muted small">No aceptó recordatorios: escríbele una sola vez, sobre su resultado.</div>' : ''}</div>
        <div class="acciones">${wa && !r.contactado_en ? `<a class="btn" target="_blank" rel="noopener" href="${wa}" data-am-wa="${esc(r.id)}">Escribir por WhatsApp</a>` : ''}
          <button class="btn ghost" type="button" data-am="${esc(r.id)}" data-si="${r.contactado_en ? '' : '1'}">${r.contactado_en ? 'Deshacer contactado' : 'Marcar contactado'}</button></div></div>`;
    };
    caja.innerHTML = (pend.length ? pend.map(fila).join('') : '<p class="muted">No hay nadie por escribir en esta lista.</p>') +
      (ya.length ? `<details class="contactados"><summary>Ya contactados (${ya.length})</summary>${ya.map(fila).join('')}</details>` : '') + '<p class="err hidden" id="e-am" role="alert"></p>';
    caja.querySelectorAll('[data-am]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true;
      const { error: e } = await sb.rpc('admin_marcar_a_medias', { p_id: b.dataset.am, p_contactado: !!b.dataset.si });
      if (e) { console.warn(e); b.disabled = false; $('e-am').textContent = 'No se pudo guardar. Revisa la conexión e intenta de nuevo.'; $('e-am').classList.remove('hidden'); return; }
      aMedias();
    }));
    caja.querySelectorAll('[data-am-wa]').forEach(a => a.addEventListener('click', () => {
      const b = caja.querySelector(`[data-am="${a.dataset.amWa}"]`); b.classList.remove('ghost'); b.textContent = '¿Ya le escribiste? Marcar contactado';
    }));
  }

  function textoErrores(r, errs) {
    const x = json(r.respuestas);
    return 'Lead: ' + r.nombre + ' · ' + (x.cargo || '') + ' · ' + Math.round(r.puntaje_total) + (r.convocatoria_id === 'icfes-saber11' ? '/500' : '/100') + ' · ' + mins(x.tiempo_segundos) +
      '\nErrores (' + errs.length + '):\n' + errs.map((i, n) => { const c = correcta(i.pregunta); return (n + 1) + '. [' + i.area + '] ' + i.pregunta + '\n   Eligió: ' + (i.elegida || '(sin respuesta)') + (c ? '\n   Correcta: ' + c.txt + '\n   Nota: ' + c.nota : ''); }).join('\n');
  }

  function mostrar(rows) {
    const r = rows[0], x = json(r.respuestas), ej = json(r.puntaje_por_eje), items = x.items || [];
    const errs = items.filter(i => i.ok === false || i.ok === 'false'), low = masBaja(ej), icfes = r.convocatoria_id === 'icfes-saber11';
    let h = `<div class="cab"><div><h2 style="margin:0">${esc(r.nombre)}</h2><div class="muted small">${esc(r.whatsapp)} · ${esc(icfes ? 'Saber 11, calendario ' + (x.calendario || '') : (x.cargo || ''))}${x.numero_convocatoria ? ' · convocatoria ' + esc(x.numero_convocatoria) : ''} · ${esc(fmtF(r.creado))}</div></div>
      <div style="text-align:right"><div class="big">${esc(Math.round(r.puntaje_total))}</div><div class="muted small">de ${icfes ? 500 : 100}${x.tiempo_segundos != null ? ' · ' + esc(mins(x.tiempo_segundos)) : ''}</div></div></div>`;
    h += '<div class="chips">' + Object.keys(ej).map(k => `<span class="chip${k === low ? ' low' : ''}">${esc(k)} ${esc(ej[k])}${icfes ? '' : '%'}</span>`).join('') + '</div>';
    if (rows.length > 1) h += `<p class="muted small">Tiene ${rows.length} diagnósticos; se muestra el más reciente.</p>`;
    const wa = digitos(r);
    h += `<div class="acciones"><button class="btn" type="button" id="l-copiar">Copiar errores</button>${wa ? `<a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/${esc(wa)}">Abrir WhatsApp</a>` : ''}</div><p class="muted small" id="l-copiado"></p>`;
    h += `<p class="muted small">${errs.length} errores de ${items.length} preguntas${BANCO.length || icfes ? '' : ' · no se pudo cargar el banco, por eso no aparece la respuesta correcta'}</p>`;
    h += errs.map(i => { const c = icfes ? null : correcta(i.pregunta); return `<div class="e"><div class="a">${esc(i.area)}</div><div class="q">${esc(i.pregunta)}</div><div class="mal">Eligió: ${esc(i.elegida || '(sin respuesta)')}</div>${c ? `<div class="bien">Correcta: ${esc(c.txt)}</div><div class="muted small">${esc(c.nota)}</div>` : ''}</div>`; }).join('');
    $('l-detalle').innerHTML = h; $('l-detalle').classList.remove('hidden');
    $('l-copiar').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(textoErrores(r, errs)); $('l-copiado').textContent = 'Copiado. Pégalo en el chat para armar su semana 1.'; }
      catch (e) { $('l-copiado').textContent = 'No se pudo copiar automáticamente.'; }
    });
    $('l-detalle').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const ACCIONES = [['p_visita', 'Vieron la portada'], ['p_reto', 'Respondieron la primera pregunta'], ['p_diag', 'Siguieron al diagnóstico'], ['p_diag_reto', 'Tocaron el diagnóstico tras la pregunta'], ['p_entrar', 'Escribieron en la casilla del correo'], ['p_codigo', 'Pidieron el código (nuevos y de regreso)'], ['p_cuenta', 'Completaron sus datos (cuenta nueva)'], ['p_elige_pgn', 'Eligieron el diagnóstico Procuraduría'], ['p_elige_s11', 'Eligieron el diagnóstico Saber 11'], ['p_ya_cuenta', 'Tocaron «Entrar a mi cuenta»'], ['p_plan', 'Tocaron «Quiero el plan»'], ['p_voz', 'Escucharon a Eli'], ['p_linea', 'Escribieron a la línea principal'], ['p_wa', 'Prefirieron WhatsApp (botón anterior)'], ['p_saber11', 'Fueron a Saber 11 (botón anterior)']];
  const ANTERIORES = new Set(['p_wa', 'p_saber11', 'p_diag_reto']);   // botones que ya no están: solo se muestran si tienen datos
  // Automática: marcada como robot, o de fuera de Colombia sin tocar nada distinto de la casilla del correo
  // (así llegan los revisores de enlaces de Facebook; una persona en el exterior que sí usa la portada se cuenta).
  function sinRobots(ev) {
    const s = {};
    ev.forEach(e => { const x = s[e.sesion] = s[e.sesion] || { robot: false, fuera: false, uso: false }; if (e.robot) x.robot = true; if (e.pais && e.pais !== 'CO') x.fuera = true; if (e.tipo !== 'p_visita' && e.tipo !== 'p_entrar') x.uso = true; });
    const auto = k => s[k].robot || (s[k].fuera && !s[k].uso);
    return [ev.filter(e => !auto(e.sesion)), Object.keys(s).filter(auto).length];
  }
  function portada(todos) {
    const [ev, robots] = sinRobots(todos), n = {}, src = {};
    const nota = robots ? `<p class="muted small">${robots === 1 ? 'No se cuenta 1 visita automática' : `No se cuentan ${robots} visitas automáticas`} (robots de Facebook y Google que revisan enlaces y anuncios).</p>` : '';
    ev.forEach(e => { (n[e.tipo] = n[e.tipo] || new Set()).add(e.sesion); if (e.tipo === 'p_visita') { const s = e.src || 'directo'; (src[s] = src[s] || new Set()).add(e.sesion); } });
    const base = n.p_visita ? n.p_visita.size : 0;
    if (!base) { $('l-portada').innerHTML = '<p class="muted">Todavía no hay visitas de personas registradas.</p>' + nota; return; }
    $('l-portada').innerHTML = '<div class="tabla"><table class="funnel"><thead><tr><th>Acción</th><th>Personas</th><th>% visitas</th></tr></thead><tbody>' +
      ACCIONES.filter(([k]) => !ANTERIORES.has(k) || n[k]).map(([k, t]) => { const c = n[k] ? n[k].size : 0; return `<tr><td>${t}</td><td><b>${c}</b></td><td>${Math.round(c / base * 100)}%</td></tr>`; }).join('') +
      '</tbody></table></div><p class="muted small" style="margin-top:10px">Origen: ' + Object.keys(src).sort((a, b) => src[b].size - src[a].size).map(s => esc(s) + ' ' + src[s].size).join(' · ') + '</p>' + nota;
  }

  // Embudo de 6 preguntas (elegible/gratis): pasos y quienes dejaron el celular sin escribir por WhatsApp
  async function gratis() {
    const { data: d, error } = await sb.rpc('admin_embudo', { p_dias: 7 });
    if (error || !d) { console.warn(error); $('l-gratis').innerHTML = errorLectura; return; }
    const F = [['visitas', 'Abrieron la página'], ['inicio', 'Empezaron las preguntas'], ['seis', 'Terminaron las 6'], ['celular', 'Dejaron su celular'], ['whatsapp', 'Escribieron por WhatsApp'], ['activaron', 'Activaron la Semana 1'], ['practicaron', 'Hicieron su primera práctica'], ['pagaron', 'Pagaron el plan']];
    const L = d.sin_escribir || [];
    $('l-gratis').innerHTML = '<div class="tabla"><table class="funnel"><thead><tr><th>Paso</th><th>Personas</th><th>% del paso anterior</th></tr></thead><tbody>' +
      F.map(([k, t], i) => { const a = i ? d[F[i - 1][0]] : 0; return `<tr><td>${t}</td><td><b>${d[k]}</b></td><td>${a ? Math.round(d[k] / a * 100) + '%' : '–'}</td></tr>`; }).join('') + '</tbody></table></div>' +
      `<p class="muted small" style="margin-top:10px">En lista de espera del concurso docente: <b>${d.docentes}</b></p>` +
      (L.length ? `<details style="margin-top:8px"><summary style="cursor:pointer;font-weight:600">Dejaron el celular y no escribieron (${L.length})</summary>` + L.map(x => `<div class="act">${esc(x.celular.replace(/^57/, ''))} · ${x.aciertos} de 6<br><a class="link" target="_blank" rel="noopener" href="https://wa.me/${esc(x.celular)}?text=${encodeURIComponent(`Hola, soy Alexander, de Elegible. Ya está listo tu resultado de Procuraduría: acertaste ${x.aciertos} de 6 preguntas. ¿Te envío tu Semana 1 gratis?`)}">Escribirle por WhatsApp</a></div>`).join('') + '</details>' : '');
  }

  async function embudo() {
    $('l-embudo').innerHTML = '<p class="muted">Cargando…</p>';
    const desde = new Date(Date.now() - 7 * 864e5).toISOString();
    const { data, error } = await sb.from('eventos').select('tipo,sesion,pregunta,src,cargo,puntaje,creado,pais,robot').gte('creado', desde).limit(50000);
    if (error) { console.warn(error); $('l-embudo').innerHTML = errorLectura; return; }
    rapidos(); gratis();
    portada((data || []).filter(e => String(e.tipo).startsWith('p_')));
    const fs = $('l-fsrc').value, set = {}, src = {};
    (data || []).filter(e => !fs || (e.src || 'directo') === fs).forEach(e => {
      const k = e.tipo === 'avance' ? 'avance' + e.pregunta : e.tipo;
      (set[k] = set[k] || new Set()).add(e.sesion);
      if (e.tipo === 'visita') { const s = e.src || 'directo'; (src[s] = src[s] || new Set()).add(e.sesion); }
    });
    const base = set.visita ? set.visita.size : 0;
    if (!base) { $('l-embudo').innerHTML = '<p class="muted">Sin visitas registradas en los últimos 7 días' + (fs ? ' para esta fuente' : '') + '.</p>'; return; }
    $('l-embudo').innerHTML = '<div class="tabla"><table class="funnel"><thead><tr><th>Paso</th><th>Personas</th><th>% visitas</th><th style="width:30%"></th></tr></thead><tbody>' +
      PASOS.map(([k, t]) => { const n = set[k] ? set[k].size : 0, p = Math.round(n / base * 100); return `<tr><td>${t}</td><td><b>${n}</b></td><td>${p}%</td><td><div class="bar" style="width:${Math.max(p, 1)}%"></div></td></tr>`; }).join('') +
      '</tbody></table></div><p class="muted small" style="margin-top:10px">Origen de las visitas: ' +
      Object.keys(src).sort((a, b) => src[b].size - src[a].size).map(s => esc(s) + ' ' + src[s].size).join(' · ') + '</p>';
  }

  $('f-buscar').addEventListener('submit', async e => {
    e.preventDefault();
    const t = $('l-buscar').value.trim(), dig = t.replace(/\D/g, ''), err = $('e-buscar');
    err.classList.add('hidden');
    if (!t) { err.textContent = 'Escribe un WhatsApp o un nombre.'; err.classList.remove('hidden'); return; }
    const q = dig.length >= 7 ? sb.from('diagnosticos').select('*').ilike('whatsapp', '%' + dig.slice(-10) + '%') : sb.from('diagnosticos').select('*').ilike('nombre', '%' + t + '%');
    const { data, error } = await q.order('creado', { ascending: false });
    if (error) { err.textContent = 'No se pudo buscar. Revisa la sesión o el SQL del panel.'; err.classList.remove('hidden'); return; }
    if (!data.length) { err.textContent = 'No encontré diagnósticos con ese dato.'; err.classList.remove('hidden'); $('l-detalle').classList.add('hidden'); return; }
    mostrar(data);
  });
  // Quienes pidieron el puntaje rápido por WhatsApp: no dejan fila en diagnosticos, solo el evento.
  const EST = { cliente: ['Cliente', 'Ya compró.'], seguimiento: ['En seguimiento', 'Ya lo contactaste. Mira arriba, en «En seguimiento».'], por_contactar: ['Por contactar', 'Está arriba, en «Por contactar».'], sin_celular: ['Sin celular', AVISO_CEL] };
  async function rapidos() {
    const { data, error } = await sb.rpc('admin_puntajes_rapidos');
    if (error) { console.warn(error); $('l-rapidos').innerHTML = '<p class="err">No se pudo cargar esta lista.</p>'; return; }
    const con = (data || []).filter(e => e.estado !== 'no_envio'), sin = (data || []).length - con.length;
    const nota = sin ? `<p class="muted small" style="margin-top:10px">${sin === 1 ? 'Otra persona tocó' : 'Otras ' + sin + ' personas tocaron'} el botón, pero su mensaje no llegó al bot. Sin nombre ni celular, no hay a quién escribirle.</p>` : '';
    $('l-rapidos').innerHTML = (con.length ? con.map(e => { const [t, x] = EST[e.estado] || [e.estado, ''];
      return `<div class="seg"><div class="quien"><b>${esc(e.nombre || 'Sin nombre')}</b>${e.puntaje == null ? '' : ' · ' + esc(e.puntaje) + ' de 100'} <span class="chip">${esc(t)}</span>
        <div class="muted small">${esc(fmtF(e.creado))} · ${esc(e.src || 'directo')}${e.cargo ? ' · ' + esc(e.cargo) : ''}</div><div class="small">${esc(x)}</div></div></div>`; }).join('')
      : '<p class="muted">Nadie en los últimos 7 días.</p>') + nota;
  }
  $('l-fsrc').addEventListener('change', embudo);
  $('l-actualizar').addEventListener('click', () => { recientes(); embudo(); });

  // ---------- Clientes activos ----------
  const CUPOS_FUNDADOR = 100;
  const PLANES = { fundador: 'Fundador', basico: 'Básico', premium: 'Premium' };
  const fechaCorta = f => f ? new Date(f + 'T00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }) : '';
  async function clientes() {
    $('cl-lista').innerHTML = '<p class="muted">Cargando…</p>';
    const { data, error } = await sb.rpc('admin_clientes_activos');
    if (error) { console.warn(error); $('cl-lista').innerHTML = '<p class="err">No se pudo cargar la lista de clientes.</p>'; return; }
    const lista = data || [];
    const fundadores = lista.filter(c => c.plan === 'fundador').length;
    const practicando = lista.filter(c => c.dias_activos_7d > 0).length;
    $('cl-n').textContent = lista.length;
    $('cl-resumen').innerHTML = `<span class="chip">${lista.length} con plan vigente</span><span class="chip">Cupos fundador: ${fundadores} de ${CUPOS_FUNDADOR} (quedan ${Math.max(CUPOS_FUNDADOR - fundadores, 0)})</span><span class="chip">${practicando} practicaron esta semana</span>`;
    if (!lista.length) { $('cl-lista').innerHTML = '<p class="muted">Todavía no hay clientes con plan activo.</p>'; return; }
    $('cl-lista').innerHTML = '<div class="tabla"><table><thead><tr><th>Cliente</th><th>Plan</th><th>Vence</th><th>Práctica</th><th></th></tr></thead><tbody>' +
      lista.map(c => {
        const wa = String(c.whatsapp || '').replace(/\D/g, '');
        const alerta = c.dias_restantes <= 15 ? ` <span class="chip low">${c.dias_restantes} días</span>` : '';
        const practica = c.respondidas
          ? `${c.respondidas} respuestas · ${Math.round(c.aciertos / c.respondidas * 100)}% bien<br><span class="muted small">Última: ${esc(fechaCorta(c.ultima_practica))} · ${c.dias_activos_7d} de 7 días</span>`
          : '<span class="muted">Aún no practica</span>';
        return `<tr><td><b>${esc(c.nombre || '(sin nombre)')}</b><br><span class="muted small">${esc(verCorreo(c.correo))}</span></td>
          <td>${esc(PLANES[c.plan] || c.plan)}<br><span class="muted small">${c.convocatoria_id === 'icfes-saber11' ? 'Saber 11' : 'Procuraduría'}</span></td>
          <td>${esc(fechaCorta(c.vence))}${alerta}</td><td>${practica}</td>
          <td>${wa ? `<a class="btn ghost" style="min-height:36px;padding:0 12px" target="_blank" rel="noopener" href="https://wa.me/${esc(wa)}">WhatsApp</a>` : ''}</td></tr>`;
      }).join('') + '</tbody></table></div>';
  }
  // ---------- Registrados sin plan ----------
  function mensajeSinPlan(c) {
    const fundador = FUNDADOR(), link = linkPago();
    if (c.diag_convocatoria === 'icfes-saber11') return `Hola ${nombreDe(c)} 👋 Te escribo de Elegible. Vi que creaste tu cuenta en la app y que hiciste el diagnóstico Saber 11. ¿Quieres que te cuente cómo seguir con tu preparación?`;
    return `Hola ${nombreDe(c)} 👋 Te escribo de Elegible. Vi que creaste tu cuenta en la app.\n\n` +
      'Con el plan Procuraduría tienes tu plan de estudio semana a semana, 15 preguntas diarias con explicación y simulacros con tiempo.\n\n' +
      (fundador ? `Vale ${PRECIO} hasta el 31 de diciembre; desde el 1 de enero será ${PRECIO_NORMAL}.` : `Vale ${PRECIO_NORMAL}.`) +
      (link ? `\n\nPuedes pagar aquí: ${link}\nMe envías el comprobante por este chat y activo tu cuenta.` : '\n\n¿Te envío el enlace de pago?') +
      '\n\nSi tienes alguna duda, con gusto te la resuelvo.';
  }
  async function sinPlan() {
    const { data, error } = await sb.rpc('admin_registrados_sin_plan');
    const nm = await sb.rpc('admin_no_contactar'); if (!nm.error) NOMAS = new Set(nm.data || []);
    if (error) { console.warn(error); $('sp-lista').innerHTML = '<p class="err">No se pudo cargar la lista de registrados.</p>'; return; }
    const lista = data || [];
    $('sp-n').textContent = lista.filter(c => !c.plan_otro_correo).length;
    if (!lista.length) { $('sp-lista').innerHTML = '<p class="muted">Todos los registrados tienen plan activo.</p>'; return; }
    $('sp-lista').innerHTML = '<div class="tabla"><table><thead><tr><th>Persona</th><th>Se registró</th><th>Diagnóstico</th></tr></thead><tbody>' +
      lista.map(c => {
        const wa = waNum(digitos(c));
        const nota = c.plan_otro_correo ? '<br><span class="small"><b>Ya tiene plan con otro correo</b></span>' : c.plan_vencido ? '<br><span class="small"><b>Tuvo un plan antes</b></span>' : '';
        const accion = c.plan_otro_correo ? '' : pidioNo(c) ? `<br><span class="small"><b>${AVISO_NO}</b></span>` : !wa ? '<br><span class="muted small">Sin WhatsApp</span>' : !c.acepta_whatsapp ? '<br><span class="muted small">No aceptó mensajes</span>'
          : `<br><a class="btn ghost" style="min-height:44px;padding:0 14px;width:auto;margin-top:6px" target="_blank" rel="noopener" href="https://wa.me/${esc(wa)}?text=${encodeURIComponent(mensajeSinPlan(c))}">Escribirle</a>`;
        return `<tr><td><b>${esc(c.nombre || '(sin nombre)')}</b><br><span class="muted small">${esc(verCorreo(c.correo))}</span>${nota}${accion}</td><td>${esc(fmtF(c.creado))}<br><span class="muted small">${hace(c.creado)}</span></td>
          <td>${c.puntaje == null ? '<span class="muted">No lo ha hecho</span>' : `<b>${Math.round(c.puntaje)}</b> de ${c.diag_convocatoria === 'icfes-saber11' ? '500 · Saber 11' : '100'}`}</td></tr>`;
      }).join('') + '</tbody></table></div>';
  }
  $('cl-actualizar').addEventListener('click', () => { clientes(); sinPlan(); experiencias(); });

  // ---------- Experiencias ----------
  async function experiencias() {
    const { data, error } = await sb.rpc('admin_experiencias');
    if (error) { console.warn(error); $('x-lista').innerHTML = '<p class="err">No se pudieron cargar las experiencias.</p>'; return; }
    const lista = data || [], pub = x => x.autoriza && !x.es_prueba;
    $('x-n').textContent = lista.filter(pub).length + ' para publicar';
    if (!lista.length) { $('x-lista').innerHTML = '<p class="muted">Todavía nadie ha contado su experiencia.</p>'; return; }
    $('x-lista').innerHTML = lista.map((x, k) => {
      const est = x.es_prueba ? '<span class="est medio">Prueba tuya: no publicar</span>' : x.autoriza ? '<span class="est ok">Autorizada</span>' : x.retirado_en ? '<span class="est alerta">Autorización retirada: no publicar</span>' : '<span class="est medio">Privada: no publicar</span>';
      return `<div class="e"><div class="cab"><b>${esc(x.nombre || verCorreo(x.correo))}</b>${est}</div>
        <div class="estrellas" role="img" aria-label="${x.calificacion} de 5">${'★'.repeat(x.calificacion)}${'☆'.repeat(5 - x.calificacion)}</div>
        <p style="white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 6px">${esc(x.texto)}</p>
        <p class="muted small" style="margin:0">Firma: <b>${esc(x.firma)}</b> · ${esc(fmtF(x.autoriza ? x.autorizado_en : x.actualizado))} · ${x.respondidas} respuestas en la práctica</p>
        ${pub(x) ? `<div class="acciones"><button class="btn ghost" type="button" data-x="${k}">Copiar para publicar</button></div>` : ''}</div>`;
    }).join('');
    $('x-lista').querySelectorAll('[data-x]').forEach(b => b.addEventListener('click', async () => {
      const x = lista[+b.dataset.x];
      try { await navigator.clipboard.writeText(`«${x.texto}»\n— ${x.firma}`); b.textContent = 'Copiado'; } catch (e) { b.textContent = 'No se pudo copiar'; }
    }));
  }

  return async function abrir() {
    if (!listo) { listo = true; await cargarBanco(); }
    clientes(); sinPlan(); experiencias(); recientes(); embudo();
  };
}
