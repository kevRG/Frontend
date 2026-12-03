import './main.js';
import {
  avatarVariante,
  etiquetaRol,
  formatoFecha,
  formatoFechaHora,
  iniciales,
  iniciarPanel,
  leerIdDeUrl,
  mostrarNoEncontrado,
  nombreCompleto,
  pillRol,
  setBreadcrumb,
} from './app.js';
import { obtenerUsuario as usuarioDeSesion } from './sesion.js';
import { cambiarEstadoUsuario, obtenerEspecialidad, obtenerRoles, obtenerUsuario } from './usuarios-api.js';
import { aFecha, escapar, icono } from './utils.js';

const contenedor = document.querySelector('[data-detalle]');

/* Las viviendas y la actividad se agregan cuando la API tenga esas rutas. */
const armarActividad = (usuario) => [
  { fecha: usuario.fecha_registro, tipo: 'Registro', detalle: 'Se creó la cuenta en el sistema' },
];

const render = ({ usuario: u, roles, especialidad, actividad, esPropio }) => {
  const activo = u.estado === 'activo';
  const filas = actividad
    .map(
      (e) => `
      <tr>
        <td class="data-table__td">${escapar(formatoFechaHora.format(aFecha(e.fecha)))}</td>
        <td class="data-table__td"><b>${escapar(e.tipo)}</b></td>
        <td class="data-table__td">${escapar(e.detalle)}</td>
      </tr>`,
    )
    .join('');

  contenedor.innerHTML = `
    <header class="page-header">
      <div class="detail-header">
        <span class="avatar avatar--xl ${avatarVariante(u.id_usuario)}" aria-hidden="true">${escapar(iniciales(nombreCompleto(u)))}</span>
        <div>
          <p class="eyebrow">Cuenta · USR-${String(u.id_usuario).padStart(3, '0')}</p>
          <h1 class="page-header__title">${escapar(nombreCompleto(u))}</h1>
          <div class="detail-header__badges">
            ${roles.map((r) => `<span class="pill pill--${pillRol(r.nombre_rol)}">${escapar(etiquetaRol(r.nombre_rol))}</span>`).join('')}
            <span class="pill pill--${activo ? 'success' : 'neutral'}">${activo ? 'Activa' : 'Inactiva'}</span>
          </div>
        </div>
      </div>
      <div class="page-header__actions">
        <button class="button button--secondary" type="button" data-cambiar-estado ${esPropio ? 'disabled title="No puedes desactivar tu propia cuenta"' : ''}>
          ${activo ? 'Desactivar' : 'Activar'}
        </button>
        <a class="button" href="/usuario-form.html?id=${u.id_usuario}">${icono('pencil', 'icon icon--sm')}<span>Editar usuario</span></a>
      </div>
    </header>

    <div class="detail-grid">
      <section class="card" aria-labelledby="actividad-titulo">
        <header class="card__header">
          <div>
            <p class="eyebrow">Historial</p>
            <h2 class="card__title" id="actividad-titulo">Actividad reciente</h2>
          </div>
        </header>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th class="data-table__th" scope="col">Fecha</th>
                <th class="data-table__th" scope="col">Tipo</th>
                <th class="data-table__th" scope="col">Detalle</th>
              </tr>
            </thead>
            <tbody>${filas}</tbody>
          </table>
        </div>
      </section>

      <section class="card" aria-labelledby="contacto-titulo">
        <header class="card__header">
          <div>
            <p class="eyebrow">Datos de contacto</p>
            <h2 class="card__title" id="contacto-titulo">Información de la cuenta</h2>
          </div>
        </header>
        <dl class="info-list">
          <div class="info-list__row"><dt class="info-list__term">Correo</dt><dd class="info-list__value">${escapar(u.correo)}</dd></div>
          <div class="info-list__row"><dt class="info-list__term">Teléfono</dt><dd class="info-list__value">${escapar(u.telefono ?? '—')}</dd></div>
          <div class="info-list__row"><dt class="info-list__term">Registro</dt><dd class="info-list__value">${escapar(formatoFecha.format(aFecha(u.fecha_registro)))}</dd></div>
          <div class="info-list__row"><dt class="info-list__term">Estado</dt><dd class="info-list__value">${activo ? 'Activa' : 'Inactiva'}</dd></div>
          <div class="info-list__row"><dt class="info-list__term">Ficha técnica</dt><dd class="info-list__value">${escapar(especialidad ?? 'No aplica')}</dd></div>
        </dl>
      </section>
    </div>`;
};

const cargar = async (id, idSesion) => {
  const usuario = await obtenerUsuario(id);
  if (!usuario) return false;

  const [roles, especialidad] = await Promise.all([obtenerRoles(), obtenerEspecialidad(usuario.id_usuario)]);

  setBreadcrumb(nombreCompleto(usuario));
  document.title = `${nombreCompleto(usuario)} · AguaAlerta`;
  render({
    usuario,
    roles: roles.filter((r) => r.id_rol === usuario.id_rol),
    especialidad,
    actividad: armarActividad(usuario),
    esPropio: usuario.id_usuario === idSesion,
  });

  contenedor.querySelector('[data-cambiar-estado]').addEventListener('click', async (event) => {
    const activo = usuario.estado === 'activo';
    const accion = activo ? 'desactivar' : 'activar';
    if (!window.confirm(`¿Seguro que quieres ${accion} la cuenta de ${nombreCompleto(usuario)}?`)) return;
    const boton = event.currentTarget;
    boton.disabled = true;
    try {
      await cambiarEstadoUsuario(usuario.id_usuario, activo ? 'inactivo' : 'activo');
      await cargar(id, idSesion);
    } catch (error) {
      boton.disabled = false;
      window.alert(error.message);
    }
  });
  return true;
};

const iniciar = async () => {
  if (!(await iniciarPanel())) return;

  const id = leerIdDeUrl();
  if (!id || !(await cargar(id, usuarioDeSesion()?.id))) {
    setBreadcrumb('No localizado');
    mostrarNoEncontrado(contenedor, {
      titulo: 'Usuario no localizado',
      texto: 'La cuenta que buscas no existe o el enlace es incorrecto.',
      href: '/usuarios.html',
      enlace: 'Ver todos los usuarios',
    });
    return;
  }
  contenedor.removeAttribute('aria-busy');
};

iniciar().catch(() => {
  contenedor.innerHTML = '<p class="empty-state__text">No pudimos cargar la cuenta. Recarga la página.</p>';
});
