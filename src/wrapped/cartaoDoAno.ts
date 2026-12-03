/**
 * O "Your 2026" da Home em WebGL (3/12/2026, `docs/cartao-holografico-maquete.html`,
 * aprovada pelo João): o sombreador da story (src/wrapped/historia.html) num cartão.
 * O holográfico vive só nas fitas que espreitam nos cantos da direita: cromo com uma
 * película em tons pastel que corre ao longo de cada fita e muda com a inclinação. O
 * quadrado é o da app (as duas luas no escuro), e na entrada as luas juntam-se como na
 * abertura da story.
 *
 * O cartão flutua: balança sozinho devagar, e inclina com o telemóvel (iPhone) ou com
 * o rato (PC). As cores andam com esse movimento.
 *
 *  - iPhone: o cartão inteiro (texto e play incluídos) numa WebView pequena, com a
 *    página de `paginaDoCartao`. Tudo o que mexe fica lá dentro: o JavaScript da app
 *    só lhe manda a inclinação do telemóvel, e só quando ela muda.
 *  - PC: um canvas no próprio cartão (`desktop/CartaoDoAno.web.tsx`), pintado com
 *    `criarPintorDoCartao`; o texto e o botão são os do React Native.
 *
 * Puro, sem imports: `scripts/test-cartao-do-ano.ts` corre-o em Node.
 */

/** Onde fica o quadrado (px CSS, a partir do canto de cima à esquerda) e os raios. */
export type FormaDoCartao = {
  quadrado: { x: number; y: number; lado: number; raio: number };
  raio: number;
  pc: boolean;
};

/** As medidas do cartão nativo (CartaoDoAno.tsx): 180 de altura, o quadrado de 148. */
export const FORMA_TELEFONE: FormaDoCartao = { quadrado: { x: 16, y: 16, lado: 148, raio: 12 }, raio: 16, pc: false };
/** As do PC (desktop/CartaoDoAno.web.tsx): 164 de altura, o quadrado de 132. */
export const FORMA_PC: FormaDoCartao = { quadrado: { x: 16, y: 16, lado: 132, raio: 8 }, raio: 14, pc: true };

/** O que muda a cada fotograma. */
export type EstadoDoCartao = {
  /** Segundos desde que o cartão nasceu. */
  t: number;
  /** A inclinação (-1..1). */
  P: readonly [number, number];
  /** A entrada (0..1): as fitas a desenharem-se e as luas a juntarem-se. */
  IN: number;
  /** O clarão de abrir a story (1, e cai). */
  FL: number;
  /** Onde vai a faixa de luz que varre (fora do cartão: -9). */
  SW: number;
};

export const UNIFORMES = ['R', 'T', 'P', 'SQ', 'RQ', 'C1', 'C2', 'SW', 'DPR', 'FA', 'XS', 'FW', 'IN', 'FL'] as const;

export const VERT_DO_CARTAO = '#version 300 es\nin vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }';

export const FRAG_DO_CARTAO = `#version 300 es
precision highp float;
out vec4 fragColor;
uniform vec2 R;
uniform float T;
uniform vec2 P;
uniform vec4 SQ;
uniform float RQ;
uniform vec3 C1;
uniform vec3 C2;
uniform float SW;
uniform float DPR;
uniform vec4 FA;
uniform float XS;
uniform float FW;
uniform float IN;
uniform float FL;

const vec3 HI = vec3(0.769, 0.780, 0.808);
const vec3 LO = vec3(0.361, 0.373, 0.408);

float sq(float x) { return x * x; }
float ss(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 rot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
float eo(float x) { x = clamp(x, 0.0, 1.0); return 1.0 - (1.0 - x) * (1.0 - x) * (1.0 - x); }
vec3 arco(float h) { return 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + h)); }
float caixa(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }

// O estúdio que o cromo reflete (o da story): roda com a inclinação, e os reflexos escorregam.
vec3 env(vec3 r) {
  vec3 q = r;
  q.xz = rot(q.xz, P.x * 0.55);
  q.yz = rot(q.yz, -0.38 - P.y * 0.4);
  float y = q.y, x = q.x;
  vec3 c = mix(vec3(0.03, 0.031, 0.04), LO * 0.6, ss(-0.15, 0.25, y));
  c = mix(c, HI, ss(0.2, 0.85, y));
  c = mix(c, vec3(1.04), ss(0.84, 1.0, y));
  c *= 1.0 - 0.8 * exp(-sq((y - 0.06) * 10.0));
  c += C1 * 1.2 * ss(0.0, -0.7, y);
  c += C2 * 0.8 * ss(0.3, 0.95, -x) * ss(-0.5, 0.3, y);
  c += vec3(0.95) * ss(0.09, 0.0, abs(x - 0.6)) * ss(-0.25, 0.15, y);
  c += vec3(0.5) * ss(0.05, 0.0, abs(x + 0.4)) * ss(-0.1, 0.35, y);
  return c;
}

vec3 brilhoDaLuz(vec3 r) {
  vec3 Ld = normalize(vec3(P.x * 0.9 - 0.2, P.y * 0.9 + 0.4, 0.8));
  float sp = max(dot(r, Ld), 0.0);
  return vec3(1.0) * (pow(sp, 60.0) * 0.6 + pow(sp, 7.0) * 0.06);
}

// O cromo holográfico das fitas: o reflexo do estúdio, e por cima uma película em tons
// pastel que corre ao longo da fita (x), de fita para fita (id), com a curvatura (g) e
// com a inclinação (P). Sem partículas: a cor é contínua.
vec3 holoMetal(vec3 n, float id, float x) {
  n = normalize(n);
  vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
  vec3 c = env(r);
  float L = dot(c, vec3(0.3, 0.59, 0.11));
  float g = clamp(1.0 - n.z, 0.0, 1.0);
  float h = x * 0.32 + id * 0.11 + g * 0.35 + P.x * 0.75 - P.y * 0.5 + T * 0.01;
  vec3 tom = mix(vec3(1.0), arco(h) * 1.35, 0.42);
  c = mix(c, vec3(L) * tom, 0.85);
  c += brilhoDaLuz(r);
  return c * (0.85 + FL * 0.5);
}

// O cromo sem película (as luas do quadrado: o holográfico é só das fitas).
vec3 cromo(vec3 n) {
  n = normalize(n);
  vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
  return env(r) + brilhoDaLuz(r);
}

// As fitas (as da abertura da story, e as do cartão de antes), a espreitar nos cantos.
// "cab" é até onde já se desenharam (a entrada).
void fitas(inout vec3 col, vec2 p, vec2 c, float ang, float amp, float fq, float sp, float ph, float n, float cab) {
  float w = FW;
  vec2 q = rot(p - c, -ang);
  float t = T * sp + ph;
  float a1 = q.x * fq + t, a2 = q.x * fq * 1.9 - t * 1.3 + 1.7;
  float yc = amp * (sin(a1) + 0.45 * sin(a2));
  float dy = amp * fq * (cos(a1) + 0.855 * cos(a2));
  float k = inversesqrt(1.0 + dy * dy);
  float d = (q.y - yc) * k;
  float s = d / w + n * 0.5;
  float aa = fwidth(s) * 1.2;
  float id = floor(s);
  float u = fract(s) * 2.0 - 1.0;
  float ww = 0.78;
  float uu = u / ww;
  float e = aa * 2.0 / ww + 1e-4;
  float a = 1.0 - ss(1.0 - e, 1.0, abs(uu));
  uu = clamp(uu, -1.0, 1.0);
  float ins = step(0.0, s) * (1.0 - step(n, s));
  float vis = ss(XS - 0.08, XS + 0.08, p.x) * ss(cab + 0.06, cab - 0.06, p.x - id * 0.03);
  a *= ins * vis;
  float od = max(max(-s, s - n), 0.0) * w;
  col += C1 * 0.1 * exp(-od * 16.0) * vis * (1.0 - a);
  vec2 dir = rot(vec2(-dy, 1.0) * k, ang);
  vec3 nn = vec3(dir * uu, sqrt(max(0.0, 1.0 - uu * uu)));
  col = mix(col, holoMetal(nn, id, q.x), a);
}

// O símbolo da Duotone (medido no assets/icon.png, como na story): duas luas.
float lua(vec2 q, out vec2 g) {
  vec2 a = q - vec2(-0.392, 0.0); float la = length(a);
  vec2 b = q - vec2(0.643, 0.0); float lb = length(b);
  float d1 = la - 1.0, d2 = 1.067 - lb, d3 = q.x + 0.014;
  float d = max(max(d1, d2), d3);
  g = d == d1 ? a / max(la, 1e-4) : (d == d2 ? -b / max(lb, 1e-4) : vec2(1.0, 0.0));
  return d;
}

// O quadrado da app: o escuro de cima para baixo, o fio da borda, e as duas luas
// (na entrada vêm de fora e juntam-se, como na abertura da story).
void quadrado(inout vec3 col, vec2 fc, float e) {
  vec2 c = SQ.xy + SQ.zw * 0.5;
  float sd = caixa(fc - c, SQ.zw * 0.5, RQ);
  float aq = 1.0 - ss(-0.8 * DPR, 0.4 * DPR, sd);
  if (aq <= 0.0) return;
  float v = clamp((fc.y - SQ.y) / SQ.w, 0.0, 1.0);
  vec3 q = mix(vec3(0.024, 0.024, 0.031), vec3(0.114, 0.114, 0.157), v);
  q += vec3(1.0) * ss(-1.3 * DPR, -0.2 * DPR, sd) * 0.14;
  float r = SQ.z * 0.215;
  for (int k = 0; k < 2; k++) {
    float lado = k == 0 ? 1.0 : -1.0;
    vec2 q0 = (fc - c) / r + vec2(lado * (1.0 - e) * 2.6, 0.0);
    vec2 qq = vec2(q0.x * lado, q0.y);
    vec2 g; float d = lua(qq, g);
    g.x *= lado;
    float fw = fwidth(d);
    float a = (1.0 - ss(-fw, fw, d)) * ss(0.0, 0.35, e);
    float bev = ss(-0.08, 0.0, d);
    vec3 n = normalize(vec3(g * bev * 1.7 - P * 0.08, 1.0));
    vec3 tom = k == 0 ? mix(vec3(0.36, 0.37, 0.41), vec3(0.63, 0.64, 0.68), ss(-1.4, 0.0, q0.x))
                      : mix(vec3(0.70, 0.71, 0.74), vec3(0.83, 0.84, 0.86), ss(0.0, 1.4, q0.x));
    float brilho = exp(-sq((q0.x * 0.45 + q0.y * 0.3 - P.x * 0.9) * 2.0)) * 0.18;
    vec3 face = tom * 0.8 + cromo(n) * 0.26 + brilho;
    q = mix(q, face, a);
  }
  col = mix(col, q, aq);
}

void main() {
  vec2 fc = gl_FragCoord.xy;
  vec2 p = (fc - 0.5 * R) / R.y;
  float asp = R.x / R.y;
  float e = eo(IN);
  vec3 col = vec3(0.024, 0.024, 0.031);
  col += C1 * 0.11 * ss(1.1, 0.0, length(p - vec2(-0.35 * asp + P.x * 0.15, 0.35 + P.y * 0.1)));
  col += C2 * 0.04 * ss(1.0, 0.0, length(p - vec2(0.42 * asp, -0.45)));
  float cab = mix(XS - 0.4, asp * 0.5 + 0.6, e);
  fitas(col, p, vec2(FA.x, FA.y), -FA.w, 0.016, 7.0, 0.35, 0.0, 5.0, cab);
  fitas(col, p, vec2(FA.x, FA.z), FA.w, 0.02, 5.5, -0.3, 2.0, 4.0, cab - 0.25);
  quadrado(col, fc, e);
  col += exp(-sq((p.x * 0.55 + p.y - SW) * 3.0)) * (0.05 + FL * 0.1);
  col *= 1.0 - 0.22 * ss(0.5, 1.3, length(p * vec2(1.0 / max(asp, 1.0) * 1.6, 1.0)));
  col += (hash(fc) - 0.5) * 0.008;
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

/** As cores do estúdio: o roxo e o rosa da abertura da story no iPhone; metal no PC (sem roxo). */
export const CORES_DO_ESTUDIO = {
  telefone: [[0x8b / 255, 0x5c / 255, 0xf6 / 255], [0xec / 255, 0x48 / 255, 0x99 / 255]],
  pc: [[0.30, 0.31, 0.34], [0.22, 0.23, 0.26]],
} as const;

/** As fitas de cada um: no iPhone a sair para os cantos da direita; no PC, na metade da direita. */
export function fitasDaForma(forma: FormaDoCartao, asp: number): { FA: [number, number, number, number]; XS: number; FW: number } {
  return forma.pc
    ? { FA: [asp * 0.3, 0.5, -0.5, 0.12], XS: asp * 0.06, FW: 0.05 }
    : { FA: [asp * 0.22, 0.6, -0.5, 0.2], XS: -0.05, FW: 0.05 };
}

/** A flutuação sozinha: devagar (17 e 22 s), como a da story. */
export function flutuacao(t: number, semente: number): [number, number] {
  return [0.5 * Math.sin(t * 0.37 + semente), 0.32 * Math.cos(t * 0.29 + semente * 1.3)];
}

/** A faixa de luz: de um lado ao outro em 1,4 s, a abrandar. Fora dela, -9. */
export function faixaDeLuz(desde: number, asp: number): number {
  const k = desde / 1400;
  if (k < 0 || k >= 1) return -9;
  const ext = asp * 0.3 + 0.75;
  return -ext + 2 * ext * (1 - Math.pow(1 - k, 3));
}

type GL2 = WebGL2RenderingContext;

/**
 * O pintor do PC: o programa e os uniformes num canvas. `null` sem WebGL2 (fica o
 * cartão parado, o de antes).
 */
export function criarPintorDoCartao(canvas: HTMLCanvasElement, forma: FormaDoCartao): {
  pintar(estado: EstadoDoCartao): void;
  destruir(): void;
} | null {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'low-power' }) as GL2 | null;
  if (!gl) return null;
  const sh = (tipo: number, src: string) => {
    const s = gl.createShader(tipo)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vs = sh(gl.VERTEX_SHADER, VERT_DO_CARTAO);
  const fs = sh(gl.FRAGMENT_SHADER, FRAG_DO_CARTAO);
  if (!vs || !fs) return null;
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(UNIFORMES.map((n) => [n, gl.getUniformLocation(prog, n)])) as Record<(typeof UNIFORMES)[number], WebGLUniformLocation | null>;
  const [c1, c2] = forma.pc ? CORES_DO_ESTUDIO.pc : CORES_DO_ESTUDIO.telefone;
  return {
    pintar(s) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (w < 2 || h < 2) return;
      const W = Math.round(w * dpr), H = Math.round(h * dpr);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      const q = forma.quadrado;
      const f = fitasDaForma(forma, w / h);
      gl.viewport(0, 0, W, H);
      gl.uniform2f(U.R, W, H);
      gl.uniform1f(U.T, s.t);
      gl.uniform2f(U.P, s.P[0], s.P[1]);
      gl.uniform4f(U.SQ, q.x * dpr, (h - q.y - q.lado) * dpr, q.lado * dpr, q.lado * dpr);
      gl.uniform1f(U.RQ, q.raio * dpr);
      gl.uniform3f(U.C1, c1[0], c1[1], c1[2]);
      gl.uniform3f(U.C2, c2[0], c2[1], c2[2]);
      gl.uniform1f(U.SW, s.SW);
      gl.uniform1f(U.DPR, dpr);
      gl.uniform4f(U.FA, ...f.FA);
      gl.uniform1f(U.XS, f.XS);
      gl.uniform1f(U.FW, f.FW);
      gl.uniform1f(U.IN, s.IN);
      gl.uniform1f(U.FL, s.FL);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destruir() {
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

/** O que a página do iPhone precisa de saber (os textos já traduzidos). */
export type DadosDaPagina = {
  ano: number;
  rotulo: string;
  titulo: string;
  legenda: string;
  /** "metal" ou "cheio", como a opção "Play button" da Personalização. */
  play: 'metal' | 'cheio';
  /** A primeira vez: as fitas desenham-se e as luas juntam-se. */
  entrada: boolean;
};

/** A folga à volta do cartão dentro da WebView: para a sombra e para a inclinação. */
export const MARGEM_DA_PAGINA = 14;

/**
 * A página do iPhone: o cartão inteiro, com o seu relógio. Fala com a app por
 * `window.ReactNativeWebView.postMessage` ("pronto", "semGL") e ouve
 * `window.cartao.*` (`giro`, `entrada`, `abrir`, `pousar`, `ativo`, `acordar`).
 *
 * A 30 fotogramas por segundo, e adormece ao fim de um minuto sem inclinação nem
 * toque (a flutuação volta ao centro e o desenho pára): o cartão vive na Home.
 */
export function paginaDoCartao(d: DadosDaPagina): string {
  const forma = FORMA_TELEFONE;
  const dados = JSON.stringify({ ...d, forma, uniformes: UNIFORMES, cores: CORES_DO_ESTUDIO.telefone }).replace(/</g, '\\u003c');
  const M = MARGEM_DA_PAGINA;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>
html, body { margin: 0; height: 100%; background: transparent; overflow: hidden; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
body { font-family: -apple-system, system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
#lugar { position: fixed; left: ${M}px; right: ${M}px; top: ${M}px; bottom: ${M}px; perspective: 900px; }
#cartao { position: absolute; inset: 0; border-radius: ${forma.raio}px; overflow: hidden; background: #060608; opacity: 0;
  will-change: transform; box-shadow: 0 14px 30px rgba(0,0,0,.5); }
#cv { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.textos { position: absolute; left: ${forma.quadrado.x + forma.quadrado.lado + 12}px; right: 16px; top: 16px; display: flex; flex-direction: column; gap: 4px; }
.rotulo { font: 600 11px/1.3 -apple-system, system-ui, sans-serif; letter-spacing: 1.2px; text-transform: uppercase; color: rgba(255,255,255,.62); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.titulo { font: 800 28px/1.15 -apple-system, system-ui, sans-serif; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.legenda { font: 500 13px/1.35 -apple-system, system-ui, sans-serif; color: rgba(255,255,255,.78); display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.play { position: absolute; right: 16px; bottom: 16px; width: 48px; height: 48px; border-radius: 50%; display: grid; place-items: center; }
.play.metal { background: conic-gradient(from calc(200deg + var(--px, 0) * 50deg), #f4f5f7, #9a9ca3, #e9eaee, #6d6f76, #f4f5f7, #a3a5ab, #f4f5f7);
  box-shadow: inset 0 1px 1px rgba(255,255,255,.85), inset 0 -2px 4px rgba(0,0,0,.35), 0 6px 16px rgba(0,0,0,.45); }
.play.cheio { background: #E9EAEE; }
.play svg { width: 20px; height: 20px; margin-left: 3px; fill: #141418; }
.play.cheio svg { fill: #060608; }
</style>
</head>
<body>
<div id="lugar"><div id="cartao">
  <canvas id="cv"></canvas>
  <div class="textos" id="textos"><div class="rotulo" id="rotulo"></div><div class="titulo" id="titulo"></div><div class="legenda" id="legenda"></div></div>
  <div class="play" id="play"><svg viewBox="0 0 24 24"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z"/></svg></div>
</div></div>
<script id="frag" type="x-shader/x-fragment">${FRAG_DO_CARTAO}</script>
<script>window.__CARTAO__ = ${dados};</script>
<script>
'use strict';
(function () {
  var D = window.__CARTAO__;
  var enviar = function (m) { try { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(m)); } catch (e) {} };
  var cartao = document.getElementById('cartao'), cv = document.getElementById('cv'), textos = document.getElementById('textos'), play = document.getElementById('play');
  document.getElementById('rotulo').textContent = D.rotulo;
  document.getElementById('titulo').textContent = D.titulo;
  document.getElementById('legenda').textContent = D.legenda;
  play.className = 'play ' + (D.play === 'metal' ? 'metal' : 'cheio');

  var gl = cv.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'low-power' });
  var U = null;
  function sh(tipo, src) { var s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; }
  if (gl) {
    var vs = sh(gl.VERTEX_SHADER, ${JSON.stringify(VERT_DO_CARTAO)});
    var fs = sh(gl.FRAGMENT_SHADER, document.getElementById('frag').textContent);
    if (vs && fs) {
      var prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
      if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        var loc = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        U = {}; D.uniformes.forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
      }
    }
  }
  // Sem WebGL a app fica com o cartão parado (o de antes).
  if (!U) { enviar({ tipo: 'semGL' }); return; }

  var t0 = performance.now(), antes = t0, ultimo = 0, pedido = 0, ativo = true, dormir = false, pronto = false;
  var P = [0, 0], giro = null, vida = t0;
  var IN = D.entrada ? 0 : 1, FL = 0, sw0 = D.entrada ? 1e15 : t0 + 500, entrada = null, ondula = 1;
  function eo(k) { k = Math.min(1, Math.max(0, k)); return 1 - Math.pow(1 - k, 3); }
  function faixa(desde, asp) { var k = desde / 1400; if (k < 0 || k >= 1) return -9; var ext = asp * 0.3 + 0.75; return -ext + 2 * ext * eo(k); }
  function fitas(asp) { return { FA: [asp * 0.22, 0.6, -0.5, 0.2], XS: -0.05, FW: 0.05 }; }

  function pintar(t) {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = cartao.clientWidth, h = cartao.clientHeight;
    if (w < 2 || h < 2) return;
    var W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    var q = D.forma.quadrado, f = fitas(w / h);
    gl.viewport(0, 0, W, H);
    gl.uniform2f(U.R, W, H); gl.uniform1f(U.T, t); gl.uniform2f(U.P, P[0], P[1]);
    gl.uniform4f(U.SQ, q.x * dpr, (h - q.y - q.lado) * dpr, q.lado * dpr, q.lado * dpr); gl.uniform1f(U.RQ, q.raio * dpr);
    gl.uniform3f(U.C1, D.cores[0][0], D.cores[0][1], D.cores[0][2]); gl.uniform3f(U.C2, D.cores[1][0], D.cores[1][1], D.cores[1][2]);
    gl.uniform1f(U.SW, faixa(performance.now() - sw0, w / h)); gl.uniform1f(U.DPR, dpr);
    gl.uniform4f(U.FA, f.FA[0], f.FA[1], f.FA[2], f.FA[3]); gl.uniform1f(U.XS, f.XS); gl.uniform1f(U.FW, f.FW);
    gl.uniform1f(U.IN, IN); gl.uniform1f(U.FL, FL);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function ciclo(agora) {
    pedido = 0;
    if (!ativo || dormir) return;
    pedido = requestAnimationFrame(ciclo);
    // 30 fotogramas por segundo chegam para o que mexe devagar.
    if (agora - ultimo < 32) return;
    var dt = Math.min(0.1, (agora - antes) / 1000); antes = agora; ultimo = agora;
    var t = (agora - t0) / 1000;
    var quieto = agora - vida > 60000;
    var alvo = giro && agora - giro.em < 4000 ? giro.P
      : quieto ? [0, 0] : [0.5 * Math.sin(t * 0.37), 0.32 * Math.cos(t * 0.29)];
    P[0] += (alvo[0] - P[0]) * Math.min(1, dt * 4);
    P[1] += (alvo[1] - P[1]) * Math.min(1, dt * 4);
    if (entrada) { var k = (agora - entrada) / 1300; IN = eo(k); if (k >= 1) { IN = 1; entrada = null; } }
    FL *= Math.exp(-dt * 2.6);
    if (agora - sw0 > 9000 && !quieto) sw0 = agora;
    // a entrada: sobe e aparece; o clarão de abrir: cresce um pouco
    ondula += ((quieto ? 0 : 1) - ondula) * Math.min(1, dt * 1.5);
    var ein = IN, bob = Math.sin(t * 1.15) * 2.2 * ondula;
    var esc = (0.96 + 0.04 * ein) * (1 + FL * 0.035);
    cartao.style.opacity = String(Math.min(1, ein * 2.2));
    cartao.style.transform = 'translateY(' + (bob + (1 - ein) * 14).toFixed(2) + 'px) rotateX(' + (P[1] * 6).toFixed(2) + 'deg) rotateY(' + (P[0] * 8).toFixed(2) + 'deg) scale(' + esc.toFixed(4) + ')';
    cartao.style.boxShadow = (-P[0] * 10).toFixed(1) + 'px ' + (14 + P[1] * 8 - bob).toFixed(1) + 'px 30px rgba(0,0,0,.5)';
    cartao.style.setProperty('--px', P[0].toFixed(3));
    textos.style.opacity = play.style.opacity = String(Math.min(1, Math.max(0, (ein - 0.35) / 0.45)));
    pintar(t);
    if (!pronto) { pronto = true; enviar({ tipo: 'pronto' }); }
    // Um minuto sem nada: volta ao centro e pára de desenhar.
    if (quieto && !entrada && FL < 0.01 && ondula < 0.01 && Math.abs(P[0]) + Math.abs(P[1]) < 0.002) dormir = true;
  }
  function andar() { if (!pedido && ativo && !dormir) { antes = performance.now(); pedido = requestAnimationFrame(ciclo); } }
  function acordar() { vida = performance.now(); if (dormir) { dormir = false; andar(); } }

  window.cartao = {
    giro: function (x, y) { giro = { P: [Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y))], em: performance.now() }; acordar(); },
    entrada: function () { entrada = performance.now(); IN = 0; sw0 = entrada + 250; acordar(); },
    abrir: function () { FL = 1; sw0 = performance.now(); acordar(); },
    pousar: function () { FL = 0.45; sw0 = performance.now() + 150; acordar(); },
    ativo: function (sim) { ativo = !!sim; if (ativo) { acordar(); andar(); } },
    acordar: acordar,
  };
  // Com "entrada", o cartão fica escondido até a app dizer (quando a abertura sair da frente).
  andar();
})();
</script>
</body>
</html>`;
}
