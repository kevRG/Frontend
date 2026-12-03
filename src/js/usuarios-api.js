import { api } from './api.js';

/* Usuarios y roles con la API. Los campos se usan con el mismo nombre que regresa la API (idUsuario, nombreRol...). */
export const obtenerRoles = () => api.get('/api/roles');

export const obtenerUsuarios = () => api.get('/api/usuarios');

/** Regresa null si la cuenta no existe (404). */
export const obtenerUsuario = async (id) => {
  try {
    return await api.get(`/api/usuarios/${id}`);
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

export const cambiarEstadoUsuario = (id, estado) => api.patch(`/api/usuarios/${id}/estado`, { estado });

/** El estado se cambia en su propia ruta, y solo si es distinto. */
const guardarEstado = (usuario, estado) =>
  usuario.estado === estado ? usuario : cambiarEstadoUsuario(usuario.idUsuario, estado);

export const crearUsuario = async ({ estado, ...datos }) => guardarEstado(await api.post('/api/usuarios', datos), estado);

export const actualizarUsuario = async (id, { estado, ...datos }) =>
  guardarEstado(await api.put(`/api/usuarios/${id}`, datos), estado);
