import { obtenerToken, cerrarSesion } from "./sesion.js";

const API_URL = import.meta.env.VITE_API_URL;

/**
 * Valida y codifica la ruta antes de pedirla: tiene que empezar con /api/ y cada parte del
 * camino y de la consulta pasa por encodeURIComponent. Así un dato que venga de la API o de
 * la dirección (un id, por ejemplo) no puede cambiar a qué ruta se manda la petición.
 */
function rutaSegura(ruta) {
  const [camino, consulta = ""] = String(ruta).split("?");
  const partes = camino.split("/");
  if (partes[0] !== "" || partes[1] !== "api" || partes.some((parte) => parte === "." || parte === "..")) {
    throw new Error("Ruta de la API no válida.");
  }
  const caminoSeguro = partes.map((parte) => encodeURIComponent(parte)).join("/");
  const parametros = consulta
    .split("&")
    .filter(Boolean)
    .map((par) => {
      const [clave, valor = ""] = par.split("=");
      return `${encodeURIComponent(clave)}=${encodeURIComponent(valor)}`;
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
