document.addEventListener("DOMContentLoaded", () => {
    const inicio = document.documentElement.hasAttribute("data-fichas-estaticas") ? "/" : "index.html";
    const navbarContainer = document.getElementById("navbar-container");

    if (navbarContainer) {
        // El header externo debe ser sticky; su hijo no puede salir de él.
        const navbarShell = navbarContainer.closest('header') || navbarContainer;
        navbarShell.classList.add('navbar-shell');

        navbarContainer.innerHTML = `
            <div class="main-header">
                <div class="logo-container">
                    <a href="${inicio}">
                     <img src="Fotos/General/logoBlanco.webp" class="logo" alt="PesquerosUY — Inicio">
                    </a>
                </div>
                
                <button type="button" class="menu-toggle" aria-label="Abrir menú" aria-expanded="false" aria-controls="navbar-menu">
                    <span class="burger-icon" aria-hidden="true">
                        <span class="bar"></span>
                        <span class="bar"></span>
                        <span class="bar"></span>
                    </span>
                </button>

                <nav id="navbar-menu" class="nav-menu" aria-label="Navegación principal">
                    <ul>
                        <li><a href="pesqueros.html">Pesqueros</a></li>
                        <li><a href="especies.html">Especies</a></li>
                        <li><a href="tecnicas.html">Técnicas y Equipos</a></li>
                        <!-- <li><a href="shop.html">Shop</a></li> --> 
                        <li><a href="contacto.html">Contáctanos</a></li>
                    </ul>
                </nav>
            </div>
        `;

        // Los detalles pertenecen a la misma sección que su listado.
        const currentPage = document.body.dataset.pagina || window.location.pathname.split('/').pop() || 'index.html';
        const sectionPages = {
            'pesqueros.html': 'pesqueros.html',
            'pesquero.html': 'pesqueros.html',
            'especies.html': 'especies.html',
            'especie.html': 'especies.html',
            'tecnicas.html': 'tecnicas.html',
            'tecnica.html': 'tecnicas.html',
            'contacto.html': 'contacto.html'
        };
        const sectionPage = sectionPages[currentPage];
        const currentLink = navbarContainer.querySelector(`.nav-menu a[href="${sectionPage}"]`);
        if (currentLink) {
            currentLink.setAttribute('aria-current', currentPage === sectionPage ? 'page' : 'location');
        }

        // Lógica de apertura/cierre
        const menuToggle = navbarContainer.querySelector('.menu-toggle');
        const navMenu = navbarContainer.querySelector('.nav-menu');
        const mobileMenu = window.matchMedia('(max-width: 900px)');
        const header = navbarContainer.querySelector('.main-header');
        const hero = document.body.classList.contains('home-page')
            ? document.querySelector('.hero')
            : null;
        const heroTitle = hero?.querySelector('h1');
        const heroOverlay = hero?.querySelector('.hero-overlay');
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
        const heroContent = hero ? [...hero.querySelectorAll('.hero-overlay, .hero-explore')]
            .map(node => ({ node, wasInert: node.hasAttribute('inert') })) : [];
        let scrollThreshold = 0;
        let titleFadeStart = 0;
        let titleFadeEnd = 0;
        let navbarBottom = 0;

        const syncHeroMenu = () => {
            const overHero = Boolean(hero && mobileMenu.matches &&
                menuToggle.getAttribute('aria-expanded') === 'true' &&
                !header.classList.contains('nav-scrolled'));
            header.classList.toggle('home-menu-on-hero', overHero);
            hero?.classList.toggle('hero-menu-open', overHero);
            heroContent.forEach(({ node, wasInert }) => {
                node.toggleAttribute('inert', overHero || wasInert);
            });
            if (overHero) {
                header.style.setProperty('--hero-menu-height', `${Math.max(0, scrollThreshold - window.scrollY)}px`);
            } else {
                header.style.removeProperty('--hero-menu-height');
            }
        };

        const setMenuOpen = (open) => {
            menuToggle.classList.toggle('active', open);
            navMenu.classList.toggle('active', open);
            menuToggle.setAttribute('aria-expanded', String(open));
            menuToggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
            syncHeroMenu();
        };

        menuToggle.addEventListener('click', () => {
            setMenuOpen(menuToggle.getAttribute('aria-expanded') !== 'true');
        });

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && menuToggle.classList.contains('active')) {
                setMenuOpen(false);
                menuToggle.focus();
            }
        });

        mobileMenu.addEventListener('change', () => setMenuOpen(false));
        navMenu.addEventListener('click', event => {
            if (event.target.closest('a')) setMenuOpen(false);
        });

        if (!hero) {
            header.classList.add('nav-scrolled');
            return;
        }

        let framePending = false;
        let scrolled;

        const updateScrollState = () => {
            // El borde visual incluye el parallax de escritorio, sin mover el contenido.
            const contentClipTop = heroOverlay
                ? navbarBottom - heroOverlay.getBoundingClientRect().top
                : 0;
            const nextScrolled = window.scrollY >= scrollThreshold;
            if (nextScrolled !== scrolled) {
                header.classList.toggle('nav-scrolled', nextScrolled);
                scrolled = nextScrolled;
            }
            if (heroTitle) {
                // Sin transición temporal: la opacidad sigue al scroll en ambos sentidos.
                const opacity = reducedMotion.matches
                    ? Number(window.scrollY < titleFadeEnd)
                    : Math.max(0, Math.min(1, (titleFadeEnd - window.scrollY) /
                        Math.max(1, titleFadeEnd - titleFadeStart)));
                hero.style.setProperty('--hero-title-opacity', String(opacity));
            }
            if (heroOverlay) {
                heroOverlay.style.setProperty('--hero-content-clip-top', `${contentClipTop}px`);
            }
            syncHeroMenu();
        };

        const measureThreshold = () => {
            const navbarRect = header.getBoundingClientRect();
            const navbarHeight = navbarRect.height;
            navbarBottom = navbarRect.bottom;
            scrollThreshold = hero.getBoundingClientRect().bottom + window.scrollY
                - navbarHeight;
            if (heroTitle) {
                // La posición de layout excluye el parallax de escritorio, que solo
                // desplaza el título hacia abajo: así desaparece antes de la navbar.
                let titleTop = 0;
                for (let node = heroTitle; node; node = node.offsetParent) {
                    titleTop += node.offsetTop;
                }
                const fadeDistance = Math.min(navbarHeight, heroTitle.getBoundingClientRect().height);
                titleFadeEnd = titleTop - navbarHeight * 1.1;
                titleFadeStart = Math.max(0, titleFadeEnd - fadeDistance);
            }
            updateScrollState();
        };

        const heroCta = hero.querySelector('.hero-cta');
        heroCta?.addEventListener('focus', () => {
            // El foco del puntero no debe mover el enlace durante un clic o toque.
            if (!heroCta.matches(':focus-visible')) return;
            const style = window.getComputedStyle(heroCta);
            const focusOutset = Math.max(0, (parseFloat(style.outlineWidth) || 0) +
                (parseFloat(style.outlineOffset) || 0));
            const hiddenTop = navbarBottom + focusOutset - heroCta.getBoundingClientRect().top;
            if (hiddenTop <= 0) return;
            // Revelar el foco de inmediato, también con movimiento reducido.
            window.scrollBy({ top: -Math.ceil(hiddenTop), behavior: 'instant' });
            updateScrollState();
        });

        // Se reutiliza la medición de la navbar dentro del mismo frame de scroll.
        window.addEventListener('scroll', () => {
            if (framePending) return;
            framePending = true;
            window.requestAnimationFrame(() => {
                framePending = false;
                updateScrollState();
            });
        }, { passive: true });

        window.addEventListener('resize', measureThreshold);
        window.addEventListener('load', measureThreshold, { once: true });
        window.addEventListener('pageshow', measureThreshold);
        reducedMotion.addEventListener('change', measureThreshold);

        const resizeObserver = new ResizeObserver(measureThreshold);
        resizeObserver.observe(hero);
        resizeObserver.observe(header);
        if (heroTitle) resizeObserver.observe(heroTitle);
        measureThreshold();
    }
});
