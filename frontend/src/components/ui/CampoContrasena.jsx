import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

// Campo de contraseña con el botón del ojo para ver u ocultar lo que se escribe.
export default function CampoContrasena({
  id, name = undefined, value, onChange, autoComplete, placeholder = undefined, required = false,
  icono: Icono = null, className = '',
}) {
  const [visible, setVisible] = useState(false);
  const accion = visible ? 'Ocultar contraseña' : 'Mostrar contraseña';

  return (
    <div className="relative">
      {Icono && <Icono size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-gray-500" />}
      <input
        id={id}
        name={name}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        placeholder={placeholder}
        required={required}
        type={visible ? 'text' : 'password'}
        className={`input-field ${className}`}
        style={{ paddingRight: '2.25rem', ...(Icono && { paddingLeft: '2.5rem' }) }}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        title={accion}
        aria-label={accion}
        aria-controls={id}
        className="absolute top-1/2 right-2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-300"
      >
        {visible ? <EyeOff size={14} /> : <Eye size={14} />}
      </button>
    </div>
  );
}
