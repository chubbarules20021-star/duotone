/**
 * O limiter depois do equalizador (2/12), nas duas plataformas.
 *
 * O João, com colunas, na 7.7: "o som tem distorção a qualquer decibel acima de
 * 0". As músicas chegam já masterizadas perto de 0 dBFS, por isso qualquer
 * reforço do EQ passa da saída, e quem segura isso é o limiter. Os dois que
 * havia não o seguravam bem:
 *
 * - **PC**: um `DynamicsCompressorNode` do Chromium a rácio 20. É um compressor,
 *   não um limiter: deixa passar parte do excesso (o que fica acima de 0 dBFS
 *   corta-se seco na saída do WebView) e, ao soltar, modula os graves.
 * - **iPhone**: ataque instantâneo amostra a amostra, sem antecipação, a soltar
 *   logo a seguir. Num grave reforçado o ganho descia de repente em CADA ciclo
 *   da onda (60 a 120 vezes por segundo) e entortava-a: ouve-se como distorção.
 *
 * O que os dois passam a fazer é o de um limiter a sério:
 * - **antecipação**: o ganho começa a descer ANTES do pico (5 ms), em rampa, em
 *   vez de cortar a onda no próprio pico;
 * - **segurar**: depois de descer, fica 30 ms (mais do que um ciclo a 40 Hz)
 *   antes de soltar, para não subir e descer a cada ciclo de um grave;
 * - **soltar** em 150 ms, como antes;
 * - **teto a -1 dBFS** (era -0,1): os picos entre amostras e a recodificação do
 *   Bluetooth passavam de 0 com -0,1.
 *
 * O ganho é o mesmo nos canais todos (a imagem estéreo não anda). Com o EQ plano
 * o limiter não faz nada, como antes.
 *
 * Os dois motores não podem partilhar o código: o PC corre isto num
 * `AudioWorklet` (blocos de 128 amostras, por isso antecipa com uma linha de
 * atraso de 5 ms), o iPhone no tap nativo em Swift (`Puro/LimitadorDoEq.swift`),
 * que recebe blocos grandes e antecipa DENTRO do bloco, sem atraso nenhum. O
 * `ganhosDoBloco` daqui é o gémeo em JavaScript do Swift: o CI compara-os
 * (`scripts/swift/teste-limitador.swift`, no `swift-puro.yml`).
 */

export const TETO_DB = -1;
export const ANTECIPACAO_MS = 5;
export const SEGURAR_MS = 30;
export const SOLTAR_MS = 150;

export type Limitador = {
  /** As amostras de atraso que o limiter junta ao som (a antecipação). */
  atraso: number;
  /**
   * Um bloco: `entrada[canal][i]` para `saida[canal][i]` (podem ser os mesmos
   * arrays). Desligado (`ativo` falso), deixa o ganho voltar a 1 e só atrasa:
   * ligar e desligar não dá estalo nem salta som.
   */
  processar(entrada: ArrayLike<number>[], saida: Float32Array[], frames: number, ativo: boolean): void;
  /** O ganho de agora (1 = não está a baixar nada), para diagnóstico. */
  ganho(): number;
};

/**
 * O limiter do PC, com linha de atraso. AUTOCONTIDA DE PROPÓSITO: o
 * `motorDeAudio.web.tsx` copia esta função, como texto, para dentro do
 * `AudioWorklet`, onde não há imports. Nada de fora dela, e só sintaxe que o
 * Babel não troque por ajudantes (sem classes, sem desestruturação, sem spread).
 *
 * O ganho de cada amostra é o MÍNIMO do que as próximas 5 ms pedem (um mínimo
 * deslizante, com uma fila monótona, sobre a janela de segurar), suavizado por
 * uma média móvel do tamanho da antecipação. Como a janela do mínimo é maior do
 * que a da média, a média de valores que já são todos <= ao pedido pelo pico
 * também o é: nenhuma amostra passa do teto.
 */
export function criarLimitador(
  taxa: number, canais: number, tetoDb: number, antecipacaoMs: number, segurarMs: number, soltarMs: number,
): Limitador {
  var teto = Math.pow(10, tetoDb / 20);
  var L = Math.max(1, Math.round((antecipacaoMs * taxa) / 1000));
  var H = Math.max(L + 1, Math.round(((antecipacaoMs + segurarMs) * taxa) / 1000));
  var soltar = Math.exp(-1 / Math.max(1, (soltarMs * taxa) / 1000));
  var linhas: Float32Array[] = [];
  for (var c = 0; c < canais; c++) linhas.push(new Float32Array(L));
  // Se cada amostra da linha entrou com o limiter ligado: a rede de segurança só
  // corta essas (ao ligar, as que já lá estavam saem como entraram, e não aos saltos).
  var marcas = new Uint8Array(L);
  var pos = 0;
  // O mínimo deslizante: uma fila de (valor, instante) com os valores a crescer.
  var cap = H + 1;
  var filaV = new Float64Array(cap);
  var filaT = new Float64Array(cap);
  var cabeca = 0;
  var tamanho = 0;
  var n = 0;
  var envelope = 1;
  // A média móvel: começa cheia de 1.
  var caixa = new Float64Array(L);
  for (var k = 0; k < L; k++) caixa[k] = 1;
  var cpos = 0;
  var soma = L;
  var g = 1;
  return {
    atraso: L,
    ganho: function () { return g; },
    processar: function (entrada, saida, frames, ativo) {
      var nc = Math.min(canais, entrada.length, saida.length);
      for (var i = 0; i < frames; i++) {
        var pico = 0;
        for (var c2 = 0; c2 < nc; c2++) {
          var x = entrada[c2][i];
          var a = x < 0 ? -x : x;
          if (a > pico) pico = a;
        }
        var pedido = ativo && pico > teto ? teto / pico : 1;
        // Entra na fila: sai de trás tudo o que não é menor do que ele.
        while (tamanho > 0 && filaV[(cabeca + tamanho - 1) % cap] >= pedido) tamanho--;
        filaV[(cabeca + tamanho) % cap] = pedido;
        filaT[(cabeca + tamanho) % cap] = n;
        tamanho++;
        // Sai da frente o que já não está na janela.
        while (filaT[cabeca] <= n - H) { cabeca = (cabeca + 1) % cap; tamanho--; }
        var minimo = filaV[cabeca];
        envelope = minimo < envelope ? minimo : minimo + (envelope - minimo) * soltar;
        soma += envelope - caixa[cpos];
        caixa[cpos] = envelope;
        cpos = cpos + 1 === L ? 0 : cpos + 1;
        g = soma / L;
        if (g > 1) g = 1;
        var marcada = marcas[pos];
        marcas[pos] = ativo ? 1 : 0;
        for (var c3 = 0; c3 < nc; c3++) {
          var atrasada = linhas[c3][pos];
          linhas[c3][pos] = entrada[c3][i];
          var y = atrasada * g;
          // Rede de segurança contra o arredondamento da soma: na prática nunca
          // atua. Só nas que entraram ligadas: desligado, o som passa como vem
          // (com o EQ plano, uma música masterizada a 0 dBFS ficava cortada a -1).
          if (marcada) { if (y > teto) y = teto; else if (y < -teto) y = -teto; }
          saida[c3][i] = y;
        }
        pos = pos + 1 === L ? 0 : pos + 1;
        n++;
      }
    },
  };
}

/** O estado do limiter do iPhone, que passa de um bloco para o seguinte. */
export type EstadoDoLimitadorDeBloco = { envelope: number; segurar: number };

/**
 * O gémeo em JavaScript do `LimitadorDoEq.swift` (o do iPhone), que antecipa
 * DENTRO do bloco, sem atraso: o tap do iPhone recebe blocos grandes (milhares
 * de amostras), e o tap pode ligar-se e desligar-se a meio de uma música sem
 * saltar som.
 *
 * Recebe o pico de cada amostra do bloco (o maior dos canais, já com a margem)
 * e deixa no MESMO array o ganho de cada uma:
 * 1. de trás para a frente, o ganho que cada amostra pode ter para os picos que
 *    vêm a seguir caberem no teto, a descer em rampa (~5 ms) até cada pico;
 * 2. da frente para trás, o envelope desce logo ao que é pedido, segura 30 ms e
 *    só depois solta (150 ms). Nunca fica acima do pedido, por isso nenhuma
 *    amostra passa do teto.
 *
 * Um pico logo no início do bloco seguinte não se vê daqui e desce sem rampa;
 * com o segurar, é raro (só quando a música fica mais alta de repente).
 */
export function ganhosDoBloco(picos: Float32Array, frames: number, taxa: number, estado: EstadoDoLimitadorDeBloco): void {
  // Em precisão simples, conta a conta (`f`), como o Float do Swift: é o que
  // deixa o CI comparar os dois sem que um arredondamento troque um "<=".
  const f = Math.fround;
  const teto = f(Math.pow(10, TETO_DB / 20));
  const ataque = f(Math.exp(-1 / Math.max(1, (ANTECIPACAO_MS * taxa) / 1000 / 3)));
  const soltar = f(Math.exp(-1 / Math.max(1, (SOLTAR_MS * taxa) / 1000)));
  const segurar = Math.round((SEGURAR_MS * taxa) / 1000);
  const n = Math.min(frames, picos.length);
  let depois = 1;
  for (let i = n - 1; i >= 0; i--) {
    const pico = picos[i];
    const pedido = pico > teto ? f(teto / pico) : 1;
    const aqui = f(1 - f(f(1 - depois) * ataque));
    depois = pedido < aqui ? pedido : aqui;
    picos[i] = depois;
  }
  let envelope = f(estado.envelope);
  for (let i = 0; i < n; i++) {
    const alvo = picos[i];
    if (alvo <= envelope) {
      envelope = alvo;
      estado.segurar = segurar;
    } else if (estado.segurar > 0) {
      estado.segurar--;
    } else {
      envelope = f(alvo + f(f(envelope - alvo) * soltar));
    }
    picos[i] = envelope;
  }
  estado.envelope = envelope;
}

/**
 * Um bloco inteiro, como o tap o faz: os picos (com a margem), os ganhos, e cada
 * amostra vezes a margem e o ganho. Um bloco maior do que `trabalho` vai aos
 * bocados do tamanho dele (cada bocado antecipa só dentro de si).
 */
export function limitarBloco(
  canais: Float32Array[], frames: number, margem: number, taxa: number,
  estado: EstadoDoLimitadorDeBloco, trabalho: Float32Array,
): void {
  for (let inicio = 0; inicio < frames; inicio += trabalho.length) {
    const quantas = Math.min(trabalho.length, frames - inicio);
    for (let i = 0; i < quantas; i++) {
      let pico = 0;
      for (const canal of canais) {
        const a = Math.abs(canal[inicio + i] * margem);
        if (a > pico) pico = a;
      }
      trabalho[i] = pico;
    }
    ganhosDoBloco(trabalho, quantas, taxa, estado);
    for (let i = 0; i < quantas; i++) {
      const g = margem * trabalho[i];
      for (const canal of canais) canal[inicio + i] *= g;
    }
  }
}

/** O nome do processador do `AudioWorklet` do PC. */
export const NOME_DO_WORKLET = "duotone-limitador";

/**
 * O módulo do `AudioWorklet` do PC, como texto (o motor carrega-o por um Blob):
 * o `criarLimitador` copiado e um processador com um parâmetro `ativo` (0/1).
 * Sem entrada ligada processa silêncio, para a linha de atraso andar; mono vira
 * os dois canais. Nada se aloca por bloco.
 */
export function codigoDoWorklet(): string {
  return [
    "const criar = (" + criarLimitador.toString() + ");",
    "registerProcessor(" + JSON.stringify(NOME_DO_WORKLET) + ", class extends AudioWorkletProcessor {",
    "  static get parameterDescriptors() { return [{ name: \"ativo\", defaultValue: 0, minValue: 0, maxValue: 1, automationRate: \"k-rate\" }]; }",
    "  constructor() { super(); this.l = criar(sampleRate, 2, " + TETO_DB + ", " + ANTECIPACAO_MS + ", " + SEGURAR_MS + ", " + SOLTAR_MS + "); this.par = [null, null]; this.zeros = new Float32Array(128); }",
    "  process(entradas, saidas, p) {",
    "    const o = saidas[0]; if (!o || !o.length) return true;",
    "    const frames = o[0].length; const e = entradas[0];",
    "    if (this.zeros.length !== frames) this.zeros = new Float32Array(frames);",
    "    if (!e || !e.length) { this.par[0] = this.zeros; this.par[1] = this.zeros; }",
    "    else { this.par[0] = e[0]; this.par[1] = e.length > 1 ? e[1] : e[0]; }",
    "    this.l.processar(this.par, o, frames, p.ativo[0] >= 0.5);",
    "    return true;",
    "  }",
    "});",
  ].join('\n');
}
