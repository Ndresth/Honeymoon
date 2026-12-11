# Honeymoon · Repostería en Barranquilla

Sitio web estático (HTML + Bootstrap 5.3 + JavaScript puro) para una repostería: fresas con crema, paveé, galletas y mini donas, con carrito y envío del pedido por WhatsApp.

Branding lila: el lila del logo (`#c48ebf`), blanco y ciruela (`#4a1f48`) para textos y contornos, con el fondo de ondas del menú impreso. Tipografías Montserrat (títulos y etiquetas) y Nunito (texto).

## Estructura

```
index.html                 Página principal
tratamiento-de-datos.html  Política de tratamiento de datos personales (Ley 1581 de 2012)
juego.html                 Juegos de Hony: "Fresas con crema" y "Galletas al horno"
assets/css/styles.css      Estilos y paleta de marca
assets/js/config.js        WhatsApp, horario, zonas de domicilio, pagos, días de encargo
assets/js/menu.js          Categorías, productos, tamaños y adiciones
assets/js/illustrations.js Ilustraciones SVG de los productos
assets/js/vaso.js          Vaso animado de fresas con crema ("Así va tu vaso" y el juego de fresas)
assets/js/juego.js         Marco común de los juegos (pantallas, clientes, puntos, vidas, niveles, récords, sonido)
assets/js/juego-fresas.js  Juego "Fresas con crema"
assets/js/juego-galletas.js Juego "Galletas al horno"
assets/js/juego-3d.js      Escenas 3D de los juegos (Three.js): cocina, vaso, bandeja y horno
assets/vendor/three/       Three.js 0.170.0 (licencia MIT en LICENSE), solo lo carga juego.html
assets/js/app.js           Lógica: menú, carrito, checkout y mensaje de WhatsApp
assets/js/efectos.js       Animaciones con GSAP y carga de la sección 3D (ver "Efectos y 3D")
assets/js/escena-3d.js     Sección "Juega con tus antojos": Hony y los postres en 3D (Three.js)
assets/img/                Logo (SVG blanco), íconos, imagen para compartir y fotos de los productos (WebP)
assets/img/rastro/         Miniaturas (264×330) de las fotos para el rastro detrás del mouse
assets/fonts/              Montserrat y Nunito (variables, solo latín; licencia OFL en OFL.txt)
assets/vendor/             Bootstrap 5.3.3 y Bootstrap Icons 1.11.3 (copias locales, licencia MIT)
herramientas/              Scripts de mantenimiento: iconos.py y fotos.py (ver "Rendimiento")
assets/vendor/gsap/        GSAP 3.15.1: gsap, ScrollTrigger y SplitText (licencia estándar gratuita en LICENSE.md)
```

Bootstrap, GSAP, Three.js y las fuentes se sirven desde el propio sitio en vez de un CDN: la página no depende de un tercero para funcionar y no se ejecuta código externo (solo el visor de Spline, únicamente si se configura una escena de Spline).

## WhatsApp y precios

En `assets/js/config.js`:

- `whatsapp`: número del negocio con código de país, sin `+` ni espacios (hoy `573001233575`). Si se pone el de prueba `573000000000`, aparece la franja **Modo prueba**.
- `preciosConfirmados`: hoy en `true` (precios del menú oficial). Con `false`, la página muestra la franja **Precios de referencia** y el mensaje de WhatsApp agrega "Precios de referencia: confirmar total".

## Redes sociales

En `assets/js/config.js`, la lista `redes` alimenta los botones de "Síguenos" (sección Cómo pedir) y del pie de página, y los datos estructurados para buscadores (`sameAs`). Cada red lleva `id` (el nombre del ícono de Bootstrap Icons: `instagram`, `tiktok`, `facebook`…), `usuario` y `url` sin parámetros de rastreo.

## Editar el menú

En `assets/js/menu.js`:

- `HM_ADICIONES`: grupos de toppings. Cada grupo tiene `texto` (la frase que sale arriba de los toppings) e `items`. Cada topping lleva `precio` por porción, `max` (porciones máximas por vaso), opcional `limite: { desde, otros }` (desde esa cantidad de ese topping, como máximo `otros` porciones de los demás; `otros: 0` = va solo), `icono` (dibujo de `illustrations.js`: `chocoramo`, `piazza`, `oreo`) y `foto` (si se agrega una foto, reemplaza al ícono). Hoy `fresas`, a $2.000 la porción:
  - Chocoramo, Piazza y Oreo: hasta 2; con 2, van solos (la base ya trae galleta Oreo).
  - Cobertura de chocolate en el vaso: $3.000, máximo 1. Es `independiente: true`: no cuenta para los límites de los demás (se puede pedir con cualquier combinación). En "Así va tu vaso" se dibuja chorreando por las paredes del vaso; en el juego no aparece.
  - Campos opcionales de cada topping: `corto` (nombre en la tarjeta), `detalle` (texto bajo el nombre en el detalle) e `independiente`.
  - Se pueden pedir Chocoramo, Piazza y Oreo a la vez (una porción de cada uno), y la cobertura con cualquier combinación.
- `HM_MENU`: productos del menú (Fresas con crema, Paveé, Galletas, Cookie New York y Mini donas). Campos principales:
  - `tamanos`: con precio y, opcional, `detalle` ("Mediana", "7 mini donitas") y `encargo: true`.
  - `adiciones`: nombre del grupo de toppings que acepta (el cliente suma porciones con + y −; el modal bloquea lo que no cumple los límites y explica por qué).
  - `destacado: true`: tarjeta ancha, con la foto al lado en computador (hoy, Fresas con crema).
  - `eleccion`: una opción incluida en el precio que el cliente debe elegir, como el topping del paveé (Oreo, Untable de Milo o Leche Klim). Si la opción trae `imagen` (y opcional `fotoNota` y `posicion`), la foto del detalle cambia al elegirla; si no, se usa la foto del producto.
  - Paveé: con Oreo o Leche Klim $16.000; con Untable de Milo $20.000 (`precio` en esa opción).
  - Si una opción de `eleccion` trae `precio`, ese es el precio del producto con esa opción (ej. el Untable de Milo del paveé): la tarjeta lista cada opción con su precio, el detalle lo muestra en cada botón y el total cambia al elegir.
  - `categoria`: el producto sale en el contenedor `[data-categoria]` con ese id en vez del menú (hoy no se usa). `aviso`: texto que se muestra en el detalle.
  - `ilustracion` (dibujo SVG de `illustrations.js`: `pave`, `bolsita`, `donas`) o `imagen` (foto). Para fotos reales, guarda la imagen en `assets/img/` y usa `imagen: "assets/img/mi-foto.webp"`. Las fotos de producto son verticales (3:4, fondo lila) y van en WebP de 1200 px de ancho para que carguen rápido; las originales quedan en `assets/img/originales/`.
  - Un tamaño puede tener su propia `imagen`: en el detalle la foto cambia al elegirlo (Fresas con crema: 9 onz y 12 onz).
  - `posicion` (opcional, producto o tamaño): encuadre de la foto, ej. `"center 70%"`, para que el producto no se corte en los marcos más bajos (en celular las fotos van cuadradas).
  - `fotoNota` (opcional): texto sobre la foto, por ejemplo qué topping sale (Paveé: "Foto: con topping de Untable de Milo"; la opción Leche Klim muestra su propia foto).
  - `galeria` (opcional, en el producto, un tamaño o una opción, junto a `imagen`): `[{ imagen, posicion }]` con fotos extra; en el detalle salen miniaturas para pasar de una a otra (ej. Paveé con Oreo: de lado y desde arriba). La tarjeta del menú muestra siempre la foto del producto.
  - Mini donas vienen en dos tamaños: Vaso x4 (4 mini donitas, $8.500, foto `mini-donas-x4.webp`) y Vaso 12 onz (7 mini donitas, $15.000). La tarjeta usa la foto real del vaso de 12 onz con tapa de domo (`mini-donas.webp`, original en `assets/img/originales/mini-donas-vaso.jpg`); en el detalle la foto cambia con el tamaño. El dibujo `donas` sigue disponible en `illustrations.js` por si se quiere volver a usar.
  - `encargo: true`: todo el producto se hace por encargo.
  - `nombreCompleto` (opcional): nombre para el carrito y WhatsApp si el de la tarjeta es corto.
  - `notaPlaceholder`: texto de ejemplo para la nota del producto.
  - `temporada: { desde: "11-01", hasta: "12-31", texto }`: solo se puede pedir en esas fechas (hora de Colombia); fuera de ellas sale como "Próximamente".
  - `disponible: false`: se muestra como "Próximamente" y no se puede pedir.

La tarjeta de cada producto muestra, como el menú impreso, los tamaños con su precio y los toppings.

Recoger está habilitado (`recoger: true` en `config.js`), sin publicar la dirección: al elegir "Recoger" el pedido no pide dirección, barrio ni ciudad, muestra el texto de `puntoRecogida` ("Te enviamos la ubicación por WhatsApp…"), el total no lleva domicilio y el mensaje dice "*Entrega:* Recoger (por favor envíenme la ubicación)". Con `recoger: false` la opción sale como **Próximamente**.

Las ciudades de domicilio (`zonas`: hoy Barranquilla y Soledad), el horario (hoy martes a domingo de 1:30 a 7:15 p. m. y lunes de descanso, `1: null`; las horas van en decimal, 13.5 = 1:30 p. m.), los métodos de pago y `diasEncargo` (anticipación mínima para productos por encargo, por defecto 2) están en `config.js`. El valor del domicilio no se publica: el cliente elige su ciudad, escribe su barrio y se le confirma por WhatsApp.

## Así va tu vaso

Un producto con `armar` (hoy Fresas con crema) muestra en el detalle un vaso dibujado (`vaso.js`) que se llena capa por capa al abrir (`armar.receta`), crece al pasar de 9 a 12 onz y recibe cada topping que el cliente agrega (se dibuja con el `icono` del topping). En celulares altos se queda fijo arriba mientras se eligen los toppings. Al agregar al carrito, Hony salta en el aviso.

Un enlace como `./#pedir=fresas-con-crema&tamano=12oz&t=f-chocoramo,f-oreo` abre ese producto ya armado (el tamaño y los toppings se validan con los límites del menú). Lo usa el juego.

## Efectos y 3D

`efectos.js` se carga con `defer` después de `app.js` y no toca el menú, el carrito ni el pedido.

- **GSAP 3.15.1** (`assets/vendor/gsap/`; desde 2025 todos sus plugins son gratis, también para uso comercial):
  - Inicio: entra el logo con rebote, el título aparece palabra por palabra (SplitText) y luego el texto, los botones y los beneficios. Al bajar, el logo se queda un poco atrás (parallax).
  - Títulos de sección: se revelan letra por letra cuando llegan a la pantalla (SplitText + ScrollTrigger). Tarjetas del menú, pasos, horario y bloques entran con un deslizamiento suave. Solo se esconde lo que está más abajo de la pantalla al cargar, así nada se queda oculto.
  - Cinta de productos: se mueve con GSAP y acelera y cambia de sentido según la velocidad del scroll.
  - Barra de progreso de lectura arriba de la página.
  - Solo con mouse (computador): tarjetas del menú que se inclinan en 3D con un brillo que sigue al cursor, botones magnéticos (inicio, juego y WhatsApp) y un rastro de fotos de los productos detrás del cursor en el inicio (`assets/img/rastro/`, se descargan la primera vez que el mouse pasa por ahí).
  - Mientras carga GSAP, el texto del inicio espera oculto (clase `hm-fx-espera` en `<html>`); si el script fallara, aparece solo a los 2,5 s.
  - Estos efectos de componentes "premium" (rastro de imágenes, inclinación con brillo, botones magnéticos, cinta con velocidad) están hechos a mano con GSAP: no se usa código de librerías de React como Skiper UI.
- **Juega con tus antojos** (sección `#antojos-3d`, `escena-3d.js`): escena interactiva al estilo de Spline hecha con Three.js (el mismo de los juegos), en estilo caricatura con contorno ciruela. Hony y los postres (vaso de fresas con crema con su sticker, fresa, mini dona de chocolate con chispitas, cookie New York y galletas mini) flotan; se pueden agarrar con el mouse o el dedo y lanzar: vuelven a su puesto con rebote y chocan entre ellos. Arrastrar el fondo gira la escena; Hony mira hacia el mouse. Tocar un postre lo hace saltar y muestra una ficha con "Ver en el menú" (abre el producto). Los botones de la izquierda abren cada producto y hacen saltar su postre. La escena se descarga solo cuando la sección se acerca a la pantalla, se pausa fuera de la vista y si el navegador no tiene WebGL 2 queda el logo con un aviso. En celular el lienzo deja pasar el scroll vertical.
- **Escena de Spline (opcional)**: para usar una escena propia hecha en [spline.design](https://spline.design), en el editor ve a Export → Code → Web Content, copia la URL que termina en `.splinecode` y pégala en `config.js` → `spline.escena`. Entonces la sección muestra esa escena con el visor oficial de Spline (se descarga de unpkg.com) en vez de la de Three.js; si el visor no carga, vuelve a la de Three.js. Para que los objetos se puedan arrastrar, agrégales en Spline el evento "Drag".
- **Reducir movimiento**: si el teléfono o computador tiene activado "reducir movimiento", no hay animaciones de GSAP y la escena 3D queda quieta (solo se mueve cuando la tocas). En modo "Muy pronto" no se carga nada de esto.

## Juegos de Hony

`juego.html`, enlazado desde el menú, la barra de navegación y el pie de página. Abre con la lista de juegos; `juego.html#fresas` y `juego.html#galletas` van directo a cada uno. Se ven en 3D con Three.js (`juego-3d.js`, estilo caricatura con sombreado por escalones y contornos ciruela): cocina con mesón, repisa y logo; el vaso gira, las capas se llenan y los toppings caen; la bandeja entra al horno, la puerta se abre y adentro se prende la luz mientras las galletas se doran. Si el navegador no tiene WebGL 2, los juegos usan sus dibujos 2D y funcionan igual. Los dos comparten el marco de `juego.js`: llegan clientes dibujados (cambian de cara según su paciencia) con un ticket del pedido y su barra de paciencia; hay 3 vidas, racha, puntos (más por rapidez, racha y nivel), confeti, sonido que se puede apagar (`hm_juego_sonido`) y un récord por juego guardado en el navegador. Cada 3 pedidos la dificultad sube sola, sin avisar, y cada nivel da menos tiempo. Al terminar, "Pedirlo de verdad" abre la tienda con lo último que entregó.

- **Fresas con crema** (`juego-fresas.js`): poner el vaso del tamaño pedido, armar las capas en orden (1 crema → 2 fresas → 3 salsas → 4 Oreo) y agregar los toppings. En cada pedido los botones de las capas cambian de lugar, pero cada uno conserva su número; desde el nivel 3 también se mueven los toppings. Los pedidos salen de `menu.js` (tamaños, toppings, precios y límites reales). Récord en `hm_juego_record`.
- **Galletas al horno** (`juego-galletas.js`): poner el papel, una masa en cada punto que marca el papel (los puntos salen en lugares al azar; tocar fuera quita 2 segundos), meter la bandeja al horno, ponerlo a la temperatura del pedido y sacar las galletas cuando la aguja esté en "Doradas". Más caliente hornea más rápido. La dificultad sube en cada nivel (`dificultad(nivel)`): una galleta más (de 4 hasta 14), puntos más pequeños, menos tiempo, zona dorada más angosta y horno más rápido; desde el nivel 3 el horno va de 5 en 5 grados, desde el 5 las marcas del papel se borran a los 3 segundos (hay que memorizarlas), desde el 6 hay temperaturas de 150 a 210 °C y desde el 7 las marcas se borran a los 1,8 segundos. Récord en `hm_juego_galletas_record`.

Para agregar otro juego: un archivo que llame a `HM_JUEGO.registrar({ id, nombre, kicker, descripcion, pasos, claveRecord, portada, preparar, crearPedido, iniciar, pintarControles, detener, primerControl, tiendaInicial })` (ver los dos juegos) y su `<script>` en `juego.html`.

## Modo "Muy pronto"

En `config.js`, `mantenimiento: true` muestra solo la pantalla "Estamos endulzando la tienda" (logo, Instagram, TikTok y WhatsApp). No se borra nada: el menú, el carrito y el resto siguen en la página, ocultos, y vuelven con `mantenimiento: false`. Mientras está activo, `https://honeymoonreposteria.com/?tienda` muestra la tienda completa (para revisarla antes de abrir). Hoy está **apagado** (tienda abierta). La pantalla "Muy pronto" va en un `<template>`: solo entra en la página con `mantenimiento: true`, así con la tienda abierta Google no lee "Muy pronto" (la página tiene un solo `h1`, el de la tienda).

### Google

`robots.txt` permite leer todo el sitio y apunta a `sitemap.xml` (tienda, juegos y tratamiento de datos). Si Google muestra un texto viejo (por ejemplo "Muy pronto"), en Search Console: Inspección de URLs → `https://honeymoonreposteria.com/` → Probar URL publicada → Solicitar indexación; y en Sitemaps, enviar `sitemap.xml`. Google tarda de unos días a un par de semanas en actualizar el resultado.

## Tratamiento de datos

`tratamiento-de-datos.html` explica, según la Ley 1581 de 2012, para qué se usan los datos del pedido y dónde quedan: la página no tiene servidor, los datos de entrega se guardan solo en el navegador del cliente (`hm_cliente` y `hm_carrito` en `localStorage`; los juegos guardan además sus récords y la preferencia de sonido (`hm_juego_record`, `hm_juego_galletas_record`, `hm_juego_sonido`)) y llegan al negocio únicamente por WhatsApp. No usa cookies (ni de rastreo ni de publicidad), así que no necesita aviso de cookies; si se agrega Google Analytics o un píxel de publicidad, habría que agregar ese aviso. Tiene un botón para borrarlos del dispositivo. Se enlaza desde el pie de página y desde el formulario del pedido ("Al enviar tu pedido aceptas…"). Si cambia lo que se pide o cómo se guarda, actualiza ese texto y la fecha de "Última actualización".

## Cómo funciona el pedido

1. El cliente elige producto, tamaño, toppings, notas y cantidad.
2. El carrito se guarda en el navegador (`localStorage`), así no se pierde si recarga la página.
3. En "Finalizar pedido" llena nombre, celular, dirección, barrio, ciudad, fecha de entrega y método de pago. Si el carrito tiene productos por encargo, la fecha es obligatoria y no deja elegir antes de `diasEncargo` días ni días cerrados.
4. Se abre `https://wa.me/<número>?text=...` con el pedido formateado: código de pedido, datos del cliente, fecha, productos con tamaño/topping/adiciones/notas, subtotal, total (sin domicilio, que queda "por confirmar") y forma de pago.

## Rendimiento

Medido con Lighthouse en celular (el mismo método de PageSpeed Insights):

- **Fuentes propias** (`assets/fonts/`): Montserrat y Nunito se sirven desde el sitio y se precargan en el `<head>`, sin esperar el CSS de Google Fonts.
- **Íconos recortados**: de Bootstrap Icons solo van los que usa el sitio (fuente de 4 KB en vez de 130 KB y unas reglas dentro de `styles.css` en vez de un CSS de 85 KB). Si agregas un ícono nuevo (`class="bi bi-algo"`), corre `python3 herramientas/iconos.py` (necesita `pip install fonttools brotli`). Si no, el ícono sale en blanco. Si el ícono se arma con una variable (como las redes de `config.js`), agrégalo a `EXTRA` en ese script; ya incluye Facebook, YouTube, X, Threads y Pinterest.
- **Fotos livianas**: cada foto de producto tiene versiones de 480 y 800 px (`nombre-480.webp`, `nombre-800.webp`) y el navegador baja la que necesita la pantalla. Si agregas o cambias una foto en `assets/img/`, corre `python3 herramientas/fotos.py` (necesita `pip install pillow`). Una foto sin versiones igual se ve, solo que pesa más.
- **El logo del inicio se ve desde el primer momento** (es lo más grande de la pantalla, el LCP). GSAP solo le da un rebote al cargar.
- **Scripts con `defer`**: se descargan sin frenar el primer pintado y se ejecutan en el mismo orden.

## Ver en local

No necesita compilación. Abre `index.html` en el navegador o sirve la carpeta:

```bash
npx http-server -p 8080
```

## Publicar

Es 100 % estático: no necesita servidor, base de datos ni comando de build. Se publica con **GitHub Pages** (rama `master`, carpeta raíz) en **https://honeymoonreposteria.com** (dominio registrado en Hostinger). Cada merge a `master` se publica solo.

- `CNAME` (raíz del repo) contiene el dominio; no lo borres o GitHub Pages deja de servir el dominio propio.
- `canonical`, `og:url` y `og:image` en `index.html` apuntan al dominio (vista previa al compartir por WhatsApp y buscadores).
- Íconos: `favicon.ico` (raíz), `assets/img/icono.svg`, `icono-192.png`, `icono-180.png` (Apple) e `icono-512.png` (logo en los datos para Google). Si cambias el logo, usa nombres de archivo nuevos: Google y WhatsApp guardan la imagen por su dirección.

### Google

Google actualiza el logo y la vista previa cuando vuelve a rastrear la página, y puede tardar días o semanas. Para pedírselo antes: [Google Search Console](https://search.google.com/search-console) → agregar propiedad **Dominio** `honeymoonreposteria.com` → verificar con el registro `TXT` que da Google (en Hostinger, igual que el de GitHub) → **Inspección de URLs** → `https://honeymoonreposteria.com/` → **Solicitar indexación**.

DNS en Hostinger (*hPanel → Dominios → Portafolio de dominios → el dominio → DNS / Nameservers → Registros DNS*). Antes, borrar los registros `A` de `@` y el `CNAME` de `www` que Hostinger crea por defecto:

| Tipo | Host | Valor |
|---|---|---|
| A | `@` | `185.199.108.153` |
| A | `@` | `185.199.109.153` |
| A | `@` | `185.199.110.153` |
| A | `@` | `185.199.111.153` |
| CNAME | `www` | `ndresth.github.io.` |
| TXT | `_github-pages-challenge-ndresth` | valor que da GitHub en *Settings → Pages → Add a domain* (perfil) |

Sin registros comodín (`*`). Después de propagar: repo → *Settings → Pages* → **Enforce HTTPS**.
