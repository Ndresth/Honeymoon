/* =========================================================
   Honeymoon · Efectos de la página
   1. Antojos en 3D: carga la escena (escena-3d.js, Three.js) cuando la sección se acerca.
      Si config.js trae una escena de Spline (HM_CONFIG.spline.escena), muestra esa.
   2. Animaciones con GSAP 3 (assets/vendor/gsap: gsap, ScrollTrigger y SplitText):
      - Entrada del inicio: el título aparece palabra por palabra.
      - Títulos de sección que se revelan letra por letra al bajar.
      - Tarjetas, pasos y bloques que entran al hacer scroll.
      - Cinta de productos que acelera y cambia de sentido con el scroll.
      - Tarjetas del menú con inclinación 3D y brillo bajo el mouse.
      - Botones magnéticos y rastro de fotos de productos detrás del mouse en el inicio.
      - Barra de progreso de lectura arriba.
   Con "reducir movimiento" (accesibilidad) o en modo "Muy pronto" no se anima nada.
   Si GSAP no carga, la página se ve igual que siempre (sin animaciones).
   ========================================================= */
(function () {
  "use strict";

  const html = document.documentElement;
  const pronto = html.classList.contains("hm-modo-pronto");
  const reducido = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mouse = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));

  /* ================= 1. Antojos en 3D ================= */
  const escenario = $("#escena3d");
  if (escenario && !pronto) {
    // Botones de la sección: solo los productos que siguen en el menú
    const ids = new Set((window.HM_MENU || []).map((p) => p.id));
    $$(".hm-3d-chips [data-open]").forEach((b) => {
      if (!ids.has(b.dataset.open)) { b.closest("li").remove(); return; }
      const saltar = () => escenario.dispatchEvent(new CustomEvent("hm3d:saltar", { detail: b.dataset.open }));
      b.addEventListener("pointerenter", saltar);
      b.addEventListener("focus", saltar);
    });

    const sinTresD = (msg) => {
      escenario.classList.add("is-sin-3d");
      const p = $(".hm-3d-poster p", escenario);
      if (p) p.textContent = msg;
    };
    const cargarThree = () => import(new URL("assets/js/escena-3d.js", document.baseURI).href)
      .then((m) => {
        if (!m.soporta()) { sinTresD("Tu navegador no puede mostrar 3D, pero el menú sí 😉"); return; }
        escenario.hm3d = m.montar(escenario);
      })
      .catch(() => sinTresD("No pudimos cargar la escena 3D."));

    // Escena hecha en Spline (spline.design): se usa el visor oficial
    const cargarSpline = (url, visor) => new Promise((ok, mal) => {
      const s = document.createElement("script");
      s.type = "module";
      s.src = visor;
      s.onload = ok;
      s.onerror = mal;
      document.head.appendChild(s);
      setTimeout(mal, 10000);
    }).then(() => customElements.whenDefined("spline-viewer")).then(() => {
      const v = document.createElement("spline-viewer");
      v.className = "hm-3d-spline";
      v.setAttribute("url", url);
      v.setAttribute("loading-anim-type", "spinner-small-dark");
      escenario.prepend(v);
      escenario.classList.add("is-listo", "is-spline");
    });

    const cargar = () => {
      const sp = (window.HM_CONFIG && window.HM_CONFIG.spline) || {};
      if (sp.escena && sp.visor) cargarSpline(sp.escena, sp.visor).catch(cargarThree);
      else cargarThree();
    };
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((es) => {
        if (es.some((e) => e.isIntersecting)) { io.disconnect(); cargar(); }
      }, { rootMargin: "600px 0px" });
      io.observe(escenario);
    } else {
      cargar();
    }
  }

  /* ================= 2. Animaciones (GSAP) ================= */
  const listo = () => html.classList.remove("hm-fx-espera");
  if (pronto || reducido || !window.gsap || !window.ScrollTrigger || !window.SplitText) { listo(); return; }

  gsap.registerPlugin(ScrollTrigger, SplitText);
  html.classList.add("hm-fx");
  if (mouse) html.classList.add("hm-fx-mouse");

  // ¿Está más abajo de la pantalla? Solo eso se esconde para revelarlo al bajar;
  // lo que ya se ve (o quedó arriba al recargar) nunca se queda oculto.
  const abajo = (el) => el.getBoundingClientRect().top > innerHeight * .92;

  // Revela elementos en tandas cuando entran a la pantalla
  function revelar(elems, desde, opciones = {}) {
    const lista = elems.filter(abajo);
    if (!lista.length) return;
    gsap.set(lista, { autoAlpha: 0, ...desde });
    ScrollTrigger.batch(lista, {
      start: opciones.start || "top 90%",
      end: "max",
      once: true,
      onEnter: (tanda) => gsap.to(tanda, {
        autoAlpha: 1, x: 0, y: 0, rotate: 0, rotationX: 0, scale: 1,
        duration: opciones.duracion || .8, ease: opciones.ease || "power3.out",
        stagger: opciones.stagger ?? .12, overwrite: true, clearProps: "transform,opacity,visibility"
      })
    });
  }

  /* ---------- Entrada del inicio ---------- */
  const hero = $(".hm-hero");
  if (hero) {
    const h1 = $("h1", hero);
    listo(); // primero se quita el "esperando" para que GSAP lea los valores finales reales
    const partido = SplitText.create(h1, { type: "words", wordsClass: "hm-palabra" });
    const tl = gsap.timeline({
      defaults: { ease: "power3.out" },
      onComplete: () => { partido.revert(); gsap.set(h1, { clearProps: "all" }); }
    });
    tl.from(".hm-hero-art", { scale: .9, rotate: -5, duration: 1.1, ease: "elastic.out(1, .5)" }, 0) // ya visible: solo rebota
      .from(".hm-hero .hm-sticker", { scale: 0, autoAlpha: 0, duration: .6, stagger: .15, ease: "back.out(2.4)" }, .35)
      .from(".hm-hero .hm-eyebrow", { y: -16, autoAlpha: 0, duration: .5 }, .05)
      .from(partido.words, { yPercent: 70, rotate: 7, autoAlpha: 0, duration: .7, stagger: .055, ease: "back.out(1.7)", transformOrigin: "0% 100%" }, .15)
      .from(".hm-hero .lead", { y: 18, autoAlpha: 0, duration: .55 }, .5)
      .from(".hm-hero .btn-hm", { y: 18, scale: .9, autoAlpha: 0, duration: .55, stagger: .08, ease: "back.out(2)" }, .62)
      .from(".hm-hero .hm-perks li", { x: -14, autoAlpha: 0, duration: .45, stagger: .07 }, .75);

    // Al bajar, el logo se queda un poco atrás (parallax)
    gsap.to(".hm-hero-art", {
      yPercent: 16, ease: "none",
      scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: true }
    });

    // Rastro de fotos de productos detrás del mouse (solo computador)
    if (mouse) rastro(hero);
  } else {
    listo();
  }

  function rastro(zona) {
    const fotos = ["fresas-12onz", "mini-donas", "cookie-new-york", "pave-oreo", "galletas-mini", "pave-milo", "cookie-new-york-relleno", "fresas-9onz", "mini-donas-x4", "pave-klim"];
    const capa = document.createElement("div");
    capa.className = "hm-rastro";
    capa.setAttribute("aria-hidden", "true");
    zona.prepend(capa);
    // Zona del logo (con sus stickers): ahí no salen fotos, ni una foto que nazca afuera alcanza a tocarlo
    const arte = $(".hm-hero-art", zona), logo = arte && $(".hm-logo-big", arte);
    const MX = 90, MY = 100; // media foto ya girada (132×165 px con ±14°)
    function cercaDelLogo(cx, cy) {
      if (!arte) return false;
      const a = arte.getBoundingClientRect(), l = logo ? logo.getBoundingClientRect() : a;
      return cx > Math.min(a.left, l.left) - MX && cx < Math.max(a.right, l.right) + MX &&
        cy > Math.min(a.top, l.top) - MY && cy < Math.max(a.bottom, l.bottom) + MY;
    }
    let imgs = null, i = 0, z = 1, ultimo = null;
    zona.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" || innerWidth < 992) return;
      if (cercaDelLogo(e.clientX, e.clientY)) { ultimo = null; return; }
      if (!imgs) { // las fotos se piden la primera vez que el mouse pasa por aquí
        imgs = fotos.map((n) => {
          const img = new Image();
          img.src = `assets/img/rastro/${n}.webp`;
          img.alt = "";
          img.decoding = "async";
          capa.appendChild(img);
          return img;
        });
      }
      const r = zona.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (ultimo && Math.hypot(x - ultimo.x, y - ultimo.y) < 115) return;
      ultimo = { x, y };
      const img = imgs[i++ % imgs.length];
      if (!img.complete) return;
      gsap.killTweensOf(img);
      gsap.set(img, { x, y, xPercent: -50, yPercent: -50, zIndex: z++, rotate: gsap.utils.random(-14, 14), scale: .35, autoAlpha: 1 });
      gsap.timeline()
        .to(img, { scale: 1, duration: .45, ease: "back.out(2.2)" })
        .to(img, { scale: .2, autoAlpha: 0, y: "+=50", rotate: "+=12", duration: .55, ease: "power2.in" }, .6);
    });
  }

  /* ---------- Títulos de sección: letra por letra ---------- */
  $$(".hm-section").forEach((sec) => {
    const kicker = $(".hm-kicker", sec), titulo = $(".hm-section-title", sec), sub = $(".hm-section-sub", sec);
    if (!titulo || !abajo(titulo)) return;
    const partido = SplitText.create(titulo, { type: "words,chars", charsClass: "hm-letra", mask: "words" });
    const tl = gsap.timeline({
      paused: true,
      onComplete: () => partido.revert()
    });
    if (kicker) tl.from(kicker, { scale: .5, rotate: -8, autoAlpha: 0, duration: .5, ease: "back.out(2.5)" }, 0);
    tl.from(partido.chars, { yPercent: 115, duration: .6, stagger: .022, ease: "power4.out" }, .1);
    if (sub) tl.from(sub, { y: 16, autoAlpha: 0, duration: .5 }, .35);
    ScrollTrigger.create({ trigger: titulo, start: "top 88%", end: "max", once: true, onEnter: () => tl.play() });
  });

  /* ---------- Bloques que entran al bajar ---------- */
  revelar($$("#productos > *"), { y: 70, rotate: 2.5 }, { stagger: .1 });
  revelar($$(".hm-juego-promo"), { y: 40, scale: .96 });
  revelar($$(".hm-step"), { y: 50, rotationX: 25, transformPerspective: 800 }, { stagger: .15 });
  revelar($$(".hm-info-card"), { y: 50 }, { stagger: .12 });
  revelar($$(".hm-follow, .hm-3d-chips li"), { y: 24 }, { stagger: .06 });
  revelar($$(".hm-3d-stage"), { y: 60, scale: .94 }, { duracion: 1, ease: "power4.out" });

  // Número de cada paso con rebote cuando aparece
  $$(".hm-step-num").filter(abajo).forEach((n) => {
    gsap.from(n, { scale: 0, rotate: -90, duration: .8, ease: "elastic.out(1, .5)", delay: .2, scrollTrigger: { trigger: n, start: "top 90%", end: "max", once: true } });
  });

  /* ---------- Cinta que acelera con el scroll ---------- */
  const cinta = $(".hm-ribbon-track");
  if (cinta) {
    html.classList.add("hm-fx-cinta"); // apaga la animación CSS: la mueve GSAP
    const vuelta = gsap.to(cinta, { xPercent: -50, ease: "none", duration: 28, repeat: -1 });
    vuelta.totalTime(vuelta.duration() * 200); // margen para poder ir hacia atrás
    let sentido = 1, empuje = 0, velocidad = 1;
    ScrollTrigger.create({
      start: 0, end: "max",
      onUpdate: (st) => { sentido = st.direction; empuje = Math.min(5, Math.abs(st.getVelocity()) / 450); }
    });
    gsap.ticker.add(() => {
      velocidad += (sentido * (1 + empuje) - velocidad) * .08;
      empuje *= .92;
      vuelta.timeScale(velocidad);
    });
  }

  /* ---------- Barra de progreso arriba ---------- */
  const barra = document.createElement("div");
  barra.className = "hm-progreso";
  barra.setAttribute("aria-hidden", "true");
  document.body.appendChild(barra);
  gsap.fromTo(barra, { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: .3 } });

  /* ---------- Solo con mouse: inclinación 3D y botones magnéticos ---------- */
  if (!mouse) return;

  // Tarjetas del menú: se inclinan hacia el mouse con un brillo que lo sigue
  html.classList.add("hm-fx-tilt");
  const tilts = new WeakMap();
  const tiltDe = (card) => {
    if (!tilts.has(card)) {
      gsap.set(card, { transformPerspective: 900 });
      tilts.set(card, {
        rx: gsap.quickTo(card, "rotationX", { duration: .5, ease: "power3.out" }),
        ry: gsap.quickTo(card, "rotationY", { duration: .5, ease: "power3.out" })
      });
    }
    return tilts.get(card);
  };
  const productos = $("#productos");
  if (productos) {
    productos.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const card = e.target.closest(".hm-card:not(.is-disabled)");
      if (!card) return;
      const r = card.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      const t = tiltDe(card);
      t.rx((.5 - py) * 9);
      t.ry((px - .5) * 11);
      card.style.setProperty("--brillo-x", `${(px * 100).toFixed(1)}%`);
      card.style.setProperty("--brillo-y", `${(py * 100).toFixed(1)}%`);
    });
    productos.addEventListener("pointerover", (e) => {
      const card = e.target.closest(".hm-card:not(.is-disabled)");
      if (card && !card.contains(e.relatedTarget)) gsap.to(card, { y: -6, "--brillo": 1, duration: .35, ease: "power3.out" });
    });
    productos.addEventListener("pointerout", (e) => {
      const card = e.target.closest(".hm-card:not(.is-disabled)");
      if (!card || card.contains(e.relatedTarget)) return;
      const t = tiltDe(card);
      t.rx(0); t.ry(0);
      gsap.to(card, { y: 0, "--brillo": 0, duration: .6, ease: "elastic.out(1, .5)" });
    });
  }

  // Botones magnéticos: se van un poquito hacia el mouse
  $$(".hm-hero .btn-hm, .hm-fab-wa, .hm-juego-promo .btn-hm").forEach((b) => {
    b.classList.add("hm-iman");
    const fuerza = b.classList.contains("hm-fab-wa") ? .4 : .3;
    b.addEventListener("pointermove", (e) => {
      const r = b.getBoundingClientRect();
      gsap.to(b, {
        "--iman-x": `${((e.clientX - r.left - r.width / 2) * fuerza).toFixed(1)}px`,
        "--iman-y": `${((e.clientY - r.top - r.height / 2) * fuerza).toFixed(1)}px`,
        duration: .4, ease: "power3.out"
      });
    });
    b.addEventListener("pointerleave", () => gsap.to(b, { "--iman-x": "0px", "--iman-y": "0px", duration: .8, ease: "elastic.out(1, .4)" }));
  });
})();
