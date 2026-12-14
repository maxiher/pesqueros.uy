// El fondo estatico permanece visible hasta que el navegador confirma la reproduccion.
(() => {
  const video = document.querySelector('.hero-video');
  if (!video) return;

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const desktop = window.matchMedia('(min-width: 901px)');
  const source = video.querySelector('source');
  const shouldPlay = () => desktop.matches && !motion.matches;
  const hideVideo = () => video.classList.remove('is-playing');

  video.addEventListener('playing', () => {
    if (shouldPlay() && !video.paused) video.classList.add('is-playing');
    else video.pause();
  });
  video.addEventListener('pause', hideVideo);
  video.addEventListener('error', hideVideo);
  video.querySelector('source')?.addEventListener('error', hideVideo);

  async function updatePlayback() {
    hideVideo();
    if (!shouldPlay()) {
      video.pause();
      if (source.hasAttribute('src')) {
        source.removeAttribute('src');
        video.load();
      }
      return;
    }

    // No hay src en el HTML: en móvil ni el parser ni play() piden el MP4.
    if (!source.hasAttribute('src')) {
      source.src = source.dataset.src;
      video.load();
    }
    video.muted = true;
    try {
      await video.play();
    } catch {
      // Safari puede rechazar play(), por ejemplo en modo de bajo consumo.
      hideVideo();
    }
  }

  motion.addEventListener('change', updatePlayback);
  desktop.addEventListener('change', updatePlayback);
  updatePlayback();
})();

// Selección editorial independiente de las recomendaciones meteorológicas.
(() => {
  const mobile = window.matchMedia('(max-width: 600px)');
  const grid = document.getElementById('pesqueros-destacados');
  const status = document.getElementById('estado-destacados');
  // Solo estas tarjetas usan miniaturas; las portadas de las fichas no cambian.
  const portadasDestacadas = {
    atlantida: 'Fotos/pesqueros/destacados/PiedraLisa',
    'la-paloma': 'Fotos/pesqueros/destacados/laPaloma'
  };
  let started = false;

  async function loadFeatured() {
    if (!mobile.matches || started) return;
    started = true;
    try {
      const pesqueros = await cargarJSON('./data/pesqueros.json');
      const selection = ['atlantida', 'la-paloma'].map(slug =>
        pesqueros.find(pesquero => pesquero.slug === slug));
      if (selection.some(pesquero => !pesquero)) throw new Error('Selección incompleta');

      const cards = selection.map(pesquero => {
        const card = document.createElement('a');
        card.className = 'featured-card';
        card.href = rutaFicha('pesquero', pesquero.slug);
        const image = document.createElement('img');
        image.loading = 'lazy';
        // Dos columnas, 36 px de márgenes, 10 px de gap y 4 px de bordes.
        image.sizes = '(max-width: 600px) calc(50vw - 25px), 0px';
        image.srcset = [192, 384, 576, 864]
          .map(ancho => `${portadasDestacadas[pesquero.slug]}-${ancho}.webp ${ancho}w`)
          .join(', ');
        image.src = pesquero.portada;
        image.alt = '';
        image.width = 400;
        image.height = 200;
        const title = document.createElement('h3');
        title.textContent = pesquero.nombre;
        const department = document.createElement('p');
        department.textContent = pesquero.departamento;
        card.append(image, title, department);
        return card;
      });
      grid.replaceChildren(...cards);
      status.hidden = true;
    } catch {
      status.textContent = 'No pudimos cargar esta selección. Podés ver todos los pesqueros en el listado.';
    } finally {
      grid.setAttribute('aria-busy', 'false');
    }
  }

  mobile.addEventListener('change', loadFeatured);
  loadFeatured();
})();

// TEMPORAL
// Fase lunar aproximada; no determina el instante exacto de cada fase.
function getMoonPhase(date = new Date()) {
  let year = date.getFullYear();
  let month = date.getMonth() + 1;
  const day = date.getDate();

  let c = 0;
  let e = 0;
  let jd = 0;
  let b = 0;

  if (month < 3) {
    year--;
    month += 12;
  }

  month++;

  c = 365.25 * year;
  e = 30.6 * month;
  jd = c + e + day - 694039.09; // referencia lunar
  jd = jd / 29.5305882; // ciclo lunar
  b = jd - Math.floor(jd); // parte fraccional

  let phase = Math.floor(b * 8 + 0.5);
  phase = phase % 8;

  return phase;
}

//Convertir numeros en iconos en Fase Lunar
function getMoonPhaseName(phase) {
  const phases = [
    "🌑 Luna nueva",
    "🌒 Creciente",
    "🌓 Cuarto creciente",
    "🌔 Gibosa creciente",
    "🌕 Luna llena",
    "🌖 Gibosa menguante",
    "🌗 Cuarto menguante",
    "🌘 Menguante"
  ];

  return phases[phase];
}

const faseLunar = document.getElementById("fase-lunar");
const moonIcon = document.getElementById("moon-icon");

const phase = getMoonPhase();
const phaseString = getMoonPhaseName(phase)
const phaseToArray = phaseString.split(" ");

faseLunar.textContent = phaseToArray.slice(1).join(" ");

moonIcon.textContent = `${phaseToArray[0]}`


// Datos de un punto costero representativo por departamento.
async function getWeather(departamento) {
  const zona = Meteorologia.zonas[departamento];
  if (!zona) throw new Error('Zona costera desconocida');
  const data = await Meteorologia.consultar(zona.lat, zona.lng);
  return {
    temp: data.current.temperature_2m,
    wind: data.current.wind_speed_10m,
    windDirection: data.current.wind_direction_10m,
    code: data.current.weather_code,
    isDay: data.current.is_day
  };
}

function getWindDirection(degrees) {
    const directions = [
        "N",
        "NE",
        "E",
        "SE",
        "S",
        "SO",
        "O",
        "NO"
    ];

    const index = Math.round(degrees / 45) % 8;

    return directions[index];
}

function getWeatherCondition(code, isDay) {
  if (code === 0) {
    return {
      icon: isDay === 1 ? "☀️" : isDay === 0 ? "🌙" : "--",
      text: "Despejado"
    };
  }

  if (code === 1 || code === 2) {
    return {
      icon: isDay === 1 ? "🌤️" : "☁️",
      iconSrc: isDay === 0 ? 'Fotos/Clima/icons/cloud-moon.svg' : null,
      text: "Parcialmente nublado"
    };
  }

  if (code === 3) {
    return {
      icon: "☁️",
      text: "Nublado"
    };
  }

  if (code === 45 || code === 48) {
    return {
      icon: "🌫️",
      text: "Niebla"
    };
  }

  if (code >= 51 && code <= 57) {
    return {
      icon: isDay === 0 ? "🌧️" : "🌦️",
      text: "Llovizna"
    };
  }

  if (code >= 61 && code <= 67) {
    return {
      icon: "🌧️",
      text: "Lluvia"
    };
  }

  if (code >= 80 && code <= 82) {
    return {
      icon: isDay === 0 ? "🌧️" : "🌦️",
      text: "Chubascos"
    };
  }

  if ([95, 96, 97, 99].includes(code)) {
    return {
      icon: "⛈️",
      text: "Tormenta"
    };
  }

  return {
    icon: "--",
    text: "Variable"
  };
}

// Un único ambiente para las tres cards; sin datos fiables se conserva el neutro.
function getWeatherAtmosphere(code, isDay) {
  if (isDay !== 0 && isDay !== 1) return 'neutral';
  const momento = isDay === 1 ? 'day' : 'night';
  if (code === 0) return `${momento}-clear`;
  if (code === 1 || code === 2) return `${momento}-partly-cloudy`;
  if ([3, 45, 48, 71, 73, 75, 77, 85, 86].includes(code)) return `${momento}-cloudy`;
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 97, 99].includes(code)) {
    return `${momento}-rainy`;
  }
  return 'neutral';
}

function renderWeather(data) {
  const weatherIcon = document.getElementById("weather-icon");
  const weatherCondition = document.getElementById("weather-condition");
  const temperature = document.getElementById("temperature");

  const windSpeed = document.getElementById("wind-speed");
  const windDirection = document.getElementById("wind-direction");
  const windArrow = document.getElementById("wind-arrow");

  // CLIMA
  const condition = getWeatherCondition(data.code, data.isDay);
  cardsClima.dataset.weather = getWeatherAtmosphere(data.code, data.isDay);

  weatherIcon.replaceChildren();
  if (condition.iconSrc) {
    const icon = document.createElement('img');
    icon.src = condition.iconSrc;
    icon.alt = '';
    icon.setAttribute('aria-hidden', 'true');
    icon.width = 48;
    icon.height = 48;
    weatherIcon.append(icon);
  } else {
    weatherIcon.textContent = condition.icon;
  }
  weatherCondition.textContent = condition.text;
  temperature.textContent = Number.isFinite(data.temp) ? `${Math.round(data.temp)}°C` : 'No disponible';

  // VIENTO
  const direction = getWindDirection(data.windDirection);

  // Open-Meteo indica de dónde viene el viento.
  // La flecha indica hacia dónde sopla.
  const arrowDirection = (data.windDirection + 180) % 360;

  windDirection.textContent = direction;
  windSpeed.textContent = Math.round(data.wind);

  windArrow.style.transform =
    `rotate(${arrowDirection}deg)`;
}

const selectorClima = document.getElementById('zona-clima');
const cardsClima = document.querySelector('.info-grid');

// Ajustar el lienzo compartido solo al cambiar las medidas, nunca por fotograma.
// Los 24 px de margen a cada lado cubren todo el recorrido de la imagen.
function ajustarFondoClima() {
  const grid = cardsClima.getBoundingClientRect();
  cardsClima.style.setProperty('--sky-width', `${grid.width + 48}px`);
  cardsClima.style.setProperty('--sky-height', `${grid.height}px`);
  for (const card of cardsClima.children) {
    const rect = card.getBoundingClientRect();
    card.style.setProperty('--sky-x', `${grid.left - rect.left - 24}px`);
    card.style.setProperty('--sky-y', `${grid.top - rect.top}px`);
  }
}

const observadorFondoClima = new ResizeObserver(ajustarFondoClima);
observadorFondoClima.observe(cardsClima);
for (const card of cardsClima.children) observadorFondoClima.observe(card);
ajustarFondoClima();

const contenidosClima = document.querySelectorAll('.weather-content, .wind-content');
let consultaClima = 0;

async function actualizarZonaClima() {
  const consulta = ++consultaClima;
  cardsClima.dataset.weather = 'neutral';
  const departamento = selectorClima.value;
  const zona = Meteorologia.zonas[departamento];
  document.getElementById('referencia-clima').textContent =
    `Referencia costera: ${zona.nombre}. No representa todo el departamento.`;
  contenidosClima.forEach(contenido => {
    contenido.hidden = true;
    contenido.setAttribute('aria-busy', 'true');
  });
  mostrarEstadoDatos(`Cargando clima y viento de ${departamento}...`, null, null,
    'carga', 'estado-meteorologia');
  try {
    const datos = await getWeather(departamento);
    // Una respuesta anterior nunca debe reemplazar la zona recién elegida.
    if (consulta !== consultaClima) return;
    renderWeather(datos);
    mostrarEstadoDatos('', null, null, 'vacio', 'estado-meteorologia');
    contenidosClima.forEach(contenido => { contenido.hidden = false; });
  } catch {
    if (consulta !== consultaClima) return;
    mostrarEstadoDatos(`No pudimos consultar el clima y el viento de ${departamento}. Intentá nuevamente.`,
      actualizarZonaClima, null, 'error', 'estado-meteorologia');
  } finally {
    if (consulta === consultaClima) {
      contenidosClima.forEach(contenido => contenido.setAttribute('aria-busy', 'false'));
    }
  }
}

selectorClima.addEventListener('change', actualizarZonaClima);
actualizarZonaClima();


// Efecto de desplazamiento del Hero

const hero = document.querySelector(".hero");
const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
);

if (hero && !reduceMotion.matches) {
    let ticking = false;

    function updateHeroScroll() {
        const rect = hero.getBoundingClientRect();

        const progress = Math.min(
            1,
            Math.max(0, -rect.top / rect.height)
        );

        hero.style.setProperty(
            "--hero-video-y",
            `${progress * 25}px`
        );

        hero.style.setProperty(
            "--hero-text-opacity",
            1 - progress
        );

        hero.style.setProperty(
            "--hero-text-y",
            `${progress * 25}px`
        );

        ticking = false;
    }

    window.addEventListener("scroll", () => {
        if (!ticking) {
            requestAnimationFrame(updateHeroScroll);
            ticking = true;
        }
    }, { passive: true });

    updateHeroScroll();
}




// DEPARTAMENTOS

const departamentos =
  [
    {
      nombre: "Montevideo",
      cantidad: 7
    },
    {
      nombre: "Canelones",
      cantidad: 11
    },
    {
      nombre: "Maldonado",
      cantidad: 11
    },
    {
      nombre: "Rocha",
      cantidad: 6
    }
  ];


