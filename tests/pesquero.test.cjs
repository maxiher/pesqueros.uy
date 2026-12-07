const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

const raiz = path.resolve(__dirname, '..');
const leer = archivo => fs.readFileSync(path.join(raiz, archivo), 'utf8');
const pesqueros = JSON.parse(leer('data/pesqueros.json'));

function pagina(t, { movil = false, fecha = '2027-01-15T12:00:00-03:00' } = {}) {
  const dom = new JSDOM(leer('pesquero.html'), {
    url: 'https://pesqueros.test/pesquero.html', runScripts: 'outside-only'
  });
  t.after(() => dom.window.close());
  const { window } = dom;
  window.document.documentElement.setAttribute('data-ficha-estatica', '');
  const Fecha = window.Date;
  window.Date = class extends Fecha {
    constructor(...args) { super(...(args.length ? args : [fecha])); }
    static now() { return new Fecha(fecha).getTime(); }
  };
  const marcadores = [];
  const movimientos = [];
  const desplazamientos = [];
  const mapa = {
    fitBounds: (...args) => movimientos.push(['fitBounds', ...args]),
    panTo: (...args) => movimientos.push(['panTo', ...args]),
    setView: (...args) => movimientos.push(['setView', ...args])
  };
  window.L = {
    map: () => mapa,
    tileLayer: () => ({ addTo() {} }),
    divIcon: opciones => opciones,
    marker: (coordenadas, opciones) => {
      const marcador = {
        coordenadas, opciones, eventos: {}, aperturas: 0,
        addTo() { return this; },
        bindPopup(html, opcionesPopup) { Object.assign(this, { html, opcionesPopup }); return this; },
        openPopup() { this.aperturas++; return this; },
        on(evento, callback) { this.eventos[evento] = callback; return this; }
      };
      marcadores.push(marcador);
      return marcador;
    }
  };
  window.matchMedia = consulta => ({ matches: consulta === '(max-width: 600px)' && movil });
  window.HTMLElement.prototype.scrollIntoView = function(opciones) {
    desplazamientos.push({ id: this.id, ...opciones });
  };
  const contexto = dom.getInternalVMContext();
  vm.runInContext(leer('js/pesquero.js'), contexto);
  const ejecutar = codigo => vm.runInContext(codigo, contexto);
  function estado(restriccion, departamento, instante, horarios) {
    contexto.instantePrueba = instante;
    contexto.departamentoPrueba = departamento;
    contexto.horariosPrueba = horarios;
    return JSON.parse(JSON.stringify(ejecutar(`obtenerEstadoPesca(${restriccion},
      obtenerTemporada(departamentoPrueba, new Date(instantePrueba)), departamentoPrueba,
      new Date(instantePrueba), horariosPrueba)`)));
  }
  function render(pesquero) {
    window.renderPesquero(pesquero, new Map());
    window.iniciarFichaPesquero(pesquero);
    return [...window.document.querySelectorAll('.ubicacion-item')];
  }
  return { window, ejecutar, estado, render, marcadores, movimientos, desplazamientos };
}

for (const [departamento, antesInicio, inicio, antesFin, fin] of [
  ['Montevideo', '07:59', '08:00', '19:59', '20:00'],
  ['Canelones', '10:29', '10:30', '19:29', '19:30'],
  ['Maldonado', '10:29', '10:30', '19:29', '19:30'],
  ['Rocha', '10:29', '10:30', '19:29', '19:30']
]) {
  test(`${departamento}: límites inclusivos al prohibir y exclusivos al reabrir`, t => {
    const p = pagina(t);
    for (const [hora, clase, texto] of [
      [antesInicio, 'habilitada', `Habilitado hasta las ${inicio}`],
      [inicio, 'restringida', `Habilitado a partir de las ${fin}`],
      [antesFin, 'restringida', `Habilitado a partir de las ${fin}`],
      [fin, 'habilitada', `Habilitado hasta mañana a las ${inicio}`],
      ['23:59', 'habilitada', `Habilitado hasta mañana a las ${inicio}`]
    ]) {
      const estado = p.estado(2, departamento, `2027-01-15T${hora}:00-03:00`);
      assert.equal(estado.clase, clase, hora);
      assert.equal(estado.texto, texto, hora);
    }
    assert.equal(p.estado(2, departamento, `2027-03-21T${fin}:00-03:00`).texto,
      'Habilitado por el resto del día');
    assert.equal(p.estado(2, departamento, '2027-03-21T23:59:59-03:00').texto,
      'Habilitado por el resto del día');
    assert.equal(p.estado(2, departamento, '2027-03-22T00:00:00-03:00').texto,
      'Habilitado todo el día');
  });
}

test('restricciones 1 y 3 conservan su estado dentro, fuera y con temporada pendiente', t => {
  const p = pagina(t);
  for (const fecha of ['2027-01-15', '2027-06-15', '2028-01-15']) {
    const instante = `${fecha}T12:00:00-03:00`;
    assert.deepEqual(p.estado(1, 'Montevideo', instante), {
      clase: 'habilitada', icono: '✓', texto: 'Habilitado todo el día'
    });
    assert.deepEqual(p.estado(3, 'Montevideo', instante), {
      clase: 'prohibida', icono: '⊘', texto: 'Pesca prohibida'
    });
  }
  assert.equal(p.estado(2, 'Montevideo', '2027-06-15T12:00:00-03:00').texto, 'Habilitado todo el día');
  assert.equal(p.estado(2, 'Montevideo', '2028-01-15T12:00:00-03:00').clase, 'pendiente');
});

test('temporada inclusiva y fechas civiles de Uruguay también alrededor de medianoche UTC', t => {
  const p = pagina(t);
  for (const [fecha, estado] of [
    ['2026-12-21T02:59:59Z', 'fuera'],
    ['2026-12-21T03:00:00Z', 'dentro'],
    ['2027-03-22T02:59:59Z', 'dentro'],
    ['2027-03-22T03:00:00Z', 'fuera']
  ]) {
    assert.equal(p.ejecutar(`obtenerTemporada('Montevideo', new Date('${fecha}')).estado`), estado);
  }
  assert.equal(p.estado(2, 'Montevideo', '2027-01-15T10:59:00Z').texto, 'Habilitado hasta las 08:00');
  assert.equal(p.estado(2, 'Montevideo', '2027-01-15T11:00:00Z').texto, 'Habilitado a partir de las 20:00');
  assert.equal(p.estado(2, 'Montevideo', '2027-03-22T02:30:00Z').texto, 'Habilitado por el resto del día');
  assert.equal(p.estado(2, 'Canelones', '2027-01-16T01:00:00Z').texto, 'Habilitado hasta mañana a las 10:30');
  assert.equal(p.estado(2, 'Canelones', '2027-01-16T03:00:00Z').texto, 'Habilitado hasta las 10:30');
});

test('un horario ausente o inválido conserva la advertencia durante temporada', t => {
  const p = pagina(t);
  for (const horarios of [{}, { Montevideo: { inicio: '25:00', fin: '20:00' } },
    { Montevideo: { inicio: '20:00', fin: '08:00' } }]) {
    assert.deepEqual(p.estado(2, 'Montevideo', '2027-01-15T12:00:00-03:00', horarios), {
      clase: 'restringida', icono: '◷', texto: 'Horario de pesca no disponible'
    });
    assert.equal(p.estado(2, 'Montevideo', '2027-06-15T12:00:00-03:00', horarios).texto,
      'Habilitado todo el día');
  }
});

for (const movil of [false, true]) {
  test(`tarjetas, popups y marcadores comparten estado; botón en ${movil ? 'móvil' : 'escritorio'}`, t => {
    const p = pagina(t, { movil });
    const base = pesqueros.find(pesquero => pesquero.departamento === 'Montevideo');
    const nombre = '<Punto & costa de nombre muy largo> ' + 'Ubicación'.repeat(15);
    const ficha = { ...base, especies: [], ubicaciones: [1, 2, 3].map(restriccion => ({
      ...base.ubicaciones[0], nombre, restriccion
    })) };
    const tarjetas = p.render(ficha);
    const clases = ['habilitada', 'restringida', 'prohibida'];
    const textos = ['Habilitado todo el día', 'Habilitado a partir de las 20:00', 'Pesca prohibida'];
    tarjetas.forEach((tarjeta, index) => {
      assert.equal(tarjeta.querySelector('strong').textContent, nombre);
      assert.equal(tarjeta.querySelector('.ubicacion-advertencia').textContent, textos[index]);
      assert.ok(tarjeta.classList.contains(`estado-${clases[index]}`));
      assert.ok(p.marcadores[index].opciones.icon.className.includes(`estado-${clases[index]}`));
      assert.ok(p.marcadores[index].html.includes(textos[index]));
      assert.equal(p.marcadores[index].opcionesPopup.autoPan, false);
      assert.equal(tarjeta.querySelector('.ver-en-mapa').getAttribute('aria-label'), `Ver ${nombre} en el mapa`);
    });
    const movimientosAntes = p.movimientos.length;
    tarjetas[1].querySelector('button').click();
    assert.equal(p.marcadores[1].aperturas, 1);
    assert.equal(p.movimientos.length, movimientosAntes, 'no recentra el mapa');
    assert.equal(tarjetas[1].classList.contains('ubicacion-seleccionada'), true);
    assert.equal(p.desplazamientos.length, movil ? 1 : 0);
    if (movil) assert.deepEqual(p.desplazamientos[0], { id: 'map', behavior: 'smooth', block: 'start' });
    p.marcadores[0].eventos.click();
    assert.equal(tarjetas[0].classList.contains('ubicacion-seleccionada'), true);
    assert.equal(tarjetas[1].classList.contains('ubicacion-seleccionada'), false);
  });
}

test('las fichas reales de Montevideo y Canelones muestran texto en cada punto fuera de temporada', t => {
  for (const slug of ['malvin-punta-gorda', 'pinamar-fortin']) {
    const p = pagina(t, { fecha: '2026-12-07T12:00:00-03:00' });
    const ficha = pesqueros.find(pesquero => pesquero.slug === slug);
    assert.ok(ficha, slug);
    const tarjetas = p.render({ ...ficha, especies: [] });
    assert.equal(tarjetas.length, ficha.ubicaciones.length);
    for (const tarjeta of tarjetas) {
      assert.equal(tarjeta.querySelector('.ubicacion-advertencia').textContent, 'Habilitado todo el día');
      assert.ok(tarjeta.classList.contains('estado-habilitada'));
    }
  }
});
