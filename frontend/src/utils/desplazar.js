// En pantallas angostas los paneles que en escritorio están lado a lado se apilan: al abrir uno que
// queda más abajo, se lleva a la vista para que el usuario no tenga que buscarlo.
// `anchoMaximo` es el ancho hasta el que la página apila sus paneles (1023 px = por debajo de `lg`).
export default function mostrarEnMovil(ref, anchoMaximo = 1023) {
  if (!window.matchMedia?.(`(max-width: ${anchoMaximo}px)`).matches) return;
  requestAnimationFrame(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
}
