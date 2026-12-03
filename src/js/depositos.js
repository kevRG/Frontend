import './main.js';
import { api } from './api.js';
import { formatoLitros, iniciarPanel, listaOpcional, llenarSelect, nivelDeposito } from './app.js';
import { obtenerCatalogos } from './datos.js';
import { puedeEntrar } from './permisos.js';
import { obtenerUsuario } from './sesion.js';
import { aFecha, escapar, haceCuanto, icono, normalizar, porcentajeDeposito } from './utils.js';

/* Una caída mayor a estos puntos porcentuales en 6 h se marca como descenso acelerado. */
const CAIDA_ALERTA = 15;
const HORAS_COMPARACION = 6;

const NIVELES = [
  { valor: 'danger', texto: 'Crítico' },
  { valor: 'warning', texto: 'Atención' },
  { valor: 'ok', texto: 'Estable' },
];

const PILL_NIVEL = { danger: 'danger', warning: 'warning', ok: 'success' };

const lista = document.querySelector('[data-lista]');
const vacio = document.querySelector('[data-vacio]');
const conteo = document.querySelector('[data-conteo]');
const filtroTexto = document.querySelector('[data-filtro-texto]');
const filtroNivel = document.querySelector('[data-filtro-nivel]');
const filtroTipo = document.querySelector('[data-filtro-tipo]');

let filas = [];

/* --------------------------------------------------------------------------
   Preparación de datos
   -------------------------------------------------------------------------- */
const prepararFilas = ({ depositos, sensores, lecturas }) =>
  depositos.map((d) => {
    const porcentaje = porcentajeDeposito(d);
    const sensorNivel = sensores.find((s) => s.idDeposito === d.id && s.tipoSensor === 'Nivel ultrasónico');
    const propias = lecturas
      .filter((m) => m.idSensor === sensorNivel?.idSensor && m.porcentajeLlenado != null)
      .sort((a, b) => aFecha(b.fechaHora) - aFecha(a.fechaHora));
    const anterior = propias[HORAS_COMPARACION];
    const descenso = anterior ? anterior.porcentajeLlenado - propias[0].porcentajeLlenado >= CAIDA_ALERTA : false;

    return {
      deposito: d,
      colonia: d.nombreColonia ?? 'Sin colonia',
      porcentaje,
      nivel: nivelDeposito(porcentaje),
      sensor: sensorNivel,
      ultimaLectura: propias[0] ? haceCuanto(aFecha(propias[0].fechaHora)) : null,
      descenso,
    };
  });

/* --------------------------------------------------------------------------
   Render
   -------------------------------------------------------------------------- */
const renderResumen = ({ depositos, sensores }) => {
  const capacidad = depositos.reduce((t, d) => t + (d.capacidadLitros ?? 0), 0);
  const almacenado = depositos.reduce((t, d) => t + (d.nivelActualLitros ?? 0), 0);
  const porcentaje = capacidad ? Math.round((almacenado / capacidad) * 1000) / 10 : 0;
  const enLinea = sensores.filter((s) => s.estado === 'en línea').length;
  const criticos = filas.filter((f) => f.nivel.clave === 'danger').length;

  document.querySelector('[data-resumen-texto]').textContent =
    `Capacidad instalada ${formatoLitros.format(capacidad)} L · Almacenamiento actual ${porcentaje}%`;

  document.querySelector('[data-resumen]').innerHTML = `
    <span class="summary__icon">${icono('database')}</span>
    <div>
      <span class="summary__label">Almacenamiento global</span>
      <span class="summary__value">${formatoLitros.format(almacenado)} L</span>
    </div>
    <div class="summary__progress">
      <div class="summary__bar" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${porcentaje}" aria-label="Capacidad total ocupada">
        <span class="summary__fill" style="--level: ${porcentaje}%"></span>
      </div>
      <span class="summary__caption">${porcentaje}% de capacidad total</span>
    </div>
    <div class="summary__pills">
      <span class="pill pill--success">${enLinea} sensores en línea</span>
      <span class="pill pill--${criticos ? 'danger' : 'neutral'}">${criticos} ${criticos === 1 ? 'alerta crítica' : 'alertas críticas'}</span>
    </div>`;
};

const tarjeta = ({ deposito: d, colonia, porcentaje, nivel, sensor, ultimaLectura, descenso }) => {
  const conectado = sensor?.estado === 'en línea';
  const estadoSensor = conectado ? `Conectado · ${ultimaLectura ?? 'sin lectura'}` : 'Desconectado';
  const alerta =
    nivel.clave === 'danger' || descenso
      ? `<span class="tank-card__alert">${icono('trending-down', 'icon icon--xs')} ${descenso ? 'Descenso acelerado detectado' : 'Nivel crítico · alerta de suministro'}</span>`
      : '';

  return `
    <a class="tank-card ${nivel.clave === 'danger' ? 'tank-card--critical' : ''}" href="/deposito-detalle.html?id=${d.id}">
      <div class="tank-card__head">
        <div>
          <span class="tank-card__type">${escapar(d.tipoDeposito ?? '')}</span>
          <span class="tank-card__name">${escapar(d.nombreDeposito)}</span>
        </div>
        <span class="pill pill--${PILL_NIVEL[nivel.clave]}">${nivel.texto}</span>
      </div>
      <div class="tank-card__content">
        <div class="tank-visual tank-visual--${nivel.clave}">
          <span class="tank-visual__body" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${porcentaje}" aria-label="Nivel de ${escapar(d.nombreDeposito)}">
            <span class="tank-visual__fill" style="--level: ${porcentaje}%"></span>
            <span class="tank-visual__value">${porcentaje}%</span>
          </span>
          <span class="tank-visual__caption">Nivel actual</span>
        </div>
        <div class="tank-card__data">
          <div>
            <span class="tank-card__label">Volumen actual</span>
            <span class="tank-card__value">${formatoLitros.format(d.nivelActualLitros ?? 0)} / ${formatoLitros.format(d.capacidadLitros ?? 0)} L</span>
          </div>
          <div>
            <span class="tank-card__label">Sensor IoT</span>
            <span class="tank-card__value tank-card__value--${conectado ? 'online' : 'offline'}">${icono('radio', 'icon icon--xs')} ${escapar(estadoSensor)}</span>
          </div>
          <div>
            <span class="tank-card__label">Colonia</span>
            <span class="tank-card__value">${escapar(colonia)}</span>
          </div>
          ${alerta}
        </div>
      </div>
      <span class="tank-card__foot">Ver telemetría e historial ${icono('arrow-right', 'icon icon--sm')}</span>
    </a>`;
};

const renderLista = () => {
  const texto = normalizar(filtroTexto.value);
  const visibles = filas.filter(
    (f) =>
      (!texto || normalizar(`${f.deposito.nombreDeposito} ${f.colonia}`).includes(texto)) &&
      (!filtroNivel.value || f.nivel.clave === filtroNivel.value) &&
      (!filtroTipo.value || f.deposito.tipoDeposito === filtroTipo.value),
  );

  lista.innerHTML = visibles.map(tarjeta).join('');
  lista.hidden = visibles.length === 0;
  vacio.hidden = visibles.length > 0;
  conteo.textContent = `${visibles.length} de ${filas.length} depósitos`;
};

/* --------------------------------------------------------------------------
   Arranque
   -------------------------------------------------------------------------- */
const iniciar = async () => {
  if (!(await iniciarPanel())) return;

  /* Solo administración registra depósitos. */
  document.querySelector('[data-solo-gestion]').hidden = !puedeEntrar('deposito-form', obtenerUsuario()?.role);

  /* La colonia ya viene en cada depósito (nombreColonia). Sensores y lecturas quedan vacíos
     mientras sus controllers no estén en la API. */
  const [depositos, sensores, lecturas, catalogos] = await Promise.all([
    api.get('/api/depositos'),
    listaOpcional(api.get('/api/sensores')),
    listaOpcional(api.get('/api/lecturas')),
    obtenerCatalogos(),
  ]);

  filas = prepararFilas({ depositos, sensores, lecturas });
  llenarSelect(filtroNivel, NIVELES, 'Todos los niveles');
  llenarSelect(
    filtroTipo,
    catalogos.tipos_deposito.map((t) => ({ texto: t, valor: t })),
    'Todos los tipos',
  );

  renderResumen({ depositos, sensores });
  renderLista();

  filtroTexto.addEventListener('input', renderLista);
  [filtroNivel, filtroTipo].forEach((s) => s.addEventListener('change', renderLista));
  document.querySelectorAll('[data-limpiar]').forEach((boton) =>
    boton.addEventListener('click', () => {
      filtroTexto.value = '';
      filtroNivel.value = '';
      filtroTipo.value = '';
      renderLista();
      filtroTexto.focus();
    }),
  );
};

iniciar().catch(() => {
  lista.innerHTML = '<p class="empty-state__text">No pudimos cargar los depósitos. Recarga la página.</p>';
});
