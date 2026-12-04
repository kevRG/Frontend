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

/* Alta y edición de depósitos con la API (solo administrador, ver permisos.js):
   POST/PUT /api/depositos y, con el mismo formulario, el sensor de nivel del depósito
   (POST/PUT /api/sensores). */
const contenido = document.querySelector('[data-contenido]');
const form = document.querySelector('[data-formulario]');
const alerta = form.querySelector('[data-alerta]');
const guardar = form.querySelector('[data-guardar]');
const campos = form.elements;

/* El formulario se procesa con JS: mientras carga, no se envía de forma nativa. */
form.addEventListener('submit', (event) => event.preventDefault());
guardar.disabled = true;
const MAX_LITROS = 10_000_000;
const COLONIA_ACTIVA = 'activa';

/* Este formulario registra el sensor que mide el nivel del depósito (p. ej. "Nivel ultrasónico"). */
const esSensorDeNivel = (tipoSensor) => /nivel/i.test(tipoSensor ?? '');

let colonias = [];
let redes = [];
let coloniaRedes = [];
let modelos = [];

/* (idRed, idColonia) debe existir en redes_colonias: solo se ofrecen las redes
   que abastecen a la colonia elegida. */
const llenarRedes = () => {
  const idColonia = Number(campos.id_colonia.value);
  const ids = new Set(coloniaRedes.filter((cr) => cr.idColonia === idColonia).map((cr) => cr.idRed));
  llenarSelect(
    campos.id_red,
    redes.filter((r) => ids.has(r.idRed)).map((r) => ({ texto: r.nombreRed, valor: r.idRed })),
    idColonia ? 'Seleccionar red' : 'Primero elige la colonia',
  );
  campos.id_red.disabled = !idColonia;
  if (ids.size === 1) campos.id_red.value = [...ids][0];
  const hint = form.querySelector('[data-hint-id_red]');
  hint.textContent = idColonia && !ids.size ? 'Ninguna red abastece a esta colonia todavía.' : 'Solo aparecen las redes que abastecen a la colonia.';
};

const mostrarModelo = () => {
  const m = modelos.find((x) => x.idModelo === Number(campos.id_modelo.value));
  form.querySelector('[data-hint-id_modelo]').textContent = m ? `Tipo de sensor: ${m.tipoSensor}` : '';
};

const mostrarCoordenadas = () => {
  const hint = form.querySelector('[data-hint-id_colonia]');
  const colonia = colonias.find((c) => c.idColonia === Number(campos.id_colonia.value));
  hint.textContent = colonia?.latitud != null ? `Coordenadas de la colonia: ${colonia.latitud}, ${colonia.longitud}` : '';
};

const reglas = (catalogos) => ({
  nombre_deposito: (v) => (!v ? 'Escribe el nombre del depósito.' : v.length > 100 ? 'Máximo 100 caracteres.' : ''),
  tipo_deposito: (v) => (!catalogos.tiposDeposito.includes(v) ? 'Selecciona el tipo de depósito.' : ''),
  estado: (v) => (!catalogos.estadosDeposito.includes(v) ? 'Selecciona el estado operativo.' : ''),
  capacidad_litros: (v) => {
    const n = Number(v);
    if (!v) return 'Escribe la capacidad en litros.';
    if (!Number.isInteger(n) || n <= 0) return 'Debe ser un número entero mayor a 0.';
    return n > MAX_LITROS ? 'La capacidad máxima es de 10,000,000 L.' : '';
  },
  nivel_actual_litros: (v) => {
    const n = Number(v);
    if (v === '') return 'Escribe el nivel actual en litros.';
    if (!Number.isInteger(n) || n < 0) return 'Debe ser un número entero de 0 o más.';
    return n > Number(campos.capacidad_litros.value) ? 'No puede ser mayor que la capacidad.' : '';
  },
  fecha_instalacion: (v) => (v && v > hoyISO() ? 'La fecha no puede ser futura.' : ''),
  id_colonia: (v) => (!v ? 'Selecciona la colonia abastecida.' : ''),
  ubicacion: (v) => (v.length > 255 ? 'Máximo 255 caracteres.' : ''),
  id_red: (v) => (!v ? 'Selecciona la red que alimenta el depósito.' : ''),
  id_modelo: (v) => (!v ? 'Selecciona el modelo del sensor.' : ''),
});

/* Los campos del HTML usan los nombres de las columnas; la API los recibe en camelCase. */
const CAMPOS_DEPOSITO = {
  nombre_deposito: 'nombreDeposito',
  tipo_deposito: 'tipoDeposito',
  estado: 'estado',
  capacidad_litros: 'capacidadLitros',
  nivel_actual_litros: 'nivelActualLitros',
  fecha_instalacion: 'fechaInstalacion',
  id_colonia: 'idColonia',
  ubicacion: 'ubicacion',
};

const cargarValores = (deposito, sensor) => {
  Object.entries(CAMPOS_DEPOSITO).forEach(([campo, propiedad]) => {
    campos[campo].value = deposito[propiedad] ?? '';
  });
  llenarRedes();
  campos.id_red.value = deposito.idRed ?? '';
  campos.id_modelo.value = sensor?.idModelo ?? '';
};

const cuerpoDeposito = (datos) => ({
  nombreDeposito: datos.nombre_deposito.trim(),
  tipoDeposito: datos.tipo_deposito,
  estado: datos.estado,
  capacidadLitros: Number(datos.capacidad_litros),
  nivelActualLitros: Number(datos.nivel_actual_litros),
  fechaInstalacion: datos.fecha_instalacion || null,
  ubicacion: datos.ubicacion.trim() || null,
  idColonia: Number(datos.id_colonia),
  idRed: Number(datos.id_red),
});

/**
 * Guarda el depósito y después su sensor de nivel: lo crea si el depósito no tiene
 * y solo lo actualiza si cambió el modelo. `registro` lleva el depósito y el sensor actuales:
 * si el depósito se guardó pero el sensor no, se queda con el depósito ya creado para que
 * el siguiente intento lo edite en vez de crear otro.
 */
const guardarDeposito = async (registro, datos) => {
  const guardado = registro.deposito
    ? await api.put(`/api/depositos/${registro.deposito.id}`, cuerpoDeposito(datos))
    : await api.post('/api/depositos', cuerpoDeposito(datos));
  registro.deposito = guardado;

  const idModelo = Number(datos.id_modelo);
  try {
    if (!registro.sensor) {
      registro.sensor = await api.post('/api/sensores', {
        idDeposito: guardado.id,
        idModelo,
        fechaInstalacion: guardado.fechaInstalacion,
      });
    } else if (registro.sensor.idModelo !== idModelo) {
      registro.sensor = await api.put(`/api/sensores/${registro.sensor.idSensor}`, { idDeposito: guardado.id, idModelo });
    }
  } catch (error) {
    throw new Error(`El depósito se guardó, pero no su sensor: ${error.message.replace(/\.?$/, '.')} Vuelve a intentarlo.`);
  }
  return guardado;
};

const modoEdicion = (deposito) => {
  const destino = `/deposito-detalle.html?id=${deposito.id}`;
  document.querySelector('[data-titulo]').textContent = 'Editar depósito';
  document.title = `Editar ${deposito.nombreDeposito} · AguaAlerta`;
  setBreadcrumb('Editar depósito');
  guardar.textContent = 'Guardar cambios';
  document.querySelectorAll('[data-volver]').forEach((a) => (a.href = destino));
};

/** El depósito a editar, o null si no existe (404). */
const buscarDeposito = (id) =>
  api.get(`/api/depositos/${id}`).catch((error) => {
    if (error.status === 404) return null;
    throw error;
  });

const iniciar = async () => {
  if (!(await iniciarPanel())) return;

  const id = leerIdDeUrl();
  const [catalogos, listaColonias, listaRedes, listaColoniaRedes, listaModelos, deposito, sensores] = await Promise.all([
    obtenerCatalogos(),
    api.get('/api/colonias'),
    api.get('/api/redes'),
    api.get('/api/redes-colonias'),
    api.get('/api/modelos-sensor'),
    id ? buscarDeposito(id) : null,
    id ? api.get(`/api/sensores?idDeposito=${id}`) : [],
  ]);

  if (new URLSearchParams(window.location.search).has('id') && !deposito) {
    setBreadcrumb('No localizado');
    mostrarNoEncontrado(contenido, {
      titulo: 'Depósito no localizado',
      texto: 'No podemos editar un depósito que no existe.',
      href: '/depositos.html',
      enlace: 'Ver todos los depósitos',
    });
    return;
  }

  /* Al editar se conserva la colonia actual aunque ya no esté activa. */
  colonias = listaColonias.filter((c) => c.estado === COLONIA_ACTIVA || c.idColonia === deposito?.idColonia);
  redes = listaRedes;
  coloniaRedes = listaColoniaRedes;
  modelos = listaModelos.filter((m) => esSensorDeNivel(m.tipoSensor));
  llenarSelect(
    campos.id_modelo,
    modelos.map((m) => ({ texto: `${m.marca} ${m.modelo} · ${m.tipoSensor}`, valor: m.idModelo })),
    'Seleccionar modelo',
  );
  llenarSelect(campos.tipo_deposito, catalogos.tiposDeposito.map((t) => ({ texto: t, valor: t })), 'Seleccionar tipo');
  llenarSelect(campos.estado, catalogos.estadosDeposito.map((e) => ({ texto: e[0].toUpperCase() + e.slice(1), valor: e })));
  llenarSelect(campos.id_colonia, colonias.map((c) => ({ texto: c.nombreColonia, valor: c.idColonia })), 'Seleccionar colonia');
  campos.fecha_instalacion.max = hoyISO();

  const registro = { deposito, sensor: sensores.find((s) => esSensorDeNivel(s.tipoSensor)) ?? null };
  if (deposito) {
    modoEdicion(deposito);
    cargarValores(deposito, registro.sensor);
  } else {
    llenarRedes();
  }
  mostrarCoordenadas();
  mostrarModelo();
  campos.id_colonia.addEventListener('change', () => {
    mostrarCoordenadas();
    llenarRedes();
  });
  campos.id_modelo.addEventListener('change', mostrarModelo);
  limpiarAlEditar(form);
  guardar.disabled = false;

  const reglasForm = reglas(catalogos);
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
      const guardado = await conCarga(guardar, 'Guardando…', () => guardarDeposito(registro, datos));
      window.location.href = `/deposito-detalle.html?id=${guardado.id}`;
    } catch (error) {
      alerta.textContent = error.message || 'No pudimos guardar el depósito. Intenta de nuevo.';
      alerta.hidden = false;
      alerta.scrollIntoView({ block: 'center' });
    }
  });
};

iniciar().catch(() => {
  alerta.textContent = 'No pudimos cargar el formulario. Recarga la página.';
  alerta.hidden = false;
});
