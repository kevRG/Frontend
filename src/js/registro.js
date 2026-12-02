import './main.js';
import { etiquetaRol } from './app.js';
import { obtenerEspecialidades, obtenerRoles, registrarEmpleado } from './datos.js';

/* Alta de empleado: crea la cuenta en Usuarios y, si el rol es Técnico, su registro en tecnico.
   El acceso lo controla la sesión (solo administrador, ver permisos.js). */
const DISPONIBILIDADES = ['Disponible', 'Fuera de turno'];
const ROLES_EMPLEADO_EXCLUIDOS = ['ciudadano'];

const EMAIL = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
const NOMBRE = /^[\p{L}' -]{2,100}$/u;
const TELEFONO = /^[0-9 +()-]{10,20}$/;

const card = document.querySelector('.enroll__card');
const lock = card.querySelector('.enroll__lock');
const check = card.querySelector('.enroll__check');
const kicker = card.querySelector('.enroll__kicker');
const titulo = card.querySelector('.enroll__title');
const pasos = {
  registro: card.querySelector('[data-paso="registro"]'),
  exito: card.querySelector('[data-paso="exito"]'),
};
const alerta = pasos.registro.querySelector('.enroll__alert');

/* --------------------------------------------------------------------------
   Utilidades
   -------------------------------------------------------------------------- */
const setError = (input, mensaje) => {
  const error = document.getElementById(`${input.id}-error`);
  error.textContent = mensaje;
  input.classList.toggle('field__input--invalid', Boolean(mensaje));
  input.setAttribute('aria-invalid', String(Boolean(mensaje)));
  if (mensaje) input.setAttribute('aria-describedby', error.id);
  else input.removeAttribute('aria-describedby');
};

const opciones = (select, valores, vacia) => {
  select.innerHTML = '';
  if (vacia) select.add(new Option(vacia.texto, vacia.valor));
  valores.forEach(({ texto, valor }) => select.add(new Option(texto, valor)));
};

const mostrarPaso = (nombre) => {
  Object.entries(pasos).forEach(([clave, elemento]) => {
    elemento.hidden = clave !== nombre;
  });
  const exito = nombre === 'exito';
  card.classList.toggle('enroll__card--success', exito);
  lock.hidden = exito;
  check.hidden = !exito;
  kicker.textContent = exito ? 'Cuenta preparada' : 'Administración de acceso';
  titulo.textContent = { registro: 'Registrar empleado', exito: 'Empleado registrado' }[
    nombre
  ];
};

const conCarga = async (boton, texto, accion) => {
  const original = boton.textContent;
  boton.disabled = true;
  boton.textContent = texto;
  try {
    return await accion();
  } finally {
    boton.disabled = false;
    boton.textContent = original;
  }
};

/* --------------------------------------------------------------------------
   Datos del empleado
   -------------------------------------------------------------------------- */
const campos = Object.fromEntries(
  [...pasos.registro.querySelectorAll('.field__input')].map((input) => [input.name, input]),
);

const reglas = {
  nombre: (v) => (!v ? 'Escribe el nombre.' : !NOMBRE.test(v) ? 'Usa solo letras (2 a 100).' : ''),
  apellido_paterno: (v) => (!v ? 'Escribe el apellido paterno.' : !NOMBRE.test(v) ? 'Usa solo letras (2 a 100).' : ''),
  apellido_materno: (v) => (v && !NOMBRE.test(v) ? 'Usa solo letras (2 a 100).' : ''),
  correo: (v) => (!v ? 'Escribe el correo institucional.' : !EMAIL.test(v) ? 'El correo no tiene un formato válido.' : ''),
  contrasena: (v) => (!v ? 'Escribe la contraseña inicial.' : v.length < 8 ? 'Debe tener al menos 8 caracteres.' : ''),
  telefono: (v) => (v && !TELEFONO.test(v) ? 'Usa de 10 a 20 dígitos.' : ''),
  id_rol: (v) => (!v ? 'Selecciona un rol.' : ''),
  id_especialidad: (v, datos) =>
    datos.rol === 'Técnico' && !v ? 'Selecciona la especialidad del técnico.' : '',
  disponibilidad: (v) => (!v ? 'Selecciona la disponibilidad.' : ''),
};

const validarRegistro = () => {
  const rolSeleccionado = campos.id_rol.selectedOptions[0]?.textContent ?? '';
  let primero = null;
  Object.entries(reglas).forEach(([nombre, regla]) => {
    const input = campos[nombre];
    const mensaje = regla(input.value.trim(), { rol: rolSeleccionado });
    setError(input, mensaje);
    if (mensaje && !primero) primero = input;
  });
  return primero;
};

Object.values(campos).forEach((input) => {
  const evento = input.tagName === 'SELECT' ? 'change' : 'input';
  input.addEventListener(evento, () => {
    if (input.classList.contains('field__input--invalid')) setError(input, '');
  });
});

pasos.registro.addEventListener('submit', async (event) => {
  event.preventDefault();
  alerta.hidden = true;

  const invalido = validarRegistro();
  if (invalido) {
    invalido.focus();
    return;
  }

  const datos = Object.fromEntries(Object.entries(campos).map(([nombre, input]) => [nombre, input.value.trim()]));
  datos.contrasena = campos.contrasena.value;

  const boton = pasos.registro.querySelector('.enroll__submit');
  try {
    await conCarga(boton, 'Creando cuenta…', () => registrarEmpleado(datos));
    pasos.registro.reset();
    mostrarPaso('exito');
  } catch (error) {
    alerta.textContent = error.message || 'No pudimos crear la cuenta. Intenta de nuevo.';
    alerta.hidden = false;
  }
});

/* --------------------------------------------------------------------------
   Catálogos
   -------------------------------------------------------------------------- */
const cargarCatalogos = async () => {
  const especialidades = await obtenerEspecialidades();
  opciones(
    campos.id_especialidad,
    especialidades.map((e) => ({ texto: e.especialidad, valor: e.id_especialidad })),
    { texto: 'No aplica', valor: '' },
  );
  opciones(
    campos.disponibilidad,
    DISPONIBILIDADES.map((d) => ({ texto: d, valor: d })),
  );

  const roles = await obtenerRoles();
  opciones(
    campos.id_rol,
    roles
      .filter((r) => r.estado === 'activo' && !ROLES_EMPLEADO_EXCLUIDOS.includes(r.nombre_rol))
      .map((r) => ({ texto: etiquetaRol(r.nombre_rol), valor: r.id_rol })),
    { texto: 'Seleccionar rol', valor: '' },
  );
};

cargarCatalogos().catch(() => {
  alerta.textContent = 'No pudimos cargar los roles. Recarga la página.';
  alerta.hidden = false;
});

mostrarPaso('registro');
