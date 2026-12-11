/* =========================================================
   Honeymoon · Lógica de menú, carrito y pedido por WhatsApp
   ========================================================= */
(function () {
  "use strict";

  const CFG = window.HM_CONFIG;
  const MENU = window.HM_MENU;
  const GRUPOS_ADICIONES = window.HM_ADICIONES;
  const ADICIONES = Object.values(GRUPOS_ADICIONES).flatMap((g) => g.items);
  const NUMERO_PRUEBA = "573000000000";
  const TEL = String(CFG.whatsapp).replace(/\D/g, ""); // tolera "+57 300 ..." en config.js
  const MAX_CANTIDAD = 20;
  const preciosConfirmados = CFG.preciosConfirmados !== false;

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  const money = (n) => "$" + Math.round(n).toLocaleString("es-CO");
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const getProducto = (id) => MENU.find((p) => p.id === id);
  const getAdicion = (id) => ADICIONES.find((a) => a.id === id);
  const grupoDe = (p) => (p && p.adiciones && GRUPOS_ADICIONES[p.adiciones]) || null;

  /* Toppings con cantidad: el carrito guarda un id por porción (["f-oreo", "f-oreo"]) */
  const contar = (ids) => ids.reduce((c, id) => ((c[id] = (c[id] || 0) + 1), c), {});
  const expandir = (grupo, c) => (grupo ? grupo.items.flatMap((a) => Array(c[a.id] || 0).fill(a.id)) : []);
  const maxDe = (a) => a.max || 1;
  // Porciones de los demás toppings (los independientes, como la cobertura, no cuentan)
  const sumaOtros = (c, id) => Object.entries(c).reduce((s, [k, v]) => s + (k === id || (getAdicion(k) || {}).independiente ? 0 : v), 0);
  // Toppings cuyo límite está activo (ej. 2 de Oreo: nada más)
  const limitesActivos = (grupo, c) => grupo.items.filter((a) => a.limite && (c[a.id] || 0) >= a.limite.desde);
  const limiteRoto = (grupo, c) => limitesActivos(grupo, c).find((a) => sumaOtros(c, a.id) > a.limite.otros);
  const toppingsMas = (n) => (n === 1 ? "1 topping más" : `${n} toppings más`);
  // Por qué no se puede sumar otra porción de un topping ("" si sí se puede)
  function bloqueoTopping(grupo, c, id) {
    const a = grupo.items.find((x) => x.id === id);
    const n = c[id] || 0;
    if (n >= maxDe(a)) return `Máximo ${maxDe(a)} de ${a.nombre}.`;
    const nuevo = { ...c, [id]: n + 1 };
    const roto = limiteRoto(grupo, nuevo);
    if (!roto) return "";
    const otros = roto.limite.otros;
    if (roto.id === id) {
      return otros === 0
        ? `Para pedir ${n + 1} de ${a.nombre}, quita los demás toppings.`
        : `Para pedir ${n + 1} de ${a.nombre}, deja máximo ${toppingsMas(otros)}.`;
    }
    return otros === 0
      ? `Con ${c[roto.id]} de ${roto.nombre} no se pueden agregar otros toppings.`
      : `Con ${c[roto.id]} de ${roto.nombre} solo se puede agregar ${toppingsMas(otros)}.`;
  }
  // Aviso fijo mientras un límite esté activo
  function avisoLimite(grupo, c) {
    const a = limitesActivos(grupo, c)[0];
    if (!a) return "";
    // Los independientes (la cobertura) sí se pueden agregar: se aclara
    const libres = grupo.items.filter((x) => x.independiente && !c[x.id]).map((x) => x.nombre.toLowerCase());
    const extra = libres.length ? ` (la ${listaY(libres)} sí se puede)` : "";
    return a.limite.otros === 0
      ? `Con ${c[a.id]} de ${a.nombre}, ese topping va solo${extra}.`
      : `Con ${c[a.id]} de ${a.nombre} puedes agregar solo ${toppingsMas(a.limite.otros)}${extra}.`;
  }
  // Ajusta un pedido guardado a los límites actuales
  function sanearToppings(grupo, c) {
    const r = {};
    grupo.items.forEach((a) => {
      const n = Math.min(c[a.id] || 0, maxDe(a));
      if (n > 0) r[a.id] = n;
    });
    // Si un límite no se cumple, ese topping baja a una porción menos de donde empieza el límite
    for (let i = 0; i < grupo.items.length; i++) {
      const roto = limiteRoto(grupo, r);
      if (!roto) break;
      r[roto.id] = roto.limite.desde - 1;
      if (!r[roto.id]) delete r[roto.id];
    }
    return r;
  }
  // "Chocoramo, Oreo x2"
  function nombresToppings(p, ids) {
    const grupo = grupoDe(p);
    if (!grupo) return [];
    const c = contar(ids);
    return grupo.items.filter((a) => c[a.id]).map((a) => (c[a.id] > 1 ? `${a.nombre} x${c[a.id]}` : a.nombre));
  }
  // Nombre completo para carrito y WhatsApp (por defecto, el mismo de la tarjeta)
  const nombreLargo = (p) => p.nombreCompleto || p.nombre;
  const waUrl = (texto) => `https://wa.me/${TEL}?text=${encodeURIComponent(texto)}`;
  const suave = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

  const store = {
    // Devuelve el valor guardado solo si es del mismo tipo que el valor por defecto
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return fallback;
        const v = JSON.parse(raw);
        const mismoTipo = v !== null && typeof v === typeof fallback && Array.isArray(v) === Array.isArray(fallback);
        return mismoTipo ? v : fallback;
      } catch (e) {
        return fallback;
      }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* almacenamiento no disponible */ }
    }
  };

  // Opción elegida de un producto con "eleccion" (ej. el topping del paveé); la primera por defecto
  const getOpcion = (p, id) => (p.eleccion ? p.eleccion.opciones.find((o) => o.id === id) || p.eleccion.opciones[0] : null);
  // ¿Se elige la opción en ese tamaño? (eleccion.soloTamanos, ej. el relleno de Berry Love solo en 10 cm)
  const aplicaEleccion = (p, tamano) => !!p.eleccion && (!p.eleccion.soloTamanos || p.eleccion.soloTamanos.includes(tamano));
  const opcionDe = (p, it) => (aplicaEleccion(p, it.tamano) ? getOpcion(p, it.opcion) : null);
  const ilustracionDe = (p, opcion) => {
    const o = getOpcion(p, opcion);
    return (o && o.ilustracion) || p.ilustracion || {};
  };
  // Lo que se ve de un producto: la foto del tamaño elegido (si tiene), la del producto
  // o, sin foto, el dibujo (el de la opción elegida, si la hay)
  // `fotos`: la principal y las de su `galeria` (en el detalle se pasa de una a otra).
  // La tarjeta (sin opción elegida) muestra la foto del producto si la tiene.
  function imagenDe(p, opcion, tamano) {
    const conFotos = (src, nota) => ({ imagen: src.imagen, nota, pos: src.posicion, fotos: [{ imagen: src.imagen, pos: src.posicion }].concat((src.galeria || []).map((g) => ({ imagen: g.imagen, pos: g.posicion }))) });
    const t = tamano ? p.tamanos.find((x) => x.id === tamano) : null;
    if (t && t.imagen) return conFotos(t, t.fotoNota || "");
    const o = getOpcion(p, opcion);
    if (o && o.imagen && (opcion != null || !p.imagen)) return conFotos(o, o.fotoNota || "");
    if (p.imagen) return conFotos(p, p.fotoNota || (p.fotoReferencia ? "Foto de referencia" : ""));
    return { ilustracion: ilustracionDe(p, opcion) };
  }
  // Versiones livianas de cada foto (480 y 800 px): el navegador baja solo la que necesita la pantalla
  /* FOTOS:INICIO · generado por herramientas/fotos.py, no editar a mano. Anchos en px; el último es la original */
  const ANCHOS_FOTO = {"assets/img/cookie-new-york-relleno.webp": [480, 900], "assets/img/cookie-new-york.webp": [480, 800, 1086], "assets/img/fresas-12onz.webp": [480, 800, 1200], "assets/img/fresas-9onz.webp": [480, 800, 1086], "assets/img/galletas-mini.webp": [480, 800, 1200], "assets/img/mini-donas-x4.webp": [480, 800, 1206], "assets/img/mini-donas.webp": [480, 800, 1200], "assets/img/pave-klim.webp": [480, 800, 1200], "assets/img/pave-milo.webp": [480, 800, 1200], "assets/img/pave-oreo-arriba.webp": [480, 800, 1200], "assets/img/pave-oreo.webp": [480, 800, 1200]};
  /* FOTOS:FIN */
  // Ancho con que se ve cada foto según la pantalla (para que el navegador elija la versión)
  const TAM_FOTO = {
    tarjeta: "(max-width: 575.98px) 92vw, (max-width: 991.98px) 46vw, 410px",
    destacada: "(max-width: 991.98px) 92vw, 560px",
    detalle: "(max-width: 575.98px) 280px, (max-width: 991.98px) 470px, 250px",
    mini: "72px"
  };
  // "foto-480.webp 480w, foto-800.webp 800w, foto.webp 1200w" (vacío si la foto no tiene versiones)
  function listaSrcset(url) {
    const anchos = ANCHOS_FOTO[url];
    if (!anchos) return "";
    const base = url.replace(/\.webp$/, "");
    return anchos.map((w, i) => `${i === anchos.length - 1 ? url : `${base}-${w}.webp`} ${w}w`).join(", ");
  }
  function atributosFoto(url, sizes) {
    const lista = listaSrcset(url);
    return lista ? ` srcset="${esc(lista)}" sizes="${sizes}"` : "";
  }
  // Precarga en segundo plano la misma versión que se va a mostrar en el detalle
  function precargarFoto(url) {
    const img = new Image(), lista = listaSrcset(url);
    if (lista) { img.sizes = TAM_FOTO.detalle; img.srcset = lista; }
    img.src = url;
  }
  function media(p, opcion, tamano, n = 0, sizes = TAM_FOTO.tarjeta) {
    const v = imagenDe(p, opcion, tamano);
    if (!v.imagen) return window.HM_ILUSTRACION(v.ilustracion);
    const f = v.fotos[n] || v.fotos[0];
    return `<img src="${esc(f.imagen)}"${atributosFoto(f.imagen, sizes)} alt="" loading="lazy"${f.pos ? ` style="object-position:${esc(f.pos)}"` : ""}>`;
  }
  // Miniaturas para cambiar de foto en el detalle (solo si hay más de una)
  function miniaturas(p, opcion, tamano, n = 0) {
    const v = imagenDe(p, opcion, tamano);
    if (!v.fotos || v.fotos.length < 2) return "";
    return `<div class="hm-fotos" role="group" aria-label="Fotos del producto">${v.fotos.map((f, i) => `
      <button type="button" class="hm-foto-mini${i === n ? " is-on" : ""}" data-foto="${i}" aria-label="Foto ${i + 1} de ${v.fotos.length}" aria-pressed="${i === n}">
        <img src="${esc(f.imagen)}"${atributosFoto(f.imagen, TAM_FOTO.mini)} alt=""${f.pos ? ` style="object-position:${esc(f.pos)}"` : ""}>
      </button>`).join("")}</div>`;
  }
  function etiquetaFoto(p, opcion, tamano) {
    const v = imagenDe(p, opcion, tamano);
    return v.imagen && v.nota ? `<span class="hm-ref">${esc(v.nota)}</span>` : "";
  }
  const fondo = (p, opcion) => ilustracionDe(p, opcion).fondo || p.fondo || "var(--hm-lilac-100)";
  // "a, b y c"; "y" pasa a "e" antes de i- y "o" a "u" antes de o- (Piazza u Oreo)
  const listaY = (items, y = "y") => {
    if (items.length < 2) return items.join("");
    const ult = items[items.length - 1];
    const conj = y === "o" && /^h?o/i.test(ult) ? "u" : y === "y" && /^h?i(?![aeou])/i.test(ult) ? "e" : y;
    return `${items.slice(0, -1).join(", ")} ${conj} ${ult}`;
  };
  // Precio del producto: el de la opción elegida si trae `precio` (ej. el Untable de Milo del paveé); si no, el del tamaño
  // (con `precios`, el de la opción en ese tamaño)
  const precioBase = (t, o) => (o && o.precios && o.precios[t.id] != null ? o.precios[t.id] : o && o.precio != null ? o.precio : t.precio);
  const opcionesConPrecio = (p) => !!(p.eleccion && p.eleccion.opciones.some((o) => o.precio != null || o.precios));
  const desdeTamano = (p, t) => (opcionesConPrecio(p) ? Math.min(...p.eleccion.opciones.map((o) => precioBase(t, o))) : t.precio);
  // Opciones agrupadas por precio en un tamaño: [{ nombres: "Dulce de leche u Oreo", precio }]
  const preciosOpciones = (p, t) => {
    const grupos = [];
    p.eleccion.opciones.forEach((o) => {
      const v = precioBase(t, o), g = grupos.find((x) => x.v === v);
      if (g) g.n.push(o.nombre); else grupos.push({ v, n: [o.nombre] });
    });
    return grupos.map((g) => ({ nombres: listaY(g.n, "o"), precio: g.v }));
  };
  const precioDesde = (p) => Math.min(...p.tamanos.flatMap((t) => (p.eleccion ? p.eleccion.opciones.map((o) => precioBase(t, o)) : [t.precio])));
  /* Fechas y horas en Colombia; fechas en formato AAAA-MM-DD */
  function ahoraBogota() {
    const partes = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "numeric", minute: "numeric", hourCycle: "h23"
    }).formatToParts(new Date());
    const get = (t) => partes.find((p) => p.type === t).value;
    return {
      fecha: `${get("year")}-${get("month")}-${get("day")}`,
      hora: +get("hour") + +get("minute") / 60
    };
  }
  const hoyBogota = () => ahoraBogota().fecha;
  const isoAFecha = (iso) => {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  };
  const sumarDias = (iso, dias) => {
    const f = isoAFecha(iso);
    f.setUTCDate(f.getUTCDate() + dias);
    return f.toISOString().slice(0, 10);
  };
  const fechaLarga = (iso) => new Intl.DateTimeFormat("es-CO", {
    timeZone: "UTC", weekday: "long", day: "numeric", month: "long"
  }).format(isoAFecha(iso));
  // Productos de temporada: solo se pueden pedir entre temporada.desde y temporada.hasta (MM-DD)
  const abreEl = (iso) => !!CFG.horario[isoAFecha(iso).getUTCDay()];
  const proximoAbierto = (iso) => {
    let d = iso;
    for (let i = 0; i < 14 && !abreEl(d); i++) d = sumarDias(d, 1);
    return d;
  };
  // Temporadas en formato MM-DD (pueden cruzar el año, ej. 12-01 → 01-31)
  const enRango = (md, t) => (t.desde <= t.hasta ? md >= t.desde && md <= t.hasta : md >= t.desde || md <= t.hasta);
  // Último día de la temporada vigente, en AAAA-MM-DD
  const finTemporada = (t, hoy = hoyBogota()) => {
    const y = +hoy.slice(0, 4);
    const fin = `${y}-${t.hasta}`;
    return fin >= hoy ? fin : `${y + 1}-${t.hasta}`;
  };
  // Se puede pedir si hoy está en temporada y, si es por encargo, la primera entrega posible también
  const enTemporada = (p) => {
    if (!p.temporada) return true;
    const hoy = hoyBogota();
    if (!enRango(hoy.slice(5), p.temporada)) return false;
    if (!p.encargo) return true;
    const primera = proximoAbierto(sumarDias(hoy, CFG.diasEncargo));
    return primera <= finTemporada(p.temporada, hoy);
  };
  const disponible = (p) => p.disponible !== false && enTemporada(p);
  const getTamano = (p, id) => p.tamanos.find((t) => t.id === id) || p.tamanos[0];
  const nombreTamano = (t) => t.nombre + (t.detalle ? ` (${t.detalle})` : "");
  const esEncargo = (p, t) => !!(p.encargo || (t && t.encargo));
  const textoEncargo = () => `Por encargo · ${CFG.diasEncargo} días antes`;

  /* Componentes de Bootstrap */
  const productoModal = new bootstrap.Modal("#productoModal");
  const checkoutModal = new bootstrap.Modal("#checkoutModal");
  const offcanvas = bootstrap.Offcanvas.getOrCreateInstance("#carrito");

  // Botón de carrito visible (barra inferior en móvil o el de la navbar)
  function enfocarBotonCarrito() {
    const barra = $(".hm-cartbar");
    (barra.offsetParent ? barra : $(".hm-cart-btn")).focus();
  }

  /* =====================================================
     Carrito
     ===================================================== */
  function normalizarItem(it) {
    if (!it || typeof it !== "object") return null;
    const p = getProducto(it.id);
    if (!p || !disponible(p) || !p.tamanos.some((t) => t.id === it.tamano)) return null;
    const cantidad = Math.min(MAX_CANTIDAD, Math.floor(Number(it.cantidad)));
    if (!(cantidad > 0)) return null;
    return {
      id: p.id,
      tamano: it.tamano,
      opcion: aplicaEleccion(p, it.tamano) ? getOpcion(p, it.opcion).id : "",
      adiciones: adicionesValidas(p, it.adiciones),
      nota: typeof it.nota === "string" ? it.nota.slice(0, 140) : "",
      cantidad
    };
  }
  function adicionesValidas(p, ids) {
    const grupo = grupoDe(p);
    if (!grupo || !Array.isArray(ids)) return [];
    const propios = ids.filter((id) => typeof id === "string" && grupo.items.some((a) => a.id === id));
    return expandir(grupo, sanearToppings(grupo, contar(propios)));
  }
  const cargarCarrito = () => store.get("hm_carrito", []).map(normalizarItem).filter(Boolean);

  let carrito = cargarCarrito();

  function claveItem(it) {
    return [it.id, it.tamano, it.opcion || "", [...it.adiciones].sort().join("+"), it.nota.trim().toLowerCase()].join("|");
  }

  function precioUnitario(it) {
    const p = getProducto(it.id);
    const t = getTamano(p, it.tamano);
    return precioBase(t, opcionDe(p, it)) + it.adiciones.reduce((s, id) => s + ((getAdicion(id) || {}).precio || 0), 0);
  }

  const subtotal = () => carrito.reduce((s, it) => s + precioUnitario(it) * it.cantidad, 0);
  const totalUnidades = () => carrito.reduce((s, it) => s + it.cantidad, 0);

  function guardar() {
    store.set("hm_carrito", carrito);
    renderCarrito();
  }

  // Devuelve cuántas unidades se agregaron de verdad (respeta MAX_CANTIDAD)
  function agregar(item) {
    const clave = claveItem(item);
    const existente = carrito.find((it) => claveItem(it) === clave);
    let agregadas = item.cantidad;
    if (existente) {
      const antes = existente.cantidad;
      existente.cantidad = Math.min(MAX_CANTIDAD, antes + item.cantidad);
      agregadas = existente.cantidad - antes;
    } else {
      carrito.push(item);
    }
    guardar();
    const badge = $("#cartCount");
    badge.classList.remove("hm-bump");
    void badge.offsetWidth;
    badge.classList.add("hm-bump");
    return agregadas;
  }

  function describirItem(it) {
    const p = getProducto(it.id);
    const t = getTamano(p, it.tamano);
    const adic = nombresToppings(p, it.adiciones);
    const o = opcionDe(p, it);
    return {
      p, tamano: p.tamanos.length > 1 ? nombreTamano(t) : "", adic, nota: it.nota.trim(), encargo: esEncargo(p, t),
      opcion: o ? `${p.eleccion.titulo}: ${o.nombre}` : ""
    };
  }

  const carritoTieneEncargo = () => carrito.some((it) => describirItem(it).encargo);

  function renderCarrito() {
    const cont = $("#carritoItems");
    const n = totalUnidades();
    const sub = subtotal();

    $("#cartCount").textContent = n;
    $("#cartCount").classList.toggle("d-none", n === 0);
    $(".hm-cart-btn").setAttribute("aria-label", n ? `Carrito, ${n} ${n === 1 ? "producto" : "productos"}` : "Carrito vacío");
    $$("[data-cart-count]").forEach((el) => (el.textContent = n));
    $$("[data-cart-subtotal]").forEach((el) => (el.textContent = money(sub)));
    document.body.classList.toggle("has-cart", n > 0);
    $("#carritoFoot").classList.toggle("d-none", n === 0);

    if (!carrito.length) {
      cont.innerHTML = `
        <div class="hm-empty">
          <div class="hm-empty-art"><img src="assets/img/logo-honeymoon.svg" alt="" width="456" height="393"></div>
          <h3 class="fs-4">Tu carrito está vacío</h3>
          <p class="text-plum-soft">Hony te espera con algo dulce.</p>
          <button type="button" class="btn btn-hm btn-hm-primary" data-ver-menu>Ver el menú</button>
        </div>`;
      return;
    }

    cont.innerHTML = carrito.map((it, i) => {
      const d = describirItem(it);
      const meta = [d.tamano, d.opcion, d.adic.length ? "+ " + d.adic.join(", ") : ""].filter(Boolean).join(" · ");
      return `
        <div class="hm-cart-item">
          <div class="hm-cart-thumb" style="background:${fondo(d.p, it.opcion)}">${media(d.p, it.opcion, it.tamano, 0, TAM_FOTO.mini)}</div>
          <div class="flex-grow-1 min-w-0">
            <div class="d-flex justify-content-between gap-2">
              <div class="hm-cart-name">${esc(nombreLargo(d.p))}</div>
              <button class="hm-cart-remove" type="button" data-remove="${i}" aria-label="Quitar ${esc(nombreLargo(d.p))}"><i class="bi bi-trash3"></i></button>
            </div>
            ${meta ? `<div class="hm-cart-meta">${esc(meta)}</div>` : ""}
            ${d.nota ? `<div class="hm-cart-meta fst-italic">“${esc(d.nota)}”</div>` : ""}
            ${d.encargo ? `<div class="hm-cart-meta"><i class="bi bi-calendar-heart me-1"></i>Por encargo</div>` : ""}
            <div class="d-flex justify-content-between align-items-center mt-2">
              <div class="hm-qty hm-qty-sm" role="group" aria-label="Cantidad de ${esc(nombreLargo(d.p))}">
                <button type="button" data-step="${i}" data-delta="-1" aria-label="Quitar uno"><i class="bi bi-dash-lg"></i></button>
                <output>${Number(it.cantidad)}</output>
                <button type="button" data-step="${i}" data-delta="1" aria-label="Agregar uno" ${it.cantidad >= MAX_CANTIDAD ? "disabled" : ""}><i class="bi bi-plus-lg"></i></button>
              </div>
              <strong>${money(precioUnitario(it) * it.cantidad)}</strong>
            </div>
          </div>
        </div>`;
    }).join("");
  }

  // Tras re-renderizar el carrito, devuelve el foco a un control equivalente
  function enfocarEnCarrito(i, delta) {
    const dest =
      (delta && $(`#carritoItems [data-step="${i}"][data-delta="${delta}"]:not(:disabled)`)) ||
      (delta && $(`#carritoItems [data-step="${i}"]:not(:disabled)`)) ||
      $(`#carritoItems [data-remove="${Math.min(i, carrito.length - 1)}"]`) ||
      $("#carritoItems [data-ver-menu]") ||
      $("#carrito .btn-close");
    if (dest) dest.focus();
  }

  $("#carritoItems").addEventListener("click", (e) => {
    const rm = e.target.closest("[data-remove]");
    const st = e.target.closest("[data-step]");
    if (e.target.closest("[data-ver-menu]")) {
      $("#carrito").addEventListener("hidden.bs.offcanvas", () => {
        $("#menu").scrollIntoView({ behavior: suave() });
        $("#menuTitle").focus({ preventScroll: true });
      }, { once: true });
      offcanvas.hide();
    } else if (rm) {
      const i = +rm.dataset.remove;
      carrito.splice(i, 1);
      guardar();
      enfocarEnCarrito(i);
    } else if (st) {
      const i = +st.dataset.step;
      const it = carrito[i];
      it.cantidad = Math.min(MAX_CANTIDAD, it.cantidad + +st.dataset.delta);
      if (it.cantidad <= 0) carrito.splice(i, 1);
      guardar();
      enfocarEnCarrito(i, st.dataset.delta);
    }
  });

  $("#vaciarCarrito").addEventListener("click", () => {
    if (!confirm("¿Seguro que quieres vaciar el carrito?")) return;
    carrito = [];
    guardar();
    enfocarEnCarrito(0);
  });

  // Si el carrito se cerró sin un destino de foco claro, vuelve al botón del carrito
  $("#carrito").addEventListener("hidden.bs.offcanvas", () => {
    if (!document.activeElement || document.activeElement === document.body) enfocarBotonCarrito();
  });

  /* =====================================================
     Menú
     ===================================================== */
  // Precio de los toppings: "+$2.000 c/u" si todos valen lo mismo; si uno vale distinto,
  // "+$2.000 c/u · Cobertura de chocolate +$3.000" (corto: "desde +$2.000")
  function precioToppings(grupo, corto) {
    const precios = grupo.items.map((a) => a.precio);
    const comun = precios.slice().sort((a, b) => precios.filter((x) => x === b).length - precios.filter((x) => x === a).length)[0];
    const otros = grupo.items.filter((a) => a.precio !== comun);
    if (!otros.length) return `+${money(comun)} c/u`;
    if (corto || otros.length > 1) return `desde +${money(Math.min(...precios))}`;
    return `+${money(comun)} c/u · ${otros[0].nombre} +${money(otros[0].precio)}`;
  }

  // Foto del topping; si no hay, su ícono dibujado y, en último caso, la inicial
  function fotoTopping(a) {
    if (a.foto) return `<img class="hm-topping-foto" src="${esc(a.foto)}" alt="" loading="lazy" width="96" height="96">`;
    const icono = a.icono && window.HM_ICONO_TOPPING ? window.HM_ICONO_TOPPING(a.icono) : "";
    if (icono) return `<span class="hm-topping-foto is-icono" aria-hidden="true">${icono}</span>`;
    return `<span class="hm-topping-foto is-inicial" aria-hidden="true">${esc(a.nombre.charAt(0))}</span>`;
  }

  function tarjeta(p) {
    const ok = disponible(p);
    const varios = p.tamanos.length > 1;
    const grupo = grupoDe(p);
    const encargo = !ok && p.temporada ? p.temporada.texto
      : p.encargo ? textoEncargo()
      : p.tamanos.some((t) => t.encargo) ? `${p.tamanos.filter((t) => t.encargo).map((t) => t.nombre).join(", ")} por encargo · ${CFG.diasEncargo} días antes` : "";
    const conPrecio = opcionesConPrecio(p);
    const detalle = `${varios || conPrecio ? "desde " : ""}${money(precioDesde(p))}${encargo ? ", " + encargo : ""}`;
    // Precios: una fila por tamaño; si el precio depende de la opción (relleno), una fila por opción
    const filas = conPrecio
      ? p.tamanos.map((t) => `<li class="is-grupo"><span>${esc(t.nombre)}${t.detalle ? ` <small class="d-inline">${esc(t.detalle)}</small>` : ""}</span>${preciosOpciones(p, t).map((g) => `
          <span class="hm-precio-linea"><small>${esc(p.eleccion.titulo)}: ${esc(g.nombres)}</small><strong>${money(g.precio)}</strong></span>`).join("")}</li>`)
      : p.tamanos.map((t) => `<li><span>${esc(t.nombre)}${t.detalle ? ` <small>${esc(t.detalle)}</small>` : ""}</span><strong>${money(t.precio)}</strong></li>`);
    const extra = conPrecio ? "" : p.eleccion
      ? `<p class="hm-card-extra"><strong>${esc(p.eleccion.titulo)} ${p.eleccion.soloTamanos ? `a elegir (${esc(p.tamanos.filter((t) => p.eleccion.soloTamanos.includes(t.id)).map((t) => t.nombre).join(", "))})` : "incluido"}:</strong> ${esc(listaY(p.eleccion.opciones.map((o) => o.nombre), "o"))}</p>`
      : grupo
        ? `<div class="hm-card-toppings">
            <p class="hm-card-extra mb-2"><strong>Toppings ${esc(precioToppings(grupo))}</strong></p>
            ${grupo.texto ? `<p class="hm-card-extra">${esc(grupo.texto)}</p>` : ""}
            <ul class="hm-topping-chips">${grupo.items.map((a) => `<li>${fotoTopping(a)}<span>${esc(a.corto || a.nombre)}</span></li>`).join("")}</ul>
          </div>`
        : "";
    const boton = ok
      ? `<span class="btn btn-hm btn-hm-primary w-100 text-nowrap" aria-hidden="true"><i class="bi bi-plus-lg"></i><span class="ms-1">Agregar</span></span>`
      : `<span class="btn btn-hm btn-hm-paper w-100 disabled text-nowrap" aria-hidden="true">Próximamente</span>`;
    return `
      <div class="col${p.destacado ? " hm-col-destacado" : ""}">
        <div class="hm-card${p.destacado ? " is-featured" : ""}${ok ? "" : " is-disabled"}" ${ok ? `tabindex="0" role="button" data-open="${p.id}" aria-label="Personalizar ${esc(nombreLargo(p))}, ${esc(detalle)}"` : `aria-disabled="true"`}>
          <div class="hm-card-media" style="background:${fondo(p)}">
            ${media(p, undefined, undefined, 0, p.destacado ? TAM_FOTO.destacada : TAM_FOTO.tarjeta)}${etiquetaFoto(p)}
            ${p.etiqueta ? `<span class="hm-tag${ok ? "" : " is-soon"}">${esc(p.etiqueta)}</span>` : ""}
          </div>
          <div class="hm-card-body">
            <h3 class="hm-card-title"><span>${esc(p.nombre)}</span></h3>
            <p class="hm-card-desc">${esc(p.descripcion)}</p>
            <ul class="hm-card-sizes">
              ${filas.join("")}
            </ul>
            ${extra}
            ${encargo ? `<p class="hm-card-note"><i class="bi bi-calendar-heart"></i>${esc(encargo)}</p>` : ""}
            <div class="hm-card-foot">${boton}</div>
          </div>
        </div>
      </div>`;
  }

  // Sin categoría van en el menú; con categoría, en su contenedor [data-categoria]
  function renderProductos() {
    $("#productos").innerHTML = MENU.filter((p) => !p.categoria).map((p) => tarjeta(p)).join("");
    $$("[data-categoria]").forEach((el) => {
      el.innerHTML = MENU.filter((p) => p.categoria === el.dataset.categoria).map((p) => tarjeta(p)).join("");
    });
  }

  /* =====================================================
     Modal de producto
     ===================================================== */
  const form = $("#productoForm");
  let actual = null;
  let cantidad = 1;
  let disparador = null;
  let conteoToppings = {};
  let vasoArmar = null;

  // pre (opcional): { tamano, adiciones } para abrir el producto ya armado (ej. desde el juego)
  function abrirProducto(id, pre) {
    const p = getProducto(id);
    if (!p || !disponible(p)) return;
    actual = p;
    cantidad = 1;
    disparador = document.activeElement;

    $("#productoTitulo").textContent = nombreLargo(p);
    $("#productoDesc").textContent = p.descripcion;

    const varios = p.tamanos.length > 1;
    $("#productoTamanos").innerHTML = varios ? `
      <div class="hm-group-title" id="lblTamano">Tamaño <small>Elige uno</small></div>
      <div class="row g-2" role="radiogroup" aria-labelledby="lblTamano">
        ${p.tamanos.map((t, i) => `
          <div class="col-${p.tamanos.length === 2 ? 6 : 4} hm-opt-wrap">
            <input type="radio" class="btn-check" name="tamano" id="t-${t.id}" value="${t.id}" ${t.id === tamanoInicial(p, pre) ? "checked" : ""}>
            <label class="hm-option flex-column text-center gap-0 h-100" for="t-${t.id}">
              <span>${esc(t.nombre)}</span>
              ${t.detalle ? `<small class="hm-option-detail">${esc(t.detalle)}</small>` : ""}
              <span class="hm-option-price">${opcionesConPrecio(p) ? "desde " : ""}${money(desdeTamano(p, t))}</span>
            </label>
          </div>`).join("")}
      </div>` : `<input type="hidden" name="tamano" value="${p.tamanos[0].id}">
      <div class="hm-group-title">${esc(nombreTamano(p.tamanos[0]))} <small>${opcionesConPrecio(p) ? "desde " : ""}${money(precioDesde(p))}</small></div>`;

    const el = p.eleccion;
    $("#productoEleccion").innerHTML = el ? `
      <div class="hm-group-title" id="lblOpcion">${esc(el.titulo)} <small>${esc(el.detalle || "Elige uno")}</small></div>
      <div class="row g-2" role="radiogroup" aria-labelledby="lblOpcion">
        ${el.opciones.map((o, i) => `
          <div class="col-${el.opciones.length === 2 ? 6 : 4} hm-opt-wrap">
            <input type="radio" class="btn-check" name="opcion" id="o-${o.id}" value="${o.id}" ${i === 0 ? "checked" : ""}>
            ${opcionesConPrecio(p)
              ? `<label class="hm-option flex-column justify-content-center text-center gap-0 h-100" for="o-${o.id}"><span>${esc(o.nombre)}</span><span class="hm-option-price" data-precio-opcion="${o.id}">${money(precioBase(getTamano(p, tamanoInicial(p, pre)), o))}</span></label>`
              : `<label class="hm-option justify-content-center text-center h-100" for="o-${o.id}">${esc(o.nombre)}</label>`}
          </div>`).join("")}
      </div>` : "";
    pintarEleccion();

    // "Así va tu vaso": dibujo que se llena con lo que el cliente elige
    const ar = p.armar && window.HM_VASO ? p.armar : null;
    $("#productoArmar").innerHTML = ar ? `
      <div class="hm-armar">
        <div class="hm-armar-vaso" id="vasoArmar"></div>
        <div class="hm-armar-info">
          <div class="hm-group-title">${esc(ar.titulo || "Así va tu vaso")}</div>
          <p class="hm-armar-tam" id="armarTam"></p>
          ${ar.base ? `<p class="hm-armar-base">${esc(ar.base)}</p>` : ""}
          <p class="hm-armar-tops" id="armarTops"></p>
        </div>
      </div>` : "";
    vasoArmar = ar ? window.HM_VASO.montar($("#vasoArmar"), { receta: ar.receta }) : null;

    const grupo = grupoDe(p);
    conteoToppings = pre && grupo ? contar(adicionesValidas(p, pre.adiciones)) : {};
    $("#productoAdiciones").innerHTML = grupo ? `
      <div class="hm-group-title" id="lblAdic">Toppings <small>Opcional · ${esc(precioToppings(grupo, true))}</small></div>
      ${grupo.texto ? `<p class="hm-group-intro">${esc(grupo.texto)}</p>` : ""}
      <div class="row g-2" role="group" aria-labelledby="lblAdic">
        ${grupo.items.map((a) => `
          <div class="col-12">
            <div class="hm-topping" data-topping="${a.id}">
              ${fotoTopping(a)}
              <span class="hm-topping-info"><strong>${esc(a.nombre)}</strong><small>${a.detalle ? esc(a.detalle) + " · " : ""}+${money(a.precio)} · máx. ${maxDe(a)}</small></span>
              <div class="hm-qty hm-qty-sm" role="group" aria-label="Porciones de ${esc(a.nombre)}">
                <button type="button" data-topping-paso="-1" aria-label="Quitar una porción de ${esc(a.nombre)}"><i class="bi bi-dash-lg"></i></button>
                <output aria-live="off">0</output>
                <button type="button" data-topping-paso="1" aria-label="Agregar una porción de ${esc(a.nombre)}"><i class="bi bi-plus-lg"></i></button>
              </div>
            </div>
          </div>`).join("")}
      </div>
      <p class="hm-topping-aviso" id="toppingAviso" role="status" aria-live="polite"></p>
      <span class="visually-hidden" id="toppingAnuncio" role="status" aria-live="polite"></span>
      <p class="hm-topping-reglas">${esc(reglasTexto(grupo))}</p>` : "";

    pintarMedia();
    // Precarga las fotos de los otros tamaños: al cambiar de tamaño la foto cambia sin espera
    p.tamanos.forEach((t) => { if (t.imagen) precargarFoto(t.imagen); });
    if (p.eleccion) p.eleccion.opciones.forEach((o) => [o.imagen].concat((o.galeria || []).map((g) => g.imagen)).forEach((src) => { if (src) precargarFoto(src); }));
    pintarToppings();
    pintarVaso();
    $("#productoNota").value = "";
    $("#productoNota").placeholder = p.notaPlaceholder || "Ej: alguna indicación para tu pedido…";
    $("#productoAviso").classList.toggle("d-none", !p.aviso);
    $("#productoAviso span").textContent = p.aviso || "";
    actualizarTotalProducto();
    productoModal.show();
  }

  const tamanoInicial = (p, pre) => (pre && p.tamanos.some((t) => t.id === pre.tamano) ? pre.tamano : p.tamanos[0].id);

  // Vaso de "Así va tu vaso": tamaño marcado y toppings elegidos
  function pintarVaso(llenar) {
    if (!vasoArmar) return;
    const grupo = grupoDe(actual);
    const fd = new FormData(form);
    const t = getTamano(actual, fd.get("tamano"));
    const toppings = {};
    let cobertura = false;
    if (grupo) grupo.items.forEach((a) => {
      if (!conteoToppings[a.id]) return;
      if (a.icono === "cobertura") cobertura = true; // se dibuja en las paredes del vaso
      else toppings[a.icono || a.id] = conteoToppings[a.id];
    });
    vasoArmar.pintar({ grande: actual.tamanos.indexOf(t) > 0, capas: actual.armar.receta, toppings, cobertura }, { llenar: !!llenar });
    $("#armarTam").textContent = `Vaso de ${t.nombre}`;
    const tops = nombresToppings(actual, expandir(grupo, conteoToppings));
    $("#armarTops").textContent = tops.length ? `+ ${tops.join(", ")}` : "Agrega toppings y míralos caer en tu vaso.";
    $("#armarTops").classList.toggle("is-vacio", !tops.length);
  }

  // Foto o dibujo del producto: el del tamaño y la opción marcados
  function pintarMedia(n = 0) {
    const opcion = (form.querySelector('input[name="opcion"]:checked') || {}).value;
    const tamano = (form.querySelector('input[name="tamano"]:checked') || form.querySelector('input[name="tamano"]') || {}).value;
    const m = $("#productoMedia");
    m.style.background = fondo(actual, opcion);
    m.innerHTML = media(actual, opcion, tamano, n, TAM_FOTO.detalle) + etiquetaFoto(actual, opcion, tamano) + miniaturas(actual, opcion, tamano, n);
  }

  // Texto con los límites del grupo, armado desde menu.js
  function reglasTexto(grupo) {
    const max = grupo.items.map((a) => `${a.nombre} ${maxDe(a)}`).join(", ");
    const conLimite = grupo.items.filter((a) => a.limite);
    const pocos = conLimite.filter((a) => a.limite.otros > 0).map((a) => ` Con ${a.limite.desde} de ${a.nombre}, solo ${toppingsMas(a.limite.otros)}.`).join("");
    const solos = conLimite.filter((a) => a.limite.otros === 0);
    const desde = [...new Set(solos.map((a) => a.limite.desde))];
    const solo = solos.length && desde.length === 1
      ? ` Si pides ${desde[0]} o más de ${listaY(solos.map((a) => a.nombre), "o")}, ese topping va solo.`
      : solos.map((a) => ` Con ${a.limite.desde} o más de ${a.nombre}, va solo.`).join("");
    const libres = grupo.items.filter((a) => a.independiente).map((a) => a.nombre);
    const libre = libres.length ? ` ${listaY(libres)} ${libres.length > 1 ? "van" : "va"} con cualquier topping.` : "";
    return `Máximo por vaso: ${max}.${pocos}${solo}${libre}`;
  }

  // Botones + y − de cada topping según los límites; el aviso explica lo que no se puede
  function pintarToppings(aviso) {
    const grupo = grupoDe(actual);
    if (!grupo) return;
    grupo.items.forEach((a) => {
      const fila = $(`[data-topping="${a.id}"]`, form);
      const n = conteoToppings[a.id] || 0;
      const out = $("output", fila);
      if (out.textContent !== String(n)) out.textContent = n;
      fila.classList.toggle("is-on", n > 0);
      const menos = $('[data-topping-paso="-1"]', fila);
      const mas = $('[data-topping-paso="1"]', fila);
      menos.setAttribute("aria-disabled", String(n === 0));
      mas.setAttribute("aria-disabled", String(!!bloqueoTopping(grupo, conteoToppings, a.id)));
    });
    const texto = aviso || avisoLimite(grupo, conteoToppings);
    if ($("#toppingAviso").textContent !== texto) $("#toppingAviso").textContent = texto;
  }

  function seleccionActual() {
    const fd = new FormData(form);
    return {
      id: actual.id,
      tamano: fd.get("tamano"),
      opcion: aplicaEleccion(actual, fd.get("tamano")) ? fd.get("opcion") || "" : "",
      adiciones: expandir(grupoDe(actual), conteoToppings),
      nota: ($("#productoNota").value || "").trim(),
      cantidad
    };
  }

  function actualizarTotalProducto() {
    const sel = seleccionActual();
    const menos = $('[data-qty="-1"]', form);
    const mas = $('[data-qty="1"]', form);
    const enfocado = document.activeElement;
    if ($("#productoCantidad").textContent !== String(cantidad)) $("#productoCantidad").textContent = cantidad;
    menos.disabled = cantidad <= 1;
    mas.disabled = cantidad >= MAX_CANTIDAD;
    // Si el botón enfocado se deshabilitó, el foco pasa al otro
    if (enfocado === menos && menos.disabled) mas.focus();
    else if (enfocado === mas && mas.disabled) menos.focus();
    $("#productoTotal").textContent = money(precioUnitario(sel) * cantidad);
    const encargo = esEncargo(actual, getTamano(actual, sel.tamano));
    $("#productoEncargo").classList.toggle("d-none", !encargo);
    $("#productoEncargo span").textContent =
      `Se prepara por encargo: pídelo con al menos ${CFG.diasEncargo} días de anticipación. En el carrito eliges la fecha.`;
  }

  // El precio de cada relleno cambia con el tamaño elegido
  // La elección (ej. el relleno) se muestra solo en los tamaños donde aplica
  function pintarEleccion() {
    $("#productoEleccion").hidden = !aplicaEleccion(actual, new FormData(form).get("tamano"));
  }

  function pintarPreciosOpciones() {
    if (!actual.eleccion) return;
    const t = getTamano(actual, new FormData(form).get("tamano"));
    $$("[data-precio-opcion]", form).forEach((el) => {
      const o = actual.eleccion.opciones.find((x) => x.id === el.dataset.precioOpcion);
      el.textContent = money(precioBase(t, o));
    });
  }

  form.addEventListener("change", (e) => {
    if (e.target.name === "opcion" || e.target.name === "tamano") pintarMedia();
    if (e.target.name === "tamano") { pintarVaso(); pintarPreciosOpciones(); pintarEleccion(); }
    actualizarTotalProducto();
  });
  form.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches(".btn-check")) {
      e.preventDefault();
      e.target.click();
    }
  });
  form.addEventListener("click", (e) => {
    // Miniaturas de las fotos
    const mini = e.target.closest("[data-foto]");
    if (mini) {
      const n = +mini.dataset.foto;
      pintarMedia(n);
      $(`#productoMedia [data-foto="${n}"]`).focus();
      return;
    }
    const paso = e.target.closest("[data-topping-paso]");
    if (paso) {
      const grupo = grupoDe(actual);
      const id = paso.closest("[data-topping]").dataset.topping;
      const n = conteoToppings[id] || 0;
      let aviso = "";
      if (paso.dataset.toppingPaso === "1") {
        aviso = bloqueoTopping(grupo, conteoToppings, id);
        if (!aviso) conteoToppings[id] = n + 1;
      } else if (n > 0) {
        conteoToppings[id] = n - 1;
        if (!conteoToppings[id]) delete conteoToppings[id];
      }
      pintarToppings(aviso);
      pintarVaso();
      actualizarTotalProducto();
      // Un solo anuncio para lectores de pantalla, con el nombre del topping
      const t = grupo.items.find((x) => x.id === id);
      const m = conteoToppings[id] || 0;
      if (!aviso && m !== n) $("#toppingAnuncio").textContent = `${t.nombre}: ${m} ${m === 1 ? "porción" : "porciones"}. Total ${$("#productoTotal").textContent}.`;
      // En pantallas pequeñas el aviso puede quedar fuera de la vista
      if (aviso) $("#toppingAviso").scrollIntoView({ block: "nearest" });
      return;
    }
    const b = e.target.closest("[data-qty]");
    if (!b) return;
    cantidad = Math.max(1, Math.min(MAX_CANTIDAD, cantidad + +b.dataset.qty));
    actualizarTotalProducto();
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    // Evita agregar dos veces con doble clic mientras el modal se cierra
    if (!$("#productoModal").classList.contains("show")) return;
    const n = agregar(seleccionActual());
    productoModal.hide();
    if (n === 0) toast(`Ya tienes el máximo (${MAX_CANTIDAD}) de ${nombreLargo(actual)}`);
    else toast(`Agregado al carrito: ${n > 1 ? n + "× " : ""}${nombreLargo(actual)}${n < cantidad ? ` (máximo ${MAX_CANTIDAD})` : ""}`);
  });

  // Al terminar de abrir, el vaso se llena capa por capa
  $("#productoModal").addEventListener("shown.bs.modal", () => pintarVaso(true));
  $("#productoModal").addEventListener("hidden.bs.modal", () => {
    if (disparador && document.contains(disparador)) disparador.focus();
    else if (!document.activeElement || document.activeElement === document.body) enfocarBotonCarrito();
    disparador = null;
  });

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-open]");
    if (el) abrirProducto(el.dataset.open);
  });
  document.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches(".hm-card[data-open]")) {
      e.preventDefault();
      abrirProducto(e.target.dataset.open);
    }
  });

  /* =====================================================
     Checkout
     ===================================================== */
  const cForm = $("#checkoutForm");

  $("#cZona").innerHTML = `<option value="" selected disabled>Elige tu ciudad</option>` +
    CFG.zonas.map((z) => `<option value="${esc(z.id)}">${esc(z.nombre)}</option>`).join("");
  $("#cPago").innerHTML = CFG.metodosPago.map((m) => `<option>${esc(m)}</option>`).join("");
  $("#puntoRecogida").textContent = CFG.puntoRecogida;

  // Recoger aún no está disponible: la opción se ve como "Próximamente" y no se puede elegir
  const RECOGER = CFG.recoger === true;
  if (!RECOGER) {
    $("#eRecoger").disabled = true;
    $("#eDomicilio").checked = true;
    $("#eRecoger").closest(".hm-opt-wrap").classList.add("is-soon");
    $('label[for="eRecoger"]').insertAdjacentHTML("beforeend", `<span class="hm-soon">Próximamente</span>`);
  }

  const esDomicilio = () => !RECOGER || cForm.entrega.value === "domicilio";
  const zonaSel = () => CFG.zonas.find((z) => z.id === $("#cZona").value);
  const soloDigitos = (s) => String(s || "").replace(/\D/g, "");

  // ¿Todavía se puede entregar hoy? (hoy abre y no ha pasado la hora de cierre)
  const atiendeHoyAun = () => {
    const ahora = ahoraBogota();
    const rango = CFG.horario[isoAFecha(ahora.fecha).getUTCDay()];
    return !!rango && ahora.hora < rango[1];
  };

  function actualizarFecha() {
    const encargo = carritoTieneEncargo();
    const hoy = hoyBogota();
    const hoyNo = !encargo && !atiendeHoyAun();
    // Día de descanso (ej. lunes) o ya pasó la hora de cierre
    const motivoHoy = abreEl(hoy) ? "Hoy ya cerramos" : "Hoy no abrimos";
    const min = proximoAbierto(encargo ? sumarDias(hoy, CFG.diasEncargo) : hoyNo ? sumarDias(hoy, 1) : hoy);
    const obligatoria = encargo || hoyNo;
    const max = carrito.map((it) => getProducto(it.id).temporada).filter(Boolean).map((t) => finTemporada(t, hoy)).sort()[0] || "";
    const f = $("#cFecha");
    f.min = min;
    f.max = max;
    f.required = obligatoria;
    $("#fechaOpcional").classList.toggle("d-none", obligatoria);
    $("#fechaAyuda").textContent = encargo
      ? `Tu pedido tiene productos por encargo: la fecha más cercana es el ${fechaLarga(min)}.`
      : hoyNo ? `${motivoHoy}: elige una fecha desde el ${fechaLarga(min)}.`
      : "Déjala vacía si lo quieres para hoy.";
    let error = "";
    if (f.value) {
      if (f.value < min) {
        error = encargo ? `Para productos por encargo elige desde el ${fechaLarga(min)}.`
          : hoyNo ? `${motivoHoy}: elige desde el ${fechaLarga(min)}.`
          : "Elige una fecha desde hoy.";
      } else if (max && f.value > max) {
        error = `Los productos de temporada se entregan hasta el ${fechaLarga(max)}.`;
      } else if (!abreEl(f.value)) {
        error = "Ese día no abrimos, elige otra fecha.";
      }
    }
    f.setCustomValidity(error);
    $("#fechaError").textContent = error || "Elige la fecha de entrega.";
  }

  // Asocia ayudas y errores a cada campo para lectores de pantalla
  function actualizarAria() {
    const validado = cForm.classList.contains("was-validated");
    $$("input:not([type=radio]), select, textarea", cForm).forEach((el) => {
      const malo = validado && !el.disabled && !el.checkValidity();
      el.setAttribute("aria-invalid", malo ? "true" : "false");
      const err = el.parentElement.querySelector(".invalid-feedback");
      const ids = [el.id === "cFecha" ? "fechaAyuda" : "", malo && err ? err.id : ""].filter(Boolean).join(" ");
      if (ids) el.setAttribute("aria-describedby", ids);
      else el.removeAttribute("aria-describedby");
    });
  }

  function actualizarCheckout() {
    actualizarFecha();
    const dom = esDomicilio();
    $$("[data-solo-domicilio]").forEach((el) => {
      el.classList.toggle("d-none", !dom);
      $$("input, select", el).forEach((inp) => (inp.disabled = !dom));
    });
    $$("[data-solo-recoger]").forEach((el) => el.classList.toggle("d-none", dom));

    const efectivo = $("#cPago").value === "Efectivo";
    $("#cambioWrap").classList.toggle("d-none", !efectivo);
    $("#cCambio").disabled = !efectivo;

    const sub = subtotal();
    $("#checkoutDomicilio").textContent = dom ? "Se confirma por WhatsApp" : "No aplica (recoges)";
    $("#checkoutTotalLabel").textContent = dom ? "Total sin domicilio" : "Total";
    $("#checkoutTotal").textContent = money(sub);

    const cambio = +soloDigitos($("#cCambio").value);
    $("#cCambio").setCustomValidity(efectivo && cambio && cambio < sub ? "El valor es menor que el total." : "");

    $("#checkoutResumen").innerHTML = carrito.map((it) => {
      const d = describirItem(it);
      const extra = [d.tamano, d.opcion, ...d.adic].filter(Boolean).join(", ");
      return `<div class="hm-summary-line">
        <span><strong>${Number(it.cantidad)}×</strong> ${esc(nombreLargo(d.p))}${extra ? `<br><small class="text-plum-soft">${esc(extra)}</small>` : ""}</span>
        <span class="text-nowrap">${money(precioUnitario(it) * it.cantidad)}</span>
      </div>`;
    }).join("");
    actualizarAria();
  }

  function prellenarCliente() {
    const c = store.get("hm_cliente", {});
    ["nombre", "telefono", "direccion", "barrio"].forEach((k) => {
      if (typeof c[k] === "string" && c[k] && !cForm[k].value) cForm[k].value = c[k];
    });
    if (typeof c.zona === "string" && CFG.zonas.some((z) => z.id === c.zona) && !$("#cZona").value) $("#cZona").value = c.zona;
  }

  cForm.addEventListener("input", (e) => {
    if (e.target.id === "cTelefono") {
      let tel = soloDigitos(e.target.value);
      if (tel.length > 10 && tel.startsWith("57")) tel = tel.slice(2); // +57 300 ...
      e.target.value = tel.slice(0, 10);
    }
    if (e.target.id === "cCambio") e.target.value = soloDigitos(e.target.value).slice(0, 7);
    actualizarCheckout();
  });
  cForm.addEventListener("change", actualizarCheckout);

  $("#irCheckout").addEventListener("click", () => {
    if (!carrito.length) return;
    mostrarPasoCheckout(true);
    $("#carrito").addEventListener("hidden.bs.offcanvas", () => {
      prellenarCliente();
      actualizarCheckout();
      checkoutModal.show();
    }, { once: true });
    offcanvas.hide();
  });

  let volviendoAlCarrito = false;
  $("#volverCarrito").addEventListener("click", () => {
    volviendoAlCarrito = true;
    checkoutModal.hide();
  });

  function mostrarPasoCheckout(formulario) {
    $("#checkoutPaso").classList.toggle("d-none", !formulario);
    $("#checkoutFoot").classList.toggle("d-none", !formulario);
    $("#checkoutExito").classList.toggle("d-none", formulario);
    $("#checkoutTitulo").textContent = formulario ? "Datos de entrega" : "¡Gracias por tu pedido!";
  }

  function codigoPedido() {
    return "HM-" + Date.now().toString(36).slice(-5).toUpperCase();
  }

  function construirMensaje(datos) {
    const sub = subtotal();
    const L = [];
    L.push(`🧁 *Nuevo pedido · ${CFG.negocio}*`);
    L.push(`Pedido ${datos.codigo}`);
    L.push("");
    L.push(`*Cliente:* ${datos.nombre}`);
    L.push(`*Celular:* ${datos.telefono}`);
    if (esDomicilio()) {
      L.push(`*Entrega:* Domicilio`);
      L.push(`*Dirección:* ${datos.direccion}`);
      L.push(`*Barrio:* ${datos.barrio}`);
      L.push(`*Ciudad:* ${zonaSel().nombre}`);
    } else {
      L.push(`*Entrega:* Recoger (por favor envíenme la ubicación)`);
    }
    L.push(`*Fecha:* ${datos.fecha ? fechaLarga(datos.fecha) : "Hoy, lo antes posible"}`);
    L.push("");
    L.push("*Productos:*");
    carrito.forEach((it, i) => {
      const d = describirItem(it);
      L.push(`${i + 1}. ${it.cantidad}x ${nombreLargo(d.p)}${d.tamano ? ` · ${d.tamano}` : ""} — ${money(precioUnitario(it) * it.cantidad)}`);
      if (d.opcion) L.push(`   ${d.opcion}`);
      if (d.adic.length) L.push(`   + ${d.adic.join(", ")}`);
      if (d.nota) L.push(`   Nota: ${d.nota}`);
    });
    L.push("");
    L.push(`Subtotal: ${money(sub)}`);
    if (esDomicilio()) {
      L.push("Domicilio: por confirmar");
      L.push(`*Total sin domicilio: ${money(sub)}*`);
    } else {
      L.push(`*Total: ${money(sub)}*`);
    }
    if (!preciosConfirmados) L.push("_Precios de referencia: confirmar total._");
    L.push("");
    L.push(`*Pago:* ${datos.pago}${datos.cambio ? ` (paga con ${money(datos.cambio)})` : ""}`);
    if (datos.notas) L.push(`*Notas:* ${datos.notas}`);
    return L.join("\n");
  }

  cForm.addEventListener("submit", (e) => {
    e.preventDefault();
    // La página pudo quedar abierta mientras terminaba una temporada
    const vigentes = carrito.filter((it) => disponible(getProducto(it.id)));
    if (vigentes.length < carrito.length) {
      carrito = vigentes;
      guardar();
      if (carrito.length) actualizarCheckout();
      else checkoutModal.hide();
      toast("Quitamos productos que ya no están disponibles. Revisa tu pedido.");
      return;
    }
    if (!carrito.length) {
      checkoutModal.hide();
      toast("Tu carrito está vacío");
      return;
    }
    actualizarCheckout();
    if (!cForm.checkValidity()) {
      cForm.classList.add("was-validated");
      actualizarAria();
      const inv = cForm.querySelector(":invalid");
      if (inv) inv.focus();
      return;
    }
    const datos = {
      codigo: codigoPedido(),
      nombre: cForm.nombre.value.trim(),
      telefono: cForm.telefono.value.trim(),
      direccion: (cForm.direccion.value || "").trim(),
      barrio: (cForm.barrio.value || "").trim(),
      fecha: $("#cFecha").value,
      pago: $("#cPago").value,
      cambio: $("#cPago").value === "Efectivo" ? +soloDigitos($("#cCambio").value) : 0,
      notas: cForm.notas.value.trim()
    };
    store.set("hm_cliente", {
      nombre: datos.nombre, telefono: datos.telefono, direccion: datos.direccion,
      barrio: datos.barrio, zona: $("#cZona").value
    });

    const url = waUrl(construirMensaje(datos));
    $("#reabrirWa").href = url;
    const win = window.open(url, "_blank");
    if (win) win.opener = null;
    else window.location.href = url;

    cForm.classList.remove("was-validated");
    actualizarAria();
    mostrarPasoCheckout(false);
    $("#checkoutExito").focus();
  });

  $("#nuevoPedido").addEventListener("click", () => {
    // Limpia lo que es propio de cada pedido (los datos del cliente se conservan)
    $("#cFecha").value = "";
    $("#cNotas").value = "";
    $("#cCambio").value = "";
    carrito = [];
    guardar();
    checkoutModal.hide();
    toast("¡Listo! Tu carrito quedó vacío para un nuevo antojo");
  });

  $("#checkoutModal").addEventListener("hidden.bs.modal", () => {
    mostrarPasoCheckout(true);
    if (volviendoAlCarrito) {
      volviendoAlCarrito = false;
      offcanvas.show();
    } else {
      enfocarBotonCarrito();
    }
  });

  /* =====================================================
     Horario, info y extras
     ===================================================== */
  function estadoTienda() {
    const ahora = ahoraBogota();
    const rango = CFG.horario[isoAFecha(ahora.fecha).getUTCDay()];
    const abierto = !!rango && ahora.hora >= rango[0] && ahora.hora < rango[1];
    const el = $("#estadoTienda");
    el.textContent = abierto ? "Abierto ahora" : "Cerrado ahora";
    el.classList.toggle("is-open", abierto);
    el.classList.toggle("is-closed", !abierto);
  }

  function renderInfo() {
    $("#horarioLista").innerHTML = CFG.horarioTexto.map((t) => {
      const [dias, horas] = t.split("·").map((s) => s.trim());
      return `<li><span>${esc(dias)}</span><strong class="text-end text-nowrap">${esc(horas || "")}</strong></li>`;
    }).join("");
    const ciudades = CFG.zonas.map((z) => z.nombre);
    $("#zonasTexto").textContent = window.Intl && Intl.ListFormat
      ? new Intl.ListFormat("es", { type: "conjunction" }).format(ciudades)
      : ciudades.join(", ");
    $("#pagosLista").innerHTML = CFG.metodosPago.map((m) => `<span class="hm-pill">${esc(m)}</span>`).join("");
    $$("[data-precio-min]").forEach((el) => (el.textContent = money(Math.min(...MENU.filter(disponible).map(precioDesde)))));
    $("#anio").textContent = new Date().getFullYear();
    renderRedes();

    const saludo = waUrl(`¡Hola ${CFG.negocio}! 🧁 Quiero hacer una consulta.`);
    $$("[data-wa-general]").forEach((a) => {
      a.href = saludo;
      a.target = "_blank";
      a.rel = "noopener";
    });
    const banner = $("#testBanner");
    if (TEL === NUMERO_PRUEBA) {
      banner.innerHTML = `<i class="bi bi-cone-striped" aria-hidden="true"></i> <strong>Modo prueba:</strong> los pedidos se envían a un WhatsApp de prueba.`;
    } else if (!preciosConfirmados) {
      banner.innerHTML = `<i class="bi bi-info-circle" aria-hidden="true"></i> <strong>Precios de referencia:</strong> te confirmamos el total por WhatsApp.`;
    }
    banner.classList.toggle("d-none", TEL !== NUMERO_PRUEBA && preciosConfirmados);
  }

  const redes = () => (CFG.redes || []).filter((r) => /^https:\/\//.test(r.url));

  function renderRedes() {
    const html = redes().map((r) => `
      <a class="hm-social" href="${esc(r.url)}" target="_blank" rel="noopener" aria-label="${esc(r.nombre)}: @${esc(r.usuario)}">
        <i class="bi bi-${esc(r.id)}" aria-hidden="true"></i><span>@${esc(r.usuario)}</span>
      </a>`).join("");
    // Solo íconos (pantalla "Muy pronto")
    const iconos = redes().map((r) => `
      <a class="hm-pronto-icono" href="${esc(r.url)}" target="_blank" rel="noopener" aria-label="${esc(r.nombre)}: @${esc(r.usuario)}">
        <i class="bi bi-${esc(r.id)}" aria-hidden="true"></i>
      </a>`).join("");
    $$("[data-redes]").forEach((el) => {
      el.innerHTML = el.dataset.redes === "iconos" ? iconos : html;
      el.closest("[data-redes-wrap]")?.classList.toggle("d-none", !html);
    });
  }

  // Datos estructurados (schema.org) para buscadores: negocio, logo, horario y perfiles sociales
  function renderDatosEstructurados() {
    const dias = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const hh = (h) => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;
    const canonical = $('link[rel="canonical"]');
    const imagen = $('meta[property="og:image"]');
    const datos = {
      "@context": "https://schema.org",
      "@type": "Bakery",
      name: CFG.negocio,
      description: $('meta[name="description"]').content,
      url: canonical ? canonical.href : location.href,
      image: imagen ? imagen.content : undefined,
      logo: new URL("assets/img/icono-512.png", canonical ? canonical.href : location.href).href,
      servesCuisine: "Repostería",
      priceRange: "$$",
      address: { "@type": "PostalAddress", addressLocality: CFG.ciudad, addressRegion: "Atlántico", addressCountry: "CO" },
      sameAs: redes().map((r) => r.url),
      openingHoursSpecification: Object.entries(CFG.horario).filter(([, r]) => r).map(([d, r]) => ({
        "@type": "OpeningHoursSpecification", dayOfWeek: dias[d], opens: hh(r[0]), closes: hh(r[1])
      }))
    };
    if (TEL !== NUMERO_PRUEBA) datos.telephone = `+${TEL}`;
    // El nombre del sitio que muestra Google
    const sitio = { "@context": "https://schema.org", "@type": "WebSite", name: CFG.negocio, url: datos.url };
    [datos, sitio].forEach((d) => {
      const s = document.createElement("script");
      s.type = "application/ld+json";
      s.textContent = JSON.stringify(d);
      document.head.appendChild(s);
    });
  }

  let toastInst;
  // Hony salta en el aviso
  if (window.HM_VASO) $("#toastHony").innerHTML = `<svg viewBox="-26 -26 52 52" aria-hidden="true" focusable="false">${window.HM_VASO.hony(0, 0, 23)}</svg>`;
  function toast(msg) {
    $("#toastMsg").textContent = msg;
    const h = $("#toastHony");
    h.classList.remove("is-salta");
    void h.offsetWidth;
    h.classList.add("is-salta");
    toastInst = toastInst || bootstrap.Toast.getOrCreateInstance("#toast");
    toastInst.show();
  }

  // En el menú móvil: cerrar primero y luego desplazarse, para no caer más abajo de la sección
  $$("#navLinks .nav-link").forEach((a) => a.addEventListener("click", (e) => {
    const nav = $("#navLinks");
    // Los enlaces a otra página (ej. el juego) navegan normal
    if (!nav.classList.contains("show") || !a.getAttribute("href").startsWith("#")) return;
    e.preventDefault();
    const destino = document.querySelector(a.hash);
    nav.addEventListener("hidden.bs.collapse", () => {
      if (destino) destino.scrollIntoView({ behavior: suave() });
      history.pushState(null, "", a.hash);
    }, { once: true });
    bootstrap.Collapse.getOrCreateInstance(nav).hide();
  }));

  // Sincroniza el carrito entre pestañas
  window.addEventListener("storage", (e) => {
    if (e.key !== "hm_carrito") return;
    carrito = cargarCarrito();
    renderCarrito();
    if ($("#checkoutModal").classList.contains("show")) actualizarCheckout();
  });

  // Enlace que abre un producto ya armado: #pedir=fresas-con-crema&tamano=12oz&t=f-chocoramo,f-oreo
  function abrirDesdeEnlace() {
    if (!/^#pedir=/.test(location.hash) || document.documentElement.classList.contains("hm-modo-pronto")) return;
    const q = new URLSearchParams(location.hash.slice(1));
    history.replaceState(null, "", location.pathname + location.search);
    const p = getProducto(q.get("pedir"));
    if (!p || !disponible(p)) return;
    $("#menu").scrollIntoView();
    abrirProducto(p.id, { tamano: q.get("tamano"), adiciones: (q.get("t") || "").split(",").filter(Boolean) });
  }

  // Vasito de la invitación al juego
  if (window.HM_VASO && $("#promoVaso")) {
    $("#promoVaso").innerHTML = window.HM_VASO.svg({ grande: true, capas: window.HM_VASO.RECETA, toppings: { oreo: 1 }, orden: ["oreo-0"] }, {});
  }

  /* Init */
  renderProductos();
  renderInfo();
  renderDatosEstructurados();
  renderCarrito();
  estadoTienda();
  setInterval(estadoTienda, 60 * 1000);
  abrirDesdeEnlace();
  window.addEventListener("hashchange", abrirDesdeEnlace);
})();
