import { api } from './api.js';
import { UMBRAL_CRITICO, aFecha, escapar, haceCuanto, icono, normalizar, variacion } from './utils.js';

const formatoMillones = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });

/* --------------------------------------------------------------------------
   Cálculos
   -------------------------------------------------------------------------- */
const estadoReserva = (porcentaje) => {
  if (porcentaje >= 90) return { texto: 'Estable', modificador: 'success' };
  if (porcentaje >= 75) return { texto: 'En vigilancia', modificador: 'warning' };
  return { texto: 'Crítica', modificador: 'danger' };
};

/* --------------------------------------------------------------------------
   Render
   -------------------------------------------------------------------------- */
const renderMetricas = ({ litrosHoy, tendenciaLitros, reservaSegura, cuadrillas }) => {
  const lista = document.querySelector('[data-metricas]');
  /* Los totales vienen del API: se convierten a número antes de insertarlos en el HTML. */
  const reservaNumero = Number(reservaSegura) || 0;
  const reserva = estadoReserva(reservaNumero);

  lista.innerHTML = `
    <li class="metric">
      <span class="metric__icon metric__icon--brand">${icono('droplet')}</span>
      <div class="metric__body">
        <span class="metric__value">${formatoMillones.format(Number(litrosHoy) || 0)}</span>
        <span class="metric__label">litros inyectados hoy</span>
      </div>
      <span class="metric__trend">${escapar(tendenciaLitros)}</span>
    </li>
    <li class="metric">
      <span class="metric__icon metric__icon--success">${icono('database')}</span>
      <div class="metric__body">
        <span class="metric__value">${reservaNumero}%</span>
        <span class="metric__label">depósitos en nivel seguro</span>
      </div>
      <span class="pill pill--${reserva.modificador} metric__pill">${reserva.texto}</span>
    </li>
    <li class="metric">
      <span class="metric__icon metric__icon--warning">${icono('user-check')}</span>
      <div class="metric__body">
        <span class="metric__value">${Number(cuadrillas) || 0}</span>
        <span class="metric__label">cuadrillas en resolución</span>
      </div>
      <a class="metric__link" href="/login.html">
        Ver operación
        ${icono('arrow-right', 'icon icon--sm')}
      </a>
    </li>`;
};

/* Totales de la red que calcula el API (GET /api/publico/resumen, sin iniciar sesión). */
const cargarEstado = async () => {
  const { litrosHoy, litrosAyer, promedioSemana, reservaSegura: reserva, sensoresEnLinea, cuadrillas, ultimaLectura } =
    await api.get('/api/publico/resumen');
  /* Sin depósitos registrados el API manda reservaSegura en null. */
  const reservaSegura = reserva ?? 0;

  document.querySelector('[data-reserva]').textContent = `${reservaSegura}%`;
  document.querySelector('[data-sensores]').textContent = `${sensoresEnLinea} sensores`;
  document.querySelector('[data-flujo]').textContent = variacion(litrosHoy, promedioSemana);
  document.querySelector('[data-actualizado]').textContent = ultimaLectura
    ? `Actualizado ${haceCuanto(aFecha(ultimaLectura))}`
    : 'Sin lecturas recientes';

  renderMetricas({ litrosHoy, tendenciaLitros: variacion(litrosHoy, litrosAyer), reservaSegura, cuadrillas });
};

/* --------------------------------------------------------------------------
   Consulta de suministro por colonia
   -------------------------------------------------------------------------- */
const form = document.querySelector('.search-card');
const input = form.querySelector('.search-card__input');
const feedback = form.querySelector('.search-card__feedback');
const SOLO_TEXTO = /^[a-zñ0-9 .]+$/;

/* Suministro de cada colonia (GET /api/publico/colonias): ya trae sus depósitos sumados. */
let datosConsulta = null;
const suministroColonias = () => {
  datosConsulta ??= api.get('/api/publico/colonias').catch((error) => {
    datosConsulta = null; /* si falla, se vuelve a pedir en la siguiente consulta */
    throw error;
  });
  return datosConsulta;
};
suministroColonias().catch(() => {}); /* se pide desde que carga la página; el error se muestra al consultar */

const mostrarMensaje = (mensaje, tipo) => {
  feedback.textContent = mensaje;
  feedback.classList.remove('search-card__feedback--error', 'search-card__feedback--success');
  if (tipo) feedback.classList.add(`search-card__feedback--${tipo}`);
  input.setAttribute('aria-invalid', String(tipo === 'error'));
};

const validarConsulta = (consulta) => {
  if (!consulta) return 'Escribe el nombre de tu colonia para consultar.';
  if (consulta.length < 3) return 'Escribe al menos 3 letras del nombre de la colonia.';
  if (!SOLO_TEXTO.test(consulta)) return 'El nombre de la colonia solo puede tener letras, números y espacios.';
  return '';
};

const estadoSuministro = (porcentaje) => {
  if (porcentaje >= 50) return 'Suministro normal';
  if (porcentaje >= UMBRAL_CRITICO) return 'Suministro con presión baja';
  return 'Reserva crítica, se programa tandeo';
};

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const consulta = normalizar(input.value).replace(/^col(onia)?\.?\s+/, '');

  const error = validarConsulta(consulta);
  if (error) {
    mostrarMensaje(error, 'error');
    input.focus();
    return;
  }

  try {
    const colonias = await suministroColonias();
    const colonia = colonias.find((c) => normalizar(c.nombreColonia) === consulta);

    if (!colonia || colonia.estado !== 'activa') {
      const disponibles = colonias.filter((c) => c.estado === 'activa').map((c) => c.nombreColonia);
      mostrarMensaje(`No encontramos esa colonia. Prueba con ${disponibles.join(', ')}.`, 'error');
      return;
    }

    const porcentaje = colonia.porcentaje ?? 0;
    const criticos = colonia.depositosCriticos;

    const detalle = `Los ${colonia.depositos} depósitos de ${colonia.nombreColonia} están al ${porcentaje}% de su capacidad`;
    const alerta = criticos ? `; ${criticos} en nivel crítico.` : '.';
    mostrarMensaje(`${estadoSuministro(porcentaje)}. ${detalle}${alerta}`, 'success');
  } catch {
    mostrarMensaje('No pudimos consultar el suministro. Intenta de nuevo en unos minutos.', 'error');
  }
});

input.addEventListener('input', () => {
  if (feedback.textContent) mostrarMensaje('');
});

cargarEstado().catch(() => {
  document.querySelector('[data-metricas]').innerHTML =
    `<li class="metric"><span class="metric__label">${escapar('No pudimos cargar el estado de la red.')}</span></li>`;
});
