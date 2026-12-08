function escaparTexto(texto) {
    return String(texto).replace(/[&<>"']/g, caracter => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[caracter]));
}

function mostrarEstadoPesca(estado) {
    return `<span class="estado-pesca estado-${estado.clase}"><span aria-hidden="true">${estado.icono}</span> ${estado.texto}</span>`;
}


function crearIconoMarcadorPesca(estado) {
    const svgPez = `
        <svg class="marcador-pesca-svg"
             aria-hidden="true"
             viewBox="0 0 48 62"
             fill="none">

            <!-- Silueta del marcador -->
            <path
                d="M24 1.5C11.55 1.5 2 11.05 2 23.5c0 16.2 22 36.5 22 36.5s22-20.3 22-36.5C46 11.05 36.45 1.5 24 1.5Z"
                fill="currentColor"
                stroke="white"
                stroke-width="2.5"
            />

            <!-- Fondo blanco -->
            <circle cx="24" cy="23.5" r="17.5" fill="white"/>

            <!-- Pez -->
            <path
                d="M11.5 23.5c3.25-4.25 7.25-6.7 12.5-6.7 5 0 8.45 2.7 10.8 6.7-2.35 4-5.8 6.7-10.8 6.7-5.25 0-9.25-2.45-12.5-6.7Zm22.6 0L40 17.75v11.5l-5.9-5.75Z"
                fill="currentColor"
                transform="translate(-3, 0) "
            />

            <!-- Ojo -->
            <circle cx="17.8" cy="22" r="1.45" fill="white"/>
        </svg>`;

    return L.divIcon({
        className: `marcador-pesca estado-${estado.clase}`,
        html: svgPez,
        iconSize: [36, 47],
        iconAnchor: [18, 47],
        popupAnchor: [0, -45]
    });
}


const datosMapa = document.getElementById("datos-mapa");
if (datosMapa) {
    iniciarFichaPesquero(JSON.parse(datosMapa.textContent));
} else if (!document.documentElement.hasAttribute("data-ficha-estatica")) {
    const params = new URLSearchParams(window.location.search);
    const slug = params.get("id");

    cargarVistaDatos({
        contenido: "#pesquero-contenido",
        cargando: "Cargando pesquero...",
        error: "No se pudieron cargar los datos del pesquero.",
        cargar: async () => {
            if (!slug) return { mensaje: "Pesquero no encontrado.", enlace: "pesqueros.html" };
            const [pesqueros, datosEspecies] = await Promise.all([
                cargarJSON("./data/pesqueros.json"),
                cargarJSON("./data/especies.json")
            ]);
            if (!Array.isArray(pesqueros) || !Array.isArray(datosEspecies.especies)) {
                throw new Error("Formato de datos inválido");
            }
            const pesquero = pesqueros.find(p => p.slug === slug);
            if (!pesquero) return { mensaje: "Pesquero no encontrado.", enlace: "pesqueros.html" };
            const especiesPorId = new Map(datosEspecies.especies.map(especie => [especie.id, especie]));
            renderPesquero(pesquero, especiesPorId);
            iniciarFichaPesquero(pesquero);
        }
    });
}

function renderPesquero(pesquero, especiesPorId) {
    document.title = `${pesquero.nombre} | PesquerosUY`;

    const contenedor = document.getElementById("pesquero-contenido");

    const especiesOrdenadas = [...pesquero.especies]
        .sort((a, b) => b.nivel - a.nivel)
        .map(especie => {

            const datosEspecie = especiesPorId.get(especie.id);

            if (!datosEspecie) {
                console.warn(`Especie no encontrada: ${especie.id}`);
            }

            return {
                ...especie,
                nombre: datosEspecie?.nombre_comun ?? especie.id,
                tieneFicha: Boolean(datosEspecie)
            };

        });

    contenedor.innerHTML = `
    <a href="pesqueros.html" class="volver-lista" data-volver>
    ← Volver a lista
</a>
    <section class="carrusel">
    <button class="carrusel-btn anterior" id="btn-anterior" aria-label="Imagen anterior">‹</button>

    <div class="carrusel-imagenes" id="carrusel-imagenes">
        ${pesquero.imagenes.map((imagen, index) => `
            <img
                src="${imagen}"
                alt="${escaparTexto(pesquero.nombre)}"
                loading="${index === 0 ? "eager" : "lazy"}"
                class="carrusel-img ${index === 0 ? "activa" : ""}"
            >
        `).join("")}
    </div>

    <button class="carrusel-btn siguiente" id="btn-siguiente" aria-label="Imagen siguiente">›</button>
    <div class="carrusel-indicadores">
    ${pesquero.imagenes.map((_, index) => `
        <span class="indicador ${index === 0 ? "activo" : ""}"></span>
    `).join("")}
</div>
</section>

        <h1>${escaparTexto(pesquero.nombre)}</h1>

        <section class="card-caracteristicas">
            <h2>Características</h2>



            <div class="caracteristica">
                <span>Accesibilidad</span>
                <strong>${pesquero.acceso}</strong>
            </div>

            <div class="caracteristica">
                <span>Profundidad</span>
                <div class="escala">
                    ${crearEscala(pesquero.profundidad)}
                </div>
            </div>

            <div class="caracteristica">
                <span>Riesgo de enganche</span>
                <div class="escala">
                    ${crearEscala(pesquero.enganche)}
                </div>
            </div>

            <div class="caracteristica">
                <span>Mejor viento</span>
                <strong>${pesquero.mejorViento}</strong>
            </div>

        </section>
        <section class="card-especies">
    <h2>Especies frecuentes</h2>

    <p class="aclaracion-especies">
        Las estrellas indican la frecuencia habitual de captura en temporada.
    </p>

    <div class="lista-especies">
        ${especiesOrdenadas.map(especie => `
            <div class="especie-frecuente">

                ${especie.tieneFicha ? `
  <a
    href="${rutaFicha("especie", especie.id)}"
    class="link-especie"
  >
    ${especie.nombre}
  </a>
` : `
  <span class="link-especie">${especie.nombre}</span>
`}

        

                <div class="estrellas">
                    ${crearEstrellas(especie.nivel)}
                </div>
            </div>
        `).join("")}
    </div>

</section>
<section class="card-ubicaciones">
    <h2>Ubicaciones</h2>

    <div id="map" hidden></div>

    <div id="lista-ubicaciones"></div>
    <div id="referencias-pesca" class="referencias-pesca"></div>
</section>

    `;

}

function iniciarFichaPesquero(pesquero) {
    iniciarCarrusel();
    // Leaflet necesita medir el contenedor visible al crear el mapa.
    document.getElementById("pesquero-contenido").hidden = false;
    if (typeof L !== "undefined") iniciarMapa(pesquero);
}

function crearEscala(nivel) {
    let html = "";

    for (let i = 1; i <= 5; i++) {
        html += `
            <span class="barra ${i <= nivel ? "activa" : ""}"></span>
        `;
    }

    return html;
}

function crearEstrellas(nivel) {
    let estrellas = "";

    for (let i = 1; i <= 5; i++) {
        estrellas += i <= nivel ? "★" : "☆";
    }

    return estrellas;
}

function iniciarCarrusel() {
    const imagenes = document.querySelectorAll(".carrusel-img");
    const btnAnterior = document.getElementById("btn-anterior");
    const btnSiguiente = document.getElementById("btn-siguiente");
    const indicadores = document.querySelectorAll(".indicador");

    let indiceActual = 0;

    function mostrarImagen(indice) {
        imagenes.forEach(img => img.classList.remove("activa"));
        indicadores.forEach(indicador => indicador.classList.remove("activo"));

        imagenes[indice].classList.add("activa");
        indicadores[indice].classList.add("activo");
    }

    btnSiguiente.addEventListener("click", () => {
        indiceActual++;

        if (indiceActual >= imagenes.length) {
            indiceActual = 0;
        }

        mostrarImagen(indiceActual);
    });

    btnAnterior.addEventListener("click", () => {
        indiceActual--;

        if (indiceActual < 0) {
            indiceActual = imagenes.length - 1;
        }

        mostrarImagen(indiceActual);
    });

    indicadores.forEach((indicador, index) => {
        indicador.addEventListener("click", () => {
            indiceActual = index;
            mostrarImagen(indiceActual);
        });
    });
}

function iniciarMapa(pesquero) {
    const ahora = new Date();
    let temporada = obtenerTemporada(pesquero.departamento, ahora);
    const ubicaciones = evaluarUbicacionesPesca(pesquero, ahora);
    function actualizarReferencias() {
        const textoTemporada = temporada.estado === "pendiente"
            ? "Temporada de ba\u00f1istas pendiente de verificar."
            : `${temporada.estado === "dentro" ? "Dentro" : "Fuera"} de temporada de ba\u00f1istas.`;
        const referencias = new Map(ubicaciones.map(({ estadoPesca }) => [estadoPesca.clase, estadoPesca]));
        const etiquetas = {
            habilitada: "Habilitada", restringida: "Restringida por temporada",
            prohibida: "Prohibida", pendiente: "Sin verificar"
        };
        const omitirLeyenda = temporada.estado === "fuera" && referencias.size === 1 && referencias.has("habilitada");
        document.getElementById("referencias-pesca").innerHTML = `
            ${omitirLeyenda || !referencias.size ? "" : `
            <ul class="leyenda-pesca" aria-label="Referencias de pesca">
                ${[...referencias.values()].map(estado => `
                    <li class="estado-${estado.clase}"><span aria-hidden="true">${estado.icono}</span> ${etiquetas[estado.clase]}</li>
                `).join("")}
            </ul>`}
            <p>${escaparTexto(pesquero.departamento)} &middot; ${textoTemporada}</p>
            <p class="aclaracion-pesca">Fechas provisionales. Informaci\u00f3n sujeta a la normativa vigente.</p>`;
    }
    actualizarReferencias();


    if (!ubicaciones || ubicaciones.length === 0) {
        return;
    }

    document.getElementById("map").hidden = false;
    const mapa = L.map("map");
    const marcadores = [];

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors"
    }).addTo(mapa);

    const coordenadas = [];

    ubicaciones.forEach(ubicacion => {
        const coordenada = [ubicacion.lat, ubicacion.lng];

        coordenadas.push(coordenada);

        const contenidoPopup = crearPopupUbicacion(ubicacion);

        const marcador = L.marker(coordenada, {
            icon: crearIconoMarcadorPesca(ubicacion.estadoPesca),
            title: `${ubicacion.nombre}: ${ubicacion.estadoPesca.texto}`
        })
            .addTo(mapa)
            .bindPopup(contenidoPopup, {
                autoPan: false
            });
        marcadores.push(marcador);
    });

    mapa.fitBounds(coordenadas, {
        padding: [30, 30]
    });



    const listaUbicaciones = document.getElementById("lista-ubicaciones");

    listaUbicaciones.innerHTML = ubicaciones.map((ubicacion, index) => {
        const estado = ubicacion.estadoPesca;
        const mostrarIconoEstado = estado.clase !== "habilitada";
        return `
        <article class="ubicacion-item estado-${estado.clase}" data-index="${index}">
            <svg class="ubicacion-pin" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
                <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>
            </svg>
            <span class="ubicacion-contenido">
                <strong>${escaparTexto(ubicacion.nombre)}</strong>
                <span class="ubicacion-advertencia">${escaparTexto(estado.texto)}</span>
            </span>
            <span class="ubicacion-estado" aria-hidden="true"${mostrarIconoEstado ? "" : " hidden"}>${estado.icono}</span>
            <button type="button" class="ver-en-mapa" data-index="${index}"
                aria-label="Ver ${escaparTexto(ubicacion.nombre)} en el mapa">Ver en mapa</button>
        </article>`;
    }).join("");

    function seleccionarUbicacion(index) {
        listaUbicaciones.querySelectorAll(".ubicacion-item").forEach((card, cardIndex) => {
            card.classList.toggle("ubicacion-seleccionada", cardIndex === index);
        });
    }

    listaUbicaciones.querySelectorAll(".ver-en-mapa").forEach(boton => {
    boton.addEventListener("click", () => {
        const index = Number(boton.dataset.index);

        seleccionarUbicacion(index);
        marcadores[index].openPopup();

        // En móviles, desplazar la página hasta el mapa.
        if (window.matchMedia("(max-width: 600px)").matches) {
            const reducirMovimiento = window.matchMedia(
                "(prefers-reduced-motion: reduce)"
            ).matches;

            document.getElementById("map").scrollIntoView({
                behavior: reducirMovimiento ? "instant" : "smooth",
                block: "start"
            });
        }
    });
});

    marcadores.forEach((marcador, index) => {
        marcador.on("click", () => seleccionarUbicacion(index));
    });

    const tarjetas = [...listaUbicaciones.querySelectorAll(".ubicacion-item")];
    function actualizarEstados() {
        const ahora = new Date();
        const siguienteTemporada = obtenerTemporada(pesquero.departamento, ahora);
        let cambioLeyenda = temporada.estado !== siguienteTemporada.estado;
        temporada = siguienteTemporada;

        ubicaciones.forEach((ubicacion, index) => {
            const anterior = ubicacion.estadoPesca;
            const estado = obtenerEstadoPesca(ubicacion.restriccion, temporada, pesquero.departamento, ahora);
            if (estado.clase === anterior.clase && estado.texto === anterior.texto) return;
            cambioLeyenda ||= estado.clase !== anterior.clase;
            ubicacion.estadoPesca = estado;

            const tarjeta = tarjetas[index];
            tarjeta.classList.replace(`estado-${anterior.clase}`, `estado-${estado.clase}`);
            tarjeta.querySelector(".ubicacion-advertencia").textContent = estado.texto;
            const iconoEstado = tarjeta.querySelector(".ubicacion-estado");
            iconoEstado.textContent = estado.icono;
            iconoEstado.hidden = estado.clase === "habilitada";

            const marcador = marcadores[index];
            marcador.options.title = `${ubicacion.nombre}: ${estado.texto}`;
            marcador.setIcon(crearIconoMarcadorPesca(estado));
            marcador.getElement()?.setAttribute("title", marcador.options.title);
            // Actualiza también un popup abierto, conservando autoPan: false.
            marcador.setPopupContent(crearPopupUbicacion(ubicacion));
        });
        if (cambioLeyenda) actualizarReferencias();
    }

    let temporizador;
    function revisarEstados() {
        window.clearTimeout(temporizador);
        if (document.visibilityState === "hidden") return;
        actualizarEstados();
        // Las franjas y el calendario uruguayo cambian en minutos completos.
        temporizador = window.setTimeout(revisarEstados, 60000 - Date.now() % 60000);
    }
    document.addEventListener("visibilitychange", revisarEstados);
    window.addEventListener("focus", revisarEstados);
    mapa.on("unload", () => {
        window.clearTimeout(temporizador);
        document.removeEventListener("visibilitychange", revisarEstados);
        window.removeEventListener("focus", revisarEstados);
    });
    revisarEstados();
}

function crearPopupUbicacion(ubicacion) {
    let detalles = "";

    if (ubicacion.profundidad) {
        detalles += `<p>Profundidad: ${ubicacion.profundidad}</p>`;
    }

    if (ubicacion.enganche) {
        detalles += `<p>Enganche: ${ubicacion.enganche}</p>`;
    }

    if (ubicacion.acceso) {
        detalles += `<p>Acceso: ${ubicacion.acceso}</p>`;
    }

    const googleMaps = `https://www.google.com/maps/dir/?api=1&destination=${ubicacion.lat},${ubicacion.lng}`;
    const waze = `https://www.waze.com/ul?ll=${ubicacion.lat},${ubicacion.lng}&navigate=yes`;

    return `
        <div class="popup-ubicacion">
            <strong>${escaparTexto(ubicacion.nombre)}</strong>
            <p>${mostrarEstadoPesca(ubicacion.estadoPesca)}</p>

            ${detalles}

            <div class="popup-enlaces">
                <a href="${googleMaps}" target="_blank" rel="noopener noreferrer">
                    Google Maps
                </a>

                <a href="${waze}" target="_blank" rel="noopener noreferrer">
                    Waze
                </a>
            </div>
        </div>
    `;
}

