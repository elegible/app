// Panel de leads del diagnóstico (solo administradores).
// Lee las tablas diagnosticos y eventos; Supabase solo lo permite si el perfil tiene rol admin.

const BANCO_URL = 'https://elegible.github.io/elegible/index.html';
const PASOS = [
  ['visita', 'Entraron a la página'], ['inicio', 'Empezaron el diagnóstico'],
  ['checkpoint', 'Terminaron las 12 preguntas'], ['wa_rapido', 'Pidieron el puntaje rápido por WhatsApp'],
  ['datos', 'Siguieron con las 36 restantes'], ['avance24', 'Llegaron a la pregunta 24'],
  ['fin_preguntas', 'Terminaron las 48'], ['contacto', 'Dejaron su WhatsApp']
];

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

  async function recientes() {
    $('l-recientes').innerHTML = '<p class="muted">Cargando…</p>';
    const { data, error } = await sb.from('diagnosticos').select('*').order('creado', { ascending: false }).limit(300);
    if (error) { console.warn(error); $('l-recientes').innerHTML = errorLectura; return; }
    CACHE = data || [];
    if (!CACHE.length) { $('l-recientes').innerHTML = '<p class="muted">Todavía no hay diagnósticos guardados.</p>'; return; }
    $('l-recientes').innerHTML = '<div class="tabla"><table><thead><tr><th>Fecha</th><th>Nombre</th><th>WhatsApp</th><th>Diagnóstico</th><th>Puntaje</th><th>Área más baja</th></tr></thead><tbody>' +
      CACHE.slice(0, 40).map((r, k) => {
        const x = json(r.respuestas), detalle = r.convocatoria_id === 'icfes-saber11' ? 'Saber 11 · cal. ' + (x.calendario || '') : (x.cargo || '').split(' · ')[0];
        return `<tr class="click" data-k="${k}"><td>${esc(fmtF(r.creado))}</td><td>${esc(r.nombre)}</td><td>${esc(r.whatsapp)}</td><td>${esc(detalle)}</td><td><b>${esc(Math.round(r.puntaje_total))}</b></td><td>${esc(masBaja(json(r.puntaje_por_eje)))}</td></tr>`;
      }).join('') + '</tbody></table></div>';
    $('l-recientes').querySelectorAll('tr.click').forEach(tr => tr.addEventListener('click', () => mostrar([CACHE[+tr.dataset.k]])));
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
    const wa = String(r.whatsapp || '').replace(/\D/g, '');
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

  async function embudo() {
    $('l-embudo').innerHTML = '<p class="muted">Cargando…</p>';
    const desde = new Date(Date.now() - 7 * 864e5).toISOString();
    const { data, error } = await sb.from('eventos').select('tipo,sesion,pregunta,src').gte('creado', desde).limit(50000);
    if (error) { console.warn(error); $('l-embudo').innerHTML = errorLectura; return; }
    const set = {}, src = {};
    (data || []).forEach(e => {
      const k = e.tipo === 'avance' ? 'avance' + e.pregunta : e.tipo;
      (set[k] = set[k] || new Set()).add(e.sesion);
      if (e.tipo === 'visita') { const s = e.src || 'directo'; (src[s] = src[s] || new Set()).add(e.sesion); }
    });
    const base = set.visita ? set.visita.size : 0;
    if (!base) { $('l-embudo').innerHTML = '<p class="muted">Sin visitas registradas en los últimos 7 días.</p>'; return; }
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
  $('l-actualizar').addEventListener('click', () => { recientes(); embudo(); });

  return async function abrir() {
    if (!listo) { listo = true; await cargarBanco(); }
    recientes(); embudo();
  };
}
