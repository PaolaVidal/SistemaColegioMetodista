// Escudo del Colegio Metodista Ahuachapaneco (imagen oficial del colegio).
export default function LogoColegio({ tamano = 32, className = '' }) {
  return (
    <img
      src="/logo-colegio.png"
      alt="Escudo del Colegio Metodista Ahuachapaneco"
      width={tamano}
      height={tamano}
      className={`flex-shrink-0 rounded-full ${className}`}
      draggable={false}
    />
  );
}
