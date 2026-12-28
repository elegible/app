// Ventas del panel (solo administradores). Lee admin_ventas(); Supabase solo responde si el perfil tiene rol admin.
const META = 3000000, META_FECHA = '2027-01-25';   // meta de ventas de Elegible

export function iniciarVentas(sb, $, esc) {
  const pesos = n => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO');
  const TZ = 'America/Bogota';
  const dia = f => new Date(f).toLocaleDateString('en-CA', { timeZone: TZ });   // AAAA-MM-DD en hora de Colombia
  const corta = f => new Date(f).toLocaleDateString('es-CO', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' });
  const concurso = c => c === 'icfes-saber11' ? 'Saber 11' : 'Procuraduría';
  const MOTIVO = { sin_cliente: 'No se sabe de quién es', revisar_repetido: 'Lo reportaron dos personas', cliente_ya_activo: 'El cliente ya tenía plan', revisar_saber11: 'Es de Saber 11', revisar_enlace: 'Entró por otro enlace', revisar_valor: 'El valor no coincide', revisar_antiguo: 'Pago de hace más de 7 días' };
  const cuantas = n => n + (n === 1 ? ' venta' : ' ventas');
  const suma = l => l.reduce((t, x) => t + Number(x.valor || 0), 0);

  async function cargar() {
    $('ve-error').classList.add('hidden');
    $('ve-actualizar').disabled = true;
    const { data, error } = await sb.rpc('admin_ventas');
    $('ve-actualizar').disabled = false;
    if (error || !data) {
      console.warn(error);
      $('ve-error').textContent = 'No se pudieron cargar las ventas. Revisa tu internet y toca Actualizar.';
      return $('ve-error').classList.remove('hidden');
    }
    const V = data.ventas, total = suma(V), hoy = data.hoy;
    const desde7 = new Date(Date.parse(hoy) - 6 * 864e5).toISOString().slice(0, 10);
    const sem = V.filter(x => dia(x.fecha) >= desde7), mes = V.filter(x => dia(x.fecha).slice(0, 7) === hoy.slice(0, 7));
    $('ve-total').textContent = pesos(total);
    $('ve-cuenta').textContent = cuantas(V.length) + ' en total';
    const pct = Math.min(100, Math.round(total / META * 100)), falta = META - total;
    const dias = Math.round((Date.parse(META_FECHA) - Date.parse(hoy)) / 864e5);
    $('ve-barra').style.width = pct + '%';
    $('ve-meta').textContent = `${pct}% de la meta de ${pesos(META)}`;
    $('ve-falta').textContent = falta <= 0 ? '¡Meta cumplida!'
      : dias < 0 ? `La fecha de la meta ya pasó. Faltaron ${pesos(falta)}.`
      : `Faltan ${pesos(falta)} y ${dias === 1 ? 'queda 1 día' : 'quedan ' + dias + ' días'} (25 de enero). Son unas ${Math.ceil(falta / data.precio)} ventas al precio de hoy, ${pesos(data.precio)}.`;
    const grupos = ['procuraduria', 'icfes-saber11'].map(c => { const l = V.filter(x => (x.conv === 'icfes-saber11') === (c === 'icfes-saber11')); return `<tr><td>${concurso(c)}</td><td>${l.length}</td><td>${pesos(suma(l))}</td></tr>`; }).join('');
    $('ve-resumen').innerHTML = `<table class="funnel"><thead><tr><th></th><th style="text-align:right">Ventas</th><th style="text-align:right">Valor</th></tr></thead><tbody>
      <tr><td>Últimos 7 días</td><td>${sem.length}</td><td>${pesos(suma(sem))}</td></tr><tr><td>Este mes</td><td>${mes.length}</td><td>${pesos(suma(mes))}</td></tr>${grupos}</tbody></table>`;
    $('ve-revisar').classList.toggle('hidden', !data.revisar.length);
    $('ve-revisar-n').textContent = data.revisar.length;
    $('ve-revisar-lista').innerHTML = data.revisar.map(r => `<div class="act"><b>${pesos(r.valor)}</b> · ${esc(corta(r.fecha))}<br><span class="espera">${esc(MOTIVO[r.motivo] || r.motivo)}</span><br><span class="muted small">Transacción ${esc(r.tx)}</span></div>`).join('');
    $('ve-lista').innerHTML = V.length ? V.map(x => {
      const wa = /[a-z]/i.test(x.whatsapp || '') ? '' : String(x.whatsapp || '').replace(/\D/g, '');
      return `<div class="seg"><div class="quien"><b>${esc(x.nombre || '(sin nombre)')}</b> · ${pesos(x.valor)}${x.estimado ? '*' : ''}<br>
        <span class="muted small">${esc(corta(x.fecha))} · ${concurso(x.conv)}</span><br>
        ${x.con_acceso ? '<span class="hecho small">Con acceso a la app</span>' : '<span class="espera">Pagó, pero aún no tiene acceso en la app</span>'}</div>
        ${wa ? `<a class="btn ghost" style="width:auto;min-height:44px;padding:0 14px" target="_blank" rel="noopener" href="https://wa.me/${esc(wa.length === 10 ? '57' + wa : wa)}">WhatsApp</a>` : ''}</div>`;
    }).join('') + (V.some(x => x.estimado) ? '<p class="muted small" style="margin-top:10px">* Valor calculado con el precio vigente ese día, porque el monto del pago no quedó registrado.</p>' : '')
      : '<p class="muted">Todavía no hay ventas registradas.</p>';
  }
  $('ve-actualizar').addEventListener('click', cargar);
  return cargar;
}
