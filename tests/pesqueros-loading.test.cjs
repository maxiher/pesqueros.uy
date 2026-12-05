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

function pagina(t, fetch = responderJSON) {
  const dom = new JSDOM(leer('pesqueros.html'), {
    url: 'https://pesqueros.test/pesqueros.html',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  t.after(() => dom.window.close());
  const { window } = dom;
  const { document } = window;
  const estilo = document.createElement('style');
  estilo.textContent = leer('css/pesqueros.css');
  document.head.append(estilo);
  window.performance.getEntriesByType = () => [];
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
    temporizadores.set(++idTemporizador, { callback, espera });
    return idTemporizador;
  };
  window.clearTimeout = id => temporizadores.delete(id);
  const guardia = [...document.scripts].find(script => script.textContent.includes('window.esperaScriptsPesqueros'));
  vm.runInContext(guardia.textContent, dom.getInternalVMContext());
  const obtener = selector => document.querySelector(selector);
  const nombres = selector => [...document.querySelectorAll(`${selector} h3`)].map(nodo => nodo.textContent);
  const cambiar = (selector, valor, evento = 'change') => {
    obtener(selector).value = valor;
    obtener(selector).dispatchEvent(new window.Event(evento, { bubbles: true }));
  };
  const iniciar = () => {
    for (const archivo of ['datos', 'navegacion', 'temporadas', 'pesqueros']) {
      vm.runInContext(leer(`js/${archivo}.js`), dom.getInternalVMContext(), { filename: `${archivo}.js` });
    }
  };
  return { window, document, obtener, nombres, cambiar, iniciar, consultas, temporizadores, errores };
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

test('la espera meteorológica permite paginar, buscar y filtrar; aplica los filtros antes del límite de tres', async t => {
  const p = pagina(t);
  p.iniciar();
  await procesar();
  const titulo = p.obtener('#seccion-recomendados h2');
  p.obtener('#btn-ver-mas').click();
  assert.equal(p.nombres('#results-container').length, 8);
  p.cambiar('#search-input', 'Rambla', 'input');
  assert.equal(p.nombres('#results-container').length, 5);
  p.obtener('#btn-filtro').click();
  assert.equal(p.obtener('#panel-filtros').hidden, false);
  p.cambiar('#filtro-departamento', 'Canelones');
  assert.deepEqual(p.nombres('#results-container'), ['Rambla C', 'Rambla D', 'Rambla E', 'Rambla F']);
  assert.equal(p.obtener('#results-count').textContent, '4 pesqueros');
  assert.equal(p.obtener('#recomendados-carga').hidden, false);
  assert.equal(p.obtener('.recomendados-nota').hidden, true);
  const nodosListado = [...p.obtener('#results-container').children];
  p.consultas[0].resolver(pesqueros);
  await procesar();
  assert.deepEqual(p.nombres('#recomendados-container'), ['Rambla C', 'Rambla D', 'Rambla E']);
  assert.deepEqual([...p.obtener('#results-container').children], nodosListado);
  assert.equal(p.obtener('#seccion-recomendados h2'), titulo);
  assert.equal(p.obtener('#recomendados-carga').hidden, true);
  assert.equal(p.obtener('.recomendados-nota').hidden, false);
  p.cambiar('#search-input', 'sin coincidencias', 'input');
  assert.equal(p.obtener('#seccion-recomendados').hidden, true);
  p.cambiar('#search-input', '', 'input');
  assert.equal(p.obtener('#seccion-recomendados').hidden, false);
  assert.deepEqual(p.nombres('#recomendados-container'), ['Rambla C', 'Rambla D', 'Rambla E']);
});

test('sin recomendaciones oculta la sección y retira el indicador', async t => {
  const p = pagina(t);
  p.iniciar();
  await procesar();
  p.cambiar('#search-input', 'sin coincidencias', 'input');
  assert.equal(p.obtener('#seccion-recomendados').hidden, false);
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
  assert.equal(p.obtener('#recomendados-aviso').hidden, false);
  p.document.dispatchEvent(new p.window.Event('visibilitychange'));
  assert.equal(p.obtener('#recomendados-aviso').hidden, true);
  assert.equal(p.obtener('#recomendados-carga').hidden, false);
  p.consultas[1].resolver(pesqueros);
  await procesar();
  assert.equal(p.obtener('#seccion-recomendados h2'), titulo);
  assert.equal(p.obtener('#recomendados-aviso').hidden, true);
  assert.deepEqual(p.nombres('#recomendados-container'), ['Rambla B', 'Rambla C', 'Rambla D']);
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
