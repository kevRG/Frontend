import './main.js';
import { api } from './api.js';
import {
  formatoFecha,
  formatoFechaHora,
  formatoLitros,
  iniciarPanel,
  leerIdDeUrl,
  listaOpcional,
  mostrarNoEncontrado,
  nivelDeposito,
  setBreadcrumb,
} from './app.js';
import { puedeEntrar } from './permisos.js';
import { obtenerUsuario } from './sesion.js';
import { UMBRAL_CRITICO, aFecha, escapar, haceCuanto, icono, porcentajeDeposito } from './utils.js';

const contenedor = document.querySelector('[data-detalle]');
const PILL_NIVEL = { danger: 'danger', warning: 'warning', ok: 'success' };
const TEXTO_NIVEL = { danger: 'Nivel crítico', warning: 'Nivel en atención', ok: 'Nivel estable' };
const CAIDA_EVENTO = 10;
const HORAS_GRAFICA = 24;

const codigo = (id) => `TAN-${String(id).padStart(3, '0')}`;

/* --------------------------------------------------------------------------
   Gráfica de las últimas 24 horas
   -------------------------------------------------------------------------- */
const graficaNivel = (lecturas, capacidad) => {
  if (lecturas.length < 2) return '<p class="data-table__empty">Aún no hay suficientes lecturas para graficar.</p>';

  const ancho = 700;
  const alto = 240;
  const margen = { arriba: 12, derecha: 12, abajo: 26, izquierda: 44 };
  const area = { ancho: ancho - margen.izquierda - margen.derecha, alto: alto - margen.arriba - margen.abajo };
  const inicio = aFecha(lecturas[0].fechaHora).getTime();
  const fin = aFecha(lecturas.at(-1).fechaHora).getTime();
  const x = (fecha) => margen.izquierda + ((aFecha(fecha).getTime() - inicio) / Math.max(1, fin - inicio)) * area.ancho;
  const y = (porcentaje) => margen.arriba + (1 - porcentaje / 100) * area.alto;

  const puntos = lecturas.map((m) => `${x(m.fechaHora).toFixed(1)},${y(m.porcentajeLlenado).toFixed(1)}`);
  const base = y(0).toFixed(1);
  const areaPath = `M${puntos[0].split(',')[0]},${base} L${puntos.join(' L')} L${puntos.at(-1).split(',')[0]},${base} Z`;

  /* Mayor caída entre dos lecturas seguidas: posible fuga. */
  let evento = null;
  for (let i = 1; i < lecturas.length; i += 1) {
    const caida = lecturas[i - 1].porcentajeLlenado - lecturas[i].porcentajeLlenado;
    if (caida >= CAIDA_EVENTO && (!evento || caida > evento.caida)) evento = { caida, lectura: lecturas[i] };
  }

  const lineasGuia = [0, 25, 50, 75, 100]
    .map(
      (p) => `
      <line class="chart__grid" x1="${margen.izquierda}" x2="${ancho - margen.derecha}" y1="${y(p)}" y2="${y(p)}" />
      <text class="chart__axis" x="${margen.izquierda - 8}" y="${y(p) + 3}" text-anchor="end">${p}%</text>`,
    )
    .join('');

  const etiquetasX = lecturas
    .filter((_, i) => i % 6 === 0 || i === lecturas.length - 1)
    .map((m) => {
      const fecha = aFecha(m.fechaHora);
      const texto = m === lecturas.at(-1) ? 'Ahora' : fecha.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
      return `<text class="chart__axis" x="${x(m.fechaHora)}" y="${alto - 6}" text-anchor="middle">${texto}</text>`;
    })
    .join('');

  const marcaEvento = evento
    ? `<circle class="chart__event" cx="${x(evento.lectura.fechaHora)}" cy="${y(evento.lectura.porcentajeLlenado)}" r="6">
         <title>Caída abrupta: −${formatoLitros.format(Math.round((evento.caida / 100) * capacidad))} L</title>
       </circle>`
    : '';

  return `
    <svg class="chart__svg" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="Nivel del depósito en las últimas 24 horas">
      ${lineasGuia}
      <path class="chart__area" d="${areaPath}" />
      <polyline class="chart__line" points="${puntos.join(' ')}" />
      <line class="chart__threshold" x1="${margen.izquierda}" x2="${ancho - margen.derecha}" y1="${y(UMBRAL_CRITICO)}" y2="${y(UMBRAL_CRITICO)}" />
      <text class="chart__threshold-label" x="${ancho - margen.derecha}" y="${y(UMBRAL_CRITICO) - 6}" text-anchor="end">Umbral crítico ${UMBRAL_CRITICO}%</text>
      ${marcaEvento}
      ${etiquetasX}
    </svg>
    <div class="chart__legend">
      <span>Nivel de llenado (%)</span>
      ${evento ? `<span>● Caída abrupta de ${evento.caida.toFixed(0)} puntos: posible fuga</span>` : '<span>Sin caídas abruptas en el periodo</span>'}
    </div>`;
};

/* --------------------------------------------------------------------------
   Render
   -------------------------------------------------------------------------- */
const filaSensor = (s) => `
  <div class="info-list__row"><dt class="info-list__term">Tipo</dt><dd class="info-list__value">${escapar(s.tipoSensor ?? '—')}</dd></div>
  <div class="info-list__row"><dt class="info-list__term">Marca y modelo</dt><dd class="info-list__value">${escapar(`${s.marca} ${s.modelo}`)}</dd></div>
  <div class="info-list__row"><dt class="info-list__term">Estado</dt><dd class="info-list__value"><span class="pill pill--${s.estado === 'en línea' ? 'success' : 'danger'}">${escapar(s.estado)}</span></dd></div>
  <div class="info-list__row"><dt class="info-list__term">Última conexión</dt><dd class="info-list__value">${escapar(s.ultimaConexion ? haceCuanto(aFecha(s.ultimaConexion)) : 'Sin conexión registrada')}</dd></div>`;

/* El abastecimiento ya trae nombreFuente y nombreResponsable; el tipo de fuente sale de /api/fuentes. */
const filasAbastecimiento = (abastecimientos, fuentes) => {
  if (!abastecimientos.length) {
    return '<tr><td class="data-table__empty" colspan="4">Este depósito no tiene abastecimientos registrados.</td></tr>';
  }
  const fuentePorId = new Map(fuentes.map((f) => [f.idFuente, f]));
  return abastecimientos
    .map((a) => {
      const fuente = fuentePorId.get(a.idFuente);
      return `
      <tr>
        <td class="data-table__td">${escapar(formatoFechaHora.format(aFecha(a.fechaHora)))}</td>
        <td class="data-table__td">${escapar(a.nombreFuente ?? '—')}<span class="data-table__secondary">${escapar(fuente?.tipoFuente ?? '')}</span></td>
        <td class="data-table__td">${formatoLitros.format(a.litrosRecibidos ?? 0)} L</td>
        <td class="data-table__td">${escapar(a.nombreResponsable || '—')}</td>
      </tr>`;
    })
    .join('');
};

const render = ({ deposito: d, sensores, lecturas, ultima, abastecimientos, fuentes }) => {
  const porcentaje = porcentajeDeposito(d);
  const nivel = nivelDeposito(porcentaje);
  const sensorNivel = sensores.find((s) => s.tipoSensor === 'Nivel ultrasónico');
  const enLinea = sensorNivel?.estado === 'en línea';
  const esAdmin = puedeEntrar('deposito-form', obtenerUsuario()?.role);

  contenedor.innerHTML = `
    <header class="page-header">
      <div>
        <p class="eyebrow">Depósito · ${codigo(d.id)}</p>
        <h1 class="page-header__title">${escapar(d.nombreDeposito)}</h1>
        <p class="page-header__text">${escapar(d.tipoDeposito ?? 'Sin tipo')} · Colonia ${escapar(d.nombreColonia ?? 'sin asignar')} · ${ultima ? `Última lectura ${escapar(haceCuanto(aFecha(ultima.fechaHora)))}` : 'Sin lecturas'}</p>
      </div>
      <div class="page-header__actions">
        <span class="pill pill--${enLinea ? 'success' : 'danger'}">${enLinea ? 'Sensor en línea' : 'Sensor sin conexión'}</span>
        ${
          esAdmin
            ? `<button class="button button--secondary" type="button" data-eliminar>Eliminar</button>
               <a class="button" href="/deposito-form.html?id=${d.id}">${icono('pencil', 'icon icon--sm')}<span>Editar depósito</span></a>`
            : ''
        }
      </div>
    </header>

    <div class="detail-grid">
      <section class="card" aria-label="Nivel actual">
        <div class="level-hero">
          <div class="tank-visual tank-visual--lg tank-visual--${nivel.clave}">
            <span class="tank-visual__body" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${porcentaje}" aria-label="Nivel actual">
              <span class="tank-visual__fill" style="--level: ${porcentaje}%"></span>
              <span class="tank-visual__value">${porcentaje}%</span>
            </span>
            <span class="tank-visual__caption">Nivel actual</span>
          </div>
          <div>
            <span class="pill pill--${PILL_NIVEL[nivel.clave]}">${TEXTO_NIVEL[nivel.clave]}</span>
            <p class="level-hero__value">${formatoLitros.format(d.nivelActualLitros ?? 0)} <span class="level-hero__unit">litros</span></p>
            <p class="level-hero__text">de ${formatoLitros.format(d.capacidadLitros ?? 0)} L de capacidad · Estado ${escapar(d.estado ?? '—')}</p>
          </div>
        </div>
        <div class="stat-tiles">
          <div class="stat-tile"><span class="stat-tile__label">Temperatura</span><span class="stat-tile__value">${ultima?.temperatura != null ? `${ultima.temperatura} °C` : '—'}</span></div>
          <div class="stat-tile"><span class="stat-tile__label">Ubicación</span><span class="stat-tile__value stat-tile__value--text">${escapar(d.ubicacion ?? '—')}</span></div>
          <div class="stat-tile"><span class="stat-tile__label">Instalación</span><span class="stat-tile__value stat-tile__value--text">${escapar(d.fechaInstalacion ? formatoFecha.format(aFecha(d.fechaInstalacion)) : '—')}</span></div>
        </div>
      </section>

      <section class="card" aria-labelledby="sensores-titulo">
        <header class="card__header">
          <div>
            <p class="eyebrow">Sensores asociados</p>
            <h2 class="card__title" id="sensores-titulo">${sensores.length} ${sensores.length === 1 ? 'sensor' : 'sensores'} IoT</h2>
          </div>
          ${icono('radio')}
        </header>
        ${sensores.length ? sensores.map((s) => `<dl class="info-list">${filaSensor(s)}</dl>`).join('') : '<p class="data-table__empty">Sin sensores vinculados.</p>'}
      </section>
    </div>

    <section class="card" aria-labelledby="historial-titulo">
      <header class="card__header">
        <div>
          <p class="eyebrow">Histórico de nivel</p>
          <h2 class="card__title" id="historial-titulo">Comportamiento de las últimas 24 horas</h2>
        </div>
      </header>
      <div class="chart">${graficaNivel(lecturas, d.capacidadLitros ?? 0)}</div>
    </section>

    <section class="card card--reports" aria-labelledby="abastecimientos-titulo">
      <header class="card__header">
        <div>
          <p class="eyebrow">Suministro</p>
          <h2 class="card__title" id="abastecimientos-titulo">Historial de abastecimientos</h2>
        </div>
      </header>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th class="data-table__th" scope="col">Fecha</th>
              <th class="data-table__th" scope="col">Fuente</th>
              <th class="data-table__th" scope="col">Litros</th>
              <th class="data-table__th" scope="col">Responsable</th>
            </tr>
          </thead>
          <tbody>${filasAbastecimiento(abastecimientos, fuentes)}</tbody>
        </table>
      </div>
    </section>`;
};

/* --------------------------------------------------------------------------
   Arranque
   -------------------------------------------------------------------------- */
const noEncontrado = () => {
  setBreadcrumb('No localizado');
  mostrarNoEncontrado(contenedor, {
    titulo: 'Depósito no localizado',
    texto: 'El depósito que buscas no existe o el enlace es incorrecto.',
    href: '/depositos.html',
    enlace: 'Ver todos los depósitos',
  });
};

/** Borra el depósito (solo administración). Si tiene sensores u otros registros la API responde 409. */
const conectarEliminar = (deposito) => {
  const boton = contenedor.querySelector('[data-eliminar]');
  if (!boton) return;
  boton.addEventListener('click', async () => {
    if (!window.confirm(`¿Seguro que quieres eliminar el depósito ${deposito.nombreDeposito}? Esta acción no se puede deshacer.`)) return;
    boton.disabled = true;
    try {
      await api.delete(`/api/depositos/${deposito.id}`);
      window.location.href = '/depositos.html';
    } catch (error) {
      window.alert(error.message);
      boton.disabled = false;
    }
  });
};

const iniciar = async () => {
  if (!(await iniciarPanel())) return;

  const id = leerIdDeUrl();
  const deposito = id
    ? await api.get(`/api/depositos/${id}`).catch((error) => {
        if (error.status === 404) return null;
        throw error;
      })
    : null;
  if (!deposito) {
    noEncontrado();
    return;
  }

  /* Sensores, lecturas, abastecimientos y fuentes quedan vacíos mientras sus controllers no estén en la API. */
  const [sensores, todasLecturas, abastecimientos, fuentes] = await Promise.all([
    listaOpcional(api.get(`/api/sensores?idDeposito=${deposito.id}`)),
    listaOpcional(api.get(`/api/lecturas?idDeposito=${deposito.id}`)),
    listaOpcional(api.get(`/api/abastecimientos?idDeposito=${deposito.id}`)),
    listaOpcional(api.get('/api/fuentes')),
  ]);

  const idNivel = sensores.find((s) => s.tipoSensor === 'Nivel ultrasónico')?.idSensor;
  const lecturasNivel = todasLecturas
    .filter((m) => m.idSensor === idNivel && m.porcentajeLlenado != null)
    .sort((a, b) => aFecha(a.fechaHora) - aFecha(b.fechaHora));
  const desde = Date.now() - HORAS_GRAFICA * 60 * 60 * 1000;

  setBreadcrumb(deposito.nombreDeposito);
  document.title = `${deposito.nombreDeposito} · AguaAlerta`;
  render({
    deposito,
    sensores,
    lecturas: lecturasNivel.filter((m) => aFecha(m.fechaHora).getTime() >= desde),
    ultima: lecturasNivel.at(-1),
    abastecimientos: abastecimientos.toSorted((a, b) => aFecha(b.fechaHora) - aFecha(a.fechaHora)),
    fuentes,
  });
  conectarEliminar(deposito);
  contenedor.removeAttribute('aria-busy');
};

iniciar().catch(() => {
  contenedor.innerHTML = '<p class="empty-state__text">No pudimos cargar el depósito. Recarga la página.</p>';
});
