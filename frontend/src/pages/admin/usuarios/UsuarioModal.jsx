import { useRef, useState } from 'react';
import { Pencil, RefreshCw } from 'lucide-react';
import Alerta from '../../../components/ui/Alerta';
import Boton from '../../../components/ui/Boton';
import CampoContrasena from '../../../components/ui/CampoContrasena';
import Desplegable from '../../../components/ui/Desplegable';
import EstadoBadge from '../../../components/ui/EstadoBadge';
import Field from '../../../components/ui/Field';
import Modal from '../../../components/ui/Modal';
import Pill from '../../../components/ui/Pill';
import { mensajeError } from '../../../services/api';
import { generarContrasena, sugerirNombreUsuario } from '../../../services/cuentas';
import { guardarUsuario, tipoPersona } from '../../../services/usuarios';
import { fechaDeInstante, nombreCompleto } from '../../../utils/formato';
import estiloRol from './roles';

const NOMBRES_PERSONA = { docente: 'docente', estudiante: 'estudiante', responsable: 'responsable' };

function correoOpcional(roles, idRol) {
  const rol = roles.find((x) => String(x.id) === String(idRol))?.nombre || '';
  return ['encargado', 'responsable'].includes(rol.trim().toLowerCase());
}

function validar(form, esNuevo, sinCorreo) {
  if (!form.nombre_usuario.trim()) return 'El nombre de usuario es obligatorio.';
  const correo = form.correo.trim();
  if (!(sinCorreo && !correo) && !/^\S+@\S+\.\S+$/.test(correo)) return 'Ingrese un correo electrónico válido.';
  if (!form.id_rol) return 'Seleccione un rol.';
  if (esNuevo && !form.contrasena) return 'La contraseña es obligatoria para un usuario nuevo.';
  if (form.contrasena && form.contrasena.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
  if (form.contrasena !== form.confirmacion) return 'Las contraseñas no coinciden.';
  return '';
}

function Detalle({ usuario }) {
  const { color, icono } = estiloRol(usuario.rol);
  const filas = [
    ['Correo electrónico', usuario.correo || 'Sin correo'],
    ['Persona vinculada', usuario.persona ? `${nombreCompleto(usuario.persona)} (${usuario.persona.tipo})` : 'Sin vínculo'],
    ['Teléfono', usuario.persona?.telefono || '—'],
    ['Último acceso', usuario.ultimo_login ? fechaDeInstante(usuario.ultimo_login) : 'Nunca ha iniciado sesión'],
    ['Fecha de registro', fechaDeInstante(usuario.created_at)],
  ];
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 border-b border-line pb-4">
        <div className="bg-brand-gradient flex h-14 w-14 items-center justify-center rounded-full text-lg font-bold text-white">
          {usuario.nombre_usuario.slice(0, 2).toUpperCase()}
        </div>
        <div>
          <p className="font-display text-base font-bold text-white">{usuario.nombre_usuario}</p>
          <div className="mt-1"><Pill color={color} icono={icono}>{usuario.rol}</Pill></div>
        </div>
        <div className="ml-auto"><EstadoBadge activo={usuario.activo} /></div>
      </div>
      {filas.map(([etiqueta, valor]) => (
        <div key={etiqueta} className="flex justify-between gap-4 border-b border-line py-2">
          <span className="text-xs text-gray-500">{etiqueta}</span>
          <span className="text-right text-xs font-medium text-white">{valor}</span>
        </div>
      ))}
    </div>
  );
}

export default function UsuarioModal({
  modo, usuario, roles, sinCuenta, onClose, onEditar, onGuardado,
}) {
  const esNuevo = modo === 'crear';
  const [form, setForm] = useState({
    nombre_usuario: usuario?.nombre_usuario || '',
    correo: usuario?.correo || '',
    id_rol: usuario ? String(usuario.id_rol) : '',
    activo: usuario ? Boolean(usuario.activo) : true,
    contrasena: '',
    confirmacion: '',
    id_persona: '',
  });
  // Contraseña creada con «Generar contraseña»: se muestra mientras no se cambie a mano.
  const [generada, setGenerada] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const sinCorreo = correoOpcional(roles, form.id_rol);
  const tipo = tipoPersona(roles.find((x) => String(x.id) === form.id_rol)?.nombre);
  const personas = (tipo && sinCuenta[tipo]) || [];
  // Nombre y correo puestos automáticamente: se reemplazan al elegir a otra persona, lo escrito a mano no.
  const sugerido = useRef({ nombre_usuario: '', correo: '' });

  function alEscribir(evento) {
    const { name, value } = evento.target;
    setForm((actual) => ({ ...actual, [name]: value }));
  }

  function generar() {
    const contrasena = generarContrasena();
    setGenerada(contrasena);
    setForm((actual) => ({ ...actual, contrasena, confirmacion: contrasena }));
  }

  function sugerir(campo, valor) {
    const anterior = sugerido.current[campo];
    sugerido.current[campo] = valor;
    setForm((actual) => (actual[campo].trim() && actual[campo] !== anterior ? actual : { ...actual, [campo]: valor }));
  }

  async function elegirPersona(id) {
    setForm((actual) => ({ ...actual, id_persona: id }));
    const persona = personas.find((x) => String(x.id) === id);
    sugerir('correo', persona?.correo || '');
    if (!esNuevo) return;
    if (!persona) {
      sugerir('nombre_usuario', '');
      return;
    }
    try {
      sugerir('nombre_usuario', await sugerirNombreUsuario(persona.nombres, persona.apellidos));
    } catch {
      // Sin sugerencia el nombre de usuario se escribe a mano.
    }
  }

  function cambiarRol(evento) {
    if (form.id_persona) elegirPersona('');
    alEscribir(evento);
  }

  async function guardar() {
    const problema = validar(form, esNuevo, sinCorreo);
    if (problema) {
      setError(problema);
      return;
    }
    setError('');
    setGuardando(true);
    const datos = {
      nombre_usuario: form.nombre_usuario.trim(),
      correo: form.correo.trim() || null,
      id_rol: Number(form.id_rol),
      activo: form.activo,
    };
    if (form.contrasena) datos.contrasena = form.contrasena;
    if (form.id_persona) datos.persona = { tipo, id: Number(form.id_persona) };
    try {
      await guardarUsuario(usuario?.id, datos);
      let mensaje = 'Cambios guardados correctamente.';
      if (esNuevo) {
        mensaje = datos.correo
          ? `Usuario registrado. Sus datos de acceso se enviarán a ${datos.correo}.`
          : 'Usuario registrado. No tiene correo: entréguele usted sus datos de acceso.';
      }
      onGuardado(mensaje);
    } catch (e) {
      setError(mensajeError(e, 'No se pudo guardar el usuario.'));
      setGuardando(false);
    }
  }

  if (modo === 'ver') {
    return (
      <Modal
        titulo="Detalle de usuario"
        subtitulo={`ID #${usuario.id}`}
        ancho="max-w-lg"
        onClose={onClose}
        pie={(
          <>
            <Boton variante="secundario" onClick={onClose}>Cerrar</Boton>
            <Boton onClick={onEditar}><Pencil size={12} />Editar</Boton>
          </>
        )}
      >
        <Detalle usuario={usuario} />
      </Modal>
    );
  }

  return (
    <Modal
      titulo={esNuevo ? 'Nuevo usuario' : 'Editar usuario'}
      subtitulo={esNuevo ? 'Complete los datos para registrar un nuevo usuario' : `Editando: ${usuario.nombre_usuario}`}
      ancho="max-w-lg"
      onClose={onClose}
      pie={(
        <>
          <Boton variante="secundario" onClick={onClose} deshabilitado={guardando}>Cancelar</Boton>
          <Boton onClick={guardar} deshabilitado={guardando}>
            {guardando && 'Guardando...'}
            {!guardando && (esNuevo ? 'Registrar usuario' : 'Guardar cambios')}
          </Boton>
        </>
      )}
    >
      <Alerta>{error}</Alerta>
      <div className="grid grid-cols-2 gap-3">
        <Field id="nombre_usuario" etiqueta="Nombre de usuario *">
          <input
            id="nombre_usuario"
            name="nombre_usuario"
            className="input-field"
            maxLength={50}
            value={form.nombre_usuario}
            onChange={alEscribir}
            placeholder="Ej: mgonzalez"
          />
        </Field>
        <Field id="id_rol" etiqueta="Rol *">
          <select id="id_rol" name="id_rol" className="input-field" value={form.id_rol} onChange={cambiarRol}>
            <option value="">Seleccione...</option>
            {roles.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
          </select>
        </Field>
        {tipo && !usuario?.persona && (
          <Field id="persona-usuario" etiqueta={`Relacionar con un ${NOMBRES_PERSONA[tipo]} ya registrado (opcional)`} ancho={2}>
            {personas.length > 0 ? (
              <div className="flex">
                <Desplegable
                  id="persona-usuario"
                  etiqueta={`Sin relacionar (${personas.length} sin cuenta)`}
                  valor={form.id_persona}
                  onChange={elegirPersona}
                  completo
                  opciones={personas.map((x) => ({
                    valor: String(x.id),
                    texto: [nombreCompleto(x), x.documento, !x.activo && 'inactivo'].filter(Boolean).join(' · '),
                  }))}
                />
              </div>
            ) : (
              <p className="rounded-lg border border-line bg-card px-3 py-2 text-[11px] text-gray-500">
                {`Todos los ${NOMBRES_PERSONA[tipo]}s registrados ya tienen una cuenta.`}
              </p>
            )}
            {form.id_persona && tipo === 'estudiante' && (
              <p className="mt-1.5 text-[11px] text-gray-500">El correo de la cuenta será también el correo del estudiante.</p>
            )}
          </Field>
        )}
        {usuario?.persona && (
          <p className="col-span-2 rounded-lg border border-line bg-card px-3 py-2 text-[11px] text-gray-400">
            {`Persona vinculada: ${nombreCompleto(usuario.persona)} (${usuario.persona.tipo}).`}
          </p>
        )}
        <Field id="correo-usuario" etiqueta={sinCorreo ? 'Correo electrónico (opcional)' : 'Correo electrónico *'} ancho={2}>
          <input
            id="correo-usuario"
            name="correo"
            type="email"
            className="input-field"
            maxLength={50}
            value={form.correo}
            onChange={alEscribir}
            placeholder="correo@colegiometodista.edu.sv"
          />
        </Field>
        <Field id="contrasena-usuario" etiqueta={esNuevo ? 'Contraseña *' : 'Nueva contraseña'}>
          <CampoContrasena
            id="contrasena-usuario"
            name="contrasena"
            autoComplete="new-password"
            value={form.contrasena}
            onChange={alEscribir}
            placeholder={esNuevo ? 'Mínimo 8 caracteres' : 'Dejar vacío para no cambiar'}
          />
        </Field>
        <Field id="confirmacion-usuario" etiqueta="Confirmar contraseña">
          <CampoContrasena
            id="confirmacion-usuario"
            name="confirmacion"
            autoComplete="new-password"
            value={form.confirmacion}
            onChange={alEscribir}
          />
        </Field>
        {esNuevo && (
          <div className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <Boton variante="secundario" onClick={generar}><RefreshCw size={12} />Generar contraseña</Boton>
            {generada && form.contrasena === generada && (
              <p className="text-xs text-gray-400" role="status">
                {'Generada: '}
                <span className="font-mono font-bold tracking-wider text-white select-all">{generada}</span>
              </p>
            )}
          </div>
        )}
        <Field id="activo-usuario" etiqueta="Estado">
          <select
            id="activo-usuario"
            className="input-field"
            value={form.activo ? '1' : '0'}
            onChange={(e) => setForm((actual) => ({ ...actual, activo: e.target.value === '1' }))}
          >
            <option value="1">Activo</option>
            <option value="0">Inactivo</option>
          </select>
        </Field>
      </div>
      {esNuevo && (
        <p className="text-[11px] text-gray-600">
          Al registrarlo, el usuario recibirá en su correo la contraseña y el enlace para iniciar sesión.
        </p>
      )}
      {!esNuevo && (
        <p className="text-[11px] text-gray-600">
          Cambiar la contraseña, el rol o el estado cierra las sesiones abiertas de este usuario.
        </p>
      )}
    </Modal>
  );
}
