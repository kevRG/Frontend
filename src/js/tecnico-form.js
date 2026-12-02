import './main.js';
import {
  conCarga,
  hoyISO,
  iniciarPanel,
  leerIdDeUrl,
  limpiarAlEditar,
  llenarSelect,
  mostrarNoEncontrado,
  nombreCompleto,
  setBreadcrumb,
  validarCampos,
} from './app.js';
import {
  actualizarTecnico,
  crearTecnico,
  obtenerCatalogos,
  obtenerEspecialidades,
  obtenerRoles,
  obtenerTecnico,
  obtenerTecnicos,
  obtenerUsuarioRoles,
  obtenerUsuarios,
} from './datos.js';

const contenido = document.querySelector('[data-contenido]');
const form = document.querySelector('[data-formulario]');
const alerta = form.querySelector('[data-alerta]');
const guardar = form.querySelector('[data-guardar]');
const campos = form.elements;

/* El formulario se procesa con JS: mientras carga, no se envía de forma nativa. */
form.addEventListener('submit', (event) => event.preventDefault());
guardar.disabled = true;
const hintUsuario = form.querySelector('[data-hint-id_usuario]');

let usuarios = [];

/* Tabla tecnico: id_usuario, id_especialidad (FK a especialidad), fecha_contratacion y disponibilidad.
   El nombre, el teléfono y el correo se muestran desde Usuarios (JOIN), no se capturan aquí. */

/** Usuarios activos con rol Técnico que todavía no tienen ficha técnica. */
const buscarCandidatos = async () => {
  const [usuarioRoles, roles, tecnicos] = await Promise.all([obtenerUsuarioRoles(), obtenerRoles(), obtenerTecnicos()]);
  const idRolTecnico = roles.find((r) => r.nombre_rol === 'tecnico')?.id_rol;
  const conFicha = new Set(tecnicos.map((t) => t.id_usuario));
  return usuarios.filter(
    (u) =>
      u.estado === 'activo' &&
      !conFicha.has(u.id_usuario) &&
      usuarioRoles.some((ur) => ur.id_usuario === u.id_usuario && ur.id_rol === idRolTecnico),
  );
};

const datosDeCuenta = (u) => [nombreCompleto(u), u.telefono, u.correo].filter(Boolean).join(' · ');

/** Muestra (solo lectura) los datos de la cuenta elegida. */
const mostrarCuenta = () => {
  const usuario = usuarios.find((u) => u.id_usuario === Number(campos.id_usuario.value));
  if (usuario) hintUsuario.textContent = datosDeCuenta(usuario);
};

const reglas = (catalogos, especialidades, edicion) => ({
  id_usuario: (v) => (!edicion && !v ? 'Selecciona la cuenta de usuario del técnico.' : ''),
  id_especialidad: (v) => (!especialidades.some((e) => e.id_especialidad === Number(v)) ? 'Selecciona la especialidad.' : ''),
  disponibilidad: (v) => (!catalogos.disponibilidades.includes(v) ? 'Selecciona la disponibilidad.' : ''),
  fecha_contratacion: (v) => (v && v > hoyISO() ? 'La fecha no puede ser futura.' : ''),
});

const modoEdicion = (tecnico) => {
  const destino = `/tecnico-detalle.html?id=${tecnico.id_tecnico}`;
  document.querySelector('[data-titulo]').textContent = 'Editar técnico';
  document.title = `Editar ${nombreCompleto(tecnico)} · AguaAlerta`;
  setBreadcrumb('Editar técnico');
  guardar.textContent = 'Guardar cambios';
  document.querySelectorAll('[data-volver]').forEach((a) => (a.href = destino));

  campos.id_usuario.disabled = true;
  campos.id_especialidad.value = tecnico.id_especialidad;
  campos.disponibilidad.value = tecnico.disponibilidad;
  campos.fecha_contratacion.value = tecnico.fecha_contratacion ?? '';
};

const iniciar = async () => {
  if (!(await iniciarPanel())) return;

  const id = leerIdDeUrl();
  const [catalogos, especialidades, tecnico, listaUsuarios] = await Promise.all([
    obtenerCatalogos(),
    obtenerEspecialidades(),
    id ? obtenerTecnico(id) : null,
    obtenerUsuarios(),
  ]);
  usuarios = listaUsuarios;

  if (new URLSearchParams(window.location.search).has('id') && !tecnico) {
    setBreadcrumb('No localizado');
    mostrarNoEncontrado(contenido, {
      titulo: 'Técnico no localizado',
      texto: 'No podemos editar un técnico que no existe.',
      href: '/tecnicos.html',
      enlace: 'Ver todos los técnicos',
    });
    return;
  }

  llenarSelect(
    campos.id_especialidad,
    especialidades.map((e) => ({ texto: e.especialidad, valor: e.id_especialidad })),
    'Seleccionar especialidad',
  );
  llenarSelect(campos.disponibilidad, catalogos.disponibilidades.map((d) => ({ texto: d, valor: d })));
  campos.fecha_contratacion.max = hoyISO();

  if (tecnico) {
    const vinculado = usuarios.find((u) => u.id_usuario === tecnico.id_usuario);
    llenarSelect(campos.id_usuario, [{ texto: vinculado ? nombreCompleto(vinculado) : 'Sin cuenta', valor: tecnico.id_usuario }]);
    modoEdicion(tecnico);
    hintUsuario.textContent = vinculado
      ? `${datosDeCuenta(vinculado)}. La cuenta vinculada no se puede cambiar; sus datos se editan en Usuarios.`
      : 'La cuenta vinculada no se puede cambiar.';
  } else {
    const candidatos = await buscarCandidatos();
    llenarSelect(
      campos.id_usuario,
      candidatos.map((u) => ({ texto: `${nombreCompleto(u)} · ${u.correo}`, valor: u.id_usuario })),
      'Seleccionar usuario',
    );
    hintUsuario.innerHTML = candidatos.length
      ? 'Solo aparecen cuentas activas con rol Técnico que aún no tienen ficha.'
      : 'No hay cuentas con rol Técnico sin ficha. <a class="card__link" href="/usuario-form.html">Crea primero la cuenta en Usuarios</a>.';
    campos.id_usuario.addEventListener('change', mostrarCuenta);
    campos.fecha_contratacion.value = hoyISO();
  }
  limpiarAlEditar(form);
  guardar.disabled = false;

  const reglasForm = reglas(catalogos, especialidades, Boolean(tecnico));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    alerta.hidden = true;

    const invalido = validarCampos(form, reglasForm);
    if (invalido) {
      invalido.focus();
      return;
    }

    const datos = Object.fromEntries(new FormData(form));
    try {
      const guardado = await conCarga(guardar, 'Guardando…', () =>
        tecnico ? actualizarTecnico(tecnico.id_tecnico, datos) : crearTecnico(datos),
      );
      window.location.href = `/tecnico-detalle.html?id=${guardado.id_tecnico}`;
    } catch (error) {
      alerta.textContent = error.message || 'No pudimos guardar al técnico. Intenta de nuevo.';
      alerta.hidden = false;
      alerta.scrollIntoView({ block: 'center' });
    }
  });
};

iniciar().catch(() => {
  alerta.textContent = 'No pudimos cargar el formulario. Recarga la página.';
  alerta.hidden = false;
});
