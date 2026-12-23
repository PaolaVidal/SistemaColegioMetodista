import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import Alerta from '../../components/ui/Alerta';
import CampoContrasena from '../../components/ui/CampoContrasena';
import Field from '../../components/ui/Field';
import { mensajeError } from '../../services/api';
import { cambiarContrasena } from '../../services/perfil';

const VACIO = { actual: '', nueva: '', confirmacion: '' };

function validar(form) {
  if (!form.actual) return 'Escriba su contraseña actual.';
  if (form.nueva.length < 8) return 'La nueva contraseña debe tener al menos 8 caracteres.';
  if (form.nueva === form.actual) return 'La nueva contraseña debe ser distinta de la actual.';
  if (form.nueva !== form.confirmacion) return 'Las contraseñas nuevas no coinciden.';
  return '';
}

export default function CambiarContrasena() {
  const [form, setForm] = useState(VACIO);
  const [aviso, setAviso] = useState({ tipo: 'error', texto: '' });
  const [guardando, setGuardando] = useState(false);
  const cambiar = (campo) => (e) => setForm({ ...form, [campo]: e.target.value });

  async function enviar(evento) {
    evento.preventDefault();
    const problema = validar(form);
    if (problema) {
      setAviso({ tipo: 'error', texto: problema });
      return;
    }
    setGuardando(true);
    try {
      await cambiarContrasena(form);
      setForm(VACIO);
      setAviso({ tipo: 'exito', texto: 'Contraseña actualizada. Úsela la próxima vez que inicie sesión.' });
    } catch (e) {
      setAviso({ tipo: 'error', texto: mensajeError(e, 'No se pudo cambiar la contraseña.') });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4 rounded-xl border border-line bg-card p-5" noValidate>
      <div>
        <h2 className="flex items-center gap-2 font-display text-sm font-bold text-white">
          <KeyRound size={15} className="text-brand-soft" />Cambiar contraseña
        </h2>
        <p className="mt-1 text-[11px] text-gray-500">
          Mínimo 8 caracteres. Al cambiarla se cierran sus sesiones abiertas en otros dispositivos.
        </p>
      </div>
      <Alerta tipo={aviso.tipo}>{aviso.texto}</Alerta>
      <Field id="contrasena-actual" etiqueta="Contraseña actual">
        <CampoContrasena
          id="contrasena-actual"
          autoComplete="current-password"
          value={form.actual}
          onChange={cambiar('actual')}
        />
      </Field>
      <Field id="contrasena-nueva" etiqueta="Nueva contraseña">
        <CampoContrasena id="contrasena-nueva" autoComplete="new-password" value={form.nueva} onChange={cambiar('nueva')} />
      </Field>
      <Field id="contrasena-confirmacion" etiqueta="Confirmar nueva contraseña">
        <CampoContrasena
          id="contrasena-confirmacion"
          autoComplete="new-password"
          value={form.confirmacion}
          onChange={cambiar('confirmacion')}
        />
      </Field>
      <button
        type="submit"
        disabled={guardando}
        className="bg-brand-gradient w-full rounded-lg py-2.5 font-display text-xs font-semibold text-white transition-opacity
          hover:opacity-90 disabled:opacity-50"
      >
        {guardando ? 'Guardando...' : 'Cambiar contraseña'}
      </button>
    </form>
  );
}
