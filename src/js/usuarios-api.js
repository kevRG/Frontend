import { api } from './api.js';

/*
 * Usuarios y roles con la API (tablas usuarios y roles de Neon).
 * La API usa camelCase (idUsuario) y las pantallas usan los nombres de la base (id_usuario):
 * aquí se traduce en los dos sentidos.
 */
const aRol = (r) => ({ id_rol: r.idRol, nombre_rol: r.nombreRol, descripcion: r.descripcion, estado: r.estado });

const aUsuario = (u) => ({
  id_usuario: u.idUsuario,
  id_rol: u.idRol,
  nombre: u.nombre,
  apellido_paterno: u.apellidoPaterno,
  apellido_materno: u.apellidoMaterno,
  correo: u.correo,
  telefono: u.telefono,
  /* 2026-12-03T10:20:30.123 → 2026-12-03 10:20:30 */
  fecha_registro: String(u.fechaRegistro ?? '').replace('T', ' ').split('.')[0],
  estado: u.estado,
});

export const obtenerRoles = async () => (await api.get('/api/roles')).map(aRol);

export const obtenerUsuarios = async () => (await api.get('/api/usuarios')).map(aUsuario);

/** Regresa null si la cuenta no existe (404). */
export const obtenerUsuario = async (id) => {
  try {
    return aUsuario(await api.get(`/api/usuarios/${id}`));
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
};

/** Especialidad de la cuenta si tiene ficha de técnico; si no, null. */
export const obtenerEspecialidad = async (idUsuario) => {
  const tecnicos = await api.get('/api/tecnicos');
  return tecnicos.find((t) => t.idUsuario === idUsuario)?.especialidad ?? null;
};

/** La API recibe el nombre completo y el nombre del rol, no su id. */
const aPeticion = async (datos) => {
  const rol = (await obtenerRoles()).find((r) => r.id_rol === Number(datos.id_rol));
  return {
    nombreCompleto: [datos.nombre, datos.apellido_paterno, datos.apellido_materno]
      .map((parte) => parte?.trim())
      .filter(Boolean)
      .join(' '),
    correo: datos.correo.trim(),
    contrasena: datos.contrasena || null,
    telefono: datos.telefono?.trim() || null,
    rol: rol?.nombre_rol,
  };
};

export const cambiarEstadoUsuario = async (id, estado) =>
  aUsuario(await api.patch(`/api/usuarios/${id}/estado`, { estado }));

/** El estado se cambia en su propia ruta, y solo si es distinto. */
const guardarEstado = (usuario, estado) =>
  usuario.estado === estado ? usuario : cambiarEstadoUsuario(usuario.id_usuario, estado);

export const crearUsuario = async (datos) =>
  guardarEstado(aUsuario(await api.post('/api/usuarios', await aPeticion(datos))), datos.estado);

export const actualizarUsuario = async (id, datos) =>
  guardarEstado(aUsuario(await api.put(`/api/usuarios/${id}`, await aPeticion(datos))), datos.estado);
