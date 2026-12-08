const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

const leer = archivo => fs.readFileSync(path.join(__dirname, '..', archivo), 'utf8');
const pesqueros = ['Puerto A', 'Rambla B', 'Rambla C', 'Rambla D',
  'Rambla E', 'Rambla F', 'Laguna G', 'Laguna H'].map((nombre, i) => ({
  nombre, slug: `pesquero-${i}`, nivel: 4, portada: 'foto.webp',
  departamento: i < 2 || i === 7 ? 'Montevideo' : 'Canelones',
  ambiente: 'Playa', profundidad: 3, enganche: 2,
  especies: [{ id: 'corvina', nivel: 4 }], ubicaciones: [{ restriccion: 1 }]
}));
const especies = [{ id: 'corvina', nombre_comun: 'Corvina' }];
const responderJSON = async ruta => ({
  ok: true,
  json: async () => structuredClone(ruta.endsWith('pesqueros.json') ? pesqueros : { especies })
});
const pendientes = () => {
  let resolver, rechazar;
  const promesa = new Promise((resolve, reject) => { resolver = resolve; rechazar = reject; });
  return { promesa, resolver, rechazar };
};
const procesar = () => new Promise(resolve => setImmediate(resolve));

function pagina(t, fetch = responderJSON, guardado = null, fecha = '2026-12-08T19:29:59.500-03:00') {
  const dom = new JSDOM(leer('pesqueros.html'), {
    url: 'https://pesqueros.test/pesqueros.html',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  t.after(() => dom.window.close());
  const { window } = dom;
  const { document } = window;
  const Fecha = window.Date;
  let fechaActual = fecha;
  window.Date = class extends Fecha {
    constructor(...args) { super(...(args.length ? args : [fechaActual])); }
    static now() { return new Fecha(fechaActual).getTime(); }
  };
  let visible = true;
  Object.defineProperty(document, 'hidden', { get: () => !visible });
  Object.defineProperty(document, 'visibilityState', { get: () => visible ? 'visible' : 'hidden' });
  function cambiarVisibilidad(valor) {
    visible = valor;
    document.dispatchEvent(new window.Event('visibilitychange'));
  }
  const estilo = document.createElement('style');
  estilo.textContent = leer('css/pesqueros.css');
  document.head.append(estilo);
  window.performance.getEntriesByType = () => guardado ? [{ type: 'back_forward' }] : [];
  if (guardado) {
    const entrada = 'regreso-ficha';
    window.history.replaceState({ pesquerosEntrada: entrada }, '');
    window.sessionStorage.setItem(`pesquerosuy:listado:pesqueros:${entrada}`, JSON.stringify(guardado));
  }
  window.fetch = fetch;
  const errores = [];
  window.console.error = (...error) => errores.push(error);
  const consultas = [];
  window.Recomendaciones = { calcular: () => {
    const consulta = pendientes();
    consultas.push({
      resolver: (recomendados, condicionesEvaluadas = true) => consulta.resolver({ recomendados, condicionesEvaluadas }),
      rechazar: consulta.rechazar
    });
    return consulta.promesa;
  } };
  const temporizadores = new Map();
  let idTemporizador = 0;
  window.setTimeout = (callback, espera) => {
    temporizadores.set(++idTemporizador, { callback, espera, vence: window.Date.now() + espera });
    return idTemporizador;
  };
  window.clearTimeout = id => temporizadores.delete(id);
  function avanzarA(fecha) {
    fechaActual = fecha;
    const vencidos = [...temporizadores].filter(([, timer]) => timer.vence <= window.Date.now());
    for (const [id, timer] of vencidos) {
      temporizadores.delete(id);
      timer.callback();
    }
  }
  const guardia = [...document.scripts].find(script => script.textContent.includes('window.esperaScriptsPesqueros'));
  vm.runInContext(guardia.textContent, dom.getInternalVMContext());
  const obtener = selector => document.querySelector(selector);
  const nombres = selector => [...document.querySelectorAll(`${selector} h3`)].map(nodo => nodo.textContent);
  const cambiar = (selector, valor, evento = 'change') => {
    obtener(selector).value = valor;
    obtener(selector).dispatchEvent(new window.Event(evento, { bubbles: true }));
  };
  const iniciar = () => {
    for (const archivo of ['datos', 'navegacion', 'temporadas', 'disponibilidad-pesca', 'pesqueros']) {
      vm.runInContext(leer(`js/${archivo}.js`), dom.getInternalVMContext(), { filename: `${archivo}.js` });
    }
  };
  return { window, document, obtener, nombres, cambiar, iniciar, consultas, temporizadores, errores,
    avanzarA, fijarFecha: fecha => { fechaActual = fecha; }, cambiarVisibilidad };
}

test('título y estado accesible visibles desde el HTML y durante una respuesta JSON demorada', async t => {
  const respuesta = pendientes();
  const p = pagina(t, ruta => respuesta.promesa.then(() => responderJSON(ruta)));
  const titulo = p.obtener('#seccion-recomendados h2');
  const carga = p.obtener('#recomendados-carga');
  assert.equal(titulo.textContent, 'Más favorables hoy');
  assert.equal(p.obtener('#seccion-recomendados').hidden, false);
  assert.equal(carga.hidden, false);
  assert.equal(carga.getAttribute('role'), 'status');
  assert.equal(carga.querySelector('p').textContent, 'Analizando condiciones');
  const emojis = carga.querySelector('[aria-hidden="true"]');
  assert.deepEqual([...emojis.children].map(nodo => nodo.textContent), ['🐟', '🎣', '💨']);
  assert.equal(p.obtener('.recomendados-nota').hidden, true);
  assert.equal(p.window.getComputedStyle(p.obtener('#recomendados-container')).display, 'none');
  p.iniciar();
  await procesar();
  assert.equal(carga.hidden, false);
  assert.equal(p.consultas.length, 0);
  respuesta.resolver();
  await procesar();
  assert.equal(p.nombres('#results-container').length, 6);
  assert.equal(carga.hidden, false);
  p.consultas[0].resolver(pesqueros);
  await procesar();
  assert.equal(p.obtener('#seccion-recomendados h2'), titulo);
  assert.equal(p.window.getComputedStyle(carga).display, 'none');
  assert.equal(p.obtener('.recomendados-nota').hidden, false);
  assert.equal(p.nombres('#recomendados-container').length, 3);
});

test('búsqueda y filtro ocultan la sección hasta limpiar ambos y conservan el listado durante la espera', async t => {
  const p = pagina(t);
  p.iniciar();
  await procesar();
  const titulo = p.obtener('#seccion-recomendados h2');
  p.obtener('#btn-ver-mas').click();
  assert.equal(p.nombres('#results-container').length, 8);
  assert.equal(p.obtener('#seccion-recomendados').hidden, false);
  p.cambiar('#search-input', 'Rambla', 'input');
  assert.equal(p.nombres('#results-container').length, 5);
  assert.equal(p.obtener('#results-count').textContent, '5 pesqueros');
  assert.equal(p.obtener('#seccion-recomendados').hidden, true);
  p.obtener('#btn-filtro').click();
  assert.equal(p.obtener('#panel-filtros').hidden, false);
  p.cambiar('#filtro-departamento', 'Canelones');
  assert.deepEqual(p.nombres('#results-container'), ['Rambla C', 'Rambla D', 'Rambla E', 'Rambla F']);
  assert.equal(p.obtener('#results-count').textContent, '4 pesqueros');
  assert.equal(p.obtener('#seccion-recomendados').hidden, true);
  const nodosListado = [...p.obtener('#results-container').children];
  p.consultas[0].resolver(pesqueros);
  await procesar();
  assert.equal(p.obtener('#seccion-recomendados').hidden, true);
  assert.deepEqual([...p.obtener('#results-container').children], nodosListado);
  assert.equal(p.obtener('#seccion-recomendados h2'), titulo);
  assert.equal(p.obtener('#recomendados-carga').hidden, true);
  p.cambiar('#search-input', '', 'input');
  assert.equal(p.obtener('#seccion-recomendados').hidden, true);
  p.cambiar('#search-input', 'Rambla', 'input');
  p.cambiar('#filtro-departamento', '');
  assert.equal(p.obtener('#seccion-recomendados').hidden, true);
  assert.equal(p.obtener('#results-count').textContent, '5 pesqueros');
  p.obtener('#btn-limpiar').click();
  assert.equal(p.obtener('#seccion-recomendados').hidden, true);
  p.cambiar('#search-input', '   ', 'input');
  assert.equal(p.obtener('#seccion-recomendados').hidden, false);
  assert.equal(p.obtener('.recomendados-nota').hidden, false);
  assert.deepEqual(p.nombres('#recomendados-container'), ['Puerto A', 'Rambla B', 'Rambla C']);
  assert.equal(p.obtener('#results-count').textContent, '8 pesqueros');
  assert.equal(p.consultas.length, 1);
});

test('abrir el panel, escribir espacios y paginar no ocultan las recomendaciones', async t => {
  const p = pagina(t);
  p.iniciar();
  await procesar();
  p.obtener('#btn-filtro').click();
  p.cambiar('#search-input', '   \t  ', 'input');
  p.obtener('#btn-ver-mas').click();
  assert.equal(p.obtener('#panel-filtros').hidden, false);
  assert.equal(p.obtener('#seccion-recomendados').hidden, false);
  assert.equal(p.obtener('#recomendados-carga').hidden, false);
  assert.equal(p.nombres('#results-container').length, 8);
  assert.equal(p.obtener('#results-count').textContent, '8 pesqueros');
  p.consultas[0].resolver(pesqueros);
  await procesar();
  assert.equal(p.obtener('#seccion-recomendados').hidden, false);
  assert.equal(p.nombres('#recomendados-container').length, 3);
  assert.equal(p.nombres('#results-container').length, 8);
  assert.equal(p.consultas.length, 1);
});

for (const [selector, valor] of [
  ['#filtro-departamento', 'Canelones'],
  ['#filtro-ambiente', 'Playa'],
  ['#filtro-especie', 'corvina'],
  ['#filtro-profundidad', '3'],
  ['#filtro-enganche', '2'],
  ['input[name="temporada-filtro"][value="24h"]', null],
  ['input[name="temporada-filtro"][value="ahora"]', null]
]) {
  test(`el filtro ${selector} oculta la sección y al limpiar muestra las tarjetas guardadas`, async t => {
    const p = pagina(t);
    p.iniciar();
    await procesar();
    if (valor === null) p.obtener(selector).click();
    else p.cambiar(selector, valor);
    assert.equal(p.obtener('#seccion-recomendados').hidden, true);
    assert.equal(p.obtener('#results-count').textContent, valor === 'Canelones' ? '5 pesqueros' : '8 pesqueros');
    const nodosListado = [...p.obtener('#results-container').children];
    p.consultas[0].resolver(pesqueros);
    await procesar();
    assert.equal(p.obtener('#seccion-recomendados').hidden, true);
    assert.deepEqual([...p.obtener('#results-container').children], nodosListado);
    p.obtener('#btn-limpiar').click();
    assert.equal(p.document.querySelectorAll('.disponibilidad-pesca').length, 0);
    assert.equal(p.obtener('#seccion-recomendados').hidden, false);
    assert.deepEqual(p.nombres('#recomendados-container'), ['Puerto A', 'Rambla B', 'Rambla C']);
    assert.equal(p.obtener('#results-count').textContent, '8 pesqueros');
    assert.equal(p.consultas.length, 1);
  });
}

for (const [nombre, recomendados, condicionesEvaluadas, oculta] of [
  ['tarjetas', pesqueros, true, false],
  ['aviso', [], false, false],
  ['sin recomendaciones', [], true, true]
]) {
  test(`una búsqueda oculta la carga y guarda el estado ${nombre} que llega durante la búsqueda`, async t => {
    const p = pagina(t);
    p.iniciar();
    await procesar();
    p.cambiar('#search-input', '  Rambla  ', 'input');
    assert.equal(p.obtener('#seccion-recomendados').hidden, true);
    assert.equal(p.obtener('#results-count').textContent, '5 pesqueros');
    p.cambiar('#search-input', '', 'input');
    assert.equal(p.obtener('#seccion-recomendados').hidden, false);
    assert.equal(p.obtener('#recomendados-carga').hidden, false);
    assert.equal(p.consultas.length, 1);
    p.cambiar('#search-input', 'Rambla', 'input');
    p.consultas[0].resolver(recomendados, condicionesEvaluadas);
    await procesar();
    assert.equal(p.obtener('#seccion-recomendados').hidden, true);
    assert.equal(p.obtener('#recomendados-carga').hidden, true);
    p.cambiar('#search-input', '', 'input');
    assert.equal(p.obtener('#seccion-recomendados').hidden, oculta);
    assert.equal(p.obtener('#recomendados-aviso').hidden, condicionesEvaluadas);
    assert.equal(p.nombres('#recomendados-container').length, Math.min(3, recomendados.length));
    assert.equal(p.obtener('#results-count').textContent, '8 pesqueros');
    assert.equal(p.consultas.length, 1);
  });
}

for (const [nombre, guardado, oculta, cantidad] of [
  ['búsqueda', { busqueda: 'Rambla' }, true, 5],
  ['filtro', { filtros: { 'filtro-departamento': 'Canelones' } }, true, 5],
  ['búsqueda y filtro', { busqueda: 'Rambla', filtros: { 'filtro-departamento': 'Canelones' } }, true, 4],
  ['pesca ahora', { temporada: 'ahora', cantidadVisible: 8 }, true, 8],
  ['pesca 24 h', { temporada: '24h' }, true, 8],
  ['panel abierto con espacios', { busqueda: '   ', panelAbierto: true, cantidadVisible: 8 }, false, 8]
]) {
  test(`volver de una ficha con ${nombre} respeta la visibilidad desde la carga y al restaurar el listado`, async t => {
    const respuesta = pendientes();
    const p = pagina(t, ruta => respuesta.promesa.then(() => responderJSON(ruta)), guardado);
    p.iniciar();
    await procesar();
    assert.equal(p.obtener('#seccion-recomendados').hidden, oculta);
    assert.equal(p.consultas.length, 0);
    respuesta.resolver();
    await procesar();
    assert.equal(p.obtener('#search-input').value, guardado.busqueda ?? '');
    assert.equal(p.obtener('#filtro-departamento').value, guardado.filtros?.['filtro-departamento'] ?? '');
    assert.equal(p.obtener('#panel-filtros').hidden, !guardado.panelAbierto);
    assert.equal(p.obtener('#results-count').textContent, `${cantidad} pesqueros`);
    assert.equal(p.obtener('#seccion-recomendados').hidden, oculta);
    p.consultas[0].resolver(pesqueros);
    await procesar();
    assert.equal(p.obtener('#seccion-recomendados').hidden, oculta);
    p.cambiar('#search-input', '', 'input');
    assert.equal(p.obtener('#seccion-recomendados').hidden, Boolean(guardado.filtros || guardado.temporada));
    p.obtener('#btn-limpiar').click();
    assert.equal(p.obtener('#seccion-recomendados').hidden, false);
    assert.deepEqual(p.nombres('#recomendados-container'), ['Puerto A', 'Rambla B', 'Rambla C']);
    assert.equal(p.consultas.length, 1);
  });
}

test('sin recomendaciones oculta la sección y retira el indicador', async t => {
  const p = pagina(t);
  p.iniciar();
  await procesar();
  p.cambiar('#search-input', 'sin coincidencias', 'input');
  assert.equal(p.obtener('#seccion-recomendados').hidden, true);
  assert.equal(p.obtener('#recomendados-carga').hidden, false);
  p.consultas[0].resolver([]);
  await procesar();
  assert.equal(p.obtener('#seccion-recomendados').hidden, true);
  assert.equal(p.obtener('#recomendados-carga').hidden, true);
  assert.equal(p.obtener('.recomendados-nota').hidden, true);
  assert.equal(p.nombres('#recomendados-container').length, 0);
  p.cambiar('#search-input', '', 'input');
  assert.equal(p.obtener('#seccion-recomendados').hidden, true);
  assert.equal(p.nombres('#results-container').length, 6);
});

for (const archivo of ['pesqueros.json', 'especies.json']) {
  test(`el error de ${archivo} elimina la carga y conserva Reintentar`, async t => {
    let fallar = true;
    const p = pagina(t, async ruta => {
      if (fallar && ruta.endsWith(archivo)) throw new Error('Fallo JSON simulado');
      return responderJSON(ruta);
    });
    p.iniciar();
    await procesar();
    assert.equal(p.obtener('#seccion-recomendados').hidden, true);
    assert.equal(p.obtener('#recomendados-carga').hidden, true);
    assert.equal(p.obtener('#estado-datos').hidden, false);
    assert.match(p.obtener('#estado-datos').textContent, /No se pudieron cargar los pesqueros/);
    assert.equal(p.errores.length, 1);
    assert.equal(p.consultas.length, 0);
    const reintentar = p.obtener('#estado-datos button');
    assert.equal(reintentar.textContent, 'Reintentar');
    fallar = false;
    reintentar.click();
    assert.equal(p.obtener('#recomendados-carga').hidden, false);
    await procesar();
    assert.equal(p.nombres('#results-container').length, 6);
    p.consultas[0].resolver(pesqueros);
    await procesar();
    assert.equal(p.obtener('#estado-datos').hidden, true);
    assert.equal(p.obtener('#recomendados-carga').hidden, true);
    assert.equal(p.nombres('#recomendados-container').length, 3);
  });
}

test('las consultas obsoletas no quitan la carga ni reemplazan la respuesta vigente; conserva la actualización automática', async t => {
  const p = pagina(t);
  p.iniciar();
  await procesar();
  const nodosListado = [...p.obtener('#results-container').children];
  p.document.dispatchEvent(new p.window.Event('visibilitychange'));
  assert.equal(p.consultas.length, 2);
  p.consultas[0].resolver(pesqueros.slice(0, 1));
  await procesar();
  assert.equal(p.obtener('#recomendados-carga').hidden, false);
  assert.equal(p.nombres('#recomendados-container').length, 0);
  p.consultas[1].resolver(pesqueros.slice(2));
  await procesar();
  assert.deepEqual(p.nombres('#recomendados-container'), ['Rambla C', 'Rambla D', 'Rambla E']);
  assert.equal(p.temporizadores.size, 1);
  const { callback, espera } = [...p.temporizadores.values()][0];
  assert.ok(espera >= 1000 && espera <= 300000);
  callback();
  assert.equal(p.consultas.length, 3);
  assert.equal(p.obtener('#recomendados-carga').hidden, false);
  p.consultas[2].resolver(pesqueros.slice(4));
  await procesar();
  assert.deepEqual(p.nombres('#recomendados-container'), ['Rambla E', 'Rambla F', 'Laguna G']);
  assert.deepEqual([...p.obtener('#results-container').children], nodosListado);
  // Una respuesta vieja tampoco debe sobrescribir una nueva que ya terminó.
  p.document.dispatchEvent(new p.window.Event('visibilitychange'));
  p.document.dispatchEvent(new p.window.Event('visibilitychange'));
  p.consultas[4].resolver(pesqueros.slice(1));
  await procesar();
  p.consultas[3].resolver([], false);
  await procesar();
  assert.equal(p.obtener('#recomendados-carga').hidden, true);
  assert.deepEqual(p.nombres('#recomendados-container'), ['Rambla B', 'Rambla C', 'Rambla D']);
});

test('un cálculo fallido retira el indicador sin bloquear el listado', async t => {
  const p = pagina(t);
  p.iniciar();
  await procesar();
  p.consultas[0].rechazar(new Error('Fallo meteorológico simulado'));
  await procesar();
  assert.equal(p.obtener('#recomendados-carga').hidden, true);
  assert.equal(p.obtener('#seccion-recomendados').hidden, false);
  assert.equal(p.obtener('#recomendados-aviso').hidden, false);
  assert.equal(p.obtener('#recomendados-aviso').textContent,
    'No pudimos consultar las condiciones de hoy. Podés seguir explorando todos los pesqueros.');
  assert.equal(p.nombres('#results-container').length, 6);
  assert.equal(p.temporizadores.size, 1);
});

test('la falta de datos conserva el título y el aviso; una actualización puede recuperar las tarjetas', async t => {
  const p = pagina(t);
  p.iniciar();
  await procesar();
  const titulo = p.obtener('#seccion-recomendados h2');
  p.consultas[0].resolver([], false);
  await procesar();
  assert.equal(p.obtener('#seccion-recomendados').hidden, false);
  assert.equal(p.obtener('#recomendados-aviso').hidden, false);
  assert.equal(p.obtener('#recomendados-carga').hidden, true);
  assert.equal(p.obtener('.recomendados-nota').hidden, true);
  p.cambiar('#search-input', 'Rambla', 'input');
  assert.equal(p.nombres('#results-container').length, 5);
  assert.equal(p.obtener('#seccion-recomendados').hidden, true);
  p.cambiar('#search-input', '', 'input');
  assert.equal(p.obtener('#seccion-recomendados').hidden, false);
  assert.equal(p.obtener('#recomendados-aviso').hidden, false);
  assert.equal(p.consultas.length, 1);
  p.cambiar('#search-input', 'Rambla', 'input');
  p.document.dispatchEvent(new p.window.Event('visibilitychange'));
  assert.equal(p.obtener('#seccion-recomendados').hidden, true);
  assert.equal(p.obtener('#recomendados-aviso').hidden, true);
  assert.equal(p.obtener('#recomendados-carga').hidden, false);
  p.consultas[1].resolver(pesqueros);
  await procesar();
  assert.equal(p.obtener('#seccion-recomendados h2'), titulo);
  assert.equal(p.obtener('#recomendados-aviso').hidden, true);
  assert.equal(p.obtener('#seccion-recomendados').hidden, true);
  p.cambiar('#search-input', '', 'input');
  assert.equal(p.obtener('#seccion-recomendados').hidden, false);
  assert.deepEqual(p.nombres('#recomendados-container'), ['Puerto A', 'Rambla B', 'Rambla C']);
  assert.equal(p.consultas.length, 2);
});

test('si el JavaScript de la página no se ejecuta, el HTML termina la espera con el aviso', t => {
  const p = pagina(t);
  assert.equal(p.obtener('#recomendados-carga').hidden, false);
  const { callback, espera } = [...p.temporizadores.values()][0];
  assert.equal(espera, 15000);
  callback();
  assert.equal(p.obtener('#recomendados-carga').hidden, true);
  assert.equal(p.obtener('#recomendados-aviso').hidden, false);
  assert.equal(p.obtener('#seccion-recomendados').hidden, false);
});

const radioPesca = valor => `input[name="temporada-filtro"][value="${valor}"]`;
const datosPublicados = JSON.parse(leer('data/pesqueros.json'));
const responderLista = lista => async ruta => ({
  ok: true,
  json: async () => structuredClone(ruta.endsWith('pesqueros.json') ? lista : { especies })
});
const pesqueroPrueba = (nombre, ubicaciones, otros = {}) => ({
  ...pesqueros[2], nombre, slug: nombre.toLowerCase(), ubicaciones, ...otros
});

test('ahora conserva el foco en el enlace equivalente al actualizar el listado un minuto después', async t => {
  const p = pagina(t, responderJSON, null, '2026-12-08T19:29:00-03:00');
  p.iniciar();
  await procesar();
  p.obtener(radioPesca('ahora')).click();
  const enlace = p.obtener('#results-container a.link-pesquero');
  const href = enlace.href;
  enlace.focus();
  assert.equal(p.document.activeElement, enlace);
  let opcionesFoco;
  const enfocar = p.window.HTMLElement.prototype.focus;
  p.window.HTMLElement.prototype.focus = function(opciones) {
    opcionesFoco = opciones;
    return enfocar.call(this, opciones);
  };

  p.avanzarA('2026-12-08T19:30:00-03:00');

  const equivalente = p.obtener('#results-container a.link-pesquero');
  assert.notEqual(equivalente, enlace, 'el render reemplazó el enlace anterior');
  assert.equal(equivalente.href, href);
  assert.equal(p.document.activeElement, equivalente);
  assert.equal(opcionesFoco?.preventScroll, true);
});

test('ahora enfoca el contador actualizado si la tarjeta enfocada deja de estar visible', async t => {
  const lista = [pesqueroPrueba('Costa', [{ restriccion: 2 }])];
  const p = pagina(t, responderLista(lista), null, '2026-12-08T10:29:00-03:00');
  p.iniciar();
  await procesar();
  p.obtener(radioPesca('ahora')).click();
  p.obtener('#results-container a.link-pesquero').focus();

  p.avanzarA('2026-12-08T10:30:00-03:00');

  const contador = p.obtener('#results-count');
  assert.equal(p.nombres('#results-container').length, 0);
  assert.equal(contador.textContent, '0 pesqueros');
  assert.equal(contador.getAttribute('tabindex'), '-1');
  assert.equal(p.document.activeElement, contador);
});

test('actualizar ahora deja el foco en el buscador cuando está fuera de las tarjetas', async t => {
  const p = pagina(t, responderJSON, null, '2026-12-08T19:29:00-03:00');
  p.iniciar();
  await procesar();
  p.obtener(radioPesca('ahora')).click();
  const buscador = p.obtener('#search-input');
  buscador.focus();

  p.avanzarA('2026-12-08T19:30:00-03:00');

  assert.equal(p.document.activeElement, buscador);
  assert.equal(p.obtener('#results-count').hasAttribute('tabindex'), false);
});

test('datos publicados: 24 h conserva 22/32 y ahora pasa de 22 a 32 a las 19:30 uruguayas sin perder paginación', async t => {
  const p = pagina(t, responderLista(datosPublicados));
  p.iniciar();
  await procesar();
  assert.equal(p.obtener('#results-count').textContent, '32 pesqueros');
  assert.equal(p.document.querySelectorAll('.disponibilidad-pesca').length, 0);
  p.obtener(radioPesca('24h')).click();
  assert.equal(p.obtener('#results-count').textContent, '22 pesqueros');
  assert.equal(p.document.querySelectorAll('.disponibilidad-pesca').length, 0);
  p.obtener(radioPesca('ahora')).click();
  assert.equal(p.obtener('#results-count').textContent, '22 pesqueros');
  assert.equal(p.obtener('#seccion-recomendados').hidden, true);
  p.obtener('#btn-ver-mas').click();
  assert.equal(p.nombres('#results-container').length, 12);
  assert.equal([...p.temporizadores.values()][0].espera, 500);
  p.avanzarA('2026-12-08T22:30:00Z');
  assert.equal(p.obtener('#results-count').textContent, '32 pesqueros');
  assert.equal(p.nombres('#results-container').length, 12);
  assert.equal(p.document.querySelectorAll('#results-container .disponibilidad-pesca').length, 12);
  assert.equal(p.obtener('#btn-ver-mas').hidden, false);
  assert.equal(p.temporizadores.size, 1);
  assert.equal([...p.temporizadores.values()][0].espera, 60000);
  p.obtener(radioPesca('24h')).click();
  assert.equal(p.obtener('#results-count').textContent, '22 pesqueros');
  assert.equal(p.temporizadores.size, 0);
  assert.equal(p.document.querySelectorAll('.disponibilidad-pesca').length, 0);
  p.obtener(radioPesca('todos')).click();
  assert.equal(p.obtener('#results-count').textContent, '32 pesqueros');
  assert.deepEqual(p.errores, []);
});

for (const [departamento, antes, inicio, fin] of [
  ['Montevideo', '07:59:59.999', '08:00', '20:00'],
  ['Canelones', '10:29:59.999', '10:30', '19:30'],
  ['Maldonado', '10:29:59.999', '10:30', '19:30'],
  ['Rocha', '10:29:59.999', '10:30', '19:30']
]) {
  test(`ahora en ${departamento}: excluye al inicio exacto y vuelve a incluir al fin exacto`, async t => {
    const lista = [pesqueroPrueba('Costa', [{ nombre: 'El Cholo', restriccion: 2 }], { departamento })];
    const p = pagina(t, responderLista(lista), null, `2026-12-08T${antes}-03:00`);
    p.iniciar();
    await procesar();
    p.obtener(radioPesca('ahora')).click();
    assert.equal(p.obtener('#results-count').textContent, '1 pesqueros');
    assert.equal(p.obtener('.disponibilidad-pesca').textContent, `El Cholo · Habilitado hasta las ${inicio}`);
    assert.equal([...p.temporizadores.values()][0].espera, 1);
    p.avanzarA(`2026-12-08T${inicio}:00-03:00`);
    assert.equal(p.obtener('#results-count').textContent, '0 pesqueros');
    assert.equal(p.nombres('#results-container').length, 0);
    assert.match(p.obtener('#estado-datos').textContent, /No encontramos pesqueros con esos filtros/);
    p.avanzarA(`2026-12-08T${fin}:00-03:00`);
    assert.equal(p.obtener('#results-count').textContent, '1 pesqueros');
    assert.equal(p.obtener('.disponibilidad-pesca').textContent,
      `El Cholo · Habilitado hasta mañana a las ${inicio}`);
    assert.equal(p.obtener('#estado-datos').hidden, true);
  });
}

test('puntos mixtos: sólo cuenta habilitados, comparte mensajes de ficha y normaliza nombres sin interpretar HTML', async t => {
  const lista = [
    pesqueroPrueba('Mixto', [
      { nombre: 'El Cholo', restriccion: 2 },
      { nombre: '<Libre & costa>', restriccion: 1 },
      { nombre: 'Prohibido', restriccion: 3 },
      { nombre: 'Pendiente' }
    ]),
    pesqueroPrueba('Sin nombre', [{ restriccion: 3 }, { nombre: '   ', restriccion: 1 }]),
    pesqueroPrueba('Sin habilitados', [{ restriccion: 2 }, { restriccion: 3 }, {}]),
    pesqueroPrueba('Sin ubicaciones', undefined),
    pesqueroPrueba('Calendario pendiente', [{ restriccion: 2 }], { departamento: 'Sin calendario' })
  ];
  const p = pagina(t, responderLista(lista));
  p.iniciar();
  await procesar();
  p.obtener(radioPesca('ahora')).click();
  assert.equal(p.obtener('#results-count').textContent, '2 pesqueros');
  assert.deepEqual(p.nombres('#results-container'), ['Mixto', 'Sin nombre']);
  assert.deepEqual([...p.document.querySelectorAll('.disponibilidad-pesca')].map(n => n.textContent), [
    '<Libre & costa> · Habilitado todo el día', 'Punto 2 · Habilitado todo el día'
  ]);
  assert.equal(p.obtener('.disponibilidad-pesca').children.length, 0);
  p.avanzarA('2026-12-08T19:30:00-03:00');
  assert.equal(p.obtener('#results-count').textContent, '3 pesqueros');
  assert.equal(p.obtener('.disponibilidad-pesca').textContent, '2 puntos habilitados ahora');
  assert.equal(p.obtener('#results-container').lastElementChild.querySelector('.disponibilidad-pesca').textContent,
    'Punto 1 · Habilitado hasta mañana a las 10:30');
  p.obtener('#btn-limpiar').click();
  assert.equal(p.obtener('#results-count').textContent, '5 pesqueros');
  assert.equal(p.document.querySelectorAll('.disponibilidad-pesca').length, 0);
  assert.equal(p.temporizadores.size, 0);
});

test('fuera de temporada incluye restricciones 2 todo el día; con temporada vencida sólo incluye las 1', async t => {
  const lista = [
    pesqueroPrueba('Estacional', [{ nombre: 'Playa', restriccion: 2 }]),
    pesqueroPrueba('Libre', [{ restriccion: 1 }]),
    pesqueroPrueba('Prohibido', [{ restriccion: 3 }]),
    pesqueroPrueba('Sin verificar', [{}])
  ];
  const p = pagina(t, responderLista(lista), null, '2027-06-15T12:00:00-03:00');
  p.iniciar();
  await procesar();
  p.obtener(radioPesca('ahora')).click();
  assert.deepEqual(p.nombres('#results-container'), ['Estacional', 'Libre']);
  assert.equal(p.obtener('.disponibilidad-pesca').textContent, 'Playa · Habilitado todo el día');
  p.avanzarA('2028-01-15T12:00:00-03:00');
  assert.deepEqual(p.nombres('#results-container'), ['Libre']);
  assert.equal(p.obtener('#results-count').textContent, '1 pesqueros');
});

test('ahora se combina con búsqueda por punto y todos los selects; limpiar conserva la búsqueda actual', async t => {
  const lista = [
    pesqueroPrueba('Objetivo', [{ nombre: 'Playa buscada', restriccion: 2 }, { restriccion: 1 }]),
    pesqueroPrueba('Otro', [{ restriccion: 1 }], {
      departamento: 'Montevideo', ambiente: 'Escollera', especies: [], profundidad: 1, enganche: 5
    })
  ];
  const p = pagina(t, responderLista(lista));
  p.iniciar();
  await procesar();
  p.obtener(radioPesca('ahora')).click();
  for (const [selector, valor] of [
    ['#filtro-departamento', 'Canelones'], ['#filtro-ambiente', 'Playa'],
    ['#filtro-especie', 'corvina'], ['#filtro-profundidad', '3'], ['#filtro-enganche', '2']
  ]) p.cambiar(selector, valor);
  p.cambiar('#search-input', '  playa buscada  ', 'input');
  assert.deepEqual(p.nombres('#results-container'), ['Objetivo']);
  p.cambiar('#filtro-profundidad', '4');
  assert.equal(p.obtener('#results-count').textContent, '0 pesqueros');
  p.obtener('#btn-limpiar').click();
  assert.equal(p.obtener('#search-input').value, '  playa buscada  ');
  assert.deepEqual(p.nombres('#results-container'), ['Objetivo']);
  assert.equal(p.obtener('#seccion-recomendados').hidden, true);
  assert.equal(p.obtener(radioPesca('todos')).checked, true);
  assert.equal(p.document.querySelectorAll('.disponibilidad-pesca').length, 0);
  p.cambiar('#search-input', '', 'input');
  assert.equal(p.obtener('#results-count').textContent, '2 pesqueros');
  assert.equal(p.obtener('#seccion-recomendados').hidden, false);
});

test('volver a la pestaña, focus y pageshow reevalúan con la hora actual y conservan las tarjetas visibles', async t => {
  const p = pagina(t, responderLista(datosPublicados));
  p.iniciar();
  await procesar();
  p.obtener(radioPesca('ahora')).click();
  p.obtener('#btn-ver-mas').click();
  p.cambiarVisibilidad(false);
  assert.equal(p.temporizadores.size, 0);
  p.fijarFecha('2026-12-08T19:30:00-03:00');
  assert.equal(p.obtener('#results-count').textContent, '22 pesqueros');
  p.cambiarVisibilidad(true);
  assert.equal(p.obtener('#results-count').textContent, '32 pesqueros');
  assert.equal(p.nombres('#results-container').length, 12);
  p.fijarFecha('2026-12-09T10:30:00-03:00');
  p.window.dispatchEvent(new p.window.Event('focus'));
  assert.equal(p.obtener('#results-count').textContent, '22 pesqueros');
  assert.equal(p.nombres('#results-container').length, 12);
  p.window.dispatchEvent(new p.window.Event('pagehide'));
  assert.equal(p.temporizadores.size, 0);
  p.fijarFecha('2026-12-09T19:30:00-03:00');
  p.window.dispatchEvent(new p.window.PageTransitionEvent('pageshow', { persisted: true }));
  assert.equal(p.obtener('#results-count').textContent, '32 pesqueros');
  assert.equal(p.nombres('#results-container').length, 12);
  assert.equal(p.temporizadores.size, 1);
  const entrada = p.window.history.state.pesquerosEntrada;
  const guardado = JSON.parse(p.window.sessionStorage.getItem(`pesquerosuy:listado:pesqueros:${entrada}`));
  assert.equal(guardado.temporada, 'ahora');
  assert.equal(guardado.cantidadVisible, 12);
});

test('restaurar ahora desde ficha evalúa disponibilidad vigente después de generar las opciones', async t => {
  const guardado = { temporada: 'ahora', cantidadVisible: 18, panelAbierto: true,
    filtros: { 'filtro-departamento': 'Canelones' } };
  const p = pagina(t, responderLista(datosPublicados), guardado, '2026-12-08T19:30:00-03:00');
  p.iniciar();
  assert.equal(p.obtener('#seccion-recomendados').hidden, true);
  await procesar();
  const canelones = datosPublicados.filter(p => p.departamento === 'Canelones');
  assert.equal(p.obtener(radioPesca('ahora')).checked, true);
  assert.equal(p.obtener('#filtro-departamento').value, 'Canelones');
  assert.equal(p.obtener('#panel-filtros').hidden, false);
  assert.equal(p.obtener('#results-count').textContent, `${canelones.length} pesqueros`);
  assert.equal(p.nombres('#results-container').length, Math.min(18, canelones.length));
  assert.equal(p.document.querySelectorAll('.disponibilidad-pesca').length, Math.min(18, canelones.length));
  assert.equal(p.temporizadores.size, 1);
});
