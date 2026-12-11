#!/usr/bin/env python3
"""
Versiones livianas de las fotos de productos (assets/img/*.webp) para celulares.

Por cada foto crea nombre-480.webp y nombre-800.webp (sin tocar la original) y escribe la lista
de anchos dentro de assets/js/app.js, entre las marcas FOTOS:INICIO / FOTOS:FIN. Con eso cada
<img> lleva srcset y el navegador baja solo el tamaño que necesita la pantalla.

Cuándo correrlo: cada vez que agregues o cambies una foto de producto.
    pip install pillow
    python3 herramientas/fotos.py

Una foto que no esté en la lista se sigue viendo normal (sin versiones chicas).
"""
import json
import pathlib
import re

from PIL import Image

RAIZ = pathlib.Path(__file__).resolve().parent.parent
CARPETA = RAIZ / "assets/img"
APP = RAIZ / "assets/js/app.js"
ANCHOS = (480, 800)
CALIDAD = 80
INICIO = "/* FOTOS:INICIO"
FIN = "/* FOTOS:FIN */"
VARIANTE = re.compile(r"-(%s)$" % "|".join(map(str, ANCHOS)))


def main():
    tabla = {}
    for foto in sorted(CARPETA.glob("*.webp")):
        if VARIANTE.search(foto.stem):
            continue
        with Image.open(foto) as im:
            ancho, alto = im.size
            hechos = []
            for w in ANCHOS:
                if w >= ancho:
                    continue
                destino = foto.with_name(f"{foto.stem}-{w}.webp")
                if not destino.exists() or destino.stat().st_mtime < foto.stat().st_mtime:
                    im.convert("RGB").resize((w, round(alto * w / ancho)), Image.LANCZOS).save(destino, "WEBP", quality=CALIDAD, method=6)
                # Si casi pesa lo mismo que la original no vale la pena: se descarta
                if destino.stat().st_size > foto.stat().st_size * .8:
                    destino.unlink()
                    continue
                hechos.append(w)
                print(f"{destino.relative_to(RAIZ)}  {destino.stat().st_size // 1024} KB")
        if hechos:
            tabla[f"assets/img/{foto.name}"] = hechos + [ancho]

    # Borra versiones de fotos que ya no existen
    for v in CARPETA.glob("*.webp"):
        m = VARIANTE.search(v.stem)
        if m and not v.with_name(v.stem[: m.start()] + ".webp").exists():
            v.unlink()

    bloque = (
        f"{INICIO} · generado por herramientas/fotos.py, no editar a mano. Anchos en px; el último es la original */\n"
        f"  const ANCHOS_FOTO = {json.dumps(tabla, separators=(', ', ': '))};\n"
        f"  {FIN}"
    )
    js = APP.read_text(encoding="utf-8")
    if INICIO not in js:
        raise SystemExit(f"No encuentro la marca {INICIO} en {APP.relative_to(RAIZ)}")
    js = re.sub(re.escape(INICIO) + r".*?" + re.escape(FIN), lambda _: bloque, js, flags=re.S)
    APP.write_text(js, encoding="utf-8")
    print(f"{len(tabla)} fotos con versiones livianas → {APP.relative_to(RAIZ)}")


if __name__ == "__main__":
    main()
