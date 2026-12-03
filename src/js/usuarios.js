import './main.js';
import {
  avatarVariante,
  etiquetaRol,
  formatoFecha,
  iniciales,
  iniciarPanel,
  llenarSelect,
  pillRol,
} from './app.js';
import { obtenerRoles, obtenerUsuarios } from './usuarios-api.js';
import { escapar, normalizar } from './utils.js';

const lista = document.querySelector('[data-lista]');
const vacio = document.querySelector('[data-vacio]');
const conteo = document.querySelector('[data-conteo]');
const filtroTexto = document.querySelector('[data-filtro-texto]');
const filtroRol = document.querySelector('[data-filtro-rol]');
const filtroEstado = document.querySelector('[data-filtro-estado]');

let usuarios = [];
let rolesDe = new Map();

const tarjeta = (u) => {
  const id = Number(u.idUsuario);
  const roles = rolesDe.get(u.idUsuario) ?? [];
  const principal = roles[0]?.nombreRol ?? 'Sin rol';
  const activo = u.estado === 'activo';
  return `
    <article class="person-card">
      <div class="person-card__top">
        <span class="avatar ${avatarVariante(id)}" aria-hidden="true">${escapar(iniciales(u.nombreCompleto))}</span>
        <span class="pill pill--${pillRol(principal)}">${escapar(etiquetaRol(principal))}</span>
      </div>
      <h2 class="person-card__name">${escapar(u.nombreCompleto)}</h2>
      <p class="person-card__text">${escapar(u.correo)}</p>
      <div class="person-card__metrics">
        <div>
          <span class="person-card__metric-label">Registro</span>
          <span class="person-card__metric-value">${escapar(formatoFecha.format(new Date(u.fechaRegistro)))}</span>
        </div>
        <div>
          <span class="person-card__metric-label">Estado</span>
          <span class="person-card__metric-value">${activo ? 'Activo' : 'Inactivo'}</span>
        </div>
      </div>
      <a class="person-card__link" href="/usuario-detalle.html?id=${id}">Ver perfil y actividad</a>
    </article>`;
};

const renderLista = () => {
  const texto = normalizar(filtroTexto.value);
  const visibles = usuarios.filter((u) => {
    const roles = rolesDe.get(u.idUsuario) ?? [];
    return (
      (!texto || normalizar(`${u.nombreCompleto} ${u.correo}`).includes(texto)) &&
      (!filtroRol.value || roles.some((r) => r.idRol === Number(filtroRol.value))) &&
      (!filtroEstado.value || u.estado === filtroEstado.value)
    );
  });
  lista.innerHTML = visibles.map(tarjeta).join('');
  vacio.hidden = visibles.length > 0;
  conteo.textContent = `${visibles.length} de ${usuarios.length} cuentas`;
};

const iniciar = async () => {
  if (!(await iniciarPanel())) return;

  const [listaUsuarios, roles] = await Promise.all([obtenerUsuarios(), obtenerRoles()]);
  usuarios = listaUsuarios.sort((a, b) => a.nombreCompleto.localeCompare(b.nombreCompleto, 'es'));
  rolesDe = new Map(usuarios.map((u) => [u.idUsuario, roles.filter((r) => r.idRol === u.idRol)]));

  const activos = usuarios.filter((u) => u.estado === 'activo').length;
  document.querySelector('[data-resumen-texto]').textContent =
    `Gestión de accesos, roles y estado de cuentas · ${activos} de ${usuarios.length} activas`;

  llenarSelect(filtroRol, roles.map((r) => ({ texto: etiquetaRol(r.nombreRol), valor: r.idRol })), 'Todos los roles');
  llenarSelect(
    filtroEstado,
    [
      { texto: 'Activos', valor: 'activo' },
      { texto: 'Inactivos', valor: 'inactivo' },
    ],
    'Todos los estados',
  );
  renderLista();

  filtroTexto.addEventListener('input', renderLista);
  [filtroRol, filtroEstado].forEach((s) => s.addEventListener('change', renderLista));
  document.querySelectorAll('[data-limpiar]').forEach((boton) =>
    boton.addEventListener('click', () => {
      filtroTexto.value = '';
      filtroRol.value = '';
      filtroEstado.value = '';
      renderLista();
      filtroTexto.focus();
    }),
  );
};

/* Muestra el mensaje que regresa la API. */
iniciar().catch((error) => {
  lista.innerHTML = `<p class="empty-state__text">${escapar(error.message)}</p>`;
});
