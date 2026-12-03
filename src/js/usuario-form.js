import './main.js';
import {
  conCarga,
  EMAIL,
  etiquetaRol,
  iniciarPanel,
  leerIdDeUrl,
  limpiarAlEditar,
  mostrarNoEncontrado,
  setBreadcrumb,
  TELEFONO,
  validarCampos,
} from './app.js';
import { obtenerUsuario as usuarioDeSesion } from './sesion.js';
import { actualizarUsuario, crearUsuario, obtenerRoles, obtenerUsuario } from './usuarios-api.js';
import { escapar } from './utils.js';

const contenido = document.querySelector('[data-contenido]');
const form = document.querySelector('[data-formulario]');
const alerta = form.querySelector('[data-alerta]');
const guardar = form.querySelector('[data-guardar]');
const campos = form.elements;

/* El formulario se procesa con JS: mientras carga, no se envía de forma nativa. */
form.addEventListener('submit', (event) => event.preventDefault());
guardar.disabled = true;
const contenedorRoles = form.querySelector('[data-roles]');
const errorRol = document.getElementById('id_rol-error');

/* Nombres y apellidos: letras, espacios, apóstrofo y guion. */
const NOMBRE = /^[\p{L}' -]{2,100}$/u;

const renderRoles = (roles, seleccionado) => {
  contenedorRoles.innerHTML = roles
    .map(
      (r) => `
      <label class="choice-card">
        <input type="radio" name="id_rol" value="${escapar(r.nombreRol)}" ${r.nombreRol === seleccionado ? 'checked' : ''} />
        <span class="choice-card__title">${escapar(etiquetaRol(r.nombreRol))}</span>
        <span class="choice-card__text">${escapar(r.descripcion ?? '')}</span>
      </label>`,
    )
    .join('');
  contenedorRoles.addEventListener('change', () => (errorRol.textContent = ''));
};

const reglas = (edicion) => ({
  nombre: (v) => (!v ? 'Escribe el nombre.' : !NOMBRE.test(v) ? 'Usa solo letras (2 a 100).' : ''),
  apellido_paterno: (v) => (!v ? 'Escribe el apellido paterno.' : !NOMBRE.test(v) ? 'Usa solo letras (2 a 100).' : ''),
  apellido_materno: (v) => (!v ? 'Escribe el apellido materno.' : !NOMBRE.test(v) ? 'Usa solo letras (2 a 100).' : ''),
  correo: (v) => (!v ? 'Escribe el correo electrónico.' : !EMAIL.test(v) ? 'El correo no tiene un formato válido.' : ''),
  contrasena: (v) => {
    if (!v) return edicion ? '' : 'Escribe la contraseña inicial.';
    return v.length < 8 ? 'Debe tener al menos 8 caracteres.' : '';
  },
  telefono: (v) => (v && !TELEFONO.test(v) ? 'Usa de 10 a 20 dígitos.' : ''),
});

const modoEdicion = (usuario) => {
  const destino = `/usuario-detalle.html?id=${usuario.idUsuario}`;
  document.querySelector('[data-titulo]').textContent = 'Editar usuario';
  document.title = `Editar ${usuario.nombreCompleto} · AguaAlerta`;
  setBreadcrumb('Editar usuario');
  guardar.textContent = 'Guardar cambios';
  document.querySelectorAll('[data-volver]').forEach((a) => (a.href = destino));

  document.querySelector('label[for="contrasena"]').textContent = 'Nueva contraseña';
  form.querySelector('[data-hint-contrasena]').textContent = 'Déjala vacía para conservar la contraseña actual.';
  campos.nombre.value = usuario.nombre;
  campos.apellido_paterno.value = usuario.apellidoPaterno;
  campos.apellido_materno.value = usuario.apellidoMaterno ?? '';
  campos.correo.value = usuario.correo;
  campos.telefono.value = usuario.telefono ?? '';
  campos.estado.checked = usuario.estado === 'activo';
};

const iniciar = async () => {
  if (!(await iniciarPanel())) return;

  const id = leerIdDeUrl();
  const [roles, usuario] = await Promise.all([
    obtenerRoles(),
    id ? obtenerUsuario(id) : null,
  ]);

  if (new URLSearchParams(window.location.search).has('id') && !usuario) {
    setBreadcrumb('No localizado');
    mostrarNoEncontrado(contenido, {
      titulo: 'Usuario no localizado',
      texto: 'No podemos editar una cuenta que no existe.',
      href: '/usuarios.html',
      enlace: 'Ver todos los usuarios',
    });
    return;
  }

  const activos = roles.filter((r) => r.estado === 'activo');
  renderRoles(activos, usuario?.rol);
  if (usuario) modoEdicion(usuario);
  limpiarAlEditar(form);
  guardar.disabled = false;

  const reglasForm = reglas(Boolean(usuario));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    alerta.hidden = true;

    let invalido = validarCampos(form, reglasForm);
    const rol = form.querySelector('input[name="id_rol"]:checked');
    errorRol.textContent = rol ? '' : 'Selecciona el rol del usuario.';
    if (!rol && !invalido) invalido = contenedorRoles.querySelector('input');

    if (usuario && usuario.idUsuario === usuarioDeSesion()?.id && !campos.estado.checked) {
      alerta.textContent = 'No puedes desactivar tu propia cuenta.';
      alerta.hidden = false;
      return;
    }
    if (invalido) {
      invalido.focus();
      return;
    }

    const datos = {
      nombreCompleto: [campos.nombre, campos.apellido_paterno, campos.apellido_materno].map((c) => c.value.trim()).join(' '),
      correo: campos.correo.value.trim(),
      contrasena: campos.contrasena.value || null,
      telefono: campos.telefono.value.trim() || null,
      rol: rol.value,
      estado: campos.estado.checked ? 'activo' : 'inactivo',
    };

    try {
      const guardado = await conCarga(guardar, 'Guardando…', () =>
        usuario ? actualizarUsuario(usuario.idUsuario, datos) : crearUsuario(datos),
      );
      window.location.href = `/usuario-detalle.html?id=${guardado.idUsuario}`;
    } catch (error) {
      alerta.textContent = error.message || 'No pudimos guardar el usuario. Intenta de nuevo.';
      alerta.hidden = false;
      alerta.scrollIntoView({ block: 'center' });
    }
  });
};

iniciar().catch((error) => {
  alerta.textContent = error.message;
  alerta.hidden = false;
});
