/**
 * Equalizador: bandas, perfis, e a memória por faixa.
 *
 * **Como é que isto sequer é possível.** No PC a música toca dentro de um
 * iframe do YouTube, de outra origem — do lado do renderer não lhe tocamos. O
 * que destrava é o `WebFrameMain.executeJavaScript` do Electron, que corre
 * código DENTRO desse frame; lá dentro o `<video>` é local e um
 * `createMediaElementSource` é legítimo. Medido antes de escrever isto: +12 dB
 * contra −12 dB nas bandas altas dão 20,4 dB de diferença, e as bandas não
 * tocadas ficam quietas.
 *
 * Duas tentativas anteriores morreram e ficam aqui registadas para não se
 * repetirem: capturar o áudio do frame e reemitir filtrado **não** funciona
 * (o `enableLocalEcho: false` não cala o original — ouve-se em duplicado), e
 * calar o player para depois reemitir também não (o mute apaga a captura, RMS
 * a zero).
 *
 * Sem imports de runtime — testável em Node puro
 * (`scripts/test-equalizer.ts`), como o `lib/radio.ts`.
 */

/**
 * Dez controlos: prateleiras largas nas pontas e oito bandas de presença no
 * meio. **Esta é a ordem dos ganhos** -- a que se guarda, a que se sincroniza e
 * a do Swift (`DuotoneEq.frequencias`) --, e não a do ecrã: a prateleira de
 * graves (105 Hz) vem antes do pico de 64 Hz. O ecrã mostra-as por frequência
 * (`ORDEM_NO_ECRA`). Mudar esta ordem trocava os ganhos de todos os EQ guardados.
 */
export const BANDAS: readonly number[] = [105, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 10000];
/** Os ids de cada banda, na ordem dos ganhos. Já não se mostram (1/12, opção B):
 * o ecrã diz a frequência (`BANDAS_NO_ECRA`). Ficam para o código e os testes. */
export const ETIQUETAS_BANDAS: readonly string[] = [
  'BASS', 'SUB', 'PUNCH', 'WARM', 'BODY', 'MIDS', 'PRES', 'CLEAR', 'AIR', 'TREBLE',
];

/**
 * A ordem do ecrã (1/12, opção B de `docs/eq-iphone-maquete.html`): o índice
 * no ecrã dá o índice da banda em `BANDAS`. Por frequência, da esquerda para a
 * direita: 64 Hz, a prateleira de graves (105), 125 … 8k, e a de agudos (10k).
 *
 * Só muda o que se vê. Os ganhos continuam na ordem de `BANDAS`, e quem
 * desenha lê `ganhos[ORDEM_NO_ECRA[i]]` na coluna `i`.
 */
export const ORDEM_NO_ECRA: readonly number[] = [1, 0, 2, 3, 4, 5, 6, 7, 8, 9];

/** Os ganhos pela ordem do ecrã (para desenhar a onda). */
export function ganhosNoEcra(ganhos: readonly number[]): Ganhos {
  const g = normalizar(ganhos);
  return ORDEM_NO_ECRA.map((b) => g[b]);
}

export type BandaNoEcra = {
  /** O índice em `BANDAS` (e nos ganhos). */
  banda: number;
  /** A etiqueta por baixo da coluna: a frequência, curta ("64", "1k"). */
  etiqueta: string;
  /** As pontas são prateleiras: sobem tudo o que está para lá delas (◣ ◢). */
  prateleira: 'graves' | 'agudos' | null;
  /** O nome e a frequência, por cima da frase ("Below 105 Hz · Bass"). Também
   * é o nome do deslizador para o leitor de ecrã. */
  titulo: string;
  /** O que a banda faz, numa linha. */
  frase: string;
};

/** O símbolo de cada prateleira, colado à etiqueta: ◣105 e 10k◢. */
export const SIMBOLO_DA_PRATELEIRA = { graves: '◣', agudos: '◢' } as const;

/**
 * As dez colunas, pela ordem do ecrã. Os textos são os que o João escolheu a
 * 1/12; cada um tem a entrada em `src/i18n/fr.ts`.
 */
export const BANDAS_NO_ECRA: readonly BandaNoEcra[] = [
  { banda: 1, etiqueta: '64', prateleira: null, titulo: '64 Hz · Sub',
    frase: 'Sub-bass you feel more than hear.' },
  { banda: 0, etiqueta: '105', prateleira: 'graves', titulo: 'Below 105 Hz · Bass',
    frase: 'All the low end at once, from the kick to the bassline.' },
  { banda: 2, etiqueta: '125', prateleira: null, titulo: '125 Hz · Punch',
    frase: 'The thump of kick drums and basslines.' },
  { banda: 3, etiqueta: '250', prateleira: null, titulo: '250 Hz · Body',
    frase: 'Thickness in voices and guitars; too much sounds muddy.' },
  { banda: 4, etiqueta: '500', prateleira: null, titulo: '500 Hz · Box',
    frase: 'Midrange weight; turn down for a hollow, boxy sound.' },
  { banda: 5, etiqueta: '1k', prateleira: null, titulo: '1 kHz · Vocals',
    frase: 'The centre of voices and main instruments.' },
  { banda: 6, etiqueta: '2k', prateleira: null, titulo: '2 kHz · Edge',
    frase: 'Helps lyrics cut through; too much is tiring.' },
  { banda: 7, etiqueta: '4k', prateleira: null, titulo: '4 kHz · Clarity',
    frase: 'Crisp consonants and guitar bite.' },
  { banda: 8, etiqueta: '8k', prateleira: null, titulo: '8 kHz · Brightness',
    frase: 'Cymbals, hi-hats and “s” sounds; turn down if it hisses.' },
  { banda: 9, etiqueta: '10k', prateleira: 'agudos', titulo: 'Above 10 kHz · Air',
    frase: 'All the top end at once, shimmer and openness.' },
];

/** A frase de quando nenhuma banda está a ser tocada (iPhone). */
export const FRASE_EM_REPOUSO = 'Touch a band to see what it does';

/**
 * O limite em dB para cada lado.
 *
 * Eram 12, passaram a 24 a pedido do Joao (20/9) e desceram para 20 (22/9),
 * tambem a pedido dele. Nao e so o numero no ecra: o iOS prende os ganhos
 * dentro do Swift (`DuotoneEq.normalizar`) -- ha um teste que le o Swift e
 * falha se os dois limites deixarem de bater certo. Ganhos guardados acima do
 * limite sao presos pelo `normalizar` ao ler.
 *
 * O que 20 dB custa, e que nao se pode prometer: a partir de certo ponto o
 * reforco empurra os picos para alem da saida digital, e quem os segura e o
 * limiter (-0,1 dBFS). Ele evita o estalo, nao evita que a musica soe
 * comprimida. Por isso, de origem, o master NAO e atenuado para dar espaco:
 * baixar tudo para caber e o que faz um "bass boost" soar so a volume mais
 * baixo. Quem prefere o som limpo liga o "Auto pre-amp" (2/12, ver
 * `compensacaoDb`).
 */
export const GANHO_MAXIMO = 20;

export type Ganhos = number[];

export const PLANO: Ganhos = BANDAS.map(() => 0);

/**
 * O equalizador arranca sempre neutro. Ajustes explícitos continuam a ser
 * lembrados por faixa, mas nunca passam a ser o padrão global por acidente.
 */
export function ganhosPorOmissao(): Ganhos {
  return PLANO.slice();
}

/** Prende cada banda no intervalo e arredonda a uma casa: um EQ com sete casas
 * decimais não muda nada que se ouça e enche a persistência de lixo. */
export function normalizar(ganhos: readonly number[] | null | undefined): Ganhos {
  const saida = BANDAS.map((_, i) => {
    const v = Number(ganhos?.[i]);
    if (!Number.isFinite(v)) return 0;
    return Math.round(Math.max(-GANHO_MAXIMO, Math.min(GANHO_MAXIMO, v)) * 10) / 10;
  });
  return saida;
}

export function ePlano(ganhos: readonly number[]): boolean {
  return normalizar(ganhos).every((g) => g === 0);
}

// ------------------------------------------------ resposta e headroom ----

export type TipoDeBanda = 'lowshelf' | 'peaking' | 'highshelf';

/** AutoEq usa precisamente esta arquitetura para ajustes de preferência em
 * headphones: low-shelf perto de 105 Hz, high-shelf perto de 10 kHz, e picos
 * para o detalhe entre ambos. */
export const TIPOS: readonly TipoDeBanda[] = [
  'lowshelf',
  'peaking', 'peaking', 'peaking', 'peaking',
  'peaking', 'peaking', 'peaking', 'peaking',
  'highshelf',
];

/** O Q dos oito filtros de pico. Q=1 dá transições musicais e contínuas entre
 * as bandas centrais, sem ressonâncias estreitas. */
export const Q_PICO = 1;

/** A frequência de amostragem assumida para a matemática. O valor exato quase
 * não mexe no resultado (décimas de dB) — o que importa é ser o mesmo aqui e
 * no browser. */
const TAXA = 48000;

/**
 * A magnitude, em dB, de UM biquad a uma frequência. As fórmulas são as do
 * cookbook do Robert Bristow-Johnson, que é o que o Web Audio implementa —
 * por isso o que se calcula aqui é o que se vai ouvir, e não uma aproximação.
 */
function magnitudeDeUm(tipo: TipoDeBanda, f0: number, ganhoDb: number, f: number): number {
  if (ganhoDb === 0) return 0;
  const A = Math.pow(10, ganhoDb / 40);
  const w0 = (2 * Math.PI * f0) / TAXA;
  const cos0 = Math.cos(w0);
  const sin0 = Math.sin(w0);
  const raizA = Math.sqrt(A);

  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
  if (tipo === 'peaking') {
    const alfa = sin0 / (2 * Q_PICO);
    b0 = 1 + alfa * A;
    b1 = -2 * cos0;
    b2 = 1 - alfa * A;
    a0 = 1 + alfa / A;
    a1 = -2 * cos0;
    a2 = 1 - alfa / A;
  } else {
    // S = 1 nas prateleiras, que é o que o Web Audio usa.
    const alfa = (sin0 / 2) * Math.SQRT2;
    if (tipo === 'lowshelf') {
      b0 = A * (A + 1 - (A - 1) * cos0 + 2 * raizA * alfa);
      b1 = 2 * A * (A - 1 - (A + 1) * cos0);
      b2 = A * (A + 1 - (A - 1) * cos0 - 2 * raizA * alfa);
      a0 = A + 1 + (A - 1) * cos0 + 2 * raizA * alfa;
      a1 = -2 * (A - 1 + (A + 1) * cos0);
      a2 = A + 1 + (A - 1) * cos0 - 2 * raizA * alfa;
    } else {
      b0 = A * (A + 1 + (A - 1) * cos0 + 2 * raizA * alfa);
      b1 = -2 * A * (A - 1 + (A + 1) * cos0);
      b2 = A * (A + 1 + (A - 1) * cos0 - 2 * raizA * alfa);
      a0 = A + 1 - (A - 1) * cos0 + 2 * raizA * alfa;
      a1 = 2 * (A - 1 - (A + 1) * cos0);
      a2 = A + 1 - (A - 1) * cos0 - 2 * raizA * alfa;
    }
  }

  // |H(e^jw)|, com z^-1 = cos(w) - j.sin(w).
  const w = (2 * Math.PI * f) / TAXA;
  const c1 = Math.cos(w);
  const s1 = Math.sin(w);
  const c2 = Math.cos(2 * w);
  const s2 = Math.sin(2 * w);
  const numRe = b0 + b1 * c1 + b2 * c2;
  const numIm = -(b1 * s1 + b2 * s2);
  const denRe = a0 + a1 * c1 + a2 * c2;
  const denIm = -(a1 * s1 + a2 * s2);
  const num = Math.hypot(numRe, numIm);
  const den = Math.hypot(denRe, denIm);
  if (den === 0) return 0;
  return 20 * Math.log10(num / den);
}

/** A resposta da cascata inteira a uma frequência, em dB. Os filtros estão em
 * série, por isso os dB somam-se. */
export function respostaDb(ganhos: readonly number[], f: number): number {
  const g = normalizar(ganhos);
  let total = 0;
  for (let i = 0; i < BANDAS.length; i++) total += magnitudeDeUm(TIPOS[i], BANDAS[i], g[i], f);
  return total;
}

/**
 * O pico da curva, em dB — o ponto onde a cascata mais levanta o sinal.
 *
 * **Não é necessariamente o mesmo que o maior ganho dos controlos**, e é essa
 * a razão de existir esta função: os biquads sobrepõem-se e os seus ganhos em
 * dB somam-se onde as curvas se cruzam.
 */
export function picoDb(ganhos: readonly number[]): number {
  let pico = 0;
  // Grelha logarítmica dos 20 Hz aos 20 kHz: 24 pontos por oitava chega para
  // não falhar o topo de nenhuma campânula.
  const oitavas = Math.log2(20000 / 20);
  const passos = Math.round(oitavas * 24);
  for (let i = 0; i <= passos; i++) {
    const f = 20 * Math.pow(2, (i / passos) * oitavas);
    const db = respostaDb(ganhos, f);
    if (db > pico) pico = db;
  }
  return Math.round(pico * 10) / 10;
}

/**
 * O que a curva faz ao VOLUME de música a sério, em dB.
 *
 * É a média em energia da curva com peso igual por oitava — o espectro do
 * ruído rosa, que é a aproximação clássica de programa musical. Pode ser muito
 * diferente do pico quando a subida está concentrada numa ponta do espectro.
 */
export function ganhoDeProgramaDb(ganhos: readonly number[]): number {
  const oitavas = Math.log2(20000 / 20);
  const passos = Math.round(oitavas * 24);
  let soma = 0;
  for (let i = 0; i <= passos; i++) {
    const f = 20 * Math.pow(2, (i / passos) * oitavas);
    soma += Math.pow(10, respostaDb(ganhos, f) / 10);
  }
  return Math.round(10 * Math.log10(soma / (passos + 1)) * 10) / 10;
}

/**
 * O "Auto pre-amp" (2/12, das Definições › Sound, de cada aparelho, desligado de
 * origem). Pedido por um amigo do João que percebe de som: a ±20 dB, sem margem,
 * o limiter (-0,1 dBFS) segura os picos e a música soa comprimida.
 */
let preAmpLigado = false;
export function definirPreAmpAutomatico(ligado: boolean): void {
  preAmpLigado = ligado;
}
export function preAmpAutomatico(): boolean {
  return preAmpLigado;
}

/**
 * Quanto o master baixa antes do limiter, em dB (zero ou negativo).
 *
 * Desligado (de origem), 0: as frequências reforçadas sobem mesmo, e o limiter
 * dos motores segura os picos que passem da saída. É mais alto, e com reforços
 * grandes comprime. Ligado, baixa tudo pelo pico da curva (`picoDb`, o ponto
 * onde a cascata mais levanta, que pode passar do maior controlo): o ponto mais
 * reforçado fica ao nível do original, o resto desce, e o limiter não trabalha.
 * Uma curva só com cortes não baixa nada.
 *
 * Vai para os dois motores pelo `compensacaoLinear`: a `margem` do `DuotoneEq`
 * no iPhone (aplicada à entrada, com rampa) e o nó `margem` do grafo no PC.
 */
export function compensacaoDb(ganhos: readonly number[], preAmp: boolean = preAmpLigado): number {
  if (!preAmp) return 0;
  const pico = picoDb(ganhos);
  return pico > 0 ? -pico : 0;
}

/** A `compensacaoDb` como multiplicador de amplitude (1 sem pre-amp), o que os motores recebem. */
export function compensacaoLinear(ganhos: readonly number[]): number {
  return Math.pow(10, compensacaoDb(ganhos) / 20);
}

export type Perfil = { id: string; nome: string; ganhos: Ganhos };

/**
 * Perfis para MÚSICA. A captura de ecrã que serviu de referência trazia coisas
 * como "FPS Competition", que não têm nada que fazer aqui: um perfil de jogo
 * existe para destacar passos, não para uma canção soar bem.
 *
 * Bass boost e Bright são reforços aditivos: deixam a zona não escolhida em
 * 0 dB. Os restantes perfis moldam o equilíbrio tonal para o efeito indicado.
 */
export const PERFIS: readonly Perfil[] = [
  { id: 'flat', nome: 'Flat', ganhos: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // Reforço aditivo: shelf largo +5 dB e um pouco de punch a 125 Hz. O resto
  // fica literalmente a zero — não se ganha "bass" baixando a música.
  { id: 'bass', nome: 'Bass boost', ganhos: [5, 0, 1.5, 0, 0, 0, 0, 0, 0, 0] },
  // A voz vive entre os 250 Hz e os 4 kHz. Cavar à volta destaca-a sem a subir.
  { id: 'vocal', nome: 'Vocal', ganhos: [-2, -1, 0, 2, 3.5, 3.5, 2, 1, 0, -1] },
  // Analógico: corpo em baixo, brilho cortado. Bom para gravações duras.
  { id: 'warm', nome: 'Warm', ganhos: [3, 0.5, 1, 1, 0, -1, -2, -3, -2, -2.5] },
  // Ar e detalhe aditivos; graves e médios ficam intactos.
  { id: 'bright', nome: 'Bright', ganhos: [0, 0, 0, 0, 0, 0, 0, 1.5, 1, 3.5] },
  // De noite e baixinho, os extremos são os primeiros a desaparecer (curvas de
  // Fletcher-Munson). Levantá-los devolve a musica a volume baixo.
  { id: 'noite', nome: 'Late night', ganhos: [3, 0, 1, -0.5, -1.5, -1, 0.5, 1, 1, 2.5] },
];

export function perfilPorId(id: string | null | undefined): Perfil | null {
  return PERFIS.find((p) => p.id === id) ?? null;
}

/** Que perfil corresponde a estes ganhos, se algum. Serve para a UI marcar o
 * perfil ativo depois de o utilizador mexer nos deslizadores e voltar atrás. */
export function perfilDe(ganhos: readonly number[]): Perfil | null {
  const n = normalizar(ganhos);
  return PERFIS.find((p) => normalizar(p.ganhos).every((g, i) => g === n[i])) ?? null;
}

// ----------------------------------------------------------- a onda ------

/**
 * A onda que o telemóvel desenha entre os pontos das bandas: devolve a altura
 * (0 em cima, `altura` em baixo) em cada x de uma faixa com `largura` de
 * largura, com as bandas a meio de dez colunas iguais -- a mesma grelha dos
 * deslizadores.
 *
 * **Não é a resposta do filtro** (essa é a `respostaDb`): as pontas são
 * prateleiras e a 105 Hz fica ao lado dos 125, por isso a curva real não
 * passaria pelos pontos que o dedo arrasta. Isto é um Catmull-Rom: passa em
 * todos os pontos e dobra suave entre eles, que é o que se lê como "a forma do
 * som". Antes do primeiro ponto e depois do último fica direita.
 *
 * Recebe os ganhos na ordem de `BANDAS` e desenha-os pela do ecrã
 * (`ORDEM_NO_ECRA`, 1/12): a coluna `i` passa em `ganhos[ORDEM_NO_ECRA[i]]`.
 *
 * Presa dentro da caixa: entre dois vizinhos muito diferentes o Catmull-Rom
 * passa um pouco do mais alto, e não pode sair por cima dos deslizadores.
 */
export function ondaDoEqualizador(
  ganhos: readonly number[],
  largura: number,
  altura: number,
): (x: number) => number {
  const g = ganhosNoEcra(ganhos);
  const n = g.length;
  const coluna = largura / n;
  const ys = g.map((v) => (1 - (v + GANHO_MAXIMO) / (GANHO_MAXIMO * 2)) * altura);
  return (x) => {
    const pos = x / coluna - 0.5;
    if (!(coluna > 0) || pos <= 0) return ys[0];
    if (pos >= n - 1) return ys[n - 1];
    const i = Math.floor(pos);
    const t = pos - i;
    const y0 = ys[Math.max(0, i - 1)], y1 = ys[i], y2 = ys[i + 1], y3 = ys[Math.min(n - 1, i + 2)];
    const y = 0.5 * (
      2 * y1
      + (-y0 + y2) * t
      + (2 * y0 - 5 * y1 + 4 * y2 - y3) * t * t
      + (-y0 + 3 * y1 - 3 * y2 + y3) * t * t * t
    );
    return Math.max(0, Math.min(altura, y));
  };
}

// ---------------------------------------------------------- por faixa ------

/** O que se guarda de cada faixa. `null` num campo significa "não escolheste
 * nada aqui" — e é diferente de escolher o valor por omissão. */
export type AjusteDaFaixa = {
  /** Velocidade, ou null se ficou na normal. */
  rate: number | null;
  /** Ganhos, ou null se ficaram planos. */
  ganhos: Ganhos | null;
  /**
   * Só nas linhas do corte (`corte:<fonte>:<id>`, 1/12, lib/corteDaFaixa.ts):
   * onde a música começa e acaba, em ms. Nas outras não existem.
   */
  inicioMs?: number | null;
  fimMs?: number | null;
  /** Epoch ms do último toque, para o LRU. */
  visto: number;
};

export type MemoriaDeAjustes = Record<string, AjusteDaFaixa>;

/** Teto de faixas lembradas. Acima disto saem as mais antigas: isto vive no
 * AsyncStorage e uma biblioteca grande enchia-o sem que ninguém pedisse. */
export const MAX_FAIXAS = 300;

/**
 * Os cortes (o início e o fim de uma música, 1/12) têm o seu teto, e não
 * competem com o EQ: mexer no EQ de trezentas músicas não pode apagar o 0:30
 * que se marcou há um ano. Uma linha do corte são uns 60 bytes.
 */
export const MAX_CORTES = 1000;

/** O prefixo das chaves do corte -- o mesmo de `lib/corteDaFaixa.ts`, escrito
 * aqui para este ficheiro continuar sem imports (corre em Node puro). */
const PREFIXO_DO_CORTE = 'corte:';

export function chaveDaFaixa(faixa: { source: string; sourceId: string }): string {
  return `${faixa.source}:${faixa.sourceId}`;
}

/**
 * O equalizador BASE, guardado na mesma memória que os ajustes por faixa.
 *
 * ## Porquê aqui e não nas preferências
 *
 * O padrão vivia numa preferência local (`pref:eqPadrao`), que o `prefsSync`
 * manda para a conta. Isso resolve a reinstalação e não resolve dois aparelhos
 * vivos: a fusão do `prefsFusao` é tímida de propósito e, ao entrar na conta,
 * só escreve localmente uma chave que o aparelho NÃO tenha. Mudar o
 * equalizador no PC nunca chegava a um telemóvel que já tivesse a chave.
 *
 * Esta memória já tem tudo o que falta à outra: fusão por data (`visto`, o mais
 * recente ganha), Realtime a avisar o outro aparelho, fila para quando está
 * offline, e repetição em caso de falha. E a forma de uma linha --
 * `{rate, ganhos, visto}` -- é exactamente a de um padrão.
 *
 * ## Porque é que não colide com faixa nenhuma
 *
 * As chaves são `fonte:id`, e a app só conhece duas fontes (ver o `Source` em
 * `src/types.ts`). `padrao` não é uma delas e nunca sai do `chaveDaFaixa`. A
 * migração `supabase/eq-padrao-sincronizado.sql` fecha o mesmo por baixo, com
 * um check que só deixa passar `padrao` com o id `global`.
 */
export const CHAVE_DO_PADRAO = 'padrao:global';

/** O padrão que está guardado, se estiver. */
export function padraoGuardado(
  memoria: MemoriaDeAjustes,
): { rate: number | null; ganhos: Ganhos | null; visto: number } | null {
  return memoria[CHAVE_DO_PADRAO] ?? null;
}

/**
 * Guardar o que a faixa tem de diferente do normal.
 *
 * **Só se guarda o que foge ao padrão.** Uma faixa a 1× e plana não deixa
 * registo — senão a memória enchia-se de entradas que não dizem nada, e um
 * ajuste real ficava perdido no meio delas. Voltar tudo ao normal APAGA a
 * entrada, que é a maneira de o utilizador desfazer.
 */
export function guardar(
  memoria: MemoriaDeAjustes,
  chave: string,
  ajuste: { rate: number; ganhos: readonly number[] },
  agora: number,
): MemoriaDeAjustes {
  const rate = ajuste.rate === 1 ? null : ajuste.rate;
  const ganhos = ePlano(ajuste.ganhos) ? null : normalizar(ajuste.ganhos);

  const saida: MemoriaDeAjustes = { ...memoria };
  if (rate === null && ganhos === null) {
    delete saida[chave];
    return saida;
  }
  saida[chave] = { rate, ganhos, visto: agora };
  return podar(saida);
}

/**
 * Junta o que este aparelho sabe com o que o servidor sabe.
 *
 * **Porque é preciso.** Os ajustes viviam só no armazenamento local, por isso
 * o PC e o telemóvel tinham memórias separadas para as MESMAS faixas: mexer no
 * equalizador ou na velocidade num deles não chegava ao outro.
 *
 * A regra é por faixa e é o `visto` que decide: fica o ajuste mexido mais
 * recentemente. Não se pode fundir campo a campo (ficar com o `rate` de um e
 * os `ganhos` do outro) porque isso inventaria uma combinação que ninguém
 * escolheu -- a velocidade de ontem com o equalizador de hoje.
 *
 * Empates ficam com o local: quem está a usar o aparelho é quem mandou por
 * último, e piscar o valor à frente dele seria pior.
 */
export function fundirAjustes(
  local: MemoriaDeAjustes,
  remoto: MemoriaDeAjustes,
): MemoriaDeAjustes {
  const saida: MemoriaDeAjustes = { ...local };
  for (const [chave, doServidor] of Object.entries(remoto)) {
    const daqui = saida[chave];
    if (!daqui || doServidor.visto > daqui.visto) saida[chave] = doServidor;
  }
  return podar(saida);
}

/**
 * Deixa só as `MAX_FAIXAS` mais recentes -- e o padrão, sempre.
 *
 * O padrão está nesta memória mas não é uma faixa: é uma definição, e uma
 * definição não caduca por se ouvirem trezentas músicas depois dela. Sem esta
 * excepção, quem mexesse no equalizador base e não lhe voltasse a tocar perdia-o
 * assim que a memória enchesse -- e o sintoma seria "as Definições esqueceram-se
 * sozinhas", que é dos piores para se ir procurar.
 */
export function podar(memoria: MemoriaDeAjustes): MemoriaDeAjustes {
  const chaves = Object.keys(memoria);
  // Os cortes contam à parte (1/12): têm o seu teto e não empurram o EQ, nem o EQ a eles.
  const cortes = chaves.filter((k) => k.startsWith(PREFIXO_DO_CORTE));
  const faixas = chaves.filter((k) => k !== CHAVE_DO_PADRAO && !k.startsWith(PREFIXO_DO_CORTE));
  if (faixas.length <= MAX_FAIXAS && cortes.length <= MAX_CORTES) return memoria;
  const padrao = memoria[CHAVE_DO_PADRAO];
  const recentes = (lista: string[], teto: number) => lista
    .sort((a, b) => (memoria[b]?.visto ?? 0) - (memoria[a]?.visto ?? 0))
    .slice(0, teto);
  const saida: MemoriaDeAjustes = {};
  if (padrao) saida[CHAVE_DO_PADRAO] = padrao;
  for (const k of recentes(faixas, MAX_FAIXAS)) saida[k] = memoria[k];
  for (const k of recentes(cortes, MAX_CORTES)) saida[k] = memoria[k];
  return saida;
}

/**
 * O que aplicar quando uma faixa começa. Sem registo, volta ao padrão — e isso
 * é de propósito: o ajuste de uma faixa não pode pingar para a seguinte, senão
 * ouvias tudo com o EQ que puseste numa música só.
 */
export function aoTocar(
  memoria: MemoriaDeAjustes,
  chave: string,
  padrao: { rate: number; ganhos: readonly number[] },
): { rate: number; ganhos: Ganhos; lembrado: boolean } {
  const guardado = memoria[chave];
  if (!guardado) {
    return { rate: padrao.rate, ganhos: normalizar(padrao.ganhos), lembrado: false };
  }
  return {
    rate: guardado.rate ?? padrao.rate,
    ganhos: guardado.ganhos ? normalizar(guardado.ganhos) : normalizar(padrao.ganhos),
    lembrado: true,
  };
}

/**
 * Curvas de perfis que já existiram e foram reafinadas.
 *
 * **Porque é que isto tem de existir.** O que se guarda por faixa são os
 * GANHOS, não o nome do perfil. Quando um perfil é reafinado, tudo o que
 * estava guardado com a curva antiga fica órfão: continua a tocar a versão
 * velha e deixa de corresponder a botão nenhum, por isso nem se percebe em que
 * estado se está. Aconteceu ao reafinar o Bass boost — o utilizador viu uma
 * curva que já não existia no código e não tinha como voltar atrás sem ser a
 * olho. Instalar por cima não limpa nada: o estado vive no armazenamento do
 * sistema, não no programa.
 */
const CURVAS_ANTIGAS: readonly { id: string; ganhos: Ganhos }[] = [
  // Perfis do equalizador gráfico antigo (dez picos de 32 Hz a 16 kHz).
  { id: 'bass', ganhos: [6, 5, 3.5, 1, -1, -1.5, -0.5, 0, 0.5, 1] },
  { id: 'bass', ganhos: [4, 5.5, 6, 4, 0, -1, -1, -0.5, 0, 0.5] },
  { id: 'vocal', ganhos: [-3, -2, 0, 2, 3.5, 3.5, 2, 1, 0, -1] },
  { id: 'warm', ganhos: [3, 3, 2, 1, 0, -1, -2, -3, -3.5, -4] },
  { id: 'bright', ganhos: [-2, -1.5, -0.5, 0, 0.5, 1.5, 3, 4, 5, 5] },
  { id: 'noite', ganhos: [4, 3, 1, -0.5, -1.5, -1, 0.5, 2, 3, 3.5] },
];

/** Se estes ganhos são a versão antiga de um perfil, devolve a atual. */
export function migrarCurvaAntiga(ganhos: readonly number[]): Ganhos {
  const n = normalizar(ganhos);
  // Se já corresponde a um perfil atual, não se toca: pode ser coincidência
  // de alguém ter posto a curva à mão, e nesse caso é a curva dele.
  if (perfilDe(n)) return n;
  for (const antiga of CURVAS_ANTIGAS) {
    if (normalizar(antiga.ganhos).every((g, i) => g === n[i])) {
      const actual = perfilPorId(antiga.id);
      if (actual) return normalizar(actual.ganhos);
    }
  }
  return n;
}

/** Lê a memória de uma string do AsyncStorage sem confiar nela. */
export function daPersistencia(cru: string | null | undefined): MemoriaDeAjustes {
  if (!cru) return {};
  try {
    const obj = JSON.parse(cru);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
    const saida: MemoriaDeAjustes = {};
    for (const [k, v] of Object.entries(obj as Record<string, any>)) {
      if (!v || typeof v !== 'object') continue;
      const visto = typeof v.visto === 'number' ? v.visto : 0;
      // Uma linha do corte (1/12) não tem velocidade nem EQ: vale pelo início e pelo fim.
      if (k.startsWith(PREFIXO_DO_CORTE)) {
        const ms = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.round(x) : null);
        const inicioMs = ms(v.inicioMs), fimMs = ms(v.fimMs);
        if (inicioMs === null && fimMs === null) continue;
        saida[k] = { rate: null, ganhos: null, inicioMs, fimMs, visto };
        continue;
      }
      const rate = typeof v.rate === 'number' && Number.isFinite(v.rate) ? v.rate : null;
      const ganhos = Array.isArray(v.ganhos) ? migrarCurvaAntiga(v.ganhos) : null;
      if (rate === null && ganhos === null) continue;
      saida[k] = { rate, ganhos, visto: typeof v.visto === 'number' ? v.visto : 0 };
    }
    return podar(saida);
  } catch {
    return {};
  }
}
