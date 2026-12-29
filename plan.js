// "Mi plan": muestra en la app la Semana 1 y el plan completo que se le enviaron al cliente.
const MES = { ene: 0, feb: 1, mar: 2, abr: 3, may: 4, jun: 5, jul: 6, ago: 7, sep: 8, oct: 9, nov: 10, dic: 11 };

// Deja solo el contenido del plan: quita el saludo del chat y el cierre
export function cuerpo(t) {
  if (!t) return '';
  let c = String(t).replace(/\r/g, '');
  const i = c.search(/\[PDF enviado:[^\]]*\]/); if (i >= 0) c = c.slice(i).replace(/^\[[^\]]*\]\s*/, '');
  const f = c.lastIndexOf('\n---\n'); if (f > 0) c = c.slice(0, f);
  return c.replace(/^\*(SEMANA 1|PLAN COMPLETO)[^\n]*\*\s*/i, '').trim();
}
// Parte el texto en secciones por sus títulos: *Título*
export function secciones(t) {
  const out = []; let s = { titulo: '', lineas: [] };
  t.split('\n').forEach(l => {
    const m = l.trim().match(/^\*([^*]+)\*$/);
    if (m) { if (s.titulo || s.lineas.some(x => x.trim())) out.push(s); s = { titulo: m[1].trim(), lineas: [] }; } else s.lineas.push(l);
  });
  out.push(s); return out;
}
function inicio(rango, hoy) {   // "28 dic – 3 ene" o "4 – 10 ene"
  const m = rango.toLowerCase().match(/(\d{1,2})\s*([a-z]{3})?[a-z.]*\s*[–-]\s*\d{1,2}\s*([a-z]{3})/); if (!m) return null;
  const mes = MES[m[2] || m[3]]; if (mes == null) return null;
  const ops = [hoy.getFullYear() - 1, hoy.getFullYear(), hoy.getFullYear() + 1].map(a => new Date(a, mes, +m[1]));
  return ops.sort((a, b) => Math.abs(a - hoy) - Math.abs(b - hoy))[0];
}
export function semanas(t, hoy = new Date()) {
  const out = [];
  t.split('\n').forEach(l => {
    const m = l.replace(/\*/g, '').trim().match(/^[•-]?\s*Semana (\d{1,2})\s*\(([^)]+)\)\s*[–:-]\s*(.+)$/); if (!m) return;
    let r = m[3], fase = '', meta = '', sim = '';
    const f = r.match(/^(Bases|Práctica|Afinamiento)\s*[–:-]\s*/i); if (f) { fase = f[1]; r = r.slice(f[0].length); }
    const s = r.match(/\s*[–-]\s*Simulacro:\s*(.+)$/i); if (s) { sim = s[1].trim(); r = r.slice(0, s.index); }
    const g = r.match(/\s*[–-]\s*Meta:\s*(.+)$/i); if (g) { meta = g[1].trim(); r = r.slice(0, g.index); }
    out.push({ n: +m[1], fechas: m[2].trim(), fase, tema: r.trim(), meta, sim, desde: inicio(m[2], hoy) });
  });
  return out;
}

export function iniciarPlan(sb, $, esc, ver, volver, waAyuda) {
  let d = null, hechos = new Set(), sem = [], actual = 1;
  const mayus = t => t ? t[0].toUpperCase() + t.slice(1) : '';
  const corto = t => { const x = t.split(/:|\(/)[0].trim(); return x.length > 60 ? x.slice(0, 57).replace(/\s+\S*$/, '') + '…' : mayus(x); };
  const rico = t => esc(t).replace(/\*([^*]+)\*/g, '<b>$1</b>');
  const parrafos = ls => {
    let h = '', ul = false;
    ls.forEach(l => {
      const x = l.trim(), b = x.match(/^[•-]\s+(.*)$/);
      if (b) { if (!ul) { h += '<ul>'; ul = true; } h += `<li>${rico(b[1])}</li>`; return; }
      if (ul) { h += '</ul>'; ul = false; }
      if (x) h += `<p>${rico(x)}</p>`;
    });
    return h + (ul ? '</ul>' : '');
  };
  const casilla = (k, t) => `<label class="hecho"><input type="checkbox" data-k="${k}"${hechos.has(k) ? ' checked' : ''}><span>${t}</span></label>`;

  async function cargar() {
    const { data, error } = await sb.rpc('mi_plan');
    if (error) throw error;
    d = data; hechos = new Set((d && d.hechos) || []);
    sem = d ? semanas(cuerpo(d.plan)) : [];
    const hoy = new Date(); actual = d && d.semana1 ? 1 : (sem[0] ? sem[0].n : 1);
    sem.forEach(s => { if (s.desde && s.desde <= hoy) actual = s.n; });
  }

  const diasHechos = () => [...hechos].filter(k => /^s1-d\d$/.test(k)).length;
  async function pintarTarjeta() {
    const c = $('c-miplan');
    try { await cargar(); } catch (e) { console.warn(e); c.innerHTML = '<h2>Tu plan de estudio<span class="dot">.</span></h2><p class="err">No pudimos cargar tu plan. Recarga la página.</p>'; c.classList.remove('hidden'); return; }
    if (!d) { c.classList.add('hidden'); return; }
    c.classList.remove('hidden');
    if (!d.semana1 && !d.plan) {
      c.innerHTML = `<h2>Tu plan de estudio<span class="dot">.</span></h2><p>Todavía no lo tenemos cargado aquí. Escríbenos y lo agregamos.</p><a class="btn ghost" href="${waAyuda}" target="_blank" rel="noopener">Pedir mi plan por WhatsApp</a>`; return;
    }
    if (d.gratis) {   // Semana 1 gratis: 7 días con casilla
      const n = diasHechos();
      c.innerHTML = `<h2>Tu plan de la Semana 1<span class="dot">.</span></h2>
      <p>Qué estudiar cada día según tu diagnóstico, y un mini simulacro de 5 preguntas.</p>
      <p class="muted small">${n ? n + ' de 7 días terminados' : 'Gratis: siete días, a tu ritmo.'}</p>
      <button class="btn" type="button" id="mp-abrir">${n ? 'Seguir mi Semana 1' : 'Abrir mi Semana 1'}</button>`;
      $('mp-abrir').addEventListener('click', abrir); return;
    }
    const s = sem.find(x => x.n === actual), total = sem.length ? sem[sem.length - 1].n : 1;
    c.innerHTML = `<h2 style="font-size:30px">Continúa tu semana ${actual}<span class="dot">.</span></h2>
      <p style="margin-bottom:4px"><b>Semana ${actual} de ${total}</b>${s ? ` <span class="muted small">${esc(s.fechas)}</span>` : ''}</p>
      <p>${s ? esc(mayus(s.tema)) : 'Tu punto de partida: qué estudiar cada día y un mini simulacro.'}</p>
      <button class="btn" type="button" id="mp-abrir">Ver mi plan y mi material</button>`;
    $('mp-abrir').addEventListener('click', abrir);
  }

  function semana1() {
    let dia = 0;
    return secciones(cuerpo(d.semana1)).map(s => {
      if (/^(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|d[ií]a \d)/i.test(s.titulo)) { dia++; return `<div class="dia">${casilla('s1-d' + dia, '<b>' + esc(s.titulo) + '</b>')}${parrafos(s.lineas)}</div>`; }
      if (/^respuestas/i.test(s.titulo)) return `<details class="resp"><summary>Ver respuestas y explicación</summary>${parrafos(s.lineas)}</details>`;
      return (s.titulo ? `<h3>${esc(s.titulo)}</h3>` : '') + parrafos(s.lineas);
    }).join('');
  }
  const bloque = (n, cab, sub, dentro) => `<details class="sem${n === actual ? ' ahora' : ''}"${n === actual ? ' open' : ''} id="mp-s${n}"><summary><span><b>Semana ${n}</b>${n === actual ? ' <span class="chip">Vas aquí</span>' : ''}<small>${cab}</small></span><i class="ok" aria-hidden="true">${hechos.has('s' + n) ? '✓' : ''}</i></summary>${sub}${dentro}${casilla('s' + n, 'Terminé esta semana')}</details>`;

  function abrir() {
    let h = '';
    if (d.semana1) h += bloque(1, 'Tu punto de partida', '', semana1());
    sem.forEach(s => {
      if (s.n === 1 && d.semana1) return;
      h += bloque(s.n, esc(s.fechas) + ' · ' + esc(corto(s.tema)), '',
        `<p>${esc(mayus(s.tema))}</p>${s.fase ? `<p><b>Fase:</b> ${esc(s.fase)}</p>` : ''}${s.meta ? `<p><b>Meta:</b> ${esc(s.meta)}</p>` : ''}${s.sim ? `<p><b>Simulacro:</b> ${esc(s.sim)}</p>` : ''}`);
    });
    const plan = cuerpo(d.plan);
    if (plan) {
      const resto = secciones(plan).filter(s => !/^semana por semana/i.test(s.titulo));
      const texto = resto.map(s => (s.titulo ? `<h3>${esc(s.titulo)}</h3>` : '') + parrafos(s.lineas)).join('');
      h += sem.length ? `<details class="sem"><summary><span><b>Rutina, fases y recomendaciones</b><small>Cómo organizar tu estudio hasta la prueba</small></span></summary>${texto}</details>`
        : `<div class="card">${secciones(plan).map(s => (s.titulo ? `<h3>${esc(s.titulo)}</h3>` : '') + parrafos(s.lineas)).join('')}</div>`;
    }
    $('mp-lista').innerHTML = h;
    $('mp-pdf').innerHTML = [['pdf_semana1', 'Descargar Semana 1 (PDF)'], ['pdf_plan', 'Descargar plan completo (PDF)']].filter(([k]) => d[k]).map(([k, t]) => `<button class="btn ghost" type="button" data-pdf="${k}">${t}</button>`).join('');
    avance(); $('mp-aviso').textContent = '';
    ver('miplan'); window.scrollTo(0, 0);
  }
  function avance() {
    if (d.gratis) { const n = diasHechos(); $('mp-avance').textContent = `${n} de 7 días terminados`; $('mp-barra').style.width = n / 7 * 100 + '%'; return; }
    const ns = [...new Set([...(d.semana1 ? [1] : []), ...sem.map(s => s.n)])], ok = ns.filter(n => hechos.has('s' + n)).length;
    $('mp-avance').textContent = `${ok} de ${ns.length} semanas terminadas`;
    $('mp-barra').style.width = Math.max(2, ok / Math.max(1, ns.length) * 100) + '%';
  }

  $('mp-lista').addEventListener('change', async e => {
    const k = e.target.dataset && e.target.dataset.k; if (!k) return;
    const si = e.target.checked; si ? hechos.add(k) : hechos.delete(k);
    const pinta = () => { const m = k.match(/^s(\d+)$/); if (m) { const o = document.querySelector('#mp-s' + m[1] + ' .ok'); if (o) o.textContent = hechos.has(k) ? '✓' : ''; } avance(); };
    pinta(); $('mp-aviso').textContent = '';
    const { error } = await sb.rpc('plan_marcar', { p_clave: k, p_hecho: si });
    if (error) { console.warn(error); si ? hechos.delete(k) : hechos.add(k); e.target.checked = !si; pinta(); $('mp-aviso').textContent = 'No se guardó. Revisa tu conexión e intenta otra vez.'; }
  });
  $('mp-pdf').addEventListener('click', async e => {
    const b = e.target.closest('[data-pdf]'); if (!b) return;
    b.disabled = true; $('mp-aviso').textContent = '';
    const nombre = b.dataset.pdf === 'pdf_plan' ? 'Plan completo - Elegible.pdf' : 'Semana 1 - Elegible.pdf';
    const { data, error } = await sb.storage.from('planes').createSignedUrl(d[b.dataset.pdf], 120, { download: nombre });
    b.disabled = false;
    if (error || !data) { console.warn(error); $('mp-aviso').textContent = 'No se pudo descargar. Intenta otra vez.'; return; }
    location.href = data.signedUrl;
  });
  $('mp-volver').addEventListener('click', volver);
  return { pintarTarjeta };
}
