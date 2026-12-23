import { actualizar, crear, obtenerTodos } from './recursos';

const VINCULOS = [
  {
    recurso: 'docentes', tipo: 'Docente', clave: 'docente', roles: ['docente'], documento: 'dui',
  },
  {
    recurso: 'estudiantes', tipo: 'Estudiante', clave: 'estudiante', roles: ['estudiante'], documento: 'codigo_nie',
  },
  {
    recurso: 'responsables', tipo: 'Encargado', clave: 'responsable', roles: ['encargado', 'responsable'], documento: 'dui',
  },
];

// Tipo de persona que corresponde a un rol ('docente', 'estudiante', 'responsable') o null si no tiene.
export function tipoPersona(rol) {
  return VINCULOS.find((v) => v.roles.includes(String(rol ?? '').trim().toLowerCase()))?.clave || null;
}

// Usuarios con su rol y la persona (docente, estudiante o encargado) vinculada a la cuenta.
export async function cargarUsuarios() {
  const [usuarios, roles, ...personas] = await Promise.all([
    obtenerTodos('usuarios'),
    obtenerTodos('roles'),
    ...VINCULOS.map((v) => obtenerTodos(v.recurso)),
  ]);

  const rolPorId = Object.fromEntries(roles.map((r) => [r.id, r.nombre]));
  const personaPorUsuario = {};
  VINCULOS.forEach((vinculo, i) => {
    personas[i].filter((p) => p.id_usuario).forEach((p) => {
      personaPorUsuario[p.id_usuario] = {
        tipo: vinculo.tipo, nombres: p.nombres, apellidos: p.apellidos, telefono: p.telefono || null,
      };
    });
  });

  // Personas ya registradas a las que se les puede asignar una cuenta.
  const sinCuenta = Object.fromEntries(VINCULOS.map((v, i) => [v.clave, personas[i]
    .filter((x) => !x.id_usuario)
    .map((x) => ({
      id: x.id,
      nombres: x.nombres,
      apellidos: x.apellidos,
      correo: x.correo || '',
      documento: x[v.documento] || '',
      activo: x.activo !== false,
    }))
    .sort((a, b) => `${a.nombres} ${a.apellidos}`.localeCompare(`${b.nombres} ${b.apellidos}`, 'es'))]));

  return {
    sinCuenta,
    roles: [...roles].sort((a, b) => a.nombre.localeCompare(b.nombre)),
    usuarios: usuarios.map((u) => ({
      ...u,
      rol: rolPorId[u.id_rol] || '—',
      persona: personaPorUsuario[u.id] || null,
    })),
  };
}

export function guardarUsuario(id, datos) {
  return id ? actualizar('usuarios', id, datos) : crear('usuarios', datos);
}
