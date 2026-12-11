
document.addEventListener("DOMContentLoaded", () => {
    const footerContainer = document.getElementById("footer-container");

    if (!footerContainer) return;

    const anio = new Date().getFullYear();

    const inicio = document.documentElement.hasAttribute("data-fichas-estaticas") ? "/" : "index.html";
    footerContainer.innerHTML = `
        <footer class="site-footer">
            <div class="footer-inner">

                <div class="footer-main">
                    <div class="footer-about">
                        <div class="footer-brand">
                            <svg viewBox="0 0 24 24" fill="none"
                                 stroke="currentColor" stroke-width="2"
                                 stroke-linecap="round" stroke-linejoin="round"
                                 aria-hidden="true">
                                <path d="M2 7c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/>
                                <path d="M2 13c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/>
                                <path d="M2 19c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/>
                            </svg>
                            <h2>PesquerosUY</h2>
                        </div>

                        <p>Información creada por pescadores, para pescadores.</p>
                        <p>Conocé, disfrutá y cuidá nuestras costas.</p>
                        <div class="footer-social" role="group" aria-label="Redes sociales de PesquerosUY">
                            <a class="footer-social-link" href="https://www.facebook.com/Pesqueros.uy"
                               aria-label="PesquerosUY en Facebook">
                                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                    <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047v-2.66c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.971h-1.513c-1.491 0-1.956.931-1.956 1.887v2.263h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z"/>
                                </svg>
                            </a>
                            <a class="footer-social-link" href="https://www.tiktok.com/@pesqueros.uy"
                               aria-label="PesquerosUY en TikTok">
                                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                    <path d="M16.7 0h-4.1v16.4a3 3 0 1 1-2.1-2.9V9.3a7.1 7.1 0 1 0 6.2 7.1V8.1a10 10 0 0 0 5.8 1.9V5.9A5.9 5.9 0 0 1 16.7 0z"/>
                                </svg>
                            </a>
                            <a class="footer-social-link" href="https://www.youtube.com/@PesquerosUy"
                               aria-label="PesquerosUY en YouTube">
                                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                    <path fill-rule="evenodd" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.2 31.2 0 0 0 0 12a31.2 31.2 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.2 31.2 0 0 0 24 12a31.2 31.2 0 0 0-.5-5.8ZM9.6 15.6l6.3-3.6-6.3-3.6v7.2Z"/>
                                </svg>
                            </a>
                        </div>
                    </div>

                    <nav class="footer-nav" aria-label="Navegación del pie de página">
                        <h2>Explorar</h2>
                        <ul>
                            <li><a href="${inicio}">Inicio</a></li>
                            <li><a href="pesqueros.html">Pesqueros</a></li>
                            <li><a href="especies.html">Especies</a></li>
                            <li><a href="tecnicas.html">Técnicas y equipos</a></li>
                            <li><a href="contacto.html">Contacto</a></li>
                        </ul>
                    </nav>
                </div>

                <div class="footer-bottom">
                    <p>© ${anio} PesquerosUY. Todos los derechos reservados.</p>
                    <p>Hecho en Uruguay 🇺🇾</p>
                </div>

            </div>
        </footer>
    `;
});
