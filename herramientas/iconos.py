#!/usr/bin/env python3
"""
Íconos livianos de Bootstrap Icons para Honeymoon.

El paquete completo trae ~2.000 íconos (CSS de 85 KB + fuente de 130 KB) y el sitio usa unos 40.
Este script busca qué íconos se usan (clases "bi-..." en los .html, .js y .css del sitio),
recorta la fuente a solo esos y escribe sus reglas dentro de assets/css/styles.css,
entre las marcas ICONOS:INICIO / ICONOS:FIN.

Cuándo correrlo: cada vez que agregues un ícono nuevo (class="bi bi-algo").
    pip install fonttools brotli
    python3 herramientas/iconos.py

Si un ícono se arma con una variable (ej. bi-${red.id}), agrégalo a EXTRA.
"""
import hashlib
import pathlib
import re
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

RAIZ = pathlib.Path(__file__).resolve().parent.parent
VENDOR = RAIZ / "assets/vendor/bootstrap-icons"
CSS_COMPLETO = VENDOR / "bootstrap-icons.min.css"
FUENTE_COMPLETA = VENDOR / "fonts/bootstrap-icons.woff2"
ESTILOS = RAIZ / "assets/css/styles.css"
INICIO = "/* ICONOS:INICIO"
FIN = "/* ICONOS:FIN */"

# Íconos que el código arma con variables y no aparecen escritos completos
EXTRA = {
    "volume-up-fill", "volume-mute-fill",                                 # botón de sonido del juego
    "instagram", "tiktok", "facebook", "youtube", "twitter-x", "threads",  # redes de config.js
    "pinterest", "whatsapp",
}


def usados():
    nombres = set(EXTRA)
    for ext in ("*.html", "*.js", "*.css"):
        for f in RAIZ.rglob(ext):
            if any(p in f.parts for p in ("vendor", "node_modules", "herramientas")) or f == ESTILOS:
                continue
            nombres |= set(re.findall(r"\bbi-([a-z0-9]+(?:-[a-z0-9]+)*)", f.read_text(encoding="utf-8", errors="ignore")))
    # styles.css: solo lo que está fuera del bloque generado
    texto = ESTILOS.read_text(encoding="utf-8")
    texto = re.sub(re.escape(INICIO) + r".*?" + re.escape(FIN), "", texto, flags=re.S)
    nombres |= set(re.findall(r"\.bi-([a-z0-9]+(?:-[a-z0-9]+)*)", texto))
    return nombres


def main():
    css = CSS_COMPLETO.read_text(encoding="utf-8")
    codigos = {n: c for n, c in re.findall(r'\.bi-([a-z0-9-]+)::before\{content:"\\([0-9a-f]+)"\}', css)}
    base = re.search(r'\.bi::before,\[class\*=" bi-"\]::before,\[class\^=bi-\]::before\{[^}]+\}', css).group(0)

    pedidos = usados()
    faltan = sorted(n for n in pedidos if n not in codigos)
    # Prefijos sueltos (ej. "volume" de bi-volume-${...}) no son íconos: se avisan y se ignoran
    if faltan:
        print("Aviso: no existen en Bootstrap Icons (se ignoran):", ", ".join(faltan))
    nombres = sorted(n for n in pedidos if n in codigos)

    opciones = subset.Options()
    opciones.flavor = "woff2"
    opciones.layout_features = []
    opciones.name_IDs = ["*"]
    opciones.notdef_outline = True
    fuente = TTFont(FUENTE_COMPLETA, recalcTimestamp=False)  # sin fecha nueva: misma entrada, mismo archivo
    sub = subset.Subsetter(opciones)
    sub.populate(unicodes=[int(codigos[n], 16) for n in nombres])
    sub.subset(fuente)
    tmp = VENDOR / "fonts/_tmp.woff2"
    fuente.flavor = "woff2"
    fuente.save(tmp)
    datos = tmp.read_bytes()
    huella = hashlib.sha1(datos).hexdigest()[:8]
    destino = VENDOR / f"fonts/bootstrap-icons-hm-{huella}.woff2"
    for viejo in (VENDOR / "fonts").glob("bootstrap-icons-hm-*.woff2"):
        if viejo != destino:
            viejo.unlink()
    tmp.replace(destino)

    reglas = "\n".join(f'.bi-{n}::before{{content:"\\{codigos[n]}"}}' for n in nombres)
    bloque = (
        f"{INICIO} · generado por herramientas/iconos.py, no editar a mano.\n"
        f"   Bootstrap Icons v1.11.3 (MIT, https://icons.getbootstrap.com): {len(nombres)} íconos de ~2.000 */\n"
        "@font-face{font-display:block;font-family:bootstrap-icons;"
        f'src:url("../vendor/bootstrap-icons/fonts/{destino.name}") format("woff2")}}\n'
        f"{base}\n{reglas}\n{FIN}"
    )
    estilos = ESTILOS.read_text(encoding="utf-8")
    if INICIO in estilos:
        estilos = re.sub(re.escape(INICIO) + r".*?" + re.escape(FIN), lambda _: bloque, estilos, flags=re.S)
    else:
        estilos = estilos.rstrip("\n") + "\n\n" + bloque + "\n"
    ESTILOS.write_text(estilos, encoding="utf-8")
    print(f"{len(nombres)} íconos → {destino.relative_to(RAIZ)} ({len(datos) / 1024:.1f} KB)")


if __name__ == "__main__":
    sys.exit(main())
