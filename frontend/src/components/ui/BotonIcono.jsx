// Botón de acción de fila (editar, eliminar, activar...): ícono con el nombre de la acción debajo.
// El texto visible es la primera palabra de la etiqueta, salvo que se indique otro en `texto`.
export default function BotonIcono({
  icono: Icono, etiqueta, texto = etiqueta.split(' ')[0], color = '#9CA3AF', onClick, deshabilitado = false, tamano = 14,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={deshabilitado}
      title={etiqueta}
      aria-label={etiqueta}
      className="flex min-w-11 flex-col items-center gap-0.5 rounded-lg px-1.5 py-1 text-gray-400 transition-colors hover:bg-white/5
        disabled:cursor-not-allowed disabled:opacity-30"
      onMouseEnter={(e) => { e.currentTarget.style.color = color; }}
      onMouseLeave={(e) => { e.currentTarget.style.color = ''; }}
    >
      <Icono size={tamano} />
      <span className="text-[10px] leading-tight whitespace-nowrap">{texto}</span>
    </button>
  );
}
