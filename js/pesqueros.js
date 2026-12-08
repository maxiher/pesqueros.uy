let PESQUEROS_CACHE = null;

let selectedDepartment = null;
let searchTerm = "";

const CANTIDAD_POR_PAGINA = 6;
let cantidadVisible = CANTIDAD_POR_PAGINA;
let recomendadosHoy = [];
let cargandoRecomendados = true;
let condicionesNoDisponibles = false;
let consultaRecomendados = 0;
let temporizadorRecomendados;
let temporizadorDisponibilidad;
let recomendadosVigentesHasta = 0;
let diaRecomendados = '';
let eventosInicializados = false;
let estadoRestaurado = false;
const estadoListado = crearEstadoListado("pesqueros", () => ({
  busqueda: searchTerm,
  filtros: Object.fromEntries(
    [...document.querySelectorAll("#panel-filtros select")].map(select => [select.id, select.value])
  ),
  temporada: document.querySelector('input[name="temporada-filtro"]:checked').value,
  cantidadVisible,
  panelAbierto: !document.getElementById("panel-filtros").hidden
}));


//Cargar pesqueros
async function loadPesqueros() {
     if (PESQUEROS_CACHE) {
    return PESQUEROS_CACHE;
  }
  PESQUEROS_CACHE = await cargarJSON("./data/pesqueros.json");
  if (!Array.isArray(PESQUEROS_CACHE)) {
    PESQUEROS_CACHE = null;
    throw new Error("Formato de pesqueros inválido");
  }
  return PESQUEROS_CACHE;
}

function generarEstrellas(nivel) {
  const llenas = "⭐".repeat(nivel);
  const vacias = "☆".repeat(5 - nivel);

  return llenas + vacias;
}

function evaluarDisponibilidad(lista, ahora = new Date()) {
  if (document.querySelector('input[name="temporada-filtro"]:checked').value !== "ahora") return null;
  return new Map(lista.map(p => [p, evaluarUbicacionesPesca(p, ahora)
    .filter(ubicacion => ubicacion.estadoPesca.clase === "habilitada")]));
}

function renderResults(pesqueros, containerId = "results-container", disponibilidad = null) {
  const container = document.getElementById(containerId);
  container.innerHTML = "";

  pesqueros.forEach(p => {
    const card = document.createElement("div");

    card.innerHTML = `
     <a
        href="${rutaFicha("pesquero", p.slug)}"
        class="link-pesquero"
    >
    <div class="card-pesquero">

<img src="${p.portada}" alt="Vista de ${p.nombre}" loading="lazy">

      <h3>${p.nombre}</h3>
      <div id="nivel">
      ${generarEstrellas(p.nivel)}
      </div>
      <p>${p.departamento}</p>
    </div>
    </a>
      `;



    const habilitadas = disponibilidad?.get(p);
    if (habilitadas?.length) {
      const detalle = document.createElement("p");
      detalle.className = "disponibilidad-pesca";
      detalle.textContent = habilitadas.length === 1
        ? `${habilitadas[0].nombre} · ${habilitadas[0].estadoPesca.texto}`
        : `${habilitadas.length} puntos habilitados ahora`;
      card.querySelector(".card-pesquero").appendChild(detalle);
    }

    container.appendChild(card);
  });
}


function updateResults() {
  const enlaceEnfocado = document.activeElement;
  const hrefEnfocado = enlaceEnfocado?.matches("#results-container a.link-pesquero")
    ? enlaceEnfocado.href : null;
  const ahora = new Date();
  // Inclusión, conteo y detalle de las tarjetas usan la misma evaluación.
  const disponibilidad = evaluarDisponibilidad(PESQUEROS_CACHE, ahora);
  const todos = filtrarPesqueros(PESQUEROS_CACHE, disponibilidad);
  const mensaje = mensajeResultados(todos);

  document.getElementById("results-container").hidden = false;
  mostrarEstadoDatos(mensaje?.mensaje ?? "");

  renderRecomendados(ahora);

  // Todos los pesqueros
  renderResults(
    todos.slice(0, cantidadVisible),
    "results-container",
    disponibilidad
  );

  document.getElementById("results-count").textContent =
    `${todos.length} pesqueros`;

  if (hrefEnfocado) {
    const enlace = [...document.querySelectorAll("#results-container a.link-pesquero")]
      .find(enlace => enlace.href === hrefEnfocado);
    const destino = enlace ?? document.getElementById("results-count");
    if (!enlace) destino.setAttribute("tabindex", "-1");
    destino.focus({ preventScroll: true });
  }

  document.getElementById("btn-ver-mas").hidden =
    cantidadVisible >= todos.length;
  programarActualizacionDisponibilidad(ahora);
  return mensaje;
}

function programarActualizacionDisponibilidad(evaluadoEn) {
  clearTimeout(temporizadorDisponibilidad);
  if (document.hidden ||
      document.querySelector('input[name="temporada-filtro"]:checked').value !== "ahora") return;
  const siguienteMinuto = evaluadoEn.getTime() - evaluadoEn.getTime() % 60000 + 60000;
  temporizadorDisponibilidad = setTimeout(updateResults, Math.max(0, siguienteMinuto - Date.now()));
}

function actualizarDisponibilidad() {
  clearTimeout(temporizadorDisponibilidad);
  if (!document.hidden &&
      document.querySelector('input[name="temporada-filtro"]:checked').value === "ahora") {
    updateResults();
  }
}

function renderRecomendados(ahora = new Date()) {
  // Antes de generar las opciones, respetar también los criterios al volver de una ficha.
  const guardado = !estadoRestaurado ? estadoListado.guardado : null;
  const busqueda = typeof guardado?.busqueda === 'string' ? guardado.busqueda : searchTerm;
  const hayBusquedaOFiltros = busqueda.trim() !== '' ||
    [...document.querySelectorAll('#panel-filtros select')].some(select =>
      select.value !== '' || Boolean(guardado?.filtros?.[select.id])) ||
    ['24h', 'ahora'].includes(guardado?.temporada ?? document.querySelector('input[name="temporada-filtro"]:checked').value);
  if (Date.now() >= recomendadosVigentesHasta || diaRecomendados !== Temporadas.fechaUruguay()) {
    recomendadosHoy = [];
  }
  const disponibilidad = evaluarDisponibilidad(recomendadosHoy, ahora);
  const recomendados = cargandoRecomendados ? [] : filtrarPesqueros(recomendadosHoy, disponibilidad).slice(0, 3);
  document.getElementById('seccion-recomendados').hidden = hayBusquedaOFiltros ||
    (!cargandoRecomendados && !condicionesNoDisponibles && recomendados.length === 0);
  document.getElementById('recomendados-carga').hidden = !cargandoRecomendados;
  document.getElementById('recomendados-aviso').hidden = cargandoRecomendados || !condicionesNoDisponibles;
  document.querySelector('.recomendados-nota').hidden = cargandoRecomendados || recomendados.length === 0;
  document.getElementById('recomendados-container').hidden = cargandoRecomendados || recomendados.length === 0;
  renderResults(recomendados, 'recomendados-container', disponibilidad);
}


async function init() {

  const [pesqueros, datosEspecies] = await Promise.all([
    loadPesqueros(), cargarJSON("./data/especies.json")
  ]);
  const { especies } = datosEspecies;
  if (!Array.isArray(especies)) throw new Error("Formato de especies inválido");
  for (const id of ["filtro-departamento", "filtro-ambiente", "filtro-especie"]) {
    const select = document.getElementById(id);
    while (select.options.length > 1) select.remove(1);
  }

  PESQUEROS_CACHE = pesqueros;


  const selectDepartamento =
  document.getElementById("filtro-departamento");

  const departamentos = [
  ...new Set(pesqueros.map(p => p.departamento))
];

departamentos.forEach(dep => {
  const option = document.createElement("option");
  option.value = dep;
  option.textContent = dep;
  selectDepartamento.appendChild(option);
});


// Ambientes disponibles
const selectAmbiente = document.getElementById("filtro-ambiente");

const ambientes = [...new Set(
  pesqueros.map(p => p.ambiente).filter(Boolean)
)];

ambientes.sort((a, b) => a.localeCompare(b, "es"));

ambientes.forEach(ambiente => {
  const option = document.createElement("option");
  option.value = ambiente;
  option.textContent = ambiente;
  selectAmbiente.appendChild(option);
});

// Especies presentes en los pesqueros
const selectEspecie = document.getElementById("filtro-especie");

const idsPresentes = new Set(
  pesqueros.flatMap(p => (p.especies ?? []).map(e => e.id))
);

especies
  .filter(e => idsPresentes.has(e.id))
  .sort((a, b) => a.nombre_comun.localeCompare(b.nombre_comun, "es"))
  .forEach(especie => {
    const option = document.createElement("option");
    option.value = especie.id;
    option.textContent = especie.nombre_comun;
    selectEspecie.appendChild(option);
  });


// Abrir y cerrar el panel
const btnFiltro = document.getElementById("btn-filtro");
const panelFiltros = document.getElementById("panel-filtros");

// Restaurar solamente después de generar las opciones dinámicas.
if (!estadoRestaurado) {
  const guardado = estadoListado.guardado;
  document.querySelectorAll("#panel-filtros select").forEach(select => {
    const valor = guardado?.filtros?.[select.id];
    select.value = [...select.options].some(option => option.value === valor) ? valor : "";
  });
  document.querySelectorAll('input[name="temporada-filtro"]').forEach(radio => {
    radio.checked = radio.value === (["24h", "ahora"].includes(guardado?.temporada) ? guardado.temporada : "todos");
  });
  searchTerm = typeof guardado?.busqueda === "string" ? guardado.busqueda : "";
  document.getElementById("search-input").value = searchTerm;
  selectedDepartment = selectDepartamento.value || null;
  cantidadVisible = Number.isSafeInteger(guardado?.cantidadVisible)
    ? Math.max(CANTIDAD_POR_PAGINA, Math.min(guardado.cantidadVisible, Math.max(pesqueros.length, CANTIDAD_POR_PAGINA)))
    : CANTIDAD_POR_PAGINA;
  panelFiltros.hidden = !guardado?.panelAbierto;
  btnFiltro.setAttribute("aria-expanded", String(!panelFiltros.hidden));
  estadoRestaurado = true;
}

if (!eventosInicializados) {
btnFiltro.addEventListener("click", () => {
  panelFiltros.hidden = !panelFiltros.hidden;
  btnFiltro.setAttribute(
    "aria-expanded",
    String(!panelFiltros.hidden)
  );
});

// Aplicar cambios en cualquiera de los filtros
document.querySelectorAll(
  "#panel-filtros select, #panel-filtros input[type='radio']"
).forEach(control => {
  control.addEventListener("change", () => {
    selectedDepartment = selectDepartamento.value || null;
    cantidadVisible = CANTIDAD_POR_PAGINA;
    updateResults();
  });
});

// Restablecer filtros
document.getElementById("btn-limpiar")
  .addEventListener("click", () => {
    document.querySelectorAll("#panel-filtros select")
      .forEach(select => select.value = "");

    document.querySelector(
      'input[name="temporada-filtro"][value="todos"]'
    ).checked = true;

    selectedDepartment = null;
    cantidadVisible = CANTIDAD_POR_PAGINA;
    updateResults();
  });



document.getElementById("search-input")
  .addEventListener("input", e => {
    searchTerm = e.target.value;
    cantidadVisible = CANTIDAD_POR_PAGINA;
    updateResults();
  });

  document.getElementById("btn-ver-mas").addEventListener("click", () => {
    cantidadVisible += CANTIDAD_POR_PAGINA;
    updateResults();
  });
  document.addEventListener('visibilitychange', () => {
    actualizarDisponibilidad();
    cargarRecomendados(pesqueros, especies);
  });
  window.addEventListener('focus', actualizarDisponibilidad);
  window.addEventListener('pageshow', evento => {
    if (evento.persisted) {
      actualizarDisponibilidad();
      cargarRecomendados(pesqueros, especies);
    }
  });
  window.addEventListener('pagehide', () => {
    clearTimeout(temporizadorDisponibilidad);
    clearTimeout(temporizadorRecomendados);
    consultaRecomendados++;
  });
  eventosInicializados = true;
}

  const resultado = updateResults();
  estadoListado.listo();
  // La lista completa se muestra sin esperar a los servicios meteorológicos.
  cargarRecomendados(pesqueros, especies);
  return resultado;
}

async function cargarRecomendados(pesqueros, especies) {
  const consulta = ++consultaRecomendados;
  clearTimeout(temporizadorRecomendados);
  recomendadosHoy = [];
  condicionesNoDisponibles = false;
  cargandoRecomendados = !document.hidden;
  renderRecomendados();
  if (document.hidden) return;
  const inicio = Date.now();
  const dia = Temporadas.fechaUruguay(new Date(inicio));
  let resultado;
  try {
    resultado = await Recomendaciones.calcular(pesqueros, especies);
  } catch {
    resultado = { recomendados: [], condicionesEvaluadas: false };
  }
  if (consulta !== consultaRecomendados) return;
  cargandoRecomendados = false;
  recomendadosHoy = resultado.recomendados;
  condicionesNoDisponibles = !resultado.condicionesEvaluadas;
  recomendadosVigentesHasta = inicio + 300000;
  diaRecomendados = dia;
  // Solo se actualiza esta sección: el listado conserva sus nodos y su paginación.
  renderRecomendados();
  // Revalidar cada cinco minutos y al cambiar de hora (incluida medianoche).
  const espera = Math.max(1000, Math.min(recomendadosVigentesHasta - Date.now(),
    3600000 - Date.now() % 3600000));
  temporizadorRecomendados = setTimeout(() => cargarRecomendados(pesqueros, especies), espera);
}



function filtrarPesqueros(lista, disponibilidad = evaluarDisponibilidad(lista)) {
  const especie = document.getElementById("filtro-especie").value;
  const ambiente = document.getElementById("filtro-ambiente").value;
  const profundidad = document.getElementById("filtro-profundidad").value;
  const enganche = document.getElementById("filtro-enganche").value;

  const temporada = document.querySelector(
    'input[name="temporada-filtro"]:checked'
  ).value;

  const termino = searchTerm.trim().toLowerCase();

  return lista.filter(p => {
    const ubicaciones = Array.isArray(p.ubicaciones)
      ? p.ubicaciones
      : [];

    const coincideDepartamento =
      !selectedDepartment || p.departamento === selectedDepartment;

    const coincideBusqueda =
      p.nombre.toLowerCase().includes(termino) ||
      ubicaciones.some(u =>
        (u.nombre ?? "").toLowerCase().includes(termino)
      );

    const coincideEspecie =
      !especie || p.especies?.some(e => e.id === especie);

    const coincideAmbiente =
      !ambiente || p.ambiente === ambiente;

    const coincideProfundidad =
      !profundidad || Number(p.profundidad) >= Number(profundidad);

    const coincideEnganche =
      !enganche || Number(p.enganche) <= Number(enganche);

    const coincideTemporada = temporada === "ahora"
      ? disponibilidad.get(p).length > 0
      : temporada !== "24h" || ubicaciones.some(u => Number(u.restriccion) === 1);

    return coincideDepartamento &&
      coincideBusqueda &&
      coincideEspecie &&
      coincideAmbiente &&
      coincideProfundidad &&
      coincideEnganche &&
      coincideTemporada;
  });
}


function mensajeResultados(todos) {
  if (PESQUEROS_CACHE.length === 0) return { mensaje: "No hay pesqueros disponibles." };
  if (todos.length === 0) {
    return { mensaje: "No encontramos pesqueros con esos filtros." };
  }
}

cargarVistaDatos({
  contenido: "#results-container",
  cargando: "Cargando pesqueros...",
  error: "No se pudieron cargar los pesqueros.",
  cargar: async () => {
    cargandoRecomendados = true;
    condicionesNoDisponibles = false;
    renderRecomendados();
    try {
      // Los filtros permanecen visibles incluso cuando no hay coincidencias.
      return await init();
    } catch (error) {
      cargandoRecomendados = false;
      renderRecomendados();
      throw error;
    }
  }
});
clearTimeout(window.esperaScriptsPesqueros);
