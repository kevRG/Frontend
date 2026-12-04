import { obtenerToken, cerrarSesion } from "./sesion.js";

const API_URL = import.meta.env.VITE_API_URL;

/**
 * Partes de camino y nombres de parámetro que la app usa al hablar con la API. La URL se arma
 * solo con estos textos fijos y con números, así que un dato que venga de la API o de la
 * dirección (un id, por ejemplo) no puede cambiar a qué ruta se manda la petición.
 */
const SEGMENTOS = new Map(
  [
    "abastecimientos", "api", "asignaciones", "auth", "catalogos", "categorias", "ciudadanos",
    "colonias", "depositos", "especialidades", "estado", "evidencias", "fuentes", "lecturas",
    "leidas", "login", "modelos-sensor", "notificaciones", "publico", "redes", "redes-colonias",
    "reportes", "resumen", "roles", "sensores", "tecnicos", "tuberias", "usuarios", "viviendas", "yo",
  ].map((segmento) => [segmento, segmento]),
);
const PARAMETROS = new Map(
  ["idCiudadano", "idDeposito", "idReporte", "idTecnico"].map((clave) => [clave, clave]),
);

const rutaNoValida = () => new Error("Ruta de la API no válida.");

function numeroSeguro(texto) {
  if (!/^\d{1,15}$/.test(texto)) throw rutaNoValida();
  return String(Number(texto));
}

function parteSegura(parte) {
  return SEGMENTOS.get(parte) ?? numeroSeguro(parte);
}

function rutaSegura(ruta) {
  const [camino, consulta = ""] = String(ruta).split("?");
  const partes = camino.split("/");
  if (partes[0] !== "" || partes[1] !== "api") throw rutaNoValida();

  const caminoSeguro = ["", ...partes.slice(1).map(parteSegura)].join("/");
  const parametros = consulta
    .split("&")
    .filter(Boolean)
    .map((par) => {
      const [clave, valor = ""] = par.split("=");
      const claveSegura = PARAMETROS.get(clave);
      if (!claveSegura) throw rutaNoValida();
      return `${claveSegura}=${numeroSeguro(valor)}`;
    })
    .join("&");
  return parametros ? `${caminoSeguro}?${parametros}` : caminoSeguro;
}

async function request(method, ruta, datos) {
  const url = `${API_URL}${rutaSegura(ruta)}`;
  const headers = {};

  if (datos !== undefined) headers["Content-Type"] = "application/json";

  const token = obtenerToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let respuesta;

  try {
    respuesta = await fetch(url, {
      method,
      headers,
      body: datos !== undefined ? JSON.stringify(datos) : undefined,
    });
  } catch {
    throw new Error("No se pudo conectar con el servidor. Intenta de nuevo.");
  }

  if (respuesta.status === 401 && ruta !== "/api/auth/login") {
    cerrarSesion();
    throw new Error("Tu sesión expiró.");
  }

  const contenido = await respuesta.json().catch(() => null);

  if (!respuesta.ok) {
    const error = new Error(contenido?.message ?? `Error ${respuesta.status}`);
    error.status = respuesta.status;
    throw error;
  }
  return contenido;
}

export const api = {
  get: (ruta) => request("GET", ruta),
  post: (ruta, datos) => request("POST", ruta, datos),
  put: (ruta, datos) => request("PUT", ruta, datos),
  patch: (ruta, datos) => request("PATCH", ruta, datos),
  delete: (ruta) => request("DELETE", ruta),
};
