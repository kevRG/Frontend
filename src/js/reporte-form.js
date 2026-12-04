import './main.js';
import {
  conCarga,
  direccionVivienda,
  folioReporte,
  leerIdDeUrl,
  limpiarAlEditar,
  listaOpcional,
  llenarSelect,
  mostrarNoEncontrado,
  setErrorCampo,
  validarCampos,
} from './app.js';
import { api } from './api.js';
import { escapar, icono, urlImagen } from './utils.js';

const contenido = document.querySelector('[data-contenido]');
const form = document.querySelector('[data-formulario]');
const alerta = form.querySelector('[data-alerta]');
const guardar = form.querySelector('[data-guardar]');
const campos = form.elements;
const gravedades = form.querySelector('[data-gravedades]');
const errorGravedad = document.getElementById('nivel_prioridad-error');
const dropzone = form.querySelector('[data-dropzone]');
const inputFotos = form.querySelector('[data-fotos]');
const errorFotos = document.getElementById('fotos-error');
const vistaFotos = form.querySelector('[data-vista-fotos]');

form.addEventListener('submit', (event) => event.preventDefault());
guardar.disabled = true;

const MAX_FOTOS = 3;
const MAX_BYTES = 5 * 1024 * 1024;
const TIPOS_FOTO = ['image/jpeg', 'image/png'];
const LADO_MAXIMO = 1280; /* las fotos se reducen para guardarlas en el navegador */

/* La gravedad que elige quien reporta llena nivel_prioridad. "Crítica" solo aparece al editar. */
const OPCIONES_GRAVEDAD = {
  Baja: 'Flujo menor',
  Media: 'Flujo continuo',
  Alta: 'Riesgo inmediato',
  Crítica: 'Emergencia',
};

let viviendas = [];
let ciudadanoPorId = new Map();
let evidenciasActuales = [];
const fotosNuevas = [];

/* --------------------------------------------------------------------------
   Gravedad (tarjetas de opción)
   -------------------------------------------------------------------------- */
const renderGravedades = (opciones) => {
  gravedades.classList.toggle('choice-cards--4', opciones.length === 4);
  gravedades.innerHTML = opciones
    .map(
      (valor) => `
      <label class="choice-card">
        <input type="radio" name="nivel_prioridad" value="${valor}" />
        <span class="choice-card__title">${valor}</span>
        <span class="choice-card__text">${OPCIONES_GRAVEDAD[valor]}</span>
      </label>`,
    )
    .join('');
};

const gravedadElegida = () => form.querySelector('input[name="nivel_prioridad"]:checked')?.value ?? '';

/* --------------------------------------------------------------------------
   Ubicación: la colonia filtra las viviendas registradas (reporte → vivienda → colonia)
   -------------------------------------------------------------------------- */
const nombreCiudadano = (v) => {
  const c = ciudadanoPorId.get(v.idCiudadano);
  return c ? c.nombreCompleto : 'Sin ciudadano registrado';
};

/* Enlace "Registrar vivienda": abre el formulario de vivienda y, al guardar, regresa aquí con ella elegida.
   Lo capturado se guarda como borrador en la pestaña (sessionStorage) para no perderlo. */
const CLAVE_BORRADOR = 'aguaalerta:borrador-reporte';
const enlaceVivienda = form.querySelector('[data-registrar-vivienda]');
let idReporteActual = null;

const actualizarEnlaceVivienda = () => {
  const q = new URLSearchParams({ volver: 'reporte' });
  if (campos.id_colonia.value) q.set('colonia', campos.id_colonia.value);
  if (idReporteActual) q.set('reporte', idReporteActual);
  enlaceVivienda.href = `/vivienda-form.html?${q}`;
};

const guardarBorrador = () => {
  const borrador = {
    reporte: idReporteActual,
    id_categoria: campos.id_categoria.value,
    nivel_prioridad: gravedadElegida(),
    id_colonia: campos.id_colonia.value,
    calle: campos.calle.value,
    numero: campos.numero.value,
    descripcion: campos.descripcion.value,
    fotos: fotosNuevas,
  };
  try {
    window.sessionStorage.setItem(CLAVE_BORRADOR, JSON.stringify(borrador));
  } catch {
    /* Sin almacenamiento (o fotos muy pesadas): se guarda sin fotografías. */
    try {
      window.sessionStorage.setItem(CLAVE_BORRADOR, JSON.stringify({ ...borrador, fotos: [] }));
    } catch {
      /* Sin almacenamiento disponible: el borrador no se conserva. */
    }
  }
};

const leerBorrador = () => {
  try {
    const borrador = JSON.parse(window.sessionStorage.getItem(CLAVE_BORRADOR));
    window.sessionStorage.removeItem(CLAVE_BORRADOR);
    return borrador && (borrador.reporte ?? null) === idReporteActual ? borrador : null;
  } catch {
    return null;
  }
};

const llenarViviendas = () => {
  const idColonia = Number(campos.id_colonia.value);
  const opciones = viviendas
    .filter((v) => v.idColonia === idColonia)
    .map((v) => ({ texto: `${direccionVivienda(v)} · ${nombreCiudadano(v)}`, valor: v.idVivienda }));
  llenarSelect(campos.id_vivienda, opciones, idColonia ? 'Seleccionar vivienda' : 'Primero elige la colonia');
  campos.id_vivienda.disabled = !idColonia;
  actualizarEnlaceVivienda();
  mostrarVivienda();
};

const viviendaElegida = () => viviendas.find((v) => v.idVivienda === Number(campos.id_vivienda.value));

const mostrarVivienda = () => {
  const hint = form.querySelector('[data-hint-id_vivienda]');
  const vivienda = viviendaElegida();
  const idColonia = Number(campos.id_colonia.value);
  const sinViviendas = idColonia && !viviendas.some((v) => v.idColonia === idColonia);
  hint.textContent = vivienda
    ? `Reporta: ${nombreCiudadano(vivienda)} · ${vivienda.tipoVivienda}, ${vivienda.numeroHabitantes} habitantes`
    : sinViviendas
      ? 'Esta colonia todavía no tiene viviendas registradas. Regístrala para continuar.'
      : 'La vivienda desde la que se levanta el reporte; de ella salen el ciudadano y la colonia.';
};

/* "Calle" y "Número" se guardan juntos en la columna reporte.ubicacion: "Av. Reforma 184". */
const unirUbicacion = (calle, numero) => `${calle} ${numero}`.trim();
const separarUbicacion = (ubicacion) => {
  const partes = /^(.*\S)\s+(\S+)$/.exec((ubicacion ?? '').trim());
  return partes ? { calle: partes[1], numero: partes[2] } : { calle: ubicacion ?? '', numero: '' };
};

/* --------------------------------------------------------------------------
   Pasos: se marcan conforme se completa cada sección
   -------------------------------------------------------------------------- */
const actualizarPasos = () => {
  const completos = [
    Boolean(campos.id_categoria.value && gravedadElegida()),
    Boolean(campos.id_colonia.value && campos.calle.value.trim() && campos.numero.value.trim() && campos.id_vivienda.value),
    campos.descripcion.value.trim().length >= 10,
  ];
  completos.forEach((listo, i) => {
    document.querySelector(`[data-paso="${i + 1}"]`).classList.toggle('steps__item--done', listo);
  });
  document.querySelector('[data-pasos-texto]').textContent = `${completos.filter(Boolean).length} de 3 secciones completas`;
};

/* --------------------------------------------------------------------------
   Fotografías (tabla evidencia_reporte, hasta 3 por reporte)
   -------------------------------------------------------------------------- */
const leerImagen = (archivo) =>
  new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onerror = () => reject(new Error('No pudimos leer la imagen.'));
    lector.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error(`${archivo.name} no es una imagen válida.`));
      img.onload = () => {
        const escala = Math.min(1, LADO_MAXIMO / Math.max(img.width, img.height));
        const lienzo = document.createElement('canvas');
        lienzo.width = Math.round(img.width * escala);
        lienzo.height = Math.round(img.height * escala);
        lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height);
        resolve(lienzo.toDataURL('image/jpeg', 0.75));
      };
      img.src = lector.result;
    };
    lector.readAsDataURL(archivo);
  });

const espacioFotos = () => MAX_FOTOS - evidenciasActuales.length - fotosNuevas.length;

const renderFotos = () => {
  const actuales = evidenciasActuales.map(
    (e) => `
      <figure class="evidence-grid__item">
        <img class="evidence-grid__img" src="${escapar(urlImagen(e.urlFotografia))}" alt="${escapar(e.descripcion ?? 'Evidencia guardada')}" />
        <figcaption class="evidence-grid__caption">Guardada</figcaption>
      </figure>`,
  );
  const nuevas = fotosNuevas.map(
    (f, i) => `
      <figure class="evidence-grid__item">
        <img class="evidence-grid__img" src="${escapar(urlImagen(f.urlFotografia))}" alt="${escapar(f.descripcion)}" />
        <figcaption class="evidence-grid__caption">${escapar(f.descripcion)}</figcaption>
        <button class="evidence-grid__remove" type="button" data-quitar="${i}" aria-label="Quitar ${escapar(f.descripcion)}">${icono('x', 'icon icon--sm')}</button>
      </figure>`,
  );
  vistaFotos.innerHTML = [...actuales, ...nuevas].join('');
  const lleno = espacioFotos() <= 0;
  dropzone.setAttribute('aria-disabled', String(lleno));
  inputFotos.disabled = lleno;
};

const agregarFotos = async (archivos) => {
  errorFotos.textContent = '';
  const lista = [...archivos];
  if (lista.length > espacioFotos()) {
    errorFotos.textContent = `Puedes adjuntar hasta ${MAX_FOTOS} fotografías por reporte.`;
    lista.length = Math.max(0, espacioFotos());
  }
  for (const archivo of lista) {
    if (!TIPOS_FOTO.includes(archivo.type)) {
      errorFotos.textContent = `${archivo.name}: solo se aceptan imágenes JPG o PNG.`;
      continue;
    }
    if (archivo.size > MAX_BYTES) {
      errorFotos.textContent = `${archivo.name} pesa más de 5 MB.`;
      continue;
    }
    try {
      fotosNuevas.push({ urlFotografia: await leerImagen(archivo), descripcion: archivo.name.replace(/\.[^.]+$/, '') });
    } catch (error) {
      errorFotos.textContent = error.message;
    }
  }
  renderFotos();
};

/* agregarFotos ya muestra el error de cada archivo; esto cubre una falla inesperada. */
const cargarFotos = (archivos) => {
  agregarFotos(archivos).catch(() => {
    errorFotos.textContent = 'No pudimos cargar las fotografías. Intenta de nuevo.';
  });
};

const initFotos = () => {
  inputFotos.addEventListener('change', () => {
    cargarFotos(inputFotos.files);
    inputFotos.value = '';
  });
  ['dragenter', 'dragover'].forEach((tipo) =>
    dropzone.addEventListener(tipo, (e) => {
      e.preventDefault();
      if (espacioFotos() > 0) dropzone.classList.add('dropzone--over');
    }),
  );
  ['dragleave', 'drop'].forEach((tipo) => dropzone.addEventListener(tipo, () => dropzone.classList.remove('dropzone--over')));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    if (espacioFotos() > 0) cargarFotos(e.dataTransfer.files);
  });
  vistaFotos.addEventListener('click', (e) => {
    const boton = e.target.closest('[data-quitar]');
    if (!boton) return;
    fotosNuevas.splice(Number(boton.dataset.quitar), 1);
    errorFotos.textContent = '';
    renderFotos();
  });
};

/* --------------------------------------------------------------------------
   Validación y guardado
   -------------------------------------------------------------------------- */
const reglas = {
  id_categoria: (v) => (!v ? 'Selecciona la categoría del problema.' : ''),
  id_colonia: (v) => (!v ? 'Selecciona la colonia.' : ''),
  calle: (v) => (!v ? 'Escribe la calle.' : v.length > 200 ? 'Máximo 200 caracteres.' : ''),
  numero: (v) => (!v ? 'Escribe el número.' : v.length > 20 ? 'Máximo 20 caracteres.' : ''),
  id_vivienda: (v) =>
    !v
      ? 'Selecciona la vivienda desde la que se reporta.'
      : !viviendaElegida()?.idCiudadano
        ? 'Esta vivienda no tiene un ciudadano registrado.'
        : '',
  descripcion: (v) =>
    !v ? 'Describe lo que observas.' : v.length < 10 ? 'Agrega un poco más de detalle (mínimo 10 caracteres).' : '',
};

const validarGravedad = () => {
  const mensaje = gravedadElegida() ? '' : 'Elige la gravedad que percibes.';
  errorGravedad.textContent = mensaje;
  return !mensaje;
};

const modoEdicion = (reporte) => {
  const folio = folioReporte(reporte.idReporte);
  const destino = `/reporte-detalle.html?id=${reporte.idReporte}`;
  document.querySelector('[data-eyebrow]').textContent = `Reporte · ${folio}`;
  document.querySelector('[data-titulo]').textContent = 'Editar reporte';
  document.title = `Editar ${folio} · AguaAlerta`;
  guardar.textContent = 'Guardar cambios';
  document.querySelectorAll('[data-volver]').forEach((a) => (a.href = destino));
};

const cargarValores = (reporte) => {
  const vivienda = viviendas.find((v) => v.idVivienda === reporte.idVivienda);
  const { calle, numero } = separarUbicacion(reporte.ubicacion);
  campos.id_categoria.value = reporte.idCategoria;
  campos.id_colonia.value = vivienda?.idColonia ?? '';
  llenarViviendas();
  campos.id_vivienda.value = reporte.idVivienda;
  campos.calle.value = calle;
  campos.numero.value = numero;
  campos.descripcion.value = reporte.descripcion;
  const radio = form.querySelector(`input[name="nivel_prioridad"][value="${reporte.nivelPrioridad}"]`);
  if (radio) radio.checked = true;
  mostrarVivienda();
};

/* Id del reporte ya creado: si una foto falla y se vuelve a enviar, se edita en vez de crear otro. */
let idCreado = null;

/** Crea o edita el reporte y sube las fotografías nuevas (POST /api/reportes/{id}/evidencias). Regresa su id. */
const guardarReporte = async (datos) => {
  const id = idReporteActual ?? idCreado;
  const guardado = id ? await api.put(`/api/reportes/${id}`, datos) : await api.post('/api/reportes', datos);
  if (!id) idCreado = guardado.idReporte;
  while (fotosNuevas.length) {
    const evidencia = await api.post(`/api/reportes/${guardado.idReporte}/evidencias`, fotosNuevas[0]);
    fotosNuevas.shift();
    evidenciasActuales.push(evidencia);
  }
  return guardado.idReporte;
};

const iniciar = async () => {
  const id = leerIdDeUrl();
  const [categorias, colonias, listaViviendas, ciudadanos, reporte, evidencias] = await Promise.all([
    listaOpcional(api.get('/api/categorias')),
    listaOpcional(api.get('/api/colonias')),
    listaOpcional(api.get('/api/viviendas')),
    listaOpcional(api.get('/api/ciudadanos')),
    id
      ? api.get(`/api/reportes/${id}`).catch((error) => {
          if (error.status === 404) return null;
          throw error;
        })
      : null,
    id ? listaOpcional(api.get(`/api/evidencias?idReporte=${id}`)) : [],
  ]);

  if (new URLSearchParams(window.location.search).has('id') && !reporte) {
    mostrarNoEncontrado(contenido, {
      titulo: 'Reporte no localizado',
      texto: 'No podemos editar un reporte que no existe.',
      href: '/reportes.html',
      enlace: 'Ver todos los reportes',
    });
    return;
  }

  viviendas = listaViviendas;
  ciudadanoPorId = new Map(ciudadanos.map((c) => [c.idCiudadano, c]));
  evidenciasActuales = evidencias;

  const activas = categorias.filter((c) => c.estado === 'activa');
  llenarSelect(campos.id_categoria, activas.map((c) => ({ texto: c.nombreCategoria, valor: c.idCategoria })), 'Selecciona una categoría');
  llenarSelect(
    campos.id_colonia,
    colonias.filter((c) => c.estado === 'activa').map((c) => ({ texto: c.nombreColonia, valor: c.idColonia })),
    'Selecciona la colonia',
  );
  renderGravedades(reporte ? ['Baja', 'Media', 'Alta', 'Crítica'] : ['Baja', 'Media', 'Alta']);
  llenarViviendas();

  idReporteActual = reporte?.idReporte ?? null;
  if (reporte) {
    modoEdicion(reporte);
    cargarValores(reporte);
  }

  /* Regreso desde "Registrar vivienda": se recupera el borrador y se elige la vivienda nueva. */
  const idViviendaNueva = Number(new URLSearchParams(window.location.search).get('vivienda'));
  const viviendaNueva = viviendas.find((v) => v.idVivienda === idViviendaNueva);
  if (viviendaNueva) {
    const borrador = leerBorrador();
    if (borrador) {
      campos.id_categoria.value = borrador.id_categoria;
      form.querySelector(`input[name="nivel_prioridad"][value="${borrador.nivel_prioridad}"]`)?.click();
      campos.descripcion.value = borrador.descripcion;
      fotosNuevas.push(...(borrador.fotos ?? []).slice(0, Math.max(0, MAX_FOTOS - evidenciasActuales.length)));
    }
    campos.id_colonia.value = viviendaNueva.idColonia;
    llenarViviendas();
    campos.id_vivienda.value = viviendaNueva.idVivienda;
    mostrarVivienda();
    const mismaColonia = borrador && Number(borrador.id_colonia) === viviendaNueva.idColonia;
    campos.calle.value = mismaColonia && borrador.calle ? borrador.calle : viviendaNueva.calle;
    campos.numero.value = mismaColonia && borrador.numero ? borrador.numero : viviendaNueva.numeroExterior;
  }
  actualizarEnlaceVivienda();
  enlaceVivienda.addEventListener('click', guardarBorrador);

  /* Al elegir la vivienda se propone su dirección como calle y número. */
  campos.id_colonia.addEventListener('change', llenarViviendas);
  campos.id_vivienda.addEventListener('change', () => {
    mostrarVivienda();
    const vivienda = viviendaElegida();
    if (vivienda && !campos.calle.value.trim() && !campos.numero.value.trim()) {
      campos.calle.value = vivienda.calle;
      campos.numero.value = vivienda.numeroExterior;
      setErrorCampo(campos.calle, '');
      setErrorCampo(campos.numero, '');
    }
  });
  gravedades.addEventListener('change', () => {
    errorGravedad.textContent = '';
  });
  form.addEventListener('input', actualizarPasos);
  form.addEventListener('change', actualizarPasos);
  actualizarPasos();
  initFotos();
  renderFotos();
  limpiarAlEditar(form);
  guardar.disabled = false;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    alerta.hidden = true;

    const invalido = validarCampos(form, reglas);
    const gravedadOk = validarGravedad();
    if (invalido || !gravedadOk) {
      (invalido ?? form.querySelector('input[name="nivel_prioridad"]')).focus();
      return;
    }

    const calle = campos.calle.value.trim();
    const ubicacion = unirUbicacion(calle, campos.numero.value.trim());
    const categoria = activas.find((c) => c.idCategoria === Number(campos.id_categoria.value));
    const datos = {
      /* El ciudadano sale de la vivienda; la tubería y la fotografía se conservan al editar. */
      idCiudadano: viviendaElegida().idCiudadano,
      idCategoria: Number(campos.id_categoria.value),
      idVivienda: Number(campos.id_vivienda.value),
      idTuberia: reporte?.idTuberia ?? null,
      nivelPrioridad: gravedadElegida(),
      descripcion: campos.descripcion.value.trim(),
      ubicacion,
      fotografia: reporte?.fotografia ?? null,
      /* reporte.titulo es obligatorio; se arma con la categoría y la calle. */
      titulo: reporte?.titulo ?? `${categoria.nombreCategoria} en ${ubicacion}`.slice(0, 150),
    };

    try {
      const idGuardado = await conCarga(guardar, reporte ? 'Guardando…' : 'Enviando…', () => guardarReporte(datos));
      window.location.href = `/reporte-detalle.html?id=${idGuardado}`;
    } catch (error) {
      renderFotos(); /* las fotos que sí se subieron ya aparecen como guardadas */
      alerta.textContent = error.message || 'No pudimos guardar el reporte. Intenta de nuevo.';
      alerta.hidden = false;
      alerta.scrollIntoView({ block: 'center' });
    }
  });
};

iniciar().catch(() => {
  alerta.textContent = 'No pudimos cargar el formulario. Recarga la página.';
  alerta.hidden = false;
});
