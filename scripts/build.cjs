const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { JSDOM } = require("jsdom");

const raiz = path.resolve(__dirname, "..");
const salida = path.join(raiz, "dist");
const sitio = "https://www.pesqueros.uy";
const leer = nombre => fs.readFileSync(path.join(raiz, nombre), "utf8");
const pesqueros = JSON.parse(leer("data/pesqueros.json"));
const { especies } = JSON.parse(leer("data/especies.json"));
const tecnicas = JSON.parse(leer("data/tecnicas.json"));
const especiesPorId = new Map(especies.map(especie => [especie.id, especie]));
const escapar = valor => String(valor).replace(/[&<>"']/g, caracter => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[caracter]));
const ruta = (seccion, id) => `/${seccion}/${encodeURIComponent(id)}/`;
const departamentos = [...new Set(pesqueros.map(pesquero => pesquero.departamento))];
const rutaDepartamento = nombre => ruta("pesqueros/departamento", nombre.toLowerCase());
const paginas = new Set();

function guardar(nombre, datos) {
  const destino = path.join(salida, nombre);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, datos);
}

function abrirPlantilla(nombre, anidada = false) {
  const dom = new JSDOM(leer(nombre), { url: sitio + "/", runScripts: "outside-only" });
  const { document } = dom.window;
  document.documentElement.setAttribute("data-fichas-estaticas", "");
  for (const enlace of document.querySelectorAll('a[href="index.html"]')) enlace.href = "/";
  if (anidada) {
    const base = document.createElement("base");
    base.href = "/";
    document.head.prepend(base);
    document.body.dataset.pagina = nombre;
  }
  return dom;
}

function agregarElemento(document, padre, etiqueta, atributos, texto) {
  const elemento = document.createElement(etiqueta);
  for (const [nombre, valor] of Object.entries(atributos)) elemento.setAttribute(nombre, valor);
  if (texto) elemento.textContent = texto;
  padre.append(elemento);
  return elemento;
}

function guardarPagina(dom, url, { titulo, descripcion, imagen, migas } = {}) {
  const { document } = dom.window;
  const meta = (atributos, contenido) => agregarElemento(document, document.head, "meta", {
    ...atributos, content: contenido
  });
  if (titulo) {
    if (paginas.has(url)) throw new Error(`URL duplicada: ${url}`);
    paginas.add(url);
    document.title = titulo;
    const absoluta = sitio + url;
    agregarElemento(document, document.head, "link", { rel: "canonical", href: absoluta });
    meta({ name: "description" }, descripcion);
    for (const [clave, valor] of Object.entries({
      title: titulo, description: descripcion, url: absoluta, type: "website",
      site_name: "PesquerosUY", locale: "es_UY",
      image: new URL(imagen || "Fotos/General/hero.webp", sitio + "/").href
    })) meta({ property: `og:${clave}` }, valor);
    if (migas) {
      const lista = [["Inicio", "/"], ...migas];
      const datos = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: lista.map(([name, enlace], i) => ({
          "@type": "ListItem", position: i + 1, name, item: sitio + enlace
        }))
      };
      agregarElemento(document, document.head, "script", { type: "application/ld+json" },
        JSON.stringify(datos).replace(/</g, "\\u003c"));
    }
  } else {
    meta({ name: "robots" }, "noindex");
  }
  const nombre = url.endsWith("/") ? url + "index.html" : url;
  guardar(decodeURIComponent(nombre.slice(1)), dom.serialize());
  dom.window.close();
}

function ejecutar(dom, ...nombres) {
  for (const nombre of nombres) {
    vm.runInContext(leer(`js/${nombre}.js`), dom.getInternalVMContext(), { filename: `${nombre}.js` });
  }
}

function ejecutarRender(dom, funcion, ...argumentos) {
  const contexto = dom.getInternalVMContext();
  vm.runInContext(funcion, contexto)(...argumentos);
}

function enlazar(document, destino, titulo, enlaces, plegable = false) {
  if (!enlaces.length) return;
  if (!document.querySelector('link[href="css/catalogo-seo.css"]')) {
    agregarElemento(document, document.head, "link", { rel: "stylesheet", href: "css/catalogo-seo.css" });
  }
  const grupo = agregarElemento(document, destino, plegable ? "details" : "section", {
    class: "catalogo-enlaces"
  });
  agregarElemento(document, grupo, plegable ? "summary" : "h2", {}, titulo);
  const lista = agregarElemento(document, grupo, "ul", {});
  for (const [texto, href] of enlaces) {
    const elemento = agregarElemento(document, lista, "li", {});
    agregarElemento(document, elemento, "a", { href }, texto);
  }
}

const enlacesPesqueros = lista => lista.map(pesquero => [pesquero.nombre, ruta("pesqueros", pesquero.slug)]);
const enlacesDepartamentos = departamentos.map(nombre => [nombre, rutaDepartamento(nombre)]);
const fichasEspecies = especies.map(especie => [especie.nombre_comun, ruta("especies", especie.id)]);
const fichasTecnicas = tecnicas.map(tecnica => [tecnica.nombre, ruta("tecnicas", tecnica.id)]);

fs.rmSync(salida, { recursive: true, force: true });
fs.mkdirSync(salida);
fs.copyFileSync(path.join(raiz, "favicon.png"), path.join(salida, "favicon.png"));
for (const carpeta of ["css", "js", "data", "Fotos", "video"]) {
  fs.cpSync(path.join(raiz, carpeta), path.join(salida, carpeta), { recursive: true });
}
for (const nombre of fs.readdirSync(raiz).filter(nombre => /^google[a-z0-9]+\.html$/i.test(nombre))) {
  guardar(nombre, fs.readFileSync(path.join(raiz, nombre)));
}

const secciones = [
  ["/", "index.html", "Pesca de costa en Uruguay | PesquerosUY",
    "Encontrá lugares para pescar en la costa uruguaya, consultá el mapa de cada pesquero y explorá especies, carnadas y técnicas de pesca."],
  ["/pesqueros.html", "pesqueros.html", "Dónde pescar en Uruguay: pesqueros de costa | PesquerosUY",
    "Explorá pesqueros en Montevideo, Canelones, Maldonado y Rocha. Consultá sus ubicaciones, accesos y especies frecuentes."],
  ["/especies.html", "especies.html", "Peces de Uruguay: especies de pesca de costa | PesquerosUY",
    "Identificá los peces de la costa uruguaya. Consultá su hábitat, temporadas, arreglos y avisos de conservación en las fichas de especies."],
  ["/tecnicas.html", "tecnicas.html", "Técnicas y equipos de pesca en Uruguay | PesquerosUY",
    "Explorá técnicas de pesca de costa como surfcasting y spinning, y consultá el equipo recomendado para cada modalidad."],
  ["/contacto.html", "contacto.html", "Contacto | PesquerosUY",
    "Contactá a PesquerosUY para sugerir pesqueros, compartir información o avisar de un dato que necesita una actualización."]
];
for (const [url, archivo, titulo, descripcion] of secciones) {
  const dom = abrirPlantilla(archivo);
  const { document } = dom.window;
  if (archivo === "pesqueros.html") {
    const listado = document.getElementById("seccion-todos");
    enlazar(document, listado, "Pesqueros por departamento", enlacesDepartamentos);
  }
  if (archivo === "especies.html") {
    enlazar(document, document.querySelector("#container"), "Todas las fichas de especies", fichasEspecies, true);
  }
  if (archivo === "tecnicas.html") {
    enlazar(document, document.querySelector("main"), "Todas las fichas de técnicas", fichasTecnicas, true);
  }
  guardarPagina(dom, url, { titulo, descripcion });
}

for (const departamento of departamentos) {
  const dom = abrirPlantilla("pesqueros.html", true);
  const { document } = dom.window;
  document.querySelector('script[src="js/pesqueros.js"]').remove();
  const contenedor = document.getElementById("container");
  contenedor.replaceChildren();
  const lista = pesqueros.filter(pesquero => pesquero.departamento === departamento);
  const titulo = `Dónde pescar en ${departamento}`;
  const nombres = `${lista[0].nombre}, ${lista[1]?.nombre ?? lista[0].nombre}`;
  const descripcion = `Explorá ${lista.length} pesqueros de costa en ${departamento}, entre ellos ${nombres}. Consultá el mapa, los accesos y las especies de cada lugar.`;
  agregarElemento(document, contenedor, "h1", {}, titulo);
  agregarElemento(document, contenedor, "p", {}, descripcion);
  enlazar(document, contenedor, `Pesqueros en ${departamento}`, enlacesPesqueros(lista));
  enlazar(document, contenedor, "Otros departamentos", enlacesDepartamentos.filter(([nombre]) => nombre !== departamento));
  enlazar(document, contenedor, "Volver al listado", [["Todos los pesqueros", "/pesqueros.html"]]);
  guardarPagina(dom, rutaDepartamento(departamento), {
    titulo: `${titulo} | PesquerosUY`, descripcion,
    migas: [["Pesqueros", "/pesqueros.html"], [departamento, rutaDepartamento(departamento)]]
  });
}

for (const pesquero of pesqueros) {
  const dom = abrirPlantilla("pesquero.html", true);
  const { document } = dom.window;
  document.documentElement.setAttribute("data-ficha-estatica", "");
  ejecutar(dom, "datos", "disponibilidad-pesca", "pesquero");
  ejecutarRender(dom, "renderPesquero", pesquero, especiesPorId);
  const titulo = `Dónde pescar en ${pesquero.nombre}`;
  document.querySelector("h1").textContent = titulo;
  const ubicaciones = pesquero.ubicaciones ?? [];
  const nombres = ubicaciones.map(ubicacion => ubicacion.nombre).filter(Boolean);
  const referencias = nombres.slice(0, 2).join(" y ");
  const descripcion = `Pesca en ${pesquero.nombre}, ${pesquero.departamento}.` +
    (referencias ? ` Ubicación de ${referencias}, accesos y especies frecuentes.` : " Consultá accesos y especies frecuentes.");
  const contenedor = document.getElementById("pesquero-contenido");
  const introduccion = document.createElement("p");
  introduccion.className = "aclaracion-especies";
  introduccion.textContent = descripcion;
  document.querySelector("h1").after(introduccion);
  const lista = document.getElementById("lista-ubicaciones");
  for (const ubicacion of ubicaciones) {
    const fila = agregarElemento(document, lista, "article", { class: "ubicacion-item" });
    const contenido = agregarElemento(document, fila, "span", { class: "ubicacion-contenido" });
    agregarElemento(document, contenido, "strong", {}, ubicacion.nombre);
    if (ubicacion.acceso) agregarElemento(document, contenido, "span", {}, `Acceso: ${ubicacion.acceso}`);
  }
  const mapa = JSON.stringify({ departamento: pesquero.departamento, ubicaciones });
  const datos = document.createElement("script");
  datos.type = "application/json";
  datos.id = "datos-mapa";
  datos.textContent = mapa.replace(/</g, "\\u003c");
  document.querySelector('script[src="js/pesquero.js"]').before(datos);
  enlazar(document, contenedor, "Más pesqueros en el departamento",
    [[pesquero.departamento, rutaDepartamento(pesquero.departamento)]]);
  guardarPagina(dom, ruta("pesqueros", pesquero.slug), {
    titulo: `${titulo}: mapa y accesos | PesquerosUY`, descripcion, imagen: pesquero.portada,
    migas: [["Pesqueros", "/pesqueros.html"], [pesquero.departamento, rutaDepartamento(pesquero.departamento)], [pesquero.nombre, ruta("pesqueros", pesquero.slug)]]
  });
}

for (const especie of especies) {
  const dom = abrirPlantilla("especie.html", true);
  const { document } = dom.window;
  document.documentElement.setAttribute("data-ficha-estatica", "");
  ejecutar(dom, "temporadas", "especie");
  ejecutarRender(dom, "renderEspecie", especie);
  const protegida = ["conservacion", "prohibicion"].includes(especie.aviso_pesca?.tipo);
  const nombre = especie.nombre_comun;
  const descripcion = protegida
    ? `Identificación y hábitat de ${nombre} (${especie.nombre_cientifico}). Consultá el aviso de conservación y pesca responsable.`
    : `Conocé ${nombre} (${especie.nombre_cientifico}), su hábitat, temporada y carnadas registradas para la pesca de costa en Uruguay.`;
  if (!protegida) {
    const dondeFigura = pesqueros.filter(pesquero => pesquero.especies.some(({ id }) => id === especie.id));
    enlazar(document, document.querySelector("main"), "Pesqueros donde figura esta especie",
      enlacesPesqueros(dondeFigura), true);
  }
  guardarPagina(dom, ruta("especies", especie.id), {
    titulo: `${nombre}: ${protegida ? "hábitat y conservación" : "hábitat, temporada y carnadas"} | PesquerosUY`,
    descripcion, imagen: especie.imagen, migas: [["Especies", "/especies.html"], [nombre, ruta("especies", especie.id)]]
  });
}

for (const tecnica of tecnicas) {
  const dom = abrirPlantilla("tecnica.html", true);
  dom.window.document.documentElement.setAttribute("data-ficha-estatica", "");
  ejecutar(dom, "tecnica");
  ejecutarRender(dom, "renderTecnica", tecnica);
  guardarPagina(dom, ruta("tecnicas", tecnica.id), {
    titulo: `${tecnica.nombre}: técnica y equipo recomendado | PesquerosUY`,
    descripcion: `Conocé la técnica de pesca ${tecnica.nombre} y consultá qué equipo usar según la guía de PesquerosUY.`,
    imagen: tecnica.portada, migas: [["Técnicas", "/tecnicas.html"], [tecnica.nombre, ruta("tecnicas", tecnica.id)]]
  });
}

for (const nombre of ["pesquero.html", "especie.html", "tecnica.html", "shop.html"]) {
  guardarPagina(abrirPlantilla(nombre), "/" + nombre);
}

const urls = [...paginas].sort().map(url => `  <url><loc>${escapar(sitio + url)}</loc></url>`);
guardar("sitemap.xml", [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...urls, '</urlset>', ''
].join("\n"));
guardar("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${sitio}/sitemap.xml\n`);
console.log(`${paginas.size} páginas en el sitemap.`);
