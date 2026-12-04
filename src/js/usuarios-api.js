import { api } from './api.js';
import { listaOpcional } from './app.js';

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

/** Ficha de técnico de la cuenta, o null si no tiene. */
export const obtenerTecnicoDe = async (idUsuario) => {
  const tecnicos = await listaOpcional(api.get('/api/tecnicos'));
  return tecnicos.find((t) => t.idUsuario === idUsuario) ?? null;
};

/** Viviendas del ciudadano; [] si la cuenta no es de un ciudadano. */
export const obtenerViviendasDe = (idCiudadano) =>
  idCiudadano ? listaOpcional(api.get(`/api/viviendas?idCiudadano=${idCiudadano}`)) : Promise.resolve([]);

/** Abastecimientos que registró la cuenta (la API no filtra por responsable, se filtra aquí). */
export const obtenerAbastecimientosDe = async (idUsuario) => {
  const abastecimientos = await listaOpcional(api.get('/api/abastecimientos'));
  return abastecimientos.filter((a) => a.idUsuarioResponsable === idUsuario);
};

export const cambiarEstadoUsuario = (id, estado) => api.patch(`/api/usuarios/${id}/estado`, { estado });

/** El estado se cambia en su propia ruta, y solo si es distinto. */
const guardarEstado = (usuario, estado) =>
  usuario.estado === estado ? usuario : cambiarEstadoUsuario(usuario.idUsuario, estado);

export const crearUsuario = async ({ estado, ...datos }) => guardarEstado(await api.post('/api/usuarios', datos), estado);

export const actualizarUsuario = async (id, { estado, ...datos }) =>
  guardarEstado(await api.put(`/api/usuarios/${id}`, datos), estado);
