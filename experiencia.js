// Experiencia del cliente: la escribe, elige cómo firmar y autoriza (o no) su publicación.
// Se guarda en Supabase (experiencias); la autorización se puede retirar en cualquier momento.
export function iniciarExperiencia(sb, $, esc) {
  const caja = $('c-experiencia');
  let D = null, nota = 0;
  const estrellas = n => '★'.repeat(n) + '☆'.repeat(5 - n);
  const fecha = f => new Date(f).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
  const mensaje = err => /fetch|network/i.test(err.message || '') ? 'No hay conexión. Revisa tu internet e inténtalo de nuevo.' : (err.code === 'P0001' && err.message) || 'No se pudo guardar. Inténtalo de nuevo en un momento.';

  function resumen(aviso) {
    const e = D.experiencia;
    if (!e) {
      caja.innerHTML = `<h2>Tu experiencia<span class="dot">.</span></h2>
        <p class="muted">¿Cómo te ha ido con Elegible? Cuéntalo en pocas líneas. Tú decides si lo podemos publicar.</p>
        <button class="btn ghost" id="ex-abrir" type="button">Contar mi experiencia</button>`;
    } else {
      caja.innerHTML = `<h2>Tu experiencia<span class="dot">.</span></h2>
        ${aviso ? `<p class="ok" role="status">${esc(aviso)}</p>` : ''}
        <p class="estrellas" role="img" aria-label="${e.calificacion} de 5">${estrellas(e.calificacion)}</p>
        <p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(e.texto)}</p>
        <p class="muted small">Firma: ${esc(e.firma)}</p>
        <p><span class="pill">${e.autoriza ? 'Autorizaste publicarla' : 'Privada: solo la ve Elegible'}</span></p>
        ${e.autoriza ? `<p class="muted small">Autorizada el ${fecha(e.autorizado_en)}.</p>` : ''}
        <button class="btn ghost" id="ex-abrir" type="button">Editar</button>
        ${e.autoriza ? '<p style="margin:8px 0 0"><button class="link" id="ex-retirar" type="button">Retirar mi autorización</button></p>' : ''}
        <p class="err hidden" id="e-ex" role="alert"></p>`;
    }
    $('ex-abrir').addEventListener('click', formulario);
    if ($('ex-retirar')) $('ex-retirar').addEventListener('click', async ev => {
      ev.target.disabled = true;
      const { data, error } = await sb.rpc('retirar_experiencia');
      if (error) { ev.target.disabled = false; $('e-ex').textContent = mensaje(error); $('e-ex').classList.remove('hidden'); return; }
      D = data; resumen('Listo: retiraste tu autorización. Ya no la usaremos en publicaciones nuevas y retiraremos las que estén en nuestra página y redes.');
    });
  }

  function formulario() {
    const e = D.experiencia || {};
    nota = e.calificacion || 0;
    const modo = e.nombre_publico || 'inicial', F = D.firmas;
    caja.innerHTML = `<h2>Tu experiencia<span class="dot">.</span></h2>
      <form id="f-ex" novalidate>
        <div role="radiogroup" aria-label="Calificación de 1 a 5" class="notas">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="nota" role="radio" data-n="${n}" aria-label="${n} de 5">★</button>`).join('')}</div>
        <label>¿Cómo te ha ido con Elegible?<textarea id="ex-texto" rows="5" maxlength="600" placeholder="Qué te ha servido, qué ha cambiado en tu forma de estudiar, qué mejorarías…">${esc(e.texto || '')}</textarea></label>
        <p class="muted small" id="ex-cuenta" style="margin:-8px 0 0"></p>
        <label>¿Cómo quieres firmar?<select id="ex-firma">
          <option value="inicial">${esc(F.inicial)}</option><option value="completo">${esc(F.completo)} (nombre completo)</option><option value="anonimo">Sin mi nombre: ${esc(F.anonimo)}</option></select></label>
        <label class="check"><input type="checkbox" id="ex-ok"><span>${esc(D.texto_autorizacion)} <a href="https://elegible.github.io/elegible/privacidad.html" target="_blank" rel="noopener">Política de datos</a></span></label>
        ${e.autoriza ? '<p class="muted small" style="margin:0"><b>Tu autorización anterior era para el texto que tenías.</b> Si quieres que publiquemos esta versión, marca la casilla de nuevo.</p>' : ''}
        <p class="muted small" style="margin:0">Si no marcas la casilla, tu mensaje queda privado y solo lo lee el equipo de Elegible.</p>
        <p class="err hidden" id="e-ex" role="alert"></p>
        <button class="btn" type="submit">Guardar</button>
        <button class="link" type="button" id="ex-cancelar">Cancelar</button>
      </form>`;
    $('ex-firma').value = modo;
    const pintar = () => caja.querySelectorAll('.nota').forEach(b => { const n = +b.dataset.n; b.classList.toggle('on', n <= nota); b.setAttribute('aria-checked', n === nota); });
    const contar = () => { $('ex-cuenta').textContent = `${$('ex-texto').value.length} de 600 caracteres`; };
    const fallo = t => { $('e-ex').textContent = t; $('e-ex').classList.toggle('hidden', !t); };
    caja.querySelectorAll('.nota').forEach(b => b.addEventListener('click', () => { nota = +b.dataset.n; pintar(); fallo(''); }));
    $('ex-texto').addEventListener('input', () => { contar(); fallo(''); });
    $('ex-cancelar').addEventListener('click', () => resumen());
    pintar(); contar();
    $('f-ex').addEventListener('submit', async ev => {
      ev.preventDefault();
      const texto = $('ex-texto').value.trim();
      if (!nota) return fallo('Elige una calificación de 1 a 5 estrellas.');
      if (texto.length < 20) return fallo('Cuéntanos un poco más: mínimo 20 caracteres.');
      fallo('');
      const btn = ev.target.querySelector('[type=submit]'); btn.disabled = true;
      const { data, error } = await sb.rpc('guardar_experiencia', { p_texto: texto, p_calificacion: nota, p_nombre_publico: $('ex-firma').value, p_autoriza: $('ex-ok').checked });
      btn.disabled = false;
      if (error) { console.warn(error); return fallo(mensaje(error)); }
      D = data; resumen('¡Gracias! Guardamos tu experiencia.');
    });
  }

  return async function pintar() {
    const { data, error } = await sb.rpc('mi_experiencia');
    if (error || !data || !data.puede) { if (error) console.warn(error); caja.classList.add('hidden'); return; }
    D = data; resumen(); caja.classList.remove('hidden');
  };
}
