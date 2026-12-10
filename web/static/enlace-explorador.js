const nav = document.querySelector('.nav-ensayo');
const activo = document.getElementById('activo');
const ruta = '/ensayo/explorar';

if (nav) {
  const enlace = document.createElement('a');
  enlace.href = ruta;
  enlace.textContent = 'Explorar MovieLens →';
  nav.prepend(enlace);
}

if (activo) {
  const enlace = document.createElement('a');
  enlace.className = 'volver';
  enlace.textContent = 'Ver todas sus notas de prueba →';
  activo.after(enlace);
  const vincular = () => {
    const usuario = activo.textContent.match(/\bUsuario\s+(\d+)\b/i)?.[1];
    enlace.href = usuario ? `${ruta}?usuario=${usuario}#usuarios` : `${ruta}#usuarios`;
  };
  new MutationObserver(vincular).observe(activo, {childList: true, characterData: true, subtree: true});
  vincular();
}
