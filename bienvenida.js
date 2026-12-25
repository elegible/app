// Video de bienvenida de Eli en la portada: arranca en silencio, con subtítulos, y se puede escuchar, pausar o cerrar.
const CLAVE = 'elegible-bienvenida', VIDEO = 'bienvenida.mp4?v=1';

export function iniciarBienvenida($) {
  const caja = document.querySelector('.portada'), v = $('eli-v');
  let pausaUsuario = false, porScroll = false, vista = false;
  const leer = () => { try { return localStorage.getItem(CLAVE); } catch (e) { return null; } };
  const guardar = x => { try { x ? localStorage.setItem(CLAVE, x) : localStorage.removeItem(CLAVE); } catch (e) {} };
  const botones = () => {
    $('eli-voz').textContent = v.muted ? 'Escuchar a Eli' : 'Quitar el sonido';
    $('eli-pausa').textContent = v.ended ? 'Ver de nuevo' : v.paused ? 'Seguir' : 'Pausar';
  };
  const mostrar = () => { if (!v.src) v.src = VIDEO; caja.classList.add('con-video'); };
  const cerrar = () => { v.pause(); caja.classList.remove('con-video'); };
  const reproducir = () => { pausaUsuario = porScroll = false; const p = v.play(); return p ? p.then(botones) : Promise.resolve(botones()); };

  ['play', 'pause', 'ended', 'volumechange'].forEach(e => v.addEventListener(e, botones));
  v.addEventListener('error', cerrar);   // si el video no carga, queda la foto

  $('eli-voz').addEventListener('click', () => {
    if (v.muted) { v.muted = false; v.currentTime = 0; reproducir().catch(() => { v.muted = true; botones(); }); }   // la voz empieza desde el saludo
    else { v.muted = true; botones(); }
  });
  $('eli-pausa').addEventListener('click', () => { if (v.paused || v.ended) reproducir().catch(botones); else { pausaUsuario = true; v.pause(); } });
  $('eli-cerrar').addEventListener('click', () => { guardar('cerrado'); cerrar(); $('eli-ver').focus({ preventScroll: true }); });
  $('eli-ver').addEventListener('click', () => { guardar(''); mostrar(); v.muted = false; v.currentTime = 0; reproducir().catch(() => { v.muted = true; botones(); }); $('eli-voz').focus({ preventScroll: true }); });

  // Se detiene al salir de la pantalla y sigue al volver, salvo que la persona lo haya pausado.
  if ('IntersectionObserver' in window) new IntersectionObserver(([x]) => {
    if (!x.isIntersecting) { if (!v.paused) { porScroll = true; v.pause(); } }
    else if (!vista) arrancar();
    else if (porScroll && !pausaUsuario && !v.ended && caja.classList.contains('con-video')) reproducir().catch(botones);
  }, { threshold: 0.15 }).observe(caja);

  // Primera vez que se ve la portada. No arranca solo si ya lo cerró, si ahorra datos o si pidió menos movimiento.
  function arrancar() {
    vista = true;
    const ahorro = navigator.connection && navigator.connection.saveData;
    if (leer() || ahorro || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    v.muted = true; mostrar(); botones(); reproducir().catch(botones);
  }
}
