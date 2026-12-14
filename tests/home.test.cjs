const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const leer = archivo => fs.readFileSync(path.join(__dirname, '..', archivo), 'utf8');
const datos = JSON.parse(leer('data/pesqueros.json'));
const terminar = () => new Promise(resolve => setImmediate(resolve));

async function pagina(t, { ancho = 390, reducido = false, estaticas = false,
  geometria = { tituloY: 96, tituloAlto: 84, navbarAlto: 68 },
  fetch = async () => ({ ok: true, json: async () => datos }),
  consultar = async () => ({ current: { temperature_2m: 21, wind_speed_10m: 16,
    wind_direction_10m: 135, weather_code: 0, is_day: 1 } }) } = {}) {
  const dom = new JSDOM(leer('index.html'), {
    url: 'http://localhost/index.html', runScripts: 'outside-only', pretendToBeVisual: true
  });
  t.after(() => dom.window.close());
  const { window } = dom;
  const { document } = window;
  if (estaticas) document.documentElement.setAttribute('data-fichas-estaticas', '');
  let width = ancho;
  let reduced = reducido;
  let scroll = 0;
  const medias = new Map();
  const matches = query => query.includes('reduced-motion') ? reduced :
    query.includes('min-width: 901px') ? width >= 901 :
      query.includes('max-width: 900px') ? width <= 900 : width <= 600;
  window.matchMedia = query => {
    if (!medias.has(query)) {
      const media = new window.EventTarget();
      Object.defineProperty(media, 'matches', { get: () => matches(query) });
      medias.set(query, media);
    }
    return medias.get(query);
  };
  function cambiarMedios(cambio) {
    const antes = new Map([...medias.keys()].map(query => [query, matches(query)]));
    cambio();
    for (const [query, media] of medias) {
      if (antes.get(query) !== media.matches) media.dispatchEvent(new window.Event('change'));
    }
  }
  const video = document.querySelector('video');
  let paused = true;
  const reproducciones = [];
  Object.defineProperty(video, 'paused', { get: () => paused });
  video.play = async () => {
    reproducciones.push(video.querySelector('source').getAttribute('src'));
    paused = false;
    video.dispatchEvent(new window.Event('playing'));
  };
  video.pause = () => { paused = true; video.dispatchEvent(new window.Event('pause')); };
  video.load = () => {};
  window.ResizeObserver = class { observe() {} disconnect() {} };
  const rect = bottom => ({ top: 0, left: 0, width, height: bottom, bottom, right: width });
  document.querySelector('.hero').getBoundingClientRect = () => ({ ...rect(340), top: -scroll, bottom: 340 - scroll });
  const titulo = document.querySelector('.hero h1');
  const overlay = document.querySelector('.hero-overlay');
  Object.defineProperty(titulo, 'offsetParent', { get: () => overlay });
  Object.defineProperty(overlay, 'offsetTop', { get: () => geometria.tituloY });
  titulo.getBoundingClientRect = () => ({ ...rect(geometria.tituloAlto), top: geometria.tituloY - scroll });
  const originalRect = window.HTMLElement.prototype.getBoundingClientRect;
  window.HTMLElement.prototype.getBoundingClientRect = function () {
    return this.classList.contains('main-header') ? rect(geometria.navbarAlto) : originalRect.call(this);
  };
  Object.defineProperty(window, 'scrollY', { get: () => scroll });
  window.fetch = fetch;
  window.Meteorologia = { consultar, zonas: Object.fromEntries(
    ['Montevideo', 'Canelones', 'Maldonado', 'Rocha'].map((nombre, lat) => [nombre, { nombre, lat, lng: 0 }])) };
  for (const archivo of ['datos', 'home', 'navbar', 'footer']) window.eval(leer(`js/${archivo}.js`));
  await terminar();
  return { window, document, video, reproducciones,
    obtener: selector => document.querySelector(selector),
    ancho: valor => cambiarMedios(() => { width = valor; }),
    movimiento: valor => cambiarMedios(() => { reduced = valor; }),
    async desplazar(valor) {
      scroll = valor;
      window.dispatchEvent(new window.Event('scroll'));
      await new Promise(resolve => window.requestAnimationFrame(resolve));
    }
  };
}

test('el HTML no ofrece una fuente de video al parser y mantiene un único H1 y el enlace al listado', () => {
  const dom = new JSDOM(leer('index.html'));
  const { document } = dom.window;
  assert.equal(document.querySelectorAll('h1').length, 1);
  assert.equal(document.querySelector('h1').textContent, '¿Dónde pescar en Uruguay?');
  assert.equal(document.querySelector('video[src], source[src]'), null);
  assert.equal(document.querySelector('.hero-cta').getAttribute('href'), 'pesqueros.html');
  dom.window.close();
});

for (const ancho of [320, 390, 430, 768, 900]) {
  test(`la carga a ${ancho}px nunca asigna la fuente ni intenta reproducir el video`, async t => {
    const p = await pagina(t, { ancho });
    assert.equal(p.obtener('source').hasAttribute('src'), false);
    assert.equal(p.reproducciones.length, 0);
    assert.equal(p.video.classList.contains('is-playing'), false);
  });
}

test('escritorio reproduce; al entrar en móvil o activar movimiento reducido se retira la fuente', async t => {
  const p = await pagina(t, { ancho: 1440 });
  assert.deepEqual(p.reproducciones, ['video/hero.mp4?v=2']);
  assert.ok(p.video.classList.contains('is-playing'));
  p.ancho(390);
  assert.equal(p.obtener('source').hasAttribute('src'), false);
  assert.equal(p.video.paused, true);
  p.ancho(1440);
  assert.equal(p.reproducciones.length, 2);
  p.movimiento(true);
  assert.equal(p.obtener('source').hasAttribute('src'), false);
  assert.equal(p.video.paused, true);
  assert.equal(p.video.classList.contains('is-playing'), false);
});

test('escritorio con movimiento reducido conserva el fondo sin solicitar reproducción', async t => {
  const p = await pagina(t, { ancho: 1440, reducido: true });
  assert.equal(p.obtener('source').hasAttribute('src'), false);
  assert.equal(p.reproducciones.length, 0);
});

test('el menú oculta el contenido también del foco y Escape lo restaura y enfoca el botón', async t => {
  const p = await pagina(t);
  const boton = p.obtener('.menu-toggle');
  boton.click();
  assert.equal(boton.getAttribute('aria-expanded'), 'true');
  assert.equal(p.obtener('.hero-overlay').hasAttribute('inert'), true);
  assert.ok(p.obtener('.hero').classList.contains('hero-menu-open'));
  // Escape también funciona cuando el foco está fuera del menú.
  p.obtener('.featured-header a').focus();
  p.document.dispatchEvent(new p.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(boton.getAttribute('aria-expanded'), 'false');
  assert.equal(p.obtener('.hero-overlay').hasAttribute('inert'), false);
  assert.equal(p.document.activeElement, boton);
});

test('el menú abierto pasa a sólido al salir del hero y se limpia al entrar en escritorio', async t => {
  const p = await pagina(t);
  p.obtener('.menu-toggle').click();
  await p.desplazar(300);
  assert.ok(p.obtener('.main-header').classList.contains('nav-scrolled'));
  assert.equal(p.obtener('.main-header').classList.contains('home-menu-on-hero'), false);
  assert.equal(p.obtener('.hero-overlay').hasAttribute('inert'), false);
  await p.desplazar(0);
  assert.ok(p.obtener('.main-header').classList.contains('home-menu-on-hero'));
  p.ancho(1440);
  assert.equal(p.obtener('.menu-toggle').getAttribute('aria-expanded'), 'false');
  assert.equal(p.obtener('.hero-overlay').hasAttribute('inert'), false);
});

test('el H1 desaparece antes de la navbar, se recupera al subir y conserva su opacidad al cerrar el menú', async t => {
  const p = await pagina(t);
  const opacidad = () => Number(p.obtener('.hero').style.getPropertyValue('--hero-title-opacity'));
  assert.equal(opacidad(), 1);
  await p.desplazar(10);
  const intermedia = opacidad();
  assert.ok(intermedia > 0 && intermedia < 1);
  p.obtener('.menu-toggle').click();
  p.obtener('.menu-toggle').click();
  assert.equal(opacidad(), intermedia);
  await p.desplazar(22);
  assert.equal(opacidad(), 0);
  assert.equal(p.obtener('.main-header').classList.contains('nav-scrolled'), false);
  await p.desplazar(10);
  assert.equal(opacidad(), intermedia);
  await p.desplazar(0);
  assert.equal(opacidad(), 1);
});

test('el rango del H1 se adapta a su posición, tamaño y altura de navbar al redimensionar', async t => {
  const geometria = { tituloY: 260, tituloAlto: 120, navbarAlto: 80 };
  const p = await pagina(t, { ancho: 1440, geometria });
  const opacidad = () => Number(p.obtener('.hero').style.getPropertyValue('--hero-title-opacity'));
  await p.desplazar(40);
  assert.equal(opacidad(), 1);
  await p.desplazar(130);
  assert.ok(opacidad() > 0 && opacidad() < 1);
  await p.desplazar(173);
  assert.equal(opacidad(), 0);
  Object.assign(geometria, { tituloY: 96, tituloAlto: 84, navbarAlto: 68 });
  p.ancho(390);
  p.window.dispatchEvent(new p.window.Event('resize'));
  await p.desplazar(22);
  assert.equal(opacidad(), 0);
  await p.desplazar(0);
  assert.equal(opacidad(), 1);
});

test('con movimiento reducido el H1 se oculta antes del logo sin opacidades intermedias', async t => {
  const p = await pagina(t, { reducido: true });
  const opacidad = () => Number(p.obtener('.hero').style.getPropertyValue('--hero-title-opacity'));
  await p.desplazar(10);
  assert.equal(opacidad(), 1);
  await p.desplazar(22);
  assert.equal(opacidad(), 0);
  await p.desplazar(10);
  assert.equal(opacidad(), 1);
  p.movimiento(false);
  assert.ok(opacidad() > 0 && opacidad() < 1);
  p.movimiento(true);
  assert.equal(opacidad(), 1);
  await p.desplazar(0);
  assert.equal(opacidad(), 1);
});

for (const estaticas of [false, true]) {
  test(`la selección editorial usa los datos por slug y las rutas ${estaticas ? 'publicadas' : 'locales'}`, async t => {
    const p = await pagina(t, { estaticas });
    const cards = [...p.document.querySelectorAll('.featured-card')];
    assert.equal(cards.length, 2);
    for (const [index, slug] of ['atlantida', 'la-paloma'].entries()) {
      const pesquero = datos.find(p => p.slug === slug);
      assert.equal(cards[index].querySelector('h3').textContent, pesquero.nombre);
      assert.equal(cards[index].querySelector('p').textContent, pesquero.departamento);
      assert.equal(cards[index].querySelector('img').getAttribute('src'), pesquero.portada);
      assert.equal(cards[index].getAttribute('href'), estaticas ? `/pesqueros/${slug}/` : `pesquero.html?id=${slug}`);
    }
  });
}

test('un fallo de datos conserva el acceso al listado y no impide consultar el clima', async t => {
  const p = await pagina(t, { fetch: async () => ({ ok: false, status: 503 }) });
  assert.match(p.obtener('#estado-destacados').textContent, /No pudimos cargar/);
  assert.equal(p.obtener('.featured-header a').getAttribute('href'), 'pesqueros.html');
  assert.equal(p.obtener('#temperature').textContent, '21°C');
  assert.equal(p.obtener('#estado-meteorologia').hidden, true);
});

test('un error de clima conserva la luna y permite reintentar; cambiar de zona ignora respuestas viejas', async t => {
  const consultas = [];
  const p = await pagina(t, { consultar: () => new Promise((resolve, reject) => consultas.push({ resolve, reject })) });
  consultas[0].reject(new Error('Sin conexión'));
  await terminar();
  assert.ok(p.obtener('#fase-lunar').textContent);
  assert.equal(p.obtener('.moon-content').hidden, false);
  p.obtener('#estado-meteorologia button').click();
  const selector = p.obtener('#zona-clima');
  selector.value = 'Canelones';
  selector.dispatchEvent(new p.window.Event('change'));
  consultas[2].resolve({ current: { temperature_2m: 25, wind_speed_10m: 20,
    wind_direction_10m: 90, weather_code: 3, is_day: 1 } });
  await terminar();
  consultas[1].resolve({ current: { temperature_2m: 10, wind_speed_10m: 1,
    wind_direction_10m: 0, weather_code: 0, is_day: 1 } });
  await terminar();
  assert.equal(p.obtener('#temperature').textContent, '25°C');
  assert.equal(p.obtener('#wind-direction').textContent, 'E');
  assert.match(p.obtener('#referencia-clima').textContent, /Canelones/);
  assert.equal(p.obtener('#estado-meteorologia').hidden, true);
});
