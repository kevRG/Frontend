import './main.js';
import { api } from './api.js';
import {
  conCarga,
  hoyISO,
  iniciarPanel,
  leerIdDeUrl,
  limpiarAlEditar,
  llenarSelect,
  mostrarNoEncontrado,
  obtenerCatalogos,
  setBreadcrumb,
  validarCampos,
} from './app.js';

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

/*
 * La ficha del técnico guarda especialidad, fecha de contratación y disponibilidad. El nombre,
 * el teléfono y el correo salen de su cuenta en Usuarios. Para crearla se manda el correo de
 * una cuenta con rol tecnico que todavía no tenga ficha; la especialidad se manda por nombre.
 */

/** Cuentas activas con rol tecnico que todavía no tienen ficha. */
const buscarCandidatos = (tecnicos) => {
  const conFicha = new Set(tecnicos.map((t) => t.idUsuario));
  return usuarios.filter((u) => u.estado === 'activo' && u.rol === 'tecnico' && !conFicha.has(u.idUsuario));
};

const datosDeCuenta = (u) => [u.nombreCompleto, u.telefono, u.correo].filter(Boolean).join(' · ');

/** Muestra (solo lectura) los datos de la cuenta elegida. */
const mostrarCuenta = () => {
  const usuario = usuarios.find((u) => u.idUsuario === Number(campos.id_usuario.value));
  if (usuario) hintUsuario.textContent = datosDeCuenta(usuario);
};

const reglas = (catalogos, especialidades, edicion) => ({
  id_usuario: (v) => (!edicion && !v ? 'Selecciona la cuenta de usuario del técnico.' : ''),
  id_especialidad: (v) => (!especialidades.some((e) => e.especialidad === v) ? 'Selecciona la especialidad.' : ''),
  disponibilidad: (v) => (!catalogos.disponibilidades.includes(v) ? 'Selecciona la disponibilidad.' : ''),
  fecha_contratacion: (v) => (v && v > hoyISO() ? 'La fecha no puede ser futura.' : ''),
});

const modoEdicion = (tecnico) => {
  const nombre = `${tecnico.nombre} ${tecnico.apellidos}`;
  document.querySelector('[data-titulo]').textContent = 'Editar técnico';
  document.title = `Editar ${nombre} · AguaAlerta`;
  setBreadcrumb('Editar técnico');
  guardar.textContent = 'Guardar cambios';
  document.querySelectorAll('[data-volver]').forEach((a) => (a.href = `/tecnico-detalle.html?id=${Number(tecnico.id)}`));

  llenarSelect(campos.id_usuario, [{ texto: nombre, valor: tecnico.idUsuario }]);
  campos.id_usuario.disabled = true;
  hintUsuario.textContent = `${[nombre, tecnico.telefono, tecnico.correo].filter(Boolean).join(' · ')}. La cuenta vinculada no se puede cambiar; sus datos se editan en Usuarios.`;
  campos.id_especialidad.value = tecnico.especialidad;
  campos.disponibilidad.value = tecnico.disponibilidad;
  campos.fecha_contratacion.value = tecnico.fechaContratacion ?? '';
};

const modoAlta = (tecnicos) => {
  const candidatos = buscarCandidatos(tecnicos);
  llenarSelect(
    campos.id_usuario,
    candidatos.map((u) => ({ texto: `${u.nombreCompleto} · ${u.correo}`, valor: u.idUsuario })),
    'Seleccionar usuario',
  );
  hintUsuario.innerHTML = candidatos.length
    ? 'Solo aparecen cuentas activas con rol Técnico que aún no tienen ficha.'
    : 'No hay cuentas con rol Técnico sin ficha. <a class="card__link" href="/usuario-form.html">Crea primero la cuenta en Usuarios</a>.';
  campos.id_usuario.addEventListener('change', mostrarCuenta);
  campos.fecha_contratacion.value = hoyISO();
};

/** El técnico que se edita, o null si no existe (404). */
const obtenerTecnico = (id) =>
  api.get(`/api/tecnicos/${id}`).catch((error) => {
    if (error.status === 404) return null;
    throw error;
  });

const iniciar = async () => {
  if (!(await iniciarPanel())) return;

  const id = leerIdDeUrl();
  const [catalogos, especialidades, tecnico, listaUsuarios, tecnicos] = await Promise.all([
    obtenerCatalogos(),
    api.get('/api/especialidades'),
    id ? obtenerTecnico(id) : null,
    id ? [] : api.get('/api/usuarios'),
    id ? [] : api.get('/api/tecnicos'),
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

  /* La API recibe la especialidad por nombre. */
  llenarSelect(
    campos.id_especialidad,
    especialidades.map((e) => ({ texto: e.especialidad, valor: e.especialidad })),
    'Seleccionar especialidad',
  );
  llenarSelect(campos.disponibilidad, catalogos.disponibilidades.map((d) => ({ texto: d, valor: d })));
  campos.fecha_contratacion.max = hoyISO();

  if (tecnico) modoEdicion(tecnico);
  else modoAlta(tecnicos);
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

    const datos = {
      especialidad: campos.id_especialidad.value,
      fechaContratacion: campos.fecha_contratacion.value || null,
      disponibilidad: campos.disponibilidad.value,
    };
    if (!tecnico) {
      datos.correo = usuarios.find((u) => u.idUsuario === Number(campos.id_usuario.value))?.correo;
    }

    try {
      const guardado = await conCarga(guardar, 'Guardando…', () =>
        tecnico ? api.put(`/api/tecnicos/${Number(tecnico.id)}`, datos) : api.post('/api/tecnicos', datos),
      );
      window.location.href = `/tecnico-detalle.html?id=${Number(guardado.id)}`;
    } catch (error) {
      alerta.textContent = error.message;
      alerta.hidden = false;
      alerta.scrollIntoView({ block: 'center' });
    }
  });
};

/* Muestra el mensaje que regresa la API. */
iniciar().catch((error) => {
  alerta.textContent = error.message;
  alerta.hidden = false;
});
