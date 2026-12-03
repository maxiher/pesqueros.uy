if (!document.documentElement.hasAttribute("data-ficha-estatica")) {
  const id = new URLSearchParams(window.location.search).get("id");

  cargarVistaDatos({
    contenido: ".detalle-tecnica",
    cargando: "Cargando técnica...",
    error: "No se pudo cargar la técnica.",
    cargar: async () => {
      const noEncontrada = { mensaje: "Técnica no encontrada.", enlace: "tecnicas.html" };
      if (!id) return noEncontrada;
      const tecnicas = await cargarJSON("./data/tecnicas.json");
      if (!Array.isArray(tecnicas)) throw new Error("Formato de datos inválido");

      const tecnica = tecnicas.find(item => item.id === id);
      if (!tecnica) return noEncontrada;
      renderTecnica(tecnica);
    }
  });
}

function renderTecnica(tecnica) {
  document.title = `${tecnica.nombre} | PesquerosUY`;

  const imagen = document.getElementById("imagen-tecnica");
  imagen.src = tecnica.portada;
  imagen.alt = tecnica.nombre;
  document.getElementById("nombre-tecnica").textContent = tecnica.nombre;
  document.getElementById("descripcion-tecnica").textContent = tecnica.descripcion;

  const equipoRecomendado = document.getElementById("equipo-recomendado");
  equipoRecomendado.replaceChildren();
  for (const equipo of Object.values(tecnica.equipo_recomendado)) {
    const card = document.createElement("article");
    card.className = "equipo-card";
    const nombre = document.createElement("h3");
    nombre.textContent = equipo.nombre;
    const detalle = document.createElement("p");
    detalle.textContent = equipo.detalle;
    card.append(nombre, detalle);
    equipoRecomendado.append(card);
  }

  const galeria = document.getElementById("galeria-tecnica");
  galeria.replaceChildren();
  document.getElementById("seccion-galeria").hidden = tecnica.imagenes.length === 0;
  for (const ruta of tecnica.imagenes) {
    const foto = document.createElement("img");
    foto.src = ruta;
    foto.alt = tecnica.nombre;
    foto.loading = "lazy";
    galeria.append(foto);
  }
}
