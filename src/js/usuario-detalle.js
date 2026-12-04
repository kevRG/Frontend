import './main.js';
import {
  avatarVariante,
  etiquetaRol,
  formatoFecha,
  formatoFechaHora,
  formatoLitros,
  iniciales,
  iniciarPanel,
  leerIdDeUrl,
  mostrarNoEncontrado,
  pillRol,
  setBreadcrumb,
} from './app.js';
import { obtenerUsuario as usuarioDeSesion } from './sesion.js';
import {
  cambiarEstadoUsuario,
  obtenerAbastecimientosDe,
  obtenerRoles,
  obtenerTecnicoDe,
  obtenerUsuario,
  obtenerViviendasDe,
} from './usuarios-api.js';
import { escapar, icono } from './utils.js';

const contenedor = document.querySelector('[data-detalle]');

const ACTIVIDAD_VISIBLE = 8;

/** Registro de la cuenta y abastecimientos que registró, del más reciente al más antiguo. */
const armarActividad = (usuario, abastecimientos) =>
  [
    ...abastecimientos.map((a) => ({
      fecha: a.fechaHora,
      tipo: 'Abastecimiento',
      detalle: `${formatoLitros.format(a.litrosRecibidos)} L a ${a.nombreDeposito ?? 'depósito'}`,
    })),
    { fecha: usuario.fechaRegistro, tipo: 'Registro', detalle: 'Se creó la cuenta en el sistema' },
  ]
    .sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
    .slice(0, ACTIVIDAD_VISIBLE);

/** Viviendas registradas del ciudadano. Solo se muestra si la cuenta es de un ciudadano. */
const tarjetaViviendas = (usuario, viviendas) => {
  if (!usuario.idCiudadano) return '';
  const filas = viviendas.length
    ? viviendas
        .map(
          (v) => `
      <tr>
        <td class="data-table__td">
          ${escapar([v.calle, v.numeroExterior, v.numeroInterior && `int. ${v.numeroInterior}`].filter(Boolean).join(' '))}
          <span class="data-table__secondary">${escapar(v.referencia ?? '')}</span>
        </td>
        <td class="data-table__td">${escapar(v.nombreColonia ?? '—')}</td>
        <td class="data-table__td">${escapar(v.tipoVivienda ?? '—')}</td>
        <td class="data-table__td">${escapar(String(v.numeroHabitantes ?? '—'))}</td>
      </tr>`,
        )
        .join('')
    : '<tr><td class="data-table__empty" colspan="4">Este ciudadano todavía no tiene viviendas registradas.</td></tr>';
  return `
    <section class="card card--spaced" aria-labelledby="viviendas-titulo">
      <header class="card__header">
        <div>
          <p class="eyebrow">Ciudadano</p>
          <h2 class="card__title" id="viviendas-titulo">Viviendas registradas</h2>
        </div>
      </header>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th class="data-table__th" scope="col">Dirección</th>
              <th class="data-table__th" scope="col">Colonia</th>
              <th class="data-table__th" scope="col">Tipo</th>
              <th class="data-table__th" scope="col">Habitantes</th>
            </tr>
          </thead>
          <tbody>${filas}</tbody>
        </table>
      </div>
    </section>`;
};

/** Especialidad con enlace a la ficha del técnico, o "No aplica". */
const fichaTecnica = (tecnico) =>
  tecnico
    ? `<a class="card__link" href="/tecnico-detalle.html?id=${Number(tecnico.id)}">${escapar(tecnico.especialidad)}</a>`
    : 'No aplica';

const render = ({ usuario: u, roles, tecnico, viviendas, actividad, esPropio }) => {
  const activo = u.estado === 'activo';
  const id = Number(u.idUsuario);
  const filas = actividad
    .map(
      (e) => `
      <tr>
        <td class="data-table__td">${escapar(formatoFechaHora.format(new Date(e.fecha)))}</td>
        <td class="data-table__td"><b>${escapar(e.tipo)}</b></td>
        <td class="data-table__td">${escapar(e.detalle)}</td>
      </tr>`,
    )
    .join('');

  contenedor.innerHTML = `
    <header class="page-header">
      <div class="detail-header">
        <span class="avatar avatar--xl ${avatarVariante(id)}" aria-hidden="true">${escapar(iniciales(u.nombreCompleto))}</span>
        <div>
          <p class="eyebrow">Cuenta · USR-${String(id).padStart(3, '0')}</p>
          <h1 class="page-header__title">${escapar(u.nombreCompleto)}</h1>
          <div class="detail-header__badges">
            ${roles.map((r) => `<span class="pill pill--${pillRol(r.nombreRol)}">${escapar(etiquetaRol(r.nombreRol))}</span>`).join('')}
            <span class="pill pill--${activo ? 'success' : 'neutral'}">${activo ? 'Activa' : 'Inactiva'}</span>
          </div>
        </div>
      </div>
      <div class="page-header__actions">
        <button class="button button--secondary" type="button" data-cambiar-estado ${esPropio ? 'disabled title="No puedes desactivar tu propia cuenta"' : ''}>
          ${activo ? 'Desactivar' : 'Activar'}
        </button>
        <a class="button" href="/usuario-form.html?id=${id}">${icono('pencil', 'icon icon--sm')}<span>Editar usuario</span></a>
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
          <div class="info-list__row"><dt class="info-list__term">Registro</dt><dd class="info-list__value">${escapar(formatoFecha.format(new Date(u.fechaRegistro)))}</dd></div>
          <div class="info-list__row"><dt class="info-list__term">Estado</dt><dd class="info-list__value">${activo ? 'Activa' : 'Inactiva'}</dd></div>
          <div class="info-list__row"><dt class="info-list__term">Ficha técnica</dt><dd class="info-list__value">${fichaTecnica(tecnico)}</dd></div>
        </dl>
      </section>
    </div>
    ${tarjetaViviendas(u, viviendas)}`;
};

const cargar = async (id, idSesion) => {
  const usuario = await obtenerUsuario(id);
  if (!usuario) return false;

  const [roles, tecnico, viviendas, abastecimientos] = await Promise.all([
    obtenerRoles(),
    obtenerTecnicoDe(usuario.idUsuario),
    obtenerViviendasDe(usuario.idCiudadano),
    obtenerAbastecimientosDe(usuario.idUsuario),
  ]);

  setBreadcrumb(usuario.nombreCompleto);
  document.title = `${usuario.nombreCompleto} · AguaAlerta`;
  render({
    usuario,
    roles: roles.filter((r) => r.idRol === usuario.idRol),
    tecnico,
    viviendas,
    actividad: armarActividad(usuario, abastecimientos),
    esPropio: usuario.idUsuario === idSesion,
  });

  contenedor.querySelector('[data-cambiar-estado]').addEventListener('click', async (event) => {
    const activo = usuario.estado === 'activo';
    const accion = activo ? 'desactivar' : 'activar';
    if (!window.confirm(`¿Seguro que quieres ${accion} la cuenta de ${usuario.nombreCompleto}?`)) return;
    const boton = event.currentTarget;
    boton.disabled = true;
    try {
      await cambiarEstadoUsuario(usuario.idUsuario, activo ? 'inactivo' : 'activo');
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

iniciar().catch((error) => {
  contenedor.innerHTML = `<p class="empty-state__text">${escapar(error.message)}</p>`;
});
