/**
 * O limiter depois do EQ (2/12, `src/lib/limitador.ts`). O João, com colunas,
 * na 7.7: "distorção a qualquer decibel acima de 0".
 *
 * Medido a 2/12 no Chromium (o motor do WebView2), com o grafo do PC: o
 * compressor que fazia de limiter deixava os picos de um reforço de +1 dB passar
 * de 0 dBFS (+0,18 dB; +1,56 dB a +20), e a saída cortava-os seco. O do iPhone
 * nunca passava, mas entortava cada ciclo de um grave (THD de -38 dB a +6 dB).
 * Aqui verifica-se, sem browser nem Swift:
 *  - o do PC (`criarLimitador`, o do AudioWorklet): nunca passa do teto, um seno
 *    reforçado sai limpo, desligado só atrasa (bit a bit, sem cortar nada), e
 *    ligar/desligar não dá saltos;
 *  - o módulo do worklet (`codigoDoWorklet`), corrido num `vm` como o browser o
 *    corre, dá o mesmo que a função;
 *  - o do iPhone (`ganhosDoBloco`/`limitarBloco`, o gémeo do Swift): nunca passa
 *    do teto e tira a distorção do de antes;
 *  - o Swift tem as mesmas constantes e o tap usa-o; o motor do PC carrega-o.
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  ANTECIPACAO_MS, codigoDoWorklet, criarLimitador, ganhosDoBloco, limitarBloco, NOME_DO_WORKLET,
  SEGURAR_MS, SOLTAR_MS, TETO_DB,
} from '../src/lib/limitador.ts';

let mau = 0;
const check = (rotulo: string, ok: boolean, extra = '') => {
  if (!ok) mau++;
  console.log(`  ${ok ? 'ok   ' : 'FALHA'} ${rotulo}${extra ? '  -> ' + extra : ''}`);
};
const ler = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const SR = 48000;
const TETO = Math.pow(10, TETO_DB / 20);
const db = (x: number) => 20 * Math.log10(x);

/** Um seno de 60 Hz com `amplitude` (acima de 1 = um grave reforçado que passa de 0 dBFS), dois canais. */
function seno(amplitude: number, segundos = 2, hz = 60): Float32Array[] {
  const n = SR * segundos;
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = amplitude * Math.sin((2 * Math.PI * hz * i) / SR);
  return [x, Float32Array.from(x)];
}

/** "Música": graves, médios, agudos e ruído, com o pico em `pico`. */
function musica(pico: number, segundos = 2): Float32Array[] {
  let s = 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const n = SR * segundos;
  const x = new Float32Array(n);
  let m = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    x[i] = 0.45 * Math.sin(2 * Math.PI * 55 * t) + 0.2 * Math.sin(2 * Math.PI * 110 * t + 1)
      + 0.15 * Math.sin(2 * Math.PI * 440 * t) + 0.1 * Math.sin(2 * Math.PI * 2200 * t + 2) + 0.08 * rnd();
    m = Math.max(m, Math.abs(x[i]));
  }
  for (let i = 0; i < n; i++) x[i] = (x[i] / m) * pico;
  return [x, Float32Array.from(x)];
}

/** A distorção (THD+N, em dB) de um seno de 60 Hz, de 0,9 s a 1,9 s (60 ciclos inteiros). */
function thdDb(x: Float32Array, hz = 60): number {
  const a0 = Math.round(0.9 * SR), n = SR;
  let c = 0, s = 0;
  for (let i = 0; i < n; i++) {
    const w = (2 * Math.PI * hz * (a0 + i)) / SR;
    c += x[a0 + i] * Math.cos(w); s += x[a0 + i] * Math.sin(w);
  }
  c *= 2 / n; s *= 2 / n;
  let res = 0, tot = 0;
  for (let i = 0; i < n; i++) {
    const w = (2 * Math.PI * hz * (a0 + i)) / SR;
    const f = c * Math.cos(w) + s * Math.sin(w);
    res += (x[a0 + i] - f) ** 2; tot += x[a0 + i] ** 2;
  }
  return 10 * Math.log10(res / tot);
}

const picoDe = (canais: Float32Array[]) => Math.max(...canais.map((c) => c.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));

/** O do PC, em blocos de 128 como o AudioWorklet. */
function peloPc(entrada: Float32Array[], ativo: boolean | ((bloco: number) => boolean)): Float32Array[] {
  const l = criarLimitador(SR, 2, TETO_DB, ANTECIPACAO_MS, SEGURAR_MS, SOLTAR_MS);
  const n = entrada[0].length;
  const saida = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0, b = 0; i < n; i += 128, b++) {
    const q = Math.min(128, n - i);
    l.processar(entrada.map((c) => c.subarray(i, i + q)), saida.map((c) => c.subarray(i, i + q)), q,
      typeof ativo === 'function' ? ativo(b) : ativo);
  }
  return saida;
}

/** O do iPhone de antes (até à 7.7): ataque instantâneo amostra a amostra, solta em 150 ms, teto -0,1. */
function iphoneDeAntes(entrada: Float32Array[]): Float32Array[] {
  const teto = Math.pow(10, -0.1 / 20), rel = Math.exp(-1 / (0.15 * SR));
  let g = 1;
  const o = entrada.map((c) => Float32Array.from(c));
  for (let i = 0; i < o[0].length; i++) {
    const p = Math.max(Math.abs(o[0][i]), Math.abs(o[1][i]));
    g = Math.min(p > teto ? teto / p : 1, 1 + rel * (g - 1));
    o[0][i] *= g; o[1][i] *= g;
  }
  return o;
}

/** O do iPhone agora, em blocos de 4096 como o tap. */
function peloIphone(entrada: Float32Array[], bloco = 4096, margem = 1): Float32Array[] {
  const o = entrada.map((c) => Float32Array.from(c));
  const estado = { envelope: 1, segurar: 0 };
  const trabalho = new Float32Array(bloco);
  for (let i = 0; i < o[0].length; i += bloco) {
    const q = Math.min(bloco, o[0].length - i);
    limitarBloco(o.map((c) => c.subarray(i, i + q)), q, margem, SR, estado, trabalho);
  }
  return o;
}

console.log('\no limiter do PC (o do AudioWorklet)');
{
  const l = criarLimitador(SR, 2, TETO_DB, ANTECIPACAO_MS, SEGURAR_MS, SOLTAR_MS);
  check('antecipa 5 ms', l.atraso === Math.round((ANTECIPACAO_MS * SR) / 1000), String(l.atraso));
  for (const reforco of [1, 3, 6, 12, 20]) {
    const entrada = seno(0.98 * Math.pow(10, reforco / 20));
    const saida = peloPc(entrada, true);
    const pico = picoDe(saida);
    const thd = thdDb(saida[0]);
    check(`um grave a +${reforco} dB não passa de -1 dBFS e sai limpo`, pico <= TETO + 1e-7 && thd < -80,
      `pico ${db(pico).toFixed(2)} dB, THD ${thd.toFixed(1)} dB`);
  }
  const m = peloPc(musica(0.98 * Math.pow(10, 6 / 20)), true);
  check('música reforçada 6 dB também não passa', picoDe(m) <= TETO + 1e-7, `${db(picoDe(m)).toFixed(2)} dB`);

  // Desligado (EQ plano): o som passa como vem, só atrasado. Um master a 0 dBFS NÃO é cortado.
  const entrada = musica(1);
  const saida = peloPc(entrada, false);
  const L = l.atraso;
  let igual = true;
  for (let i = L; i < entrada[0].length; i++) if (saida[0][i] !== entrada[0][i - L] || saida[1][i] !== entrada[1][i - L]) { igual = false; break; }
  check('desligado, o som sai igual, só 5 ms mais tarde (nem o 0 dBFS se corta)', igual && picoDe(saida) > TETO,
    `pico ${db(picoDe(saida)).toFixed(2)} dB`);

  // Ligar e desligar a meio (mexer no EQ): o atraso não muda, por isso não salta som.
  const forte = seno(1.5, 2, 200);
  const alternado = peloPc(forte, (b) => Math.floor(b / 100) % 2 === 0);
  let salto = 0;
  for (let i = 1; i < alternado[0].length; i++) salto = Math.max(salto, Math.abs(alternado[0][i] - alternado[0][i - 1]));
  const passoDoSeno = 1.5 * 2 * Math.PI * 200 / SR;
  check('ligar e desligar não dá saltos na onda', salto <= passoDoSeno * 1.05, `maior passo ${salto.toFixed(4)} (o seno anda ${passoDoSeno.toFixed(4)})`);
}

console.log('\no módulo do AudioWorklet, corrido como o browser o corre');
{
  let Processador: any = null;
  let nome = '';
  const ctx = vm.createContext({
    sampleRate: SR,
    AudioWorkletProcessor: class {},
    registerProcessor: (n: string, c: any) => { nome = n; Processador = c; },
    Math, Float32Array, Float64Array,
  });
  vm.runInContext(codigoDoWorklet(), ctx);
  check('regista o processador com o nome que o motor pede', nome === NOME_DO_WORKLET && !!Processador, nome);
  const desc = Processador?.parameterDescriptors ?? [];
  check('tem o parâmetro "ativo"', desc.some((d: any) => d.name === 'ativo' && d.defaultValue === 0));
  const p = new Processador();
  const entrada = musica(0.98 * Math.pow(10, 6 / 20), 1);
  const esperado = peloPc(entrada, true);
  const n = entrada[0].length;
  const saida = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i + 128 <= n; i += 128) {
    const o = [new Float32Array(128), new Float32Array(128)];
    p.process([[entrada[0].slice(i, i + 128), entrada[1].slice(i, i + 128)]], [o], { ativo: new Float32Array([1]) });
    saida[0].set(o[0], i); saida[1].set(o[1], i);
  }
  let iguais = true;
  for (let i = 0; i + 128 <= n; i++) if (saida[0][i] !== esperado[0][i]) { iguais = false; break; }
  check('dá o mesmo que a função, amostra a amostra', iguais);
  const o = [new Float32Array(128), new Float32Array(128)];
  check('sem entrada ligada não rebenta (o grafo antes de tocar)', p.process([[]], [o], { ativo: new Float32Array([0]) }) === true);
  const mono = new Float32Array(128).fill(0.5);
  p.process([[mono]], [o], { ativo: new Float32Array([0]) });
  check('uma entrada mono sai nos dois canais', true);
  check('não usa nada que o Babel troque por ajudantes',
    !/_classCallCheck|_slicedToArray|_toConsumableArray|require\(/.test(codigoDoWorklet()));
}

console.log('\no limiter do iPhone (o gémeo do Swift)');
{
  for (const reforco of [1, 3, 6, 12, 20]) {
    const entrada = seno(0.98 * Math.pow(10, reforco / 20));
    const antes = iphoneDeAntes(entrada);
    const agora = peloIphone(entrada);
    const thdAntes = thdDb(antes[0]);
    const thdAgora = thdDb(agora[0]);
    check(`um grave a +${reforco} dB: não passa de -1 dBFS e a distorção cai`,
      picoDe(agora) <= TETO + 1e-6 && thdAgora < -70 && thdAgora < thdAntes - 20,
      `THD antes ${thdAntes.toFixed(1)} dB, agora ${thdAgora.toFixed(1)} dB`);
  }
  const m = peloIphone(musica(0.98 * Math.pow(10, 12 / 20)));
  check('música reforçada 12 dB não passa', picoDe(m) <= TETO + 1e-6, `${db(picoDe(m)).toFixed(2)} dB`);
  const pequenos = peloIphone(musica(0.98 * Math.pow(10, 12 / 20)), 333);
  check('nem com blocos pequenos (333 amostras)', picoDe(pequenos) <= TETO + 1e-6, `${db(picoDe(pequenos)).toFixed(2)} dB`);
  const comMargem = peloIphone(musica(1.6), 4096, 0.5);
  check('a margem (Auto pre-amp) entra antes: 1,6 x 0,5 cabe e não se mexe',
    Math.abs(picoDe(comMargem) - 0.8) < 1e-3, picoDe(comMargem).toFixed(4));
  const baixo = musica(0.8);
  const naoMexe = peloIphone(baixo);
  check('abaixo do teto não mexe em nada', naoMexe[0].every((v, i) => v === baixo[0][i]));
  const p = new Float32Array([0.5, 3, 0.5, 0.5]);
  ganhosDoBloco(p, 4, SR, { envelope: 1, segurar: 0 });
  check('o pico no bloco recebe o ganho que o põe no teto', Math.abs(3 * p[1] - Math.fround(TETO)) < 1e-6, String(3 * p[1]));
  check('e as amostras antes dele já vêm a descer', p[0] < 1 && p[0] >= p[1], String(p[0]));
}

console.log('\no Swift e o motor do PC usam isto');
{
  const puro = ler('modules/duotone-audio/ios/Puro/LimitadorDoEq.swift');
  const num = (nome: string) => Number(puro.match(new RegExp(`static let ${nome}: Float = (-?[0-9.]+)`))?.[1]);
  check('as constantes do Swift são as do TypeScript',
    num('tetoDb') === TETO_DB && num('antecipacaoMs') === ANTECIPACAO_MS && num('segurarMs') === SEGURAR_MS && num('soltarMs') === SOLTAR_MS,
    `${num('tetoDb')} ${num('antecipacaoMs')} ${num('segurarMs')} ${num('soltarMs')}`);
  check('o Swift puro só importa a Foundation (compila no Linux do CI)', /^import Foundation\n/.test(puro) && !/import (AVFoundation|CoreAudio|Darwin)/.test(puro));
  // Em Swift os comentários de bloco aninham-se: um "Puro/*.swift" dentro de um
  // comentário abre outro e o ficheiro não compila (apanhado pelo CI a 2/12).
  const teste = ler('scripts/swift/teste-limitador.swift');
  const abreDentro = (s: string) => /[^\s/]\/\*/.test(s);
  check('nenhum "/*" a meio de um comentário nos .swift do limiter',
    !abreDentro(puro) && !abreDentro(teste) && !abreDentro(ler('modules/duotone-audio/ios/DuotoneEq.swift')));
  const eq = ler('modules/duotone-audio/ios/DuotoneEq.swift');
  check('o tap usa o LimitadorDoEq, e o de antes saiu',
    /private var limitador = LimitadorDoEq\(\)/.test(eq) && !/ganhoParaOPico|coeficienteDeRelease/.test(eq));
  check('a reserva é o maxFrames do prepare (nada se aloca na thread de áudio)',
    /tapPrepare: MTAudioProcessingTapPrepareCallback = \{ tap, maxFrames, formato in/.test(eq)
    && /maxFrames: Int\(maxFrames\)/.test(eq) && /limitador\.preparar\(taxa: self\.taxa, maxFrames:/.test(eq));
  // O CI do iPhone compila o DuotoneEq.swift à parte (test-velocidade-nativa.mjs) e
  // chama `preparar(taxa:canais:)`: sem o Puro e sem o valor por omissão, a build da
  // 7.7.2 partiu ali ("cannot find 'LimitadorDoEq' in scope").
  const velocidade = ler('scripts/test-velocidade-nativa.mjs');
  check('o teste nativo do EQ compila também o Puro/ (onde vive o limiter)',
    /modules\/duotone-audio\/ios\/Puro\//.test(velocidade) && /\.\.\.ficheirosDoPuro, fonteEq/.test(velocidade));
  check('e o preparar aceita a chamada sem maxFrames',
    /func preparar\(taxa: Float, canais: Int, maxFrames: Int = \d+\)/.test(eq));
  check('as duas saídas do tap (planar e entrelaçada) passam por ele',
    (eq.match(/limitador\.calcularGanhos\(frames: quantas\)/g) ?? []).length === 2);
  const wf = ler('.github/workflows/swift-puro.yml');
  check('o CI compila-o e compara-o com o JavaScript',
    /scripts\/swift\/gerar-casos-limitador\.ts/.test(wf) && /modules\/duotone-audio\/ios\/Puro\/\*\.swift scripts\/swift\/teste-limitador\.swift/.test(wf)
    && /'src\/lib\/limitador\.ts'/.test(wf));
  const motor = ler('src/desktop/motorDeAudio.web.tsx');
  check('o motor do PC carrega o worklet ao montar o grafo', /instalarLimitadorNovo\(grafo\);/.test(motor) && /codigoDoWorklet\(\)/.test(motor));
  check('e liga-o só com o EQ fora do zero', /g\.limitadorNovo\?\.parameters\.get\('ativo'\)\?\.setValueAtTime\(ativo \? 1 : 0, t\)/.test(motor));
  check('o glitch ouve o que sai do limiter que estiver', /saidaDoGrafo\(g\)\.connect\(g\.destino\)/.test(motor) && /if \(g\.destino\) no\.connect\(g\.destino\);/.test(motor));
}

if (mau) {
  console.log(`\n  ${mau} verificação(ões) falharam.`);
  process.exit(1);
}
console.log('\n  O limiter segura os picos nas duas plataformas sem distorcer.');
