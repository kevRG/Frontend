import './main.js';
import { api } from './api.js';
import { ESTADOS_REPORTE, PRIORIDADES, formatoLitros, iniciarPanel, listaOpcional, nivelDeposito } from './app.js';
import { UMBRAL_CRITICO, aFecha, escapar, haceCuanto, icono, mismoDia, porcentajeDeposito, variacion } from './utils.js';

/* --------------------------------------------------------------------------
   Configuración de la vista
   -------------------------------------------------------------------------- */
const TANQUES_VISIBLES = 4;
const REPORTES_VISIBLES = 3;
const ESTADOS_ACTIVOS_ASIGNACION = ['Programada', 'En camino', 'En sitio'];

/* Proyección de latitud/longitud al área del mapa (1000 × 440 unidades = 100 % × 100 %). */
const MAPA = { lonMin: -99.3, lonMax: -99.2, latMax: 18.97, latMin: 18.926, ancho: 1000, alto: 440 };
/* Los depósitos se dibujan junto al punto de su colonia para no encimarse con las incidencias. */
const DESFASE_DEPOSITO = { x: -140, y: 112 };

const formatoDia = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' });

/* --------------------------------------------------------------------------
   Utilidades de la vista
   -------------------------------------------------------------------------- */
const proyectar = ({ latitud, longitud }) => ({
  x: Math.round(((longitud - MAPA.lonMin) / (MAPA.lonMax - MAPA.lonMin)) * MAPA.ancho),
  y: Math.round(((MAPA.latMax - latitud) / (MAPA.latMax - MAPA.latMin)) * MAPA.alto),
});

const fechaReporte = (reporte) => aFecha(reporte.fechaReporte, reporte.horaReporte);

const formatoFechaCorta = (fecha) => {
  const hora = fecha.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
  const ayer = new Date();
  ayer.setDate(ayer.getDate() - 1);
  if (mismoDia(fecha)) return `Hoy, ${hora}`;
  if (mismoDia(fecha, ayer)) return `Ayer, ${hora}`;
  return `${formatoDia.format(fecha)}, ${hora}`;
};

const formatoDuracion = (minutos) => `${Math.floor(minutos / 60)}h ${String(Math.round(minutos % 60)).padStart(2, '0')}m`;

const promedioCierre = (asignaciones, desdeDias, hastaDias) => {
  const ahora = Date.now();
  const duraciones = asignaciones
    .filter((a) => a.estado === 'Concluida' && a.fechaTermino)
    .filter((a) => {
      const dias = (ahora - aFecha(a.fechaTermino)) / 86_400_000;
      return dias >= desdeDias && dias < hastaDias;
    })
    .map((a) => (aFecha(a.fechaTermino) - aFecha(a.fechaAsignacion)) / 60_000);
  return duraciones.length ? duraciones.reduce((x, y) => x + y, 0) / duraciones.length : 0;
};

const saludo = () => {
  const hora = new Date().getHours();
  if (hora < 12) return 'Buenos días';
  if (hora < 19) return 'Buenas tardes';
  return 'Buenas noches';
};

/* --------------------------------------------------------------------------
   Render: saludo y KPIs
   -------------------------------------------------------------------------- */
const kpi = ({ icon, modificador, pill, pillModificador, valor, etiqueta }) => `
  <li class="kpi">
    <div class="kpi__top">
      <span class="kpi__icon kpi__icon--${modificador}">${icono(icon)}</span>
      <span class="pill pill--${pillModificador}">${escapar(pill)}</span>
    </div>
    <span class="kpi__value">${escapar(valor)}</span>
    <span class="kpi__label">${escapar(etiqueta)}</span>
  </li>`;

const renderKpis = ({ depositosCriticos, reportesActivos, asignaciones }) => {
  const reportesHoy = reportesActivos.filter((r) => mismoDia(fechaReporte(r))).length;
  const despachadas = asignaciones.filter((a) => ESTADOS_ACTIVOS_ASIGNACION.includes(a.estado));
  const enSitio = despachadas.filter((a) => a.estado === 'En sitio').length;
  const cierreActual = promedioCierre(asignaciones, 0, 30);
  const cierreAnterior = promedioCierre(asignaciones, 30, 60);

  document.querySelector('[data-kpis]').innerHTML = [
    kpi({
      icon: 'alert-triangle',
      modificador: 'danger',
      pill: depositosCriticos.length ? 'Requiere acción' : 'Sin alertas',
      pillModificador: depositosCriticos.length ? 'danger' : 'success',
      valor: depositosCriticos.length,
      etiqueta: 'Depósitos en nivel crítico',
    }),
    kpi({
      icon: 'file-text',
      modificador: 'warning',
      pill: `+${reportesHoy} hoy`,
      pillModificador: 'warning',
      valor: reportesActivos.length,
      etiqueta: 'Reportes activos',
    }),
    kpi({
      icon: 'user-check',
      modificador: 'teal',
      pill: `${enSitio} en sitio`,
      pillModificador: 'neutral',
      valor: despachadas.length,
      etiqueta: 'Cuadrillas despachadas',
    }),
    kpi({
      icon: 'clock',
      modificador: 'brand',
      pill: `${variacion(cierreActual, cierreAnterior, 0)} vs. mes`,
      pillModificador: 'neutral',
      valor: formatoDuracion(cierreActual),
      etiqueta: 'Tiempo promedio de cierre',
    }),
  ].join('');
};

/* --------------------------------------------------------------------------
   Render: mapa
   -------------------------------------------------------------------------- */
const marcador = ({ tipo, x, y, titulo }) => {
  const icon = tipo === 'incident' ? 'alert-triangle' : 'database';
  const left = ((x / MAPA.ancho) * 100).toFixed(1);
  const top = ((y / MAPA.alto) * 100).toFixed(1);
  return `
    <span class="network-map__pin network-map__pin--${tipo}" style="left: ${left}%; top: ${top}%" title="${escapar(titulo)}">
      ${icono(icon)}
    </span>`;
};

const renderMapa = ({ incidencias, depositosCriticos, colonias, coloniaDeReporte }) => {
  const coloniaPorId = new Map(colonias.map((c) => [c.idColonia, c]));

  const marcadoresIncidencias = incidencias
    .map((r) => ({ reporte: r, colonia: coloniaDeReporte(r) }))
    .filter(({ colonia }) => colonia)
    .map(({ reporte, colonia }) => ({
      tipo: 'incident',
      ...proyectar(colonia),
      titulo: `#REP-${Number(reporte.idReporte)} · ${reporte.titulo} · ${colonia.nombreColonia}`,
    }));

  const marcadoresDepositos = depositosCriticos
    .filter((d) => coloniaPorId.has(d.idColonia))
    .map((d) => {
      const punto = proyectar(coloniaPorId.get(d.idColonia));
      return {
        tipo: 'deposit',
        x: punto.x + DESFASE_DEPOSITO.x,
        y: punto.y + DESFASE_DEPOSITO.y,
        titulo: `${d.nombreDeposito} · ${porcentajeDeposito(d)}%`,
      };
    });

  document.querySelector('[data-marcadores]').innerHTML = [...marcadoresIncidencias, ...marcadoresDepositos]
    .map(marcador)
    .join('');

  document
    .querySelector('[data-mapa]')
    .setAttribute(
      'aria-label',
      `Mapa con ${marcadoresIncidencias.length} incidencias críticas y ${marcadoresDepositos.length} depósitos en nivel crítico sobre la red troncal`,
    );
};

/* --------------------------------------------------------------------------
   Render: telemetría
   -------------------------------------------------------------------------- */
const renderTanques = ({ depositos, sensores, mediciones }) => {
  const ultimaLectura = (idDeposito) => {
    const idsSensor = sensores.filter((s) => s.idDeposito === idDeposito).map((s) => s.idSensor);
    const fechas = mediciones.filter((m) => idsSensor.includes(m.idSensor)).map((m) => aFecha(m.fechaHora));
    return fechas.length ? haceCuanto(new Date(Math.max(...fechas))) : 'sin lectura';
  };

  document.querySelector('[data-tanks]').innerHTML = depositos
    .slice(0, TANQUES_VISIBLES)
    .map((d) => {
      const nivel = porcentajeDeposito(d);
      return `
      <li>
        <a class="tank" href="/deposito-detalle.html?id=${Number(d.id)}">
        <span class="tank__gauge" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${nivel}" aria-label="Nivel de ${escapar(d.nombreDeposito)}">
          <span class="tank__fill tank__fill--${nivelDeposito(nivel).clave}" style="--level: ${nivel}%"></span>
        </span>
        <div class="tank__info">
          <span class="tank__name">${escapar(d.nombreDeposito)}</span>
          <span class="tank__reading">${icono('radio', 'icon icon--xs')} Lectura ${escapar(ultimaLectura(d.id))}</span>
        </div>
        <div class="tank__data">
          <span class="tank__percent">${nivel}%</span>
          <span class="tank__liters">${formatoLitros.format(Number(d.nivelActualLitros ?? 0))} L</span>
        </div>
        </a>
      </li>`;
    })
    .join('');
};

/* --------------------------------------------------------------------------
   Render: reportes
   -------------------------------------------------------------------------- */
const renderReportes = ({ reportesActivos, categorias, coloniaDeReporte }) => {
  const categoriaPorId = new Map(categorias.map((c) => [c.idCategoria, c]));

  const visibles = [...reportesActivos]
    .sort(
      (a, b) =>
        (PRIORIDADES[a.nivelPrioridad]?.orden ?? 9) - (PRIORIDADES[b.nivelPrioridad]?.orden ?? 9) ||
        fechaReporte(b) - fechaReporte(a),
    )
    .slice(0, REPORTES_VISIBLES);

  const cuerpo = document.querySelector('[data-reports]');
  if (!visibles.length) {
    cuerpo.innerHTML = `<tr><td class="report-table__empty" colspan="6">No hay reportes pendientes.</td></tr>`;
    return;
  }

  cuerpo.innerHTML = visibles
    .map((r) => {
      const folio = `#REP-${Number(r.idReporte)}`;
      const prioridad = PRIORIDADES[r.nivelPrioridad]?.modificador ?? 'neutral';
      const estado = ESTADOS_REPORTE[r.estado] ?? 'neutral';
      const categoria = categoriaPorId.get(r.idCategoria)?.nombreCategoria ?? r.titulo;
      const colonia = coloniaDeReporte(r)?.nombreColonia ?? '';
      return `
      <tr class="report-table__row" tabindex="0" data-href="/reporte-detalle.html?id=${Number(r.idReporte)}" aria-label="Reporte ${escapar(folio)}">
        <td class="report-table__cell" data-label="Folio / fecha">
          <span class="report-table__primary">${escapar(folio)}</span>
          <span class="report-table__secondary">${escapar(formatoFechaCorta(fechaReporte(r)))}</span>
        </td>
        <td class="report-table__cell" data-label="Incidencia"><span class="report-table__primary">${escapar(categoria)}</span></td>
        <td class="report-table__cell" data-label="Ubicación">
          <span class="report-table__primary">${escapar(r.ubicacion)}</span>
          <span class="report-table__secondary">${escapar(colonia)}</span>
        </td>
        <td class="report-table__cell" data-label="Prioridad"><span class="pill pill--${prioridad}">${escapar(r.nivelPrioridad)}</span></td>
        <td class="report-table__cell" data-label="Estado"><span class="pill pill--${estado}">${escapar(r.estado)}</span></td>
        <td class="report-table__cell"><span class="report-table__action">${icono('chevron-right')}</span></td>
      </tr>`;
    })
    .join('');

  /* Cada fila abre el detalle del reporte (clic o Enter). */
  const abrir = (fila) => fila && (window.location.href = fila.dataset.href);
  cuerpo.onclick = (e) => abrir(e.target.closest('[data-href]'));
  cuerpo.onkeydown = (e) => {
    if (e.key === 'Enter') abrir(e.target.closest('[data-href]'));
  };
};

/* --------------------------------------------------------------------------
   Carga del dashboard
   -------------------------------------------------------------------------- */
const cargarDashboard = async () => {
  const [depositos, sensores, mediciones, reportes, categorias, viviendas, colonias, asignaciones] = await Promise.all([
    listaOpcional(api.get('/api/depositos')),
    listaOpcional(api.get('/api/sensores')),
    listaOpcional(api.get('/api/lecturas')),
    listaOpcional(api.get('/api/reportes')),
    listaOpcional(api.get('/api/categorias')),
    listaOpcional(api.get('/api/viviendas')),
    listaOpcional(api.get('/api/colonias')),
    listaOpcional(api.get('/api/asignaciones')),
  ]);

  const viviendaPorId = new Map(viviendas.map((v) => [v.idVivienda, v]));
  const coloniaPorId = new Map(colonias.map((c) => [c.idColonia, c]));
  const coloniaDeReporte = (r) => coloniaPorId.get(viviendaPorId.get(r.idVivienda)?.idColonia);

  const depositosCriticos = depositos.filter((d) => porcentajeDeposito(d) < UMBRAL_CRITICO);
  const reportesActivos = reportes.filter((r) => r.estado !== 'Cerrado');
  const incidencias = reportesActivos.filter((r) => ['Crítica', 'Alta'].includes(r.nivelPrioridad));

  renderKpis({ depositosCriticos, reportesActivos, asignaciones });
  renderMapa({ incidencias, depositosCriticos, colonias, coloniaDeReporte });
  renderTanques({ depositos, sensores, mediciones });
  renderReportes({ reportesActivos, categorias, coloniaDeReporte });
};

const iniciar = async () => {
  const usuario = await iniciarPanel();
  if (!usuario) return;
  /* Prueba del token: el API responde quién es el usuario (si el token no sirve, api.js regresa al login). */
  const saludoEl = document.querySelector('[data-saludo]');
  saludoEl.textContent = `${saludo()}, ${usuario.nombre.split(' ')[0]}`;
  const tablero = cargarDashboard();
  try {
    const yo = await api.get('/api/auth/yo');
    saludoEl.textContent = `${saludo()}, ${yo.name.split(' ')[0]}`;
  } catch {
    /* Sin conexión con el API: se queda el nombre guardado en la sesión. */
  }
  await tablero;
};

iniciar().catch(() => {
  document.querySelector('[data-reports]').innerHTML =
    `<tr><td class="report-table__empty" colspan="6">No pudimos cargar la información. Recarga la página.</td></tr>`;
});
