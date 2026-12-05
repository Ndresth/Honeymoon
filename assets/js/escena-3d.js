/* =========================================================
   Honeymoon · Antojos en 3D (Three.js, assets/vendor/three)
   Escena interactiva al estilo de Spline: Hony y los postres flotan sobre un fondo lila.
   - Arrastra un postre (mouse o dedo) y suéltalo para lanzarlo: vuelve a su puesto con rebote
     y choca con los demás.
   - Arrastra el fondo para girar toda la escena.
   - Toca un postre: salta y sale una ficha con "Ver en el menú" (app.js abre el producto con [data-open]).
   La carga efectos.js cuando la sección se acerca a la pantalla. Sin WebGL queda el póster.
   Estilo caricatura como los juegos: sombreado por escalones y contorno ciruela.
   ========================================================= */
import * as THREE from "../vendor/three/three.module.min.js";

const reducido = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function soporta() {
  try { return !!document.createElement("canvas").getContext("webgl2"); } catch (e) { return false; }
}

/* ---------- Azar con semilla (la escena sale igual siempre) ---------- */
function azar(semilla) {
  let s = semilla >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/* ---------- Sombreado ---------- */
const TOON_V = `
varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec3 vCol;
void main(){
  vec3 p = position; vec3 n = normal;
  #ifdef USE_INSTANCING
    p = (instanceMatrix * vec4(p, 1.0)).xyz; n = mat3(instanceMatrix) * n;
  #endif
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * n); vV = normalize(-mv.xyz); vUv = uv;
  #ifdef USE_COLOR
    vCol = color;
  #else
    vCol = vec3(1.0);
  #endif
  gl_Position = projectionMatrix * mv;
}`;
// Sombreado 3D suave (estilo "clay" de Spline): degradado de luz, luz de cielo y piso,
// relleno cálido, brillo pequeño con caída suave y luz de borde. Sin manchas planas.
const TOON_F = `
uniform vec3 uColor; uniform vec3 uShade; uniform float uSpec; uniform float uOpacity;
uniform sampler2D uMap; uniform float uHasMap; uniform float uAlphaTest;
varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec3 vCol;
void main(){
  vec3 V = normalize(vV);
  vec3 n = normalize(vN); n = faceforward(n, -V, n);
  vec4 base = vec4(uColor * vCol, 1.0);
  if (uHasMap > 0.5) { base = texture2D(uMap, vUv); if (base.a < uAlphaTest) discard; }
  vec3 L = normalize(vec3(-0.45, 0.72, 0.55));
  vec3 L2 = normalize(vec3(0.75, 0.1, 0.45));
  // Luz principal envolvente (half-lambert): pasa de luz a sombra en degradado
  float d = clamp(dot(n, L) * 0.5 + 0.5, 0.0, 1.0);
  d = d * d;
  // Luz de cielo (arriba, blanca) y de piso (abajo, ciruela): da volumen
  vec3 amb = mix(uShade * 0.55, vec3(1.0, 0.97, 1.0), n.y * 0.5 + 0.5);
  vec3 col = base.rgb * (amb * 0.42 + d * 0.78);
  col += base.rgb * vec3(1.0, 0.93, 0.95) * max(dot(n, L2), 0.0) * 0.14;
  // Brillo: pequeño y suave (más pulido = más chico y fuerte)
  float gloss = mix(10.0, 110.0, uSpec);
  float ks = uSpec * uSpec * 0.6;
  float nh = max(dot(n, normalize(L + V)), 0.0);
  col += vec3(1.0) * pow(nh, gloss) * ks * smoothstep(0.0, 0.2, dot(n, L));
  // Luz de borde lila
  float fr = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  col += vec3(1.0, 0.9, 1.0) * fr * (0.1 + 0.18 * d);
  gl_FragColor = vec4(col, base.a * uOpacity);
  #include <colorspace_fragment>
}`;
const VIDRIO_F = `
varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec3 vCol;
void main(){
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 V = normalize(vV);
  float fr = pow(1.0 - abs(dot(n, V)), 2.5);
  vec3 L = normalize(vec3(-0.45, 0.72, 0.55));
  float sp = pow(max(dot(n, normalize(L + V)), 0.0), 140.0);
  gl_FragColor = vec4(vec3(1.0), clamp(0.03 + fr * 0.5 + sp * 0.75, 0.0, 1.0));
  #include <colorspace_fragment>
}`;
const CONTORNO_V = `
attribute vec3 onormal; uniform float uW;
void main(){
  vec3 p = position + onormal * uW;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const CONTORNO_F = `uniform vec3 uColor;
void main(){
  gl_FragColor = vec4(uColor, 1.0);
  #include <colorspace_fragment>
}`;
const SOMBRA = new THREE.Color(0.62, 0.52, 0.78);
const CIRUELA = "#3a1838";

const mats = new Map();
function toon(color, { brillo = 0.25, vertexColors = false, opacidad = 1 } = {}) {
  const k = [color, brillo, vertexColors, opacidad].join("|");
  if (!mats.has(k)) {
    mats.set(k, new THREE.ShaderMaterial({
      vertexShader: TOON_V, fragmentShader: TOON_F, vertexColors, side: THREE.DoubleSide,
      transparent: opacidad < 1, depthWrite: opacidad >= 1,
      uniforms: {
        uColor: { value: new THREE.Color(color) }, uShade: { value: SOMBRA }, uSpec: { value: brillo },
        uOpacity: { value: opacidad }, uMap: { value: null }, uHasMap: { value: 0 }, uAlphaTest: { value: 0 }
      }
    }));
  }
  return mats.get(k);
}
function toonMapa(mapa) {
  return new THREE.ShaderMaterial({
    vertexShader: TOON_V, fragmentShader: TOON_F, transparent: true, side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color("#ffffff") }, uShade: { value: SOMBRA }, uSpec: { value: .2 },
      uOpacity: { value: 1 }, uMap: { value: mapa }, uHasMap: { value: 1 }, uAlphaTest: { value: .4 }
    }
  });
}
const VIDRIO = new THREE.ShaderMaterial({ vertexShader: TOON_V, fragmentShader: VIDRIO_F, transparent: true, depthWrite: false, side: THREE.DoubleSide });

// Contorno (casco invertido con normales suavizadas), como el Line Art de Blender
function normalesSuaves(geo) {
  if (geo.attributes.onormal) return;
  const p = geo.attributes.position, n = geo.attributes.normal;
  const mapa = new Map(), out = new Float32Array(p.count * 3);
  const clave = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
  for (let i = 0; i < p.count; i++) {
    const k = clave(i), v = mapa.get(k) || [0, 0, 0];
    v[0] += n.getX(i); v[1] += n.getY(i); v[2] += n.getZ(i);
    mapa.set(k, v);
  }
  for (let i = 0; i < p.count; i++) {
    const v = mapa.get(clave(i)), l = Math.hypot(v[0], v[1], v[2]) || 1;
    out[i * 3] = v[0] / l; out[i * 3 + 1] = v[1] / l; out[i * 3 + 2] = v[2] / l;
  }
  geo.setAttribute("onormal", new THREE.BufferAttribute(out, 3));
}
function contornear(raiz, grosor = .03) {
  raiz.updateMatrixWorld(true);
  const lista = [];
  raiz.traverse((m) => { if (m.isMesh && !m.userData.esContorno) lista.push(m); });
  const escala = new THREE.Vector3();
  for (const m of lista) {
    if (m.isInstancedMesh || m.userData.sinContorno || m.userData.conContorno || m.material.transparent) continue;
    m.geometry.computeBoundingSphere();
    m.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), escala);
    const e = Math.max(escala.x, escala.y, escala.z);
    if (m.geometry.boundingSphere.radius * e < .1) continue;
    normalesSuaves(m.geometry);
    // ¿Las normales apuntan hacia adentro? (pasa con algunos perfiles torneados)
    const pp = m.geometry.attributes.position, nn = m.geometry.attributes.normal, c = m.geometry.boundingSphere.center;
    let suma = 0;
    for (let i = 0; i < pp.count; i += 7) suma += (pp.getX(i) - c.x) * nn.getX(i) + (pp.getY(i) - c.y) * nn.getY(i) + (pp.getZ(i) - c.z) * nn.getZ(i);
    const adentro = suma < 0;
    const casco = new THREE.Mesh(m.geometry, new THREE.ShaderMaterial({
      vertexShader: CONTORNO_V, fragmentShader: CONTORNO_F, side: adentro ? THREE.FrontSide : THREE.BackSide,
      uniforms: { uW: { value: grosor / e * (adentro ? -1 : 1) }, uColor: { value: new THREE.Color(CIRUELA) } }
    }));
    casco.userData.esContorno = true;
    casco.renderOrder = m.renderOrder - 1;
    m.userData.conContorno = true;
    m.add(casco);
  }
  return raiz;
}

/* ---------- Ayudas de modelado ---------- */
function perfil(pts, n = 60) {
  const curva = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, "centripetal");
  return curva.getPoints(n).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
}
function radioEn(pts2, y) {
  for (let i = 0; i < pts2.length - 1; i++) {
    const a = pts2[i], b = pts2[i + 1];
    if ((a.y - y) * (b.y - y) <= 0 && a.y !== b.y) return a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y);
  }
  return 0;
}
// Punto sobre una superficie torneada con su normal (para semillas, puntos, stickers…)
function sobreSuperficie(pts2, y, phi, dy = .01) {
  const r = radioEn(pts2, y), dr = (radioEn(pts2, y + dy) - radioEn(pts2, y - dy)) / (2 * dy);
  return {
    pos: new THREE.Vector3(r * Math.sin(phi), y, r * Math.cos(phi)),
    nrm: new THREE.Vector3(Math.sin(phi), -dr, Math.cos(phi)).normalize()
  };
}
function instancias(geo, mat, lista) {
  const im = new THREE.InstancedMesh(geo, mat, lista.length);
  const d = new THREE.Object3D();
  lista.forEach(({ pos, nrm, esc = [1, 1, 1], giro = 0 }, i) => {
    d.position.copy(pos); d.up.set(0, 1, 0); d.lookAt(pos.clone().add(nrm)); d.rotateZ(giro);
    d.scale.set(esc[0], esc[1], esc[2]); d.updateMatrix(); im.setMatrixAt(i, d.matrix);
  });
  return im;
}

/* ---------- Modelos (cada uno mide ~2 unidades) ---------- */
function hony() {
  const g = new THREE.Group();
  const PS = perfil([[0, 1.25], [.5, 1.2], [.92, .98], [1.2, .62], [1.3, .3], [1.24, .12], [1.02, .05], [.6, .03], [0, .03]], 36);
  g.add(new THREE.Mesh(new THREE.LatheGeometry(PS, 48), toon("#c48ebf", { brillo: .75 })));
  const puntos = [[1.1, .2, .2], [.95, -1, .17], [.75, 1.3, .16], [.5, .6, .13], [.6, -.4, .12], [1.15, 2.4, .18], [.9, -2.2, .15], [.35, -1.6, .11], [1.15, -2.9, .14]];
  // Puntos blancos en relieve (domos), no calcomanías planas
  g.add(instancias(new THREE.SphereGeometry(.2, 18, 10).scale(1, 1, .42), toon("#fff8fd", { brillo: .55 }),
    puntos.map(([y, phi, t]) => { const r = sobreSuperficie(PS, y, phi); return { pos: r.pos.addScaledVector(r.nrm, .004), nrm: r.nrm, esc: [t / .2, t / .2, 1] }; })));
  const PC = perfil([[0, -1], [.5, -1], [.7, -.88], [.78, -.45], [.73, -.02], [.62, .08], [0, .08]], 28);
  g.add(new THREE.Mesh(new THREE.LatheGeometry(PC, 40), toon("#fff1e2", { brillo: .3 })));
  const enCara = (x, y, sobre = 0) => { const r = radioEn(PC, y); return new THREE.Vector3(x, y, Math.sqrt(Math.max(0, r * r - x * x)) + sobre); };
  const ciruela = toon("#4a1f48", { brillo: .6 });
  for (const s of [-1, 1]) {
    const ojo = new THREE.Mesh(new THREE.TorusGeometry(.1, .028, 8, 24, Math.PI), ciruela);
    ojo.position.copy(enCara(.25 * s, -.34, .005)); ojo.lookAt(ojo.position.clone().add(new THREE.Vector3(.3 * s, 0, 1)));
    ojo.userData.sinContorno = true; g.add(ojo);
    const mej = new THREE.Mesh(new THREE.SphereGeometry(.11, 16, 10).scale(1.2, .6, .25), toon("#ff8fb0", { opacidad: .55 }));
    mej.position.copy(enCara(.43 * s, -.5)); mej.lookAt(mej.position.clone().add(new THREE.Vector3(.6 * s, 0, 1))); g.add(mej);
    const brazo = new THREE.Mesh(new THREE.CapsuleGeometry(.12, .2, 6, 14), toon("#fff1e2", { brillo: .3 }));
    brazo.position.set(.82 * s, -.62, .12); brazo.rotation.z = .7 * s; g.add(brazo);
  }
  // Boca 3D: media lenteja con el borde de arriba recto y la lengua adentro
  const bg = new THREE.SphereGeometry(.11, 24, 12);
  const bp = bg.attributes.position;
  for (let i = 0; i < bp.count; i++) { const y = bp.getY(i); if (y > 0) bp.setY(i, y * .12); }
  bg.scale(1, .95, .38);
  bg.computeVertexNormals();
  const boca = new THREE.Mesh(bg, toon("#9e2a4e", { brillo: .5 }));
  const lengua = new THREE.Mesh(new THREE.SphereGeometry(.055, 16, 8).scale(1.1, .55, .5), toon("#ff7d9f", { brillo: .4 }));
  lengua.position.set(0, -.055, .018);
  boca.add(lengua);
  const pBoca = enCara(0, -.47, -.012);
  boca.position.copy(pBoca); boca.lookAt(pBoca.clone().add(new THREE.Vector3(0, .05, 1)));
  boca.userData.sinContorno = true; lengua.userData.sinContorno = true; g.add(boca);
  g.position.y = -.1;
  contornear(g, .025);
  return envolver(g);
}

const PERFIL_FRESA = perfil([[0, -1.12], [.17, -1.06], [.4, -.88], [.64, -.58], [.83, -.2], [.93, .16], [.93, .44], [.82, .67], [.58, .82], [.28, .89], [0, .9]], 28);
let fresaBase = null;
function fresa() {
  if (fresaBase) return fresaBase.clone();
  const g = new THREE.Group();
  const geo = new THREE.LatheGeometry(PERFIL_FRESA, 40);
  const p = geo.attributes.position, col = [];
  const rojo = new THREE.Color("#d2142a"), claro = new THREE.Color("#ff5b4f"), punta = new THREE.Color("#a80d1d");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), phi = Math.atan2(x, z);
    const k = 1 + .022 * Math.sin(5 * phi + 3 * y);
    p.setXYZ(i, x * k, y, z * k * .95);
    const c = rojo.clone();
    if (y > .5) c.lerp(claro, Math.min(1, (y - .5) / .4) * .55);
    if (y < -.6) c.lerp(punta, Math.min(1, (-.6 - y) / .5) * .6);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, toon("#ffffff", { brillo: .8, vertexColors: true })));
  const sem = [];
  for (let i = 0; i < 90; i++) {
    const y = -1.06 + (.05 + .84 * (i + .5) / 90) * 1.78, phi = i * 2.39996;
    const { pos, nrm } = sobreSuperficie(PERFIL_FRESA, y, phi);
    pos.z *= .95;
    sem.push({ pos: pos.addScaledVector(nrm, .004), nrm, esc: [1, 1.5, .75], giro: i * .7 });
  }
  g.add(instancias(new THREE.SphereGeometry(.034, 5, 4), toon("#f4cf57", { brillo: .6 }), sem));
  const verde = toon("#3d9b3c", { brillo: .5 });
  for (let i = 0; i < 7; i++) {
    const largo = .6 + .08 * ((i * 7) % 3), s = new THREE.Shape();
    s.moveTo(0, 0); s.quadraticCurveTo(.18, largo * .4, 0, largo); s.quadraticCurveTo(-.18, largo * .4, 0, 0);
    const hg = new THREE.ExtrudeGeometry(s, { depth: .012, bevelEnabled: true, bevelThickness: .014, bevelSize: .014, bevelSegments: 1, curveSegments: 10 });
    const q = hg.attributes.position;
    for (let k = 0; k < q.count; k++) {
      const x = q.getX(k), yy = q.getY(k), z = q.getZ(k), r = Math.max(0, yy) * .98;
      q.setXYZ(k, x, .86 - r * r * .55 + z + .04 * Math.sin(yy * 9 + i), r);
    }
    hg.computeVertexNormals();
    const h = new THREE.Mesh(hg, verde);
    h.rotation.y = (i / 7) * Math.PI * 2 + .2;
    h.userData.sinContorno = true;
    g.add(h);
  }
  const tallo = new THREE.CatmullRomCurve3([new THREE.Vector3(0, .82, 0), new THREE.Vector3(.02, 1.08, .01), new THREE.Vector3(.12, 1.3, .05)]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(tallo, 12, .055, 8), verde));
  contornear(g, .028);
  fresaBase = g;
  return g.clone();
}

function vaso() {
  const g = new THREE.Group();
  const PV = perfil([[0, -1.2], [.6, -1.2], [.64, -1.17], [.88, .98], [.93, 1.02], [.93, 1.06]], 24);
  const radio = (y) => .62 + (.88 - .62) * (y + 1.18) / (.98 + 1.18);
  const banda = (y0, y1, color, brillo = .25) => {
    const pts = [new THREE.Vector2(0, y0), new THREE.Vector2(radio(y0) - .03, y0), new THREE.Vector2(radio(y1) - .03, y1), new THREE.Vector2(0, y1)];
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), toon(color, { brillo }));
    m.userData.sinContorno = true;
    return m;
  };
  const crema = "#fff0d6";
  [[-1.17, -.78, crema], [-.78, -.36, "#f9cfd4"], [-.36, .02, crema], [.02, .42, "#f9cfd4"], [.42, .6, "#e0304c", 1], [.6, .8, "#fff7ea"]]
    .forEach(([a, b, c, br]) => g.add(banda(a, b, c, br)));
  // Trozos de fresa pegados a la pared (rojo por fuera, centro claro)
  [[-.57, 0], [.22, .45]].forEach(([y, off]) => {
    const rod = [], cen = [];
    for (let i = 0; i < 8; i++) {
      const phi = off + (i / 8) * Math.PI * 2, r = radio(y) - .006;
      const pos = new THREE.Vector3(Math.sin(phi) * r, y + .05 * Math.sin(i * 2.1), Math.cos(phi) * r);
      const nrm = new THREE.Vector3(Math.sin(phi), 0, Math.cos(phi)), k = .9 + .25 * ((i * 37) % 10) / 10;
      rod.push({ pos, nrm, esc: [k, k * .9, 1], giro: i });
      cen.push({ pos: pos.clone().addScaledVector(nrm, .03), nrm, esc: [k, k * .85, 1], giro: i });
    }
    // Rodajas con volumen (lentejas aplanadas), no discos planos
    g.add(instancias(new THREE.SphereGeometry(.16, 20, 10).scale(1, 1, .22), toon("#e8233a", { brillo: .7 }), rod));
    g.add(instancias(new THREE.SphereGeometry(.065, 14, 8).scale(1, 1, .25), toon("#ff9aa6", { brillo: .4 }), cen));
  });
  // Crema arriba con ondas
  const domo = new THREE.SphereGeometry(.85, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const pc = domo.attributes.position;
  for (let i = 0; i < pc.count; i++) {
    const x = pc.getX(i), y = pc.getY(i), z = pc.getZ(i), phi = Math.atan2(x, z), k = 1 + .05 * Math.sin(7 * phi + 9 * y) * (y / .85);
    pc.setXYZ(i, x * k, y * .55 * (1 + .04 * Math.sin(phi * 5)), z * k);
  }
  domo.computeVertexNormals();
  const cremaTop = new THREE.Mesh(domo, toon("#fff7ea"));
  cremaTop.position.y = .8; g.add(cremaTop);
  // Oreo encima
  const oreo = new THREE.Group(), negro = toon("#2a201e", { brillo: .4 });
  const o1 = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .07, 32), negro); o1.position.y = .05;
  const o2 = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .07, 32), negro); o2.position.y = -.05;
  const rel = new THREE.Mesh(new THREE.CylinderGeometry(.28, .28, .05, 32), toon("#fbf6ee"));
  rel.userData.sinContorno = true;
  oreo.add(o1, o2, rel);
  oreo.position.set(0, 1.26, .05); oreo.rotation.x = -.25; g.add(oreo);
  // Fresitas encima
  [[-.42, 1.12, .25, .3], [.45, 1.1, .2, -.4], [.05, 1.12, -.42, .1]].forEach(([x, y, z, r]) => {
    const f = fresa(); f.scale.setScalar(.24); f.position.set(x, y, z); f.rotation.set(.5, r, .3 * r); g.add(f);
  });
  // Vaso y tapa de plástico transparente
  const copa = new THREE.Mesh(new THREE.LatheGeometry(PV, 48), VIDRIO); copa.renderOrder = 2; g.add(copa);
  const tapa = new THREE.Mesh(new THREE.SphereGeometry(.93, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), VIDRIO);
  tapa.scale.y = .78; tapa.position.y = 1.04; tapa.renderOrder = 3; g.add(tapa);
  // Sticker con el logo, curvado sobre el vaso (se pinta cuando carga el SVG)
  const yA = -.62, yB = .18, ancho = 1.25, pts = [];
  for (let k = 0; k <= 12; k++) { const y = yA + (yB - yA) * k / 12; pts.push(new THREE.Vector2(radio(y) + .006, y)); }
  const fi = ancho / radio(-.22);
  texturaSticker(ancho * radio(-.22) / (yB - yA)).then((tex) => {
    const st = new THREE.Mesh(new THREE.LatheGeometry(pts, 24, -fi / 2, fi), toonMapa(tex));
    st.renderOrder = 4; st.userData.sinContorno = true; g.add(st);
  }).catch(() => {});
  contornear(g, .025);
  g.position.y = -.2;
  return envolver(g);
}
async function texturaSticker(proporcion) {
  const txt = await (await fetch("assets/img/logo-honeymoon.svg")).text();
  const svg = txt.replace("<svg ", '<svg width="456" height="393" ');
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const cv = document.createElement("canvas");
    cv.width = 512; cv.height = Math.round(512 / proporcion);
    const c = cv.getContext("2d"), r = cv.height * .47, cx = cv.width / 2, cy = cv.height / 2;
    c.fillStyle = "#ffffff"; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#c48ebf"; c.beginPath(); c.arc(cx, cy, r * .93, 0, Math.PI * 2); c.fill();
    const lw = r * 1.45, lh = lw * 393 / 456;
    c.drawImage(img, cx - lw / 2, cy - lh / 2, lw, lh);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  } finally { URL.revokeObjectURL(url); }
}

// Mini dona cubierta de chocolate con chispitas de colores
function dona() {
  const g = new THREE.Group(), R = .62, rt = .3;
  g.add(new THREE.Mesh(new THREE.TorusGeometry(R, rt, 20, 44), toon("#d9a066", { brillo: .3 })));
  // Cobertura: media dona por arriba con borde ondulado (chorreado)
  const U = 64, V = 14, rc = rt + .03, pos = [], idx = [];
  const borde = (u) => .32 + .12 * Math.sin(5 * u + .7) + .06 * Math.sin(11 * u);
  for (let i = 0; i <= U; i++) {
    const u = i / U * Math.PI * 2, a = borde(u), b = .3 + .1 * Math.sin(4 * u + 2);
    for (let j = 0; j <= V; j++) {
      const th = -a + (Math.PI + a + b) * j / V;
      const rad = R + rc * Math.cos(th);
      pos.push(rad * Math.cos(u), rad * Math.sin(u), rc * Math.sin(th));
    }
  }
  for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
    const a = i * (V + 1) + j, b = a + V + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const cg = new THREE.BufferGeometry();
  cg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  cg.setIndex(idx);
  cg.computeVertexNormals();
  g.add(new THREE.Mesh(cg, toon("#5a2e1c", { brillo: .85 })));
  // Chispitas
  const rnd = azar(7);
  ["#ffffff", "#ff5fa2", "#ffd23f", "#4fc3f7", "#8bd450"].forEach((color) => {
    const lista = [];
    for (let k = 0; k < 9; k++) {
      const u = rnd() * Math.PI * 2, th = .35 + rnd() * (Math.PI - .7);
      const radial = new THREE.Vector3(Math.cos(u), Math.sin(u), 0);
      const nrm = radial.clone().multiplyScalar(Math.cos(th)).add(new THREE.Vector3(0, 0, Math.sin(th)));
      const p = radial.clone().multiplyScalar(R).addScaledVector(nrm, rc + .008);
      lista.push({ pos: p, nrm, giro: rnd() * Math.PI });
    }
    g.add(instancias(new THREE.CapsuleGeometry(.024, .085, 2, 6), toon(color, { brillo: .6 }), lista));
  });
  g.rotation.x = -1.05;
  contornear(g, .025);
  return envolver(g);
}

// Cookie New York gruesa, con chips por todas partes y relleno de chocolate
function cookie() {
  const g = new THREE.Group(), rnd = azar(11);
  const geo = new THREE.SphereGeometry(1, 40, 20);
  const p = geo.attributes.position, col = [];
  const dorado = new THREE.Color("#c8894a"), claro = new THREE.Color("#dcaa6a"), tostado = new THREE.Color("#9c612f");
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ruido = .07 * Math.sin(x * 7.1 + z * 3.3) * Math.cos(z * 6.3 - x * 2.1) + .04 * Math.sin(x * 15 + y * 9 + z * 13);
    const k = 1 + ruido;
    x *= k; z *= k; y = y * .46 * (1 + ruido * 1.6) + (y > 0 ? .04 * Math.sin(x * 5) : 0);
    p.setXYZ(i, x, y, z);
    const c = dorado.clone();
    if (y > .2) c.lerp(claro, Math.min(1, (y - .2) / .25) * .7);
    if (Math.abs(y) < .12) c.lerp(tostado, .55);
    if (ruido < -.04) c.lerp(tostado, .35);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, toon("#ffffff", { vertexColors: true })));
  // Chips de chocolate medio enterrados
  const chips = [];
  for (let k = 0; k < 26; k++) {
    const u = rnd() * Math.PI * 2, v = rnd() * .95, r = Math.sqrt(v) * .92;
    const y = .46 * Math.sqrt(Math.max(0, 1 - r * r)) * (rnd() > .25 ? 1 : -1);
    const pos = new THREE.Vector3(Math.cos(u) * r, y, Math.sin(u) * r);
    const nrm = new THREE.Vector3(pos.x, pos.y / .21, pos.z).normalize();
    const s = .75 + rnd() * .6;
    chips.push({ pos: pos.addScaledVector(nrm, -.02), nrm, esc: [s * (.8 + rnd() * .4), s * (.7 + rnd() * .3), s * .65], giro: rnd() * 6 });
  }
  g.add(instancias(new THREE.DodecahedronGeometry(.1, 0), toon("#3b2416", { brillo: .5 }), chips));
  // Relleno de chocolate que se asoma por una grieta
  const relleno = new THREE.Mesh(new THREE.SphereGeometry(.34, 24, 12).scale(1.3, .32, .8), toon("#4a2616", { brillo: .6 }));
  relleno.position.set(.12, .4, .1); relleno.rotation.y = .5; relleno.userData.sinContorno = true;
  g.add(relleno);
  g.rotation.x = .55;
  contornear(g, .025);
  return envolver(g);
}

// Bolsita de galletas mini: tres galletitas apiladas
function galletas() {
  const g = new THREE.Group(), rnd = azar(23);
  const base = new THREE.SphereGeometry(.5, 28, 12);
  const p = base.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .05 * Math.sin(x * 11 + z * 7);
    p.setXYZ(i, x * k, y * .36, z * k);
  }
  base.computeVertexNormals();
  [[0, 0, 0, 0], [.12, .3, .04, .5], [-.06, .58, -.03, 1.2]].forEach(([x, y, z, giro], n) => {
    const m = new THREE.Mesh(base, toon(n === 1 ? "#cf9450" : "#d39a55"));
    m.position.set(x, y - .3, z); m.rotation.set(.12 * (n - 1), giro, .1 * (1 - n));
    const lista = [];
    for (let k = 0; k < 9; k++) {
      const u = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * .4;
      const pos = new THREE.Vector3(Math.cos(u) * r, .17 * Math.sqrt(Math.max(0, 1 - (r / .5) ** 2)), Math.sin(u) * r);
      lista.push({ pos, nrm: new THREE.Vector3(pos.x * .5, 1, pos.z * .5).normalize(), esc: [1, 1, .7], giro: rnd() * 6 });
    }
    m.add(instancias(new THREE.DodecahedronGeometry(.055, 1), toon("#3b2416", { brillo: .5 }), lista));
    g.add(m);
  });
  g.rotation.x = .35;
  contornear(g, .025);
  return envolver(g);
}

function fresaSola() {
  const f = fresa();
  f.rotation.set(.15, 0, -.25);
  return envolver(f);
}

// Cada modelo va dentro de un "raíz" que se mueve, gira y escala sin tocar su pose
function envolver(modelo) {
  const raiz = new THREE.Group();
  raiz.add(modelo);
  return raiz;
}

/* ---------- Sombras de contacto (manchas suaves en el piso) ---------- */
function texturaMancha() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const c = cv.getContext("2d"), gr = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(74,31,72,.55)"); gr.addColorStop(.55, "rgba(74,31,72,.2)"); gr.addColorStop(1, "rgba(74,31,72,0)");
  c.fillStyle = gr; c.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------- Catálogo de la escena ---------- */
const CATALOGO = [
  { id: "hony", crear: hony, lugar: [0, -.1, .5], esc: 1.12, radio: 1.25, mira: true,
    nombre: "Hony", texto: "¡Hola! Soy Hony, el honguito de Honeymoon.", enlace: { href: "juego.html", texto: "Jugar con Hony" } },
  { id: "vaso", producto: "fresas-con-crema", crear: vaso, lugar: [-2.75, .15, -.5], esc: .92, radio: 1.2, gira: true, nombre: "Fresas con crema" },
  { id: "dona", producto: "mini-donas", crear: dona, lugar: [2.45, 1.4, -.7], esc: .95, radio: .95, nombre: "Mini donas" },
  { id: "cookie", producto: "cookie-new-york", crear: cookie, lugar: [2.7, -.95, .1], esc: .82, radio: .95, nombre: "Cookie New York" },
  { id: "galletas", producto: "galletas", crear: galletas, lugar: [-1.45, -1.7, .9], esc: .95, radio: .72, nombre: "Galletas" },
  { id: "fresa", producto: "fresas-con-crema", crear: fresaSola, lugar: [-1.25, 1.8, .2], esc: .5, radio: .62, gira: true, nombre: "Fresas con crema" }
];

/* ---------- Montaje ---------- */
export function montar(escenario) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, innerWidth < 576 ? 1.75 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.className = "hm-3d-canvas";
  canvas.setAttribute("aria-hidden", "true");
  escenario.prepend(canvas);

  const escena = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, .1, 60);
  cam.position.set(0, .9, 12.5);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  const DCAM = cam.position.length(), camDir = cam.getWorldDirection(new THREE.Vector3());
  const mundo = new THREE.Group();
  escena.add(mundo);

  const PISO = -2.55;
  const mancha = texturaMancha();
  const productos = new Set((window.HM_MENU || []).map((p) => p.id));
  const rndFase = azar(3);
  const objs = CATALOGO.map((d, i) => {
    const raiz = d.crear();
    // Silueta real del modelo (para choques y toques): elipse con el medio ancho y el medio alto.
    // Los que giran sin parar usan el mayor entre x y z como ancho.
    const caja = new THREE.Box3().setFromObject(raiz), tam = caja.getSize(new THREE.Vector3());
    const centro = caja.getCenter(new THREE.Vector3());
    const ra = (d.gira ? Math.max(tam.x, tam.z) : tam.x) / 2, rb = tam.y / 2;
    const sombra =new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: mancha, transparent: true, depthWrite: false }));
    sombra.rotation.x = -Math.PI / 2;
    mundo.add(raiz, sombra);
    const o = {
      ...d, raiz, sombra, i, centro, ra, rb, pv: new THREE.Vector3(), px: 0, py: 0, ps: 1, pe: 1,
      casa: new THREE.Vector3(...d.lugar), pos: new THREE.Vector3(...d.lugar), vel: new THREE.Vector3(),
      rot: new THREE.Vector3(), giro: new THREE.Vector3(), escala: reducido() ? 1 : 0, escVel: 0, escMeta: 1,
      fase: rndFase() * Math.PI * 2, sentido: i % 2 ? -1 : 1, agarrado: false, objetivo: new THREE.Vector3(), aparece: i * .11,
      hayProducto: d.producto ? productos.has(d.producto) : false
    };
    raiz.userData.obj = o;
    return o;
  });
  const porId = (id) => objs.find((o) => o.id === id || o.producto === id);

  /* Tamaño y acomodo según el ancho (en celular se juntan y se achican) */
  let ancho = 0, alto = 0, kEsc = 1, primera = true;
  function medir() {
    // clientWidth no cambia con las animaciones de escala de GSAP (getBoundingClientRect sí)
    const w = Math.max(1, escenario.clientWidth), h = Math.max(1, escenario.clientHeight);
    if (w === ancho && h === alto) return;
    ancho = w; alto = h;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    const medioAlto = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.position.length();
    const medioAncho = medioAlto * cam.aspect;
    kEsc = THREE.MathUtils.clamp(cam.aspect / 1.25, .72, 1);
    const kx = Math.min(1, (medioAncho - 1.15 * kEsc) / 2.8);
    const ky = THREE.MathUtils.clamp(1.6 / cam.aspect * .62, 1, 1.3);
    objs.forEach((o) => {
      o.casa.set(o.lugar[0] * kx, o.lugar[1] * ky, o.lugar[2]);
      if (primera) o.pos.copy(o.casa);
    });
    primera = false;
    pedirCuadro();
  }

  /* Puntero */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plano = new THREE.Plane(), tmp = new THREE.Vector3(), hit = new THREE.Vector3();
  const puntero = { x: 0, y: 0, dentro: false };
  let toque = null, sobre = null, giroMundo = 0, giroVel = 0, inclina = 0, tocado = false;
  function apuntar(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
  }
  // El puntero toca un postre si cae dentro de su silueta (elipse) a la profundidad del postre
  function elegir() {
    let mejor = null, dmin = Infinity;
    mundo.updateMatrixWorld();
    for (const o of objs) {
      if (o.aparece > 0) continue;
      const c = o.raiz.localToWorld(tmp.copy(o.centro));
      plano.setFromNormalAndCoplanarPoint(camDir, c);
      if (!ray.ray.intersectPlane(plano, hit)) continue;
      c.applyMatrix4(cam.matrixWorldInverse); hit.applyMatrix4(cam.matrixWorldInverse);
      const e = o.raiz.scale.x, dx = (hit.x - c.x) / (o.ra * e), dy = (hit.y - c.y) / (o.rb * e);
      if (dx * dx + dy * dy < 1 && -c.z < dmin) { dmin = -c.z; mejor = o; }
    }
    return mejor;
  }
  function puntoEnPlano(o) {
    o.raiz.getWorldPosition(tmp);
    plano.setFromNormalAndCoplanarPoint(cam.getWorldDirection(new THREE.Vector3()).negate(), tmp);
    return ray.ray.intersectPlane(plano, hit) ? mundo.worldToLocal(hit.clone()) : null;
  }
  function primerToque() {
    if (tocado) return;
    tocado = true;
    escenario.classList.add("is-tocado");
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    apuntar(e);
    const o = elegir();
    toque = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), o, ultX: e.clientX, movido: 0 };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* sin captura igual funciona */ }
    if (o) {
      const p = puntoEnPlano(o);
      o.agarrado = true;
      o.desfase = p ? o.pos.clone().sub(p) : new THREE.Vector3();
      o.objetivo.copy(o.pos);
      escenario.classList.add("is-arrastrando");
    }
    primerToque();
    pedirCuadro();
  });
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    puntero.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    puntero.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    puntero.dentro = true;
    apuntar(e);
    if (toque && toque.id === e.pointerId) {
      toque.movido = Math.max(toque.movido, Math.hypot(e.clientX - toque.x, e.clientY - toque.y));
      if (toque.o) {
        const p = puntoEnPlano(toque.o);
        if (p) toque.o.objetivo.copy(p.add(toque.o.desfase));
      } else {
        const dx = e.clientX - toque.ultX;
        giroMundo += dx * .006;
        giroVel = dx * .006 * 60;
      }
      toque.ultX = e.clientX;
    } else if (e.pointerType === "mouse") {
      sobre = elegir();
    }
    pedirCuadro();
  });
  function soltar(e, cancelado) {
    if (!toque || (e && toque.id !== e.pointerId)) return;
    const o = toque.o, rapido = performance.now() - toque.t < 450;
    if (o) {
      o.agarrado = false;
      if (o.vel.length() > 14) o.vel.setLength(14);
      o.giro.y += o.vel.x * .9;
      o.giro.x += -o.vel.y * .5;
    }
    if (!cancelado && toque.movido < 8 && rapido) {
      if (o) { saltar(o); mostrarFicha(o); } else ocultarFicha();
    }
    toque = null;
    escenario.classList.remove("is-arrastrando");
    pedirCuadro();
  }
  canvas.addEventListener("pointerup", (e) => soltar(e, false));
  canvas.addEventListener("pointercancel", (e) => soltar(e, true));
  canvas.addEventListener("lostpointercapture", (e) => soltar(e, true));
  canvas.addEventListener("pointerleave", () => { puntero.dentro = false; sobre = null; pedirCuadro(); });

  function saltar(o) {
    if (!o) return;
    o.vel.y += 5.5;
    o.giro.y += 13 * o.sentido;
    pedirCuadro();
  }
  // Los botones de la sección hacen saltar su postre (efectos.js lanza el evento)
  escenario.addEventListener("hm3d:saltar", (e) => saltar(porId(e.detail)));

  /* Ficha del postre tocado */
  const ficha = escenario.querySelector(".hm-3d-ficha");
  let fichaTimer = 0;
  function mostrarFicha(o) {
    if (!ficha) return;
    const boton = o.enlace
      ? `<a class="btn btn-hm btn-hm-primary btn-sm" href="${o.enlace.href}">${o.enlace.texto}</a>`
      : o.hayProducto ? `<button type="button" class="btn btn-hm btn-hm-primary btn-sm" data-open="${o.producto}">Ver en el menú</button>` : "";
    ficha.innerHTML = `<div><strong>${o.nombre}</strong>${o.texto ? `<span>${o.texto}</span>` : ""}</div>${boton}`;
    ficha.hidden = false;
    requestAnimationFrame(() => ficha.classList.add("is-on"));
    clearTimeout(fichaTimer);
    fichaTimer = setTimeout(ocultarFicha, 7000);
  }
  function ocultarFicha() {
    if (!ficha || ficha.hidden) return;
    ficha.classList.remove("is-on");
    clearTimeout(fichaTimer);
    fichaTimer = setTimeout(() => { ficha.hidden = true; }, 250);
  }

  /* Física: resortes, lanzamientos y choques */
  const K = 26, C = 4.2, KR = 30, CR = 5.5;
  const vista = new THREE.Matrix4(), volver = new THREE.Matrix3(), euler = new THREE.Euler(), dir = new THREE.Vector3();
  const angulo = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // diferencia de ángulos entre -π y π
  let tiempo = 0, energia = 1;
  function paso(dt) {
    tiempo += dt;
    const quieto = reducido();
    energia = 0;
    // Giro de toda la escena con inercia y regreso suave
    if (!toque || toque.o) {
      giroMundo += giroVel * dt;
      giroVel += (-giroMundo * 3 - giroVel * 2.4) * dt;
    }
    inclina += ((puntero.dentro && !quieto ? puntero.y * .05 : 0) - inclina) * Math.min(1, dt * 4);
    mundo.rotation.set(-inclina, giroMundo, 0);
    energia += Math.abs(giroVel) + Math.abs(giroMundo);

    for (const o of objs) {
      // Aparecer con rebote, uno detrás de otro
      if (o.aparece > 0) { o.aparece -= dt; continue; }
      const meta = (o.agarrado ? 1.12 : o === sobre ? 1.07 : 1) * o.escMeta;
      o.escVel += ((meta - o.escala) * 140 - o.escVel * 12) * dt;
      o.escala += o.escVel * dt;

      if (o.agarrado) {
        const antes = tmp.copy(o.pos);
        o.pos.lerp(o.objetivo, 1 - Math.exp(-dt * 22));
        o.vel.copy(o.pos).sub(antes).divideScalar(Math.max(dt, 1e-3));
      } else {
        const flota = quieto ? 0 : Math.sin(tiempo * 1.1 + o.fase) * .12;
        o.vel.x += ((o.casa.x - o.pos.x) * K - o.vel.x * C) * dt;
        o.vel.y += ((o.casa.y + flota - o.pos.y) * K - o.vel.y * C) * dt;
        o.vel.z += ((o.casa.z - o.pos.z) * K - o.vel.z * C) * dt;
        o.pos.addScaledVector(o.vel, dt);
      }
      // Rotación: x/z vuelven a su pose. En y: Hony mira al puntero, el vaso y la fresa
      // giran sin parar y los postres planos (dona, cookie, galletas) se mecen sin ponerse de canto.
      const miraX = o.mira && puntero.dentro && !quieto ? -puntero.y * .25 : 0;
      o.giro.x += ((miraX - o.rot.x) * KR - o.giro.x * CR) * dt;
      o.giro.z += ((-o.rot.z) * KR - o.giro.z * CR) * dt;
      if (o.gira) {
        o.giro.y *= Math.exp(-dt * 1.6);
      } else {
        const metaY = o.mira ? (puntero.dentro && !quieto ? puntero.x * .55 : 0) : quieto ? 0 : Math.sin(tiempo * .6 + o.fase) * .45;
        const k = o.mira ? KR : 8, c = o.mira ? CR : 3;
        o.giro.y += (angulo(metaY - o.rot.y) * k - o.giro.y * c) * dt;
      }
      o.rot.addScaledVector(o.giro, dt);
      if (o.gira && !quieto) o.rot.y += .35 * o.sentido * dt;
      energia += o.vel.lengthSq() + o.giro.lengthSq() + Math.abs(o.escVel) + Math.abs(meta - o.escala);
    }
    // Choques entre postres en el plano de la pantalla: si se ven tocándose, chocan,
    // aunque uno esté más adelante que otro. Cada uno conserva su profundidad.
    mundo.updateMatrixWorld();
    vista.multiplyMatrices(cam.matrixWorldInverse, mundo.matrixWorld);
    volver.setFromMatrix4(vista).transpose(); // de la pantalla al espacio de la escena
    for (const o of objs) {
      const e = Math.max(0, o.escala) * o.esc * kEsc;
      o.pv.copy(o.centro).multiplyScalar(e).applyEuler(euler.set(o.rot.x, o.rot.y, o.rot.z)).add(o.pos).applyMatrix4(vista);
      o.ps = DCAM / Math.max(1, -o.pv.z); // perspectiva: lo lejano se ve más chico
      o.px = o.pv.x * o.ps; o.py = o.pv.y * o.ps; o.pe = e * o.ps * .96;
    }
    // Radio de la elipse en la dirección (nx, ny)
    const radioHacia = (o, nx, ny) => o.ra * o.rb * o.pe / Math.hypot(o.rb * nx, o.ra * ny);
    for (let a = 0; a < objs.length; a++) for (let b = a + 1; b < objs.length; b++) {
      const A = objs[a], B = objs[b];
      if (A.aparece > 0 || B.aparece > 0) continue;
      const dx = B.px - A.px, dy = B.py - A.py, dist = Math.hypot(dx, dy) || 1e-3;
      const nx = dx / dist, ny = dy / dist;
      const minD = radioHacia(A, nx, ny) + radioHacia(B, nx, ny);
      if (dist >= minD) continue;
      const d = dir.set(nx, ny, 0).applyMatrix3(volver);
      const solape = minD - dist;
      const wa = A.agarrado ? 0 : B.agarrado ? 1 : .5, wb = 1 - wa;
      A.pos.addScaledVector(d, -solape * wa / A.ps);
      B.pos.addScaledVector(d, solape * wb / B.ps);
      A.px -= nx * solape * wa; A.py -= ny * solape * wa;
      B.px += nx * solape * wb; B.py += ny * solape * wb;
      const rel = B.vel.dot(d) - A.vel.dot(d);
      if (rel < 0) {
        const j = -1.6 * rel;
        if (!A.agarrado) A.vel.addScaledVector(d, -j * wa);
        if (!B.agarrado) B.vel.addScaledVector(d, j * wb);
        A.giro.y += j * .6 * A.sentido; B.giro.y += j * .6 * B.sentido;
      }
    }
    // Aplicar a la escena
    for (const o of objs) {
      const e = Math.max(0, o.escala) * o.esc * kEsc;
      o.raiz.position.copy(o.pos);
      o.raiz.rotation.set(o.rot.x, o.rot.y, o.rot.z);
      o.raiz.scale.setScalar(Math.max(.001, e));
      const altura = Math.max(0, o.pos.y - PISO);
      const s = o.radio * o.esc * kEsc * 1.9 * (1 + altura * .08);
      o.sombra.position.set(o.pos.x, PISO, o.pos.z);
      o.sombra.scale.set(s, s * .55, 1);
      o.sombra.material.opacity = THREE.MathUtils.clamp(1.15 - altura * .22, .15, 1) * Math.min(1, Math.max(0, o.escala));
    }
  }

  /* Bucle: solo dibuja con la sección en pantalla y la pestaña visible */
  let vivo = true, visible = false, raf = 0, ultimo = 0;
  function cuadro(t) {
    raf = 0;
    if (!vivo) return;
    const dt = Math.min(1 / 30, Math.max(0, (t - ultimo) / 1000) || 1 / 60);
    ultimo = t;
    // Pasos cortos (120 por segundo) para que un lanzamiento rápido no atraviese a otro postre
    const pasos = Math.max(1, Math.ceil(dt * 120));
    for (let i = 0; i < pasos; i++) paso(dt / pasos);
    renderer.render(escena, cam);
    const sigue = !reducido() || toque || energia > 1e-4 || objs.some((o) => o.aparece > 0);
    if (sigue) pedirCuadro();
  }
  function pedirCuadro() {
    if (raf || !vivo || !visible || document.hidden) return;
    ultimo = ultimo && performance.now() - ultimo < 100 ? ultimo : performance.now();
    raf = requestAnimationFrame(cuadro);
  }
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; pedirCuadro(); }, { rootMargin: "100px 0px" });
  io.observe(escenario);
  document.addEventListener("visibilitychange", pedirCuadro);
  const ro = new ResizeObserver(medir);
  ro.observe(escenario);
  medir();

  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); escenario.classList.remove("is-listo"); vivo = false; });

  // Primer dibujo y fuera el póster
  renderer.render(escena, cam);
  escenario.classList.add("is-listo");
  return {
    objs, cam, // para pruebas: posición de cada postre en pantalla
    dibujar() { renderer.render(escena, cam); },
    destruir() {
      vivo = false;
      cancelAnimationFrame(raf);
      io.disconnect(); ro.disconnect();
      renderer.dispose();
      canvas.remove();
    }
  };
}
