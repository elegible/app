// Conversaciones del bot de WhatsApp (solo administradores).
// Lee clientes_whatsapp y mensajes_whatsapp; Supabase solo lo permite si el perfil tiene rol admin.

const ADMIN_WA = '573153108203';
const ESTADOS = {
  atencion_humana: ['Pide atención', 'alerta'],
  nuevo: ['Nuevo', ''],
  semana1_enviada: ['Semana 1 enviada', ''],
  pago_pendiente: ['Pago pendiente', 'medio'],
  pagado: ['Pagado', 'ok'],
  plan_enviado: ['Plan enviado', 'ok']
};
const ORDEN = ['atencion_humana', 'nuevo', 'semana1_enviada', 'pago_pendiente', 'pagado', 'plan_enviado'];
// Captura por menú del bot: en qué paso va quien llegó sin diagnóstico.
const PASOS = { menu: 'En el menú', pide_cargo: 'Falta el cargo', pide_convocatoria: 'Falta la convocatoria', sel_cargo: 'Falta el cargo', sel_codigo: 'Falta el código del cargo', sel_conv: 'Falta la convocatoria' };
// Inscrito confirmado: su número está en la lista oficial de convocatorias.
const inscrito = c => /^\d{1,3}$/.test(c.numero_convocatoria || '');
const noInscrito = c => c.paso_bot === 'no_inscrito';
const INTERES = { diagnostico: 'Eligió diagnóstico', plan: 'Eligió plan' };
const pago = c => ['pagado', 'plan_enviado'].includes(c.estado) || !!c.pago_aprobado_en;
const enCaptura = c => !!PASOS[c.paso_bot];

export function iniciarBot(sb, $, esc) {
  let CLIENTES = [], filtro = 'todos', abierto = null, reloj = null;

  const hace = f => {
    if (!f) return '';
    const m = Math.floor((Date.now() - new Date(f)) / 6e4);
    if (m < 1) return 'ahora';
    if (m < 60) return 'hace ' + m + ' min';
    const h = Math.floor(m / 60);
    if (h < 24) return 'hace ' + h + (h === 1 ? ' hora' : ' horas');
    const d = Math.floor(h / 24);
    return 'hace ' + d + (d === 1 ? ' día' : ' días');
  };
  const hora = f => new Date(f).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  const tel = w => { const d = String(w || ''); return d.startsWith('57') && d.length === 12 ? d.slice(2, 5) + ' ' + d.slice(5, 8) + ' ' + d.slice(8) : d; };
  const estado = e => ESTADOS[e] || [e || '—', ''];
  const badge = e => `<span class="est ${estado(e)[1]}">${esc(estado(e)[0])}</span>`;
  // Cargo, convocatoria y opción del menú; en captura, el paso donde va.
  const datos = c => [
    c.cargo,
    c.numero_convocatoria ? 'conv. ' + c.numero_convocatoria : '',
    INTERES[c.interes] || '',
    enCaptura(c) ? PASOS[c.paso_bot] : '',
    noInscrito(c) ? 'No está inscrito en el concurso' : ''
  ].filter(Boolean).map(esc).join(' · ');

  async function cargar() {
    const caja = $('b-lista');
    const { data, error } = await sb.from('clientes_whatsapp')
      .select('id,whatsapp,nombre,estado,diagnostico_id,referencia_pago,semana1_enviada_en,pago_aprobado_en,plan_enviado_en,ultimo_mensaje_en,creado,cargo,numero_convocatoria,interes,paso_bot')
      .order('ultimo_mensaje_en', { ascending: false, nullsFirst: false }).limit(300);
    if (error) { console.warn(error); caja.innerHTML = '<p class="err">No se pudieron leer las conversaciones. Revisa que tu perfil sea administrador.</p>'; return; }
    CLIENTES = data || [];
    pintar();
    if (abierto) abrir(abierto, true);
  }

  function pintar() {
    const conteo = {}; CLIENTES.forEach(c => conteo[c.estado] = (conteo[c.estado] || 0) + 1);
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const nuevosHoy = CLIENTES.filter(c => new Date(c.creado) >= hoy).length;
    const atencion = conteo.atencion_humana || 0;
    const nCaptura = CLIENTES.filter(enCaptura).length, nPago = CLIENTES.filter(pago).length, nInsc = CLIENTES.filter(inscrito).length, nNo = CLIENTES.filter(noInscrito).length;

    $('b-resumen').innerHTML =
      `<button class="chip${filtro === 'todos' ? ' sel' : ''}" data-f="todos">Todos ${CLIENTES.length}</button>` +
      (nPago ? `<button class="chip${filtro === 'pagaron' ? ' sel' : ''}" data-f="pagaron">Clientes que pagaron ${nPago}</button>` : '') +
      (nCaptura ? `<button class="chip${filtro === 'captura' ? ' sel' : ''}" data-f="captura">En captura ${nCaptura}</button>` : '') +
      (nInsc ? `<button class="chip${filtro === 'inscritos' ? ' sel' : ''}" data-f="inscritos">Inscritos ${nInsc}</button>` : '') +
      (nNo ? `<button class="chip${filtro === 'noinsc' ? ' sel' : ''}" data-f="noinsc">No inscritos ${nNo}</button>` : '') +
      ORDEN.filter(e => conteo[e] && e !== 'pagado' && e !== 'plan_enviado').map(e => `<button class="chip${filtro === e ? ' sel' : ''}${e === 'atencion_humana' ? ' low' : ''}" data-f="${e}">${esc(estado(e)[0])} ${conteo[e]}</button>`).join('') +
      `<span class="muted small" style="align-self:center">· ${nuevosHoy} ${nuevosHoy === 1 ? 'nuevo' : 'nuevos'} hoy</span>`;
    $('b-resumen').querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => { filtro = b.dataset.f; pintar(); }));
    $('b-n').textContent = atencion ? atencion + ' pide' + (atencion === 1 ? '' : 'n') + ' atención' : (CLIENTES.length ? 'al día' : '');
    $('b-n').classList.toggle('low', !!atencion);

    let lista = filtro === 'todos' ? CLIENTES.slice() : filtro === 'captura' ? CLIENTES.filter(enCaptura) : filtro === 'pagaron' ? CLIENTES.filter(pago) : filtro === 'inscritos' ? CLIENTES.filter(inscrito) : filtro === 'noinsc' ? CLIENTES.filter(noInscrito) : CLIENTES.filter(c => c.estado === filtro);
    // Quien pide atención va primero; luego por último mensaje.
    lista.sort((a, b) => (b.estado === 'atencion_humana') - (a.estado === 'atencion_humana') || (filtro === 'pagaron' ? new Date(b.pago_aprobado_en || 0) - new Date(a.pago_aprobado_en || 0) : new Date(b.ultimo_mensaje_en || 0) - new Date(a.ultimo_mensaje_en || 0)));

    $('b-lista').innerHTML = lista.length ? '<div class="tabla"><table><thead><tr><th>Cliente</th><th>Estado</th><th>Último mensaje</th></tr></thead><tbody>' +
      lista.map(c => `<tr class="click${abierto === c.id ? ' sel' : ''}" data-id="${esc(c.id)}">
        <td><b>${esc(c.nombre || 'Sin nombre')}</b>${c.whatsapp === ADMIN_WA ? ' <span class="muted small">(usted)</span>' : ''}<div class="muted small">${esc(tel(c.whatsapp))}${c.diagnostico_id ? '' : ' · sin diagnóstico'}</div>${datos(c) ? `<div class="small">${datos(c)}</div>` : ''}${pago(c) ? `<div class="small"><b>${c.pago_aprobado_en ? 'Pagó: ' + esc(hora(c.pago_aprobado_en)) : 'Pagó (sin fecha registrada)'}</b><br>${c.plan_enviado_en ? 'Plan enviado: ' + esc(hora(c.plan_enviado_en)) : 'El bot no le ha enviado el plan'}</div>` : ''}</td>
        <td>${badge(c.estado)}</td>
        <td class="muted small">${esc(hace(c.ultimo_mensaje_en))}</td></tr>`).join('') + '</tbody></table></div>'
      : '<p class="muted">' + (CLIENTES.length ? 'Nadie en este estado.' : 'Todavía nadie le ha escrito al bot.') + '</p>';
    $('b-lista').querySelectorAll('tr[data-id]').forEach(tr => tr.addEventListener('click', () => abrir(tr.dataset.id)));
  }

  async function abrir(id, silencioso) {
    abierto = id;
    const c = CLIENTES.find(x => x.id === id); if (!c) return;
    const caja = $('b-chat');
    if (!silencioso) { caja.classList.remove('hidden'); caja.innerHTML = '<p class="muted">Cargando conversación…</p>'; pintar(); }
    const { data, error } = await sb.from('mensajes_whatsapp').select('direccion,contenido,creado').eq('cliente_id', id).order('creado', { ascending: true }).limit(500);
    if (error) { caja.innerHTML = '<p class="err">No se pudo leer la conversación.</p>'; return; }
    const num = String(c.whatsapp || ''), corto = num.startsWith('57') ? num.slice(2) : num;
    const pasos = [
      ['Escribió por primera vez', c.creado],
      ['Recibió la Semana 1', c.semana1_enviada_en],
      ['Pago aprobado', c.pago_aprobado_en],
      ['Recibió el plan completo', c.plan_enviado_en]
    ].filter(p => p[1]).map(p => `${esc(p[0])}: ${esc(hora(p[1]))}`).join(' · ');

    caja.innerHTML = `<div class="cab"><div><h2 style="margin:0">${esc(c.nombre || 'Sin nombre')}</h2>
        <div class="muted small">${esc(tel(c.whatsapp))} · ${badge(c.estado)} · código ${esc(c.referencia_pago || '')}</div>${datos(c) ? `<div class="small">${datos(c)}</div>` : ''}</div>
        <button class="link" type="button" id="b-cerrar">Cerrar</button></div>
      ${pasos ? `<p class="muted small">${pasos}</p>` : ''}
      <div class="acciones">
        <a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/${esc(num)}">Escribirle desde mi WhatsApp</a>
        ${['pagado', 'plan_enviado'].includes(c.estado) ? '' : `<button class="btn ghost" type="button" id="b-pago">Copiar comando PAGO</button>`}
        ${c.estado === 'atencion_humana' ? '<button class="btn" type="button" id="b-atendido">Marcar como atendido</button>' : ''}
      </div>
      <p class="muted small" id="b-aviso"></p>
      <div class="hilo">${(data || []).map(m => {
        const largo = (m.contenido || '').length > 600;
        const txt = esc(m.contenido || '');
        return `<div class="msj ${m.direccion === 'entrante' ? 'cli' : 'bot'}"><div class="quien">${m.direccion === 'entrante' ? esc(c.nombre || 'Cliente') : 'Bot Elegible'} · ${esc(hora(m.creado))}</div>
          ${largo ? `<details><summary>${esc((m.contenido || '').slice(0, 220))}… <b>ver todo</b></summary><div class="txt">${txt}</div></details>` : `<div class="txt">${txt}</div>`}</div>`;
      }).join('') || '<p class="muted">Sin mensajes.</p>'}</div>`;

    $('b-cerrar').addEventListener('click', () => { abierto = null; caja.classList.add('hidden'); pintar(); });
    const bp = $('b-pago');
    if (bp) bp.addEventListener('click', async () => {
      const cmd = 'PAGO ' + corto;
      try { await navigator.clipboard.writeText(cmd); $('b-aviso').textContent = `Copiado: "${cmd}". Verifica el pago en Wompi y envíalo desde tu WhatsApp al bot (300 138 7025).`; }
      catch (e) { $('b-aviso').textContent = `Escríbele al bot (300 138 7025) desde tu WhatsApp: ${cmd}`; }
    });
    const ba = $('b-atendido');
    if (ba) ba.addEventListener('click', async () => {
      ba.disabled = true;
      const { error: err } = await sb.rpc('admin_cliente_atendido', { p_id: c.id });
      if (err) { console.warn(err); ba.disabled = false; $('b-aviso').textContent = 'No se pudo actualizar. Intenta de nuevo.'; return; }
      cargar();
    });
    if (!silencioso) caja.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  $('b-actualizar').addEventListener('click', cargar);

  return function abrirSeccion() {
    cargar();
    clearInterval(reloj);
    // Se actualiza sola cada minuto mientras el panel está abierto.
    reloj = setInterval(() => { if (!$('v-leads').classList.contains('hidden')) cargar(); }, 60000);
  };
}
