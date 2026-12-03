/**
 * O motor só de áudio do PC (F4 do plano do Tauri, `.claude/planos/PLANO-TAURI.md`).
 * SÓ na casca Tauri (decidido pelo João a 21/11): no Electron não há
 * `duotoneDesktop.registarAudio`, e o `MotorDoPc` é exatamente o
 * `YouTubePlayerView` de sempre.
 *
 * Como toca: o resolvedor do iPhone (`ytstream.ts`, com o `fetch` pelo Rust)
 * dá o URL do ficheiro de áudio; a casca regista-o e serve-o em `/audio/<id>`
 * (desktop/src/audio.rs), aos bocados e à medida que chega; um `<audio>` da
 * página toca-o, passando pelo grafo do EQ de sempre. Sem vídeo, sem iframe.
 * Medido nas provas de 21/11: metade da memória do IFrame e o som mais cedo.
 *
 * O mesmo contrato com a store que o `YouTubePlayerView.web.tsx`:
 * `registerYtControls`, `_setProgress`, `_setBuffering`, `_setActiveBackend`,
 * `_onYtStateChange` e `setError`. O crossfade (duas vozes), a Jam e seguir um
 * amigo são dele desde 21/11 (ver `MotorDeAudio`). Uma falha (resolução, HLS,
 * erro do `<audio>` sem renovação possível) passa ESSA faixa ao IFrame.
 */
import React, { useEffect, useRef, useState } from 'react';
import { aquecerResolvedor, criarRenovacao, definirFetchDoYouTube, definirSondaDaCascata, resolveYouTubeStream } from '../api/ytstream';
import { YouTubePlayerView } from '../components/YouTubePlayerView';
import { corteAoTocar, usePlayer } from '../state/player';
import { chegouAoFim, inicioEmMs } from '../lib/corteDaFaixa';
import { useOuvirJuntos } from '../state/ouvirJuntos';
import { ritmoDeQuemSigo, useSeguirAmigo } from '../state/seguirAmigo';
import { velocidadeNaSessao } from '../lib/jam';
import { acertoNoPrimeiroSom, posicaoDaSalaParaFaixa } from '../lib/arranqueDaSala';
import { TOLERANCIA_MS } from '../lib/sincronizacao';
import { volumeParaOMotor } from '../lib/curvaDoVolume';
import { abafoDoRefrao } from '../state/refrao';
import { registarNaFila } from '../lib/playbackDiagnostics';
import {
  ANTECEDENCIA_DO_PC_S, decorridoDaPassagem, deveComecarCrossfade, devePrepararSeguinte, fimEfectivo, podeCrossfade, seguemNoMesmoDisco,
  volumesDoCrossfade, type ContextoDoCrossfade,
} from '../lib/crossfade';
import { anunciarPassagem, desfazerPassagem } from '../state/passagemAVista';
import { aoTocar as ajusteAoTocar, chaveDaFaixa } from '../lib/equalizer';
import { codigoDoWorklet, NOME_DO_WORKLET } from '../lib/limitador';
import { arredondar as arredondarRate } from '../lib/playbackRate';
import { anotarPrimeiroSom } from '../state/tempoAteAoSom';
import { primeiraNota } from '../lib/tocarEnquantoDescarrega';
import { registar as registarEvento } from '../lib/eventos';
import { tituloDaFaixa } from '../lib/artistName';
import { posicaoDeArranque } from '../lib/handoff';
import { deveAgendar, descreverPlano, duracaoDaPassagem, impedimentoDoAutomix, planoDoAutomix, preparacaoDaCurva, type PlanoDoAutomix } from '../lib/automix';
import { ACERTO_ATE_S, acertoDaEntrada, arranqueDaEntrada, curvasDoAutomix, esperadaDaEntrada, passoDaRampa, taxaDaDobra } from '../lib/automixNoPc';
import { automixAVista } from '../lib/duasLuas';
import { analisarRitmoComDiagnostico, definirLeitorDasJanelas } from '../lib/ritmoGuardado';
import { agendarCurvas, lerJanelasNoPc, zerarCortes } from './automixNoPc.web';
import type { Track } from '../types';

const ponte = (): any => (typeof window !== 'undefined' ? (window as any).duotoneDesktop : undefined);

/** Há motor só de áudio nesta casca? (`localStorage['duotone:motor'] = 'iframe'` desliga-o.) */
export function haMotorSoDeAudio(): boolean {
  let desligado = false;
  try { desligado = localStorage.getItem('duotone:motor') === 'iframe'; } catch { /* sem armazenamento: fica ligado */ }
  return !!ponte()?.registarAudio && !desligado;
}

// ------------------------------------------------------------------ o fetch
// O InnerTube e o googlevideo recusam a página (CORS): o resolvedor passa pelo Rust.
let fetchLigado = false;
function ligarOFetch(): void {
  if (fetchLigado) return;
  fetchLigado = true;
  // O AutoMix no PC (2/12): o ritmo lê-se do ficheiro que a casca serve.
  definirLeitorDasJanelas(lerJanelasNoPc);
  // Sem a sonda de 2 bytes: um URL morto dá erro no `<audio>` e a faixa vai pelo IFrame.
  definirSondaDaCascata(false);
  definirFetchDoYouTube(async (url, init) => {
    const p = ponte();
    const u = String(url);
    const cabecalhos = new Headers((init?.headers ?? {}) as HeadersInit);
    if (p?.pedirAoInnerTube && /^https:\/\/www\.youtube\.com\/youtubei\/v1\/(player|visitor_id)\b/.test(u)) {
      const pares: [string, string][] = [];
      cabecalhos.forEach((v, k) => pares.push([k, v]));
      const r = await p.pedirAoInnerTube(u, String(init?.body ?? ''), pares);
      return new Response(r.corpo, { status: r.status });
    }
    if (p?.sondarAudio && /^https:\/\/[^/]+\.googlevideo\.com\//.test(u) && cabecalhos.get('Range') === 'bytes=0-1') {
      const estado = Number(await p.sondarAudio(u));
      if (!estado) throw new TypeError('Failed to fetch');
      return new Response(null, { status: estado });
    }
    return fetch(url, init);
  });
}

/**
 * A primeira música deixa de pagar o arranque (medido a 21/11: 1 434 ms contra
 * ~620 nas seguintes). Uma vez, depois da abertura (`useAquecerResolvedor.web`):
 * o `visitorData` (disco ou rede) e a ligação da casca ao www.youtube.com já
 * aberta, que é por onde passa o `/player` do clique. Se falhar, a música faz o
 * que sempre fez.
 */
export async function aquecerOMotor(): Promise<void> {
  if (!haMotorSoDeAudio()) return;
  ligarOFetch();
  ligarResolverComORato();
  await aquecerResolvedor();
  try { await ponte()?.aquecerLigacoes?.(); } catch { /* uma conveniência */ }
}

// ------------------------------------------------------------- o rato parado
/**
 * Resolver antes do clique (o desenho do plano: "a linha com o rato parado").
 * A resolução é a maior parte do tempo até ao som numa música nova (352 a 904
 * ms a 21/11); com o rato parado em cima de uma linha ou de um cartão
 * (`data-yt`, ver `faixaDoRato` no ui.web.tsx), resolve-se já, e o clique
 * encontra o endereço na memória do `ytstream.ts`.
 * - Só com o rato PARADO (`RATO_PARADO_MS`): passar por cima de uma lista não pede nada.
 * - Nunca a que toca, nem uma que já está inteira no disco, e cada uma uma vez por sessão.
 * - Um teto por minuto: em casa o PC e o iPhone partilham o IP (o bloqueio de 16/10).
 */
const RATO_PARADO_MS = 250;
const RESOLUCOES_DO_RATO_POR_MINUTO = 4;
let ratoLigado = false;
function ligarResolverComORato(): void {
  if (ratoLigado || typeof document === 'undefined') return;
  ratoLigado = true;
  let alvo: string | null = null;
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const feitas: number[] = [];
  const vistos = new Set<string>();
  document.addEventListener('pointerover', (ev) => {
    const el = (ev.target as Element | null)?.closest?.('[data-yt]');
    const id = el?.getAttribute('data-yt') ?? null;
    if (id === alvo) return;
    alvo = id;
    clearTimeout(temporizador);
    if (!id || vistos.has(id) || id === usePlayer.getState().current?.sourceId) return;
    temporizador = setTimeout(() => {
      if (alvo !== id || document.hidden) return;
      const agora = Date.now();
      while (feitas.length && agora - feitas[0] > 60_000) feitas.shift();
      if (feitas.length >= RESOLUCOES_DO_RATO_POR_MINUTO) return;
      vistos.add(id);
      if (vistos.size > 300) vistos.delete(vistos.values().next().value as string);
      void (async () => {
        try { if (await ponte()?.audioNaCache?.(id)) return; } catch { /* sem casca: resolve na mesma */ }
        feitas.push(Date.now());
        const t0 = performance.now();
        const s = await resolveYouTubeStream(id, 'high', false, 'opus');
        registarNaCasca(`motor: ${id} resolvido com o rato parado em ${Math.round(performance.now() - t0)} ms`);
        // E o 1.º bocado (256 KB) já para a memória da casca: o clique não espera
        // pelo googlevideo (21/11: até 980 ms só em cabeçalhos). Regista-se como o
        // clique registaria, para a renovação saber o ficheiro.
        if (s.isHls || !s.contentLength) return;
        const mime = s.formato === 'opus' ? 'audio/webm; codecs="opus"' : 'audio/mp4; codecs="mp4a.40.2"';
        registados.set(id, { tamanho: s.contentLength, mime, formato: s.formato === 'opus' ? 'opus' : 'aac' });
        await ponte()?.adiantarAudio?.(id, s.url, s.contentLength, mime);
      })().catch(() => { /* o clique resolve como sempre */ });
    }, RATO_PARADO_MS);
  }, { passive: true });
}

// ------------------------------------------------------------------ o grafo
// DUAS vozes (dois `<audio>`, cada uma com o seu fader) e UM grafo para a vida da
// página: o `createMediaElementSource` só pode ser chamado uma vez por elemento.
// Os faders entram no grafo do `EQ_INSTALAR` do main.cjs. A voz ATIVA é a que
// fala com a loja; a outra prepara a seguinte para o crossfade.
/**
 * `cortes`: os dez filtros da passagem do AutoMix (2/12), nas bandas do EQ, entre
 * o fader e o EQ da pessoa (que é um só para as duas vozes). A zero fora de uma
 * passagem; nela, a troca dos graves e o filtro de DJ (`ganhosComPassagem`).
 */
type Voz = { audio: HTMLAudioElement; fader: GainNode; cortes: BiquadFilterNode[]; id: string | null };
type Grafo = {
  ctx: AudioContext; vozes: [Voz, Voz]; ativa: 0 | 1; filtros: BiquadFilterNode[]; margem: GainNode; limitador: DynamicsCompressorNode;
  /**
   * O limiter a sério (`lib/limitador.ts`, 2/12), num AudioWorklet. Até o módulo
   * carregar (milissegundos, por um Blob), ou se falhar, fica o `limitador` de
   * antes, o compressor, que deixava os picos de um reforço passar de 0 dBFS.
   */
  limitadorNovo?: AudioWorkletNode;
  /** Se o EQ tem alguma banda fora do zero (o limiter só atua assim). */
  eqAtivo: boolean;
  /** A saída para o glitch, criada no primeiro pedido (`fluxoDoSom`). */
  destino?: MediaStreamAudioDestinationNode;
};

/** O último nó antes da saída: o limiter novo quando já carregou. */
const saidaDoGrafo = (g: Grafo): AudioNode => g.limitadorNovo ?? g.limitador;

/**
 * Carrega o limiter novo e põe-no no lugar do compressor. Cinco milissegundos de
 * atraso (a antecipação), sempre, com o EQ ligado ou não: ligar e desligar o EQ
 * não salta som.
 */
function instalarLimitadorNovo(g: Grafo): void {
  const ctx = g.ctx;
  if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') return;
  const url = URL.createObjectURL(new Blob([codigoDoWorklet()], { type: 'text/javascript' }));
  ctx.audioWorklet.addModule(url).then(() => {
    const no = new AudioWorkletNode(ctx, NOME_DO_WORKLET, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
    no.parameters.get('ativo')?.setValueAtTime(g.eqAtivo ? 1 : 0, ctx.currentTime);
    g.margem.connect(no);
    no.connect(ctx.destination);
    if (g.destino) no.connect(g.destino);
    g.margem.disconnect(g.limitador);
    g.limitador.disconnect();
    g.limitadorNovo = no;
  }).catch(() => { /* fica o compressor */ }).finally(() => URL.revokeObjectURL(url));
}
let grafo: Grafo | null = null;
function oGrafo(): Grafo {
  if (grafo) return grafo;
  const ctx = new AudioContext();
  const bandas = [105, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 10000];
  const tipos: BiquadFilterType[] = ['lowshelf', 'peaking', 'peaking', 'peaking', 'peaking', 'peaking', 'peaking', 'peaking', 'peaking', 'highshelf'];
  const filtros = bandas.map((f, i) => {
    const b = ctx.createBiquadFilter();
    b.type = tipos[i]; b.frequency.value = f; b.Q.value = 1; b.gain.value = 0;
    return b;
  });
  filtros.reduce((antes, b) => { antes.connect(b); return b; });
  const margem = ctx.createGain();
  margem.gain.value = 1;
  const limitador = ctx.createDynamicsCompressor();
  limitador.threshold.value = -0.1; limitador.knee.value = 0; limitador.ratio.value = 1;
  limitador.attack.value = 0.003; limitador.release.value = 0.15;
  filtros[filtros.length - 1].connect(margem); margem.connect(limitador); limitador.connect(ctx.destination);
  const voz = (ganho: number): Voz => {
    const audio = new Audio();
    audio.preload = 'auto';
    // O tom acompanha a velocidade (o "slowed" soa a fita mais lenta, não a time-stretch).
    (audio as any).preservesPitch = false;
    const fader = ctx.createGain();
    fader.gain.value = ganho;
    ctx.createMediaElementSource(audio).connect(fader);
    const cortes = bandas.map((f, i) => {
      const b = ctx.createBiquadFilter();
      b.type = tipos[i]; b.frequency.value = f; b.Q.value = 1; b.gain.value = 0;
      return b;
    });
    cortes.reduce((antes, b) => { antes.connect(b); return b; });
    fader.connect(cortes[0]);
    cortes[cortes.length - 1].connect(filtros[0]);
    return { audio, fader, cortes, id: null };
  };
  grafo = { ctx, vozes: [voz(1), voz(0)], ativa: 0, filtros, margem, limitador, eqAtivo: false };
  instalarLimitadorNovo(grafo);
  // A ponte (ponte.js) manda o EQ e o tom para aqui.
  (window as any).__duotoneMotor = {
    aplicarEqualizador: async (ajuste: any) => {
      const g = grafo!;
      try { await g.ctx.resume(); } catch { /* sem gesto ainda */ }
      const ganhos: number[] = Array.isArray(ajuste) ? ajuste : (ajuste?.ganhos ?? []);
      const comp = Number(Array.isArray(ajuste) ? 1 : ajuste?.compensacao);
      const t = g.ctx.currentTime;
      g.filtros.forEach((f, i) => f.gain.setTargetAtTime(Number(ganhos[i]) || 0, t, 0.02));
      g.margem.gain.setTargetAtTime(Number.isFinite(comp) && comp > 0 && comp <= 1 ? comp : 1, t, 0.02);
      const ativo = ganhos.some((v) => Math.abs(Number(v) || 0) >= 0.05);
      g.eqAtivo = ativo;
      g.limitador.ratio.setTargetAtTime(ativo ? 20 : 1, t, 0.02);
      g.limitadorNovo?.parameters.get('ativo')?.setValueAtTime(ativo ? 1 : 0, t);
      return { ok: true, margem: comp, limitador: g.limitadorNovo ? 'antecipado' : 'compressor' };
    },
    naoEsticarOTempo: async () => {
      for (const v of grafo!.vozes) (v.audio as any).preservesPitch = false;
      return { ok: true, agora: false, rate: ativa(grafo!).audio.playbackRate };
    },
    /**
     * O som do motor para o glitch (`glitch/beat.web.ts`), em vez da captura do
     * ecrã do Electron, que o Tauri não tem: o que sai do limitador, já com o EQ.
     * O nó só nasce no primeiro pedido, e cada pedido leva uma CÓPIA da pista:
     * o glitch para-a ao sair, e a original continua para o pedido seguinte.
     */
    fluxoDoSom: (): MediaStream => {
      const g = grafo!;
      if (!g.destino) {
        g.destino = g.ctx.createMediaStreamDestination();
        saidaDoGrafo(g).connect(g.destino);
      }
      return g.destino.stream.clone();
    },
  };
  return grafo;
}
const ativa = (g: Grafo): Voz => g.vozes[g.ativa];
const emEspera = (g: Grafo): Voz => g.vozes[g.ativa === 0 ? 1 : 0];

/** O fader de uma voz num valor, já, sem nada agendado. */
function faderEm(g: Grafo, v: Voz, valor: number): void {
  const t = g.ctx.currentTime;
  v.fader.gain.cancelScheduledValues(t);
  v.fader.gain.setValueAtTime(valor, t);
}

/** Cala uma voz e larga o que tinha carregado (a memória e a ligação ao googlevideo). */
function largarVoz(g: Grafo, v: Voz): void {
  faderEm(g, v, 0);
  zerarCortes(g.ctx, v.cortes);
  v.id = null;
  try { v.audio.pause(); } catch { /* já parada */ }
  if (v.audio.getAttribute('src')) {
    v.audio.removeAttribute('src');
    try { v.audio.load(); } catch { /* nada carregado */ }
  }
}

/**
 * A passagem agendada no relógio do áudio (o desenho do plano): a curva de igual
 * potência do `lib/crossfade.ts`, do ponto onde a passagem vai até ao fim. Sem
 * temporizadores a degraus, e o mesmo com a janela escondida. `velocidade`: a da
 * que sai, porque o fade conta-se em segundos de MÚSICA.
 */
const PONTOS_DA_CURVA = 64;
function agendarPassagem(g: Grafo, decorrido: number, fade: number, velocidade: number): void {
  const x0 = Math.min(1, Math.max(0, decorrido / fade));
  const segundos = Math.max(0.05, (fade - Math.max(0, decorrido)) / Math.max(0.25, velocidade));
  const sai = new Float32Array(PONTOS_DA_CURVA);
  const entra = new Float32Array(PONTOS_DA_CURVA);
  for (let i = 0; i < PONTOS_DA_CURVA; i++) {
    const x = x0 + (1 - x0) * (i / (PONTOS_DA_CURVA - 1));
    const v = volumesDoCrossfade(x * fade, fade, 1, 1);
    sai[i] = v.sai;
    entra[i] = v.entra;
  }
  const t = g.ctx.currentTime;
  for (const [voz, curva] of [[ativa(g), sai], [emEspera(g), entra]] as const) {
    voz.fader.gain.cancelScheduledValues(t);
    voz.fader.gain.setValueCurveAtTime(curva, t, segundos);
  }
}

/** Uma linha no registo da casca (`%LOCALAPPDATA%\<id>\logs\duotone.log`): as medidas do motor. */
function registarNaCasca(texto: string): void {
  try { (window as any).__TAURI_INTERNALS__?.invoke('registo_da_pagina', { texto }); } catch { /* sem casca */ }
}
/** Do pedido de uma faixa ao primeiro "playing": a medida que se compara com a régua (566/1 099 ms). */
let marca: { id: string; t0: number; origem: 'cache' | 'rede' | '?'; resolvido: number | null } | null = null;

const volumeDoMotor = (vol: number): number => {
  const v = volumeParaOMotor(vol);
  return (v > 0 ? Math.max(1, Math.round(v * abafoDoRefrao())) : 0) / 100;
};

// ------------------------------------------------------------------ a sala
// A Jam e seguir um amigo (21/11, antes iam pelo IFrame): as MESMAS regras do
// `YouTubePlayerView.web.tsx`. A correção do desvio é da loja (pelo `seek` e
// pela posição a 1 Hz), por isso aqui fica só o que é do motor.

/** Uma Jam ou um amigo seguido: a música e a posição são da sala. */
function emSala(): boolean {
  const s = useSeguirAmigo.getState();
  return !!useOuvirJuntos.getState().sessao || !!s.seguindo || s.ritmo != null;
}
/** A posição da sala para esta faixa, só com a sala a tocar. */
function posicaoNaSala(faixa: Pick<Track, 'source' | 'sourceId'>): number | null {
  const j = useOuvirJuntos.getState();
  if (!j.sessao?.aTocar) return null;
  return posicaoDaSalaParaFaixa(faixa, j.sessao, j.posicaoAgora);
}
/** A velocidade do motor: a do amigo seguido, 1x numa Jam, senão a escolhida. */
function velocidadeDoMotor(): number {
  return ritmoDeQuemSigo() ?? velocidadeNaSessao(usePlayer.getState().playbackRate || 1, !!useOuvirJuntos.getState().sessao);
}
/** Uma faixa da sala fica calada no máximo isto à espera do primeiro som, e volta 250 ms depois do acerto. */
const PRAZO_DO_ALINHAMENTO_MS = 10_000;
const SOM_DEPOIS_DO_ACERTO_MS = 250;

/** A velocidade com que uma faixa VAI tocar (a dela, ou o padrão): a conta do `playTrack`. */
function velocidadeDaFaixa(t: Track): number {
  const st = usePlayer.getState();
  return arredondarRate(ajusteAoTocar(st.ajustesPorFaixa, chaveDaFaixa(t), { rate: st.padraoRate, ganhos: st.padraoGanhos }).rate) || 1;
}

/**
 * O caminho de uma faixa para o `<audio>`: da cache se estiver inteira, senão
 * resolvida e registada na casca. `t0` só na faixa que se mede (a do clique).
 */
async function caminhoDaFaixa(id: string, t0: number | null): Promise<string> {
  const p = ponte();
  let caminho: string | null = null;
  try { caminho = (await p.audioNaCache(id))?.caminho ?? null; } catch { caminho = null; }
  if (caminho) {
    if (t0 != null && marca?.id === id) marca.origem = 'cache';
    return caminho;
  }
  const s = await resolveYouTubeStream(id, 'high', false, 'opus');
  if (t0 != null && marca?.id === id) { marca.origem = 'rede'; marca.resolvido = Math.round(performance.now() - t0); }
  if (s.isHls || !s.contentLength) throw new Error('sem ficheiro de áudio (HLS)');
  const mime = s.formato === 'opus' ? 'audio/webm; codecs="opus"' : 'audio/mp4; codecs="mp4a.40.2"';
  registados.set(id, { tamanho: s.contentLength, mime, formato: s.formato === 'opus' ? 'opus' : 'aac' });
  return String(await p.registarAudio(id, s.url, s.contentLength, mime));
}

/** O que se registou na casca por faixa: a renovação volta a registar o MESMO ficheiro com outro URL. */
const registados = new Map<string, { tamanho: number; mime: string; formato: 'opus' | 'aac' }>();
/** Quantas renovações uma faixa tem direito por vez que toca (a 1.ª com identidade nova, a 2.ª a resolver de novo). */
const RENOVACOES_POR_FAIXA = 2;

/** A passagem acabou e pediu o `ended`: a fila tem isto para trocar para a preparada. */
const ESPERA_PELA_ENTREGA_MS = 3000;

/** `inicioS`: o início marcado à mão dela (1/12), de onde a passagem a faz entrar. */
type Seguinte = { sourceId: string; pronta: boolean; rate: number; falhou?: boolean; inicioS?: number };

/**
 * O AutoMix (2/12): a seguinte prepara-se mais cedo, para haver tempo de ler o
 * ritmo das duas antes do instante do plano (que pode ser bem antes do fim, no
 * fim de uma frase). O mesmo do iPhone (`prepararSeguinte`: mais 45 s).
 */
const AVANCO_DO_AUTOMIX_S = 45;
/** Depois de uma passagem na batida, a que entrou volta à velocidade dela nisto (sem degrau). */
const RAMPA_DA_VELOCIDADE_MS = 8000;

/** O plano entre a faixa que toca e a seguinte, e onde vai. */
type EstadoDoAutomix = { de: string; para: string; estado: 'a-calcular' | 'pronto' | 'agendado' | 'falhou'; plano: PlanoDoAutomix | null; desde?: number };
/** Uma leitura do ritmo pendurada (a rede, o ficheiro) não segura a passagem mais do que isto. */
const PRAZO_DO_PLANO_MS = 20_000;
/** Uma passagem do AutoMix agendada: os tempos no relógio do `AudioContext`. */
type PassagemDoAutomix = {
  plano: PlanoDoAutomix;
  /** O instante marcado (o "um" da que entra). */
  instante: number;
  /** Quando a que entra arranca, calada, para acertar a fase antes do instante. */
  arrancaEm: number;
  arrancou: boolean;
  taxaSai: number;
  /** A velocidade dela vezes o acerto do andamento (`acertoEntra`). */
  taxaEntra: number;
  /** À vista e longe demais: deixa-se de puxar a fase. */
  desistiu: boolean;
};

/**
 * O motor de uma faixa. `aoFalhar` passa-a ao IFrame.
 *
 * O CROSSFADE (21/11), porta do do IFrame (`YouTubePlayerView.web.tsx`) com as
 * MESMAS decisões (`lib/crossfade.ts`): perto do fim a seguinte prepara-se
 * calada na voz em espera (`ANTECEDENCIA_DO_PC_S`); na janela da passagem os
 * faders cruzam-se pela curva de igual potência; no fim a fila avança pelo
 * `ended` de sempre e, quando a loja muda para a preparada, os papéis trocam-se
 * sem carregar nada.
 * - Só a voz ativa fala com a loja (posição, a tocar, fim, erros).
 * - Seguinte à mão com a preparada pronta: troca-se na hora (cortar). Outra
 *   faixa: a preparada cala-se.
 * - Pausa a meio: a que entra fica parada onde ia, e a passagem recomeça pela
 *   posição. Seek para trás: aborta, e a preparada volta ao 0.
 * - Sem crossfade num Jam nem a seguir um amigo: esses tocam pelo IFrame.
 */
function MotorDeAudio({ track, aoFalhar, recurso }: { track: Track; aoFalhar: (sourceId: string, porque: string) => void; recurso: ReadonlySet<string> }) {
  const faixaRef = useRef(track);
  faixaRef.current = track;
  const recursoRef = useRef(recurso);
  recursoRef.current = recurso;
  const aCarregarRef = useRef(false);
  const ultimoProgressoRef = useRef(0);
  /** A 1.ª faixa desta montagem: só ela retoma a posição guardada (a sessão restaurada). */
  const primeiraCargaRef = useRef(true);
  /** As renovações da faixa que toca (zeram quando muda de faixa: é outro id). */
  const renovacaoRef = useRef<{ id: string; vezes: number; renovar: (() => Promise<string | null>) | null } | null>(null);
  /** A faixa preparada na voz em espera; `pronta` quando já pode soar. */
  const seguinteRef = useRef<Seguinte | null>(null);
  /** Há uma passagem a decorrer (a duração do fade dela, e o plano se for do AutoMix). */
  const passagemRef = useRef<{ fade: number; automix?: PassagemDoAutomix } | null>(null);
  /** O plano do AutoMix para a seguinte (2/12). */
  const automixRef = useRef<EstadoDoAutomix | null>(null);
  /** A que entrou numa passagem na batida volta à velocidade dela devagar (`RAMPA_DA_VELOCIDADE_MS`). */
  const rampaRef = useRef<{ id: string; de: number; para: number; inicio: number } | null>(null);
  /** A passagem acabou e pediu o `ended`; à espera que a loja mude de faixa. */
  const entregaRef = useRef<{ deQual: string } | null>(null);
  /** Já se saltou para o fim por causa do fim marcado à mão (1/12): uma vez por chegada. */
  const saltouDoFimMarcadoRef = useRef<string | null>(null);

  const progresso = React.useCallback((forcar = false) => {
    const agora = Date.now();
    if (!forcar && agora - ultimoProgressoRef.current < (document.hidden ? 5000 : 1000)) return;
    const voz = ativa(oGrafo());
    // Só a posição da faixa ATUAL: enquanto a nova resolve, a voz ainda tem a anterior
    // (21/11, o João: a música nova começava nos 10 s em que a outra ia).
    if (voz.id !== faixaRef.current.sourceId) return;
    ultimoProgressoRef.current = agora;
    const a = voz.audio;
    const duracao = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : (faixaRef.current.durationSeconds || 0);
    usePlayer.getState()._setProgress(a.currentTime * 1000, duracao * 1000);
  }, []);

  /**
   * Uma faixa da sala a carregar CALADA (o `alinharRef` do IFrame, 15/10 e
   * 20/10): começa já na posição da sala, sem som, e ao primeiro "a tocar"
   * acerta o que a sala andou entretanto; só então se ouve. Nunca fica calada
   * mais de `PRAZO_DO_ALINHAMENTO_MS`, e solta-se ao trocar de faixa e ao sair da Jam.
   */
  const alinharRef = useRef<{ id: string; prazo: ReturnType<typeof setTimeout> | undefined; saltou: boolean } | null>(null);
  const soltarAlinhamento = React.useCallback(() => {
    const a = alinharRef.current;
    if (!a) return;
    clearTimeout(a.prazo);
    alinharRef.current = null;
    if (!passagemRef.current) faderEm(oGrafo(), ativa(oGrafo()), 1);
  }, []);
  const comecarAlinhamento = React.useCallback((voz: Voz, id: string) => {
    if (alinharRef.current) clearTimeout(alinharRef.current.prazo);
    faderEm(oGrafo(), voz, 0);
    alinharRef.current = { id, saltou: false, prazo: setTimeout(soltarAlinhamento, PRAZO_DO_ALINHAMENTO_MS) };
  }, [soltarAlinhamento]);

  /**
   * O que uma passagem do AutoMix deixou nas vozes: os cortes agendados e a dobra
   * da que sai (2/12). A que entrava volta à velocidade dela.
   */
  const desfazerAutomixNasVozes = React.useCallback((p: PassagemDoAutomix | undefined) => {
    if (!p) return;
    const g = oGrafo();
    zerarCortes(g.ctx, ativa(g).cortes);
    zerarCortes(g.ctx, emEspera(g).cortes);
    try { ativa(g).audio.playbackRate = p.taxaSai; } catch { /* sem fonte */ }
    try { emEspera(g).audio.playbackRate = seguinteRef.current?.rate ?? 1; } catch { /* sem fonte */ }
  }, []);

  /** A que entrava cala-se e para; a que sai volta ao seu nível. `rebobinar`: a preparada volta ao 0. */
  const abortarPassagem = React.useCallback((rebobinar: boolean) => {
    const g = oGrafo();
    const p = passagemRef.current;
    if (p) desfazerPassagem();
    passagemRef.current = null;
    desfazerAutomixNasVozes(p?.automix);
    // Uma entrada do AutoMix desfeita (uma pausa, um salto): antes do instante o
    // plano volta a valer; depois, o fim desta faixa fica com o crossfade (como no iPhone).
    const a = automixRef.current;
    if (p?.automix && a && a.plano === p.automix.plano) {
      const antes = ativa(g).audio.currentTime < p.automix.plano.inicioS - preparacaoDaCurva(p.automix.plano.curva) - 0.4;
      a.estado = antes ? 'pronto' : 'falhou';
    }
    const e = emEspera(g);
    faderEm(g, e, 0);
    try { e.audio.pause(); } catch { /* já parada */ }
    // De volta ao início dela: o marcado à mão, se tiver (1/12).
    if (rebobinar) { try { e.audio.currentTime = seguinteRef.current?.inicioS ?? 0; } catch { /* sem metadados */ } }
    faderEm(g, ativa(g), 1);
  }, [desfazerAutomixNasVozes]);

  /** A preparada deixou de servir (outra faixa, fila mexida): calada e largada. */
  const largarSeguinte = React.useCallback(() => {
    const g = oGrafo();
    if (!seguinteRef.current && !passagemRef.current && !entregaRef.current && !emEspera(g).id) return;
    if (passagemRef.current) desfazerPassagem();
    desfazerAutomixNasVozes(passagemRef.current?.automix);
    passagemRef.current = null;
    seguinteRef.current = null;
    entregaRef.current = null;
    largarVoz(g, emEspera(g));
    faderEm(g, ativa(g), 1);
  }, [desfazerAutomixNasVozes]);

  /** Carrega a seguinte na voz em espera, calada. Uma falha não se repete: a vez dela vai pelo caminho de sempre. */
  const prepararSeguinte = React.useCallback((t: Track) => {
    const g = oGrafo();
    const prep: Seguinte = { sourceId: t.sourceId, pronta: false, rate: velocidadeDaFaixa(t), inicioS: corteAoTocar(t)?.inicioS ?? 0 };
    seguinteRef.current = prep;
    void caminhoDaFaixa(t.sourceId, null).then((caminho) => {
      if (seguinteRef.current !== prep) return;
      const e = emEspera(g);
      faderEm(g, e, 0);
      e.id = prep.sourceId;
      e.audio.src = caminho;
      // Parada no início marcado à mão dela, se tiver (1/12).
      const inicio = prep.inicioS ?? 0;
      if (inicio > 0) e.audio.addEventListener('loadedmetadata', () => { try { e.audio.currentTime = inicio; } catch { /* entra do início */ } }, { once: true });
      e.audio.playbackRate = prep.rate;
      (e.audio as any).preservesPitch = false;
      e.audio.volume = volumeDoMotor(usePlayer.getState().volume);
      // Sem `load()`: pôr o `src` já carrega, e o `load()` repunha a velocidade a 1.
    }).catch((err: unknown) => {
      if (seguinteRef.current !== prep) return;
      prep.falhou = true;
      registarNaCasca(`motor: ${prep.sourceId} a seguinte não se preparou (${String(err)})`);
    });
  }, []);

  /** A passagem chegou ao fim: a fila avança pelo `ended` de sempre. */
  const terminarPassagem = React.useCallback(() => {
    const p = passagemRef.current;
    if (!p) return;
    passagemRef.current = null;
    const g = oGrafo();
    const deQual = faixaRef.current.sourceId;
    // Antes da pausa: o "pause" da que sai não é uma pausa da pessoa.
    entregaRef.current = { deQual };
    faderEm(g, emEspera(g), 1);
    const sai = ativa(g);
    faderEm(g, sai, 0);
    try { sai.audio.pause(); } catch { /* já parada */ }
    if (p.automix) {
      // As curvas acabaram (a que entra sem cortes); nada fica agendado nas duas.
      zerarCortes(g.ctx, emEspera(g).cortes);
      zerarCortes(g.ctx, sai.cortes);
      // A que entrou vem com o andamento acertado: volta ao dela devagar, depois de a fila mudar.
      const e = emEspera(g);
      if (e.id) rampaRef.current = { id: e.id, de: e.audio.playbackRate, para: e.audio.playbackRate, inicio: 0 };
    }
    usePlayer.getState()._onYtStateChange('ended');
    // Rede de segurança: a fila não avançou para a preparada.
    setTimeout(() => {
      const e = entregaRef.current;
      if (!e || e.deQual !== deQual || faixaRef.current.sourceId !== deQual) return;
      registarNaCasca(`motor: ${deQual} a fila não avançou para a preparada`);
      largarSeguinte();
    }, ESPERA_PELA_ENTREGA_MS);
  }, [largarSeguinte]);

  /**
   * O ritmo da música a seguir à seguinte, lido já (3/12): tirar a seguinte da fila
   * perto do fim obrigava a ler a nova inteira pela casca para o plano dela, que
   * chegava tarde (ou passava o prazo) e ficava o fade simples. Uma vez por faixa
   * que toca, depois do plano dela: regista-a na casca e lê-a (fica em disco, e o
   * ritmo fica guardado), que é o que aconteceria quando ela fosse a seguinte.
   */
  const ritmoAdiantadoRef = useRef<string | null>(null);
  const adiantarRitmoDaDepois = React.useCallback((de: string) => {
    if (ritmoAdiantadoRef.current === de) return;
    ritmoAdiantadoRef.current = de;
    const st = usePlayer.getState();
    if (!st.automix || emSala()) return;
    const depois = st.proximasFaixas(2)[1];
    if (!depois || depois.source !== 'youtube' || depois.sourceId === de || recursoRef.current.has(depois.sourceId)) return;
    void (async () => {
      try {
        const caminho = await caminhoDaFaixa(depois.sourceId, null);
        if (faixaRef.current.sourceId !== de) return;
        await analisarRitmoComDiagnostico(depois.sourceId, caminho);
      } catch {
        // Fica para quando for a vez dela, como sempre.
      }
    })();
  }, []);

  /**
   * O plano do AutoMix entre a que toca e a seguinte preparada (2/12, o do iPhone:
   * `calcularPlanoDoAutomix` do YouTubePlayerView.tsx). O ritmo das duas vem do
   * `ritmoGuardado` (guardado, ou lido agora do ficheiro: `lerJanelasNoPc`). A que
   * sai lê-se do disco; só sem ela lá (à última hora) pela casca, que a vai buscar.
   * A seguinte já está registada na casca (`prepararSeguinte`): ler `/audio/<id>`
   * inteira também a deixa guardada em disco. Sem plano fica o crossfade.
   */
  const calcularPlanoDoAutomix = React.useCallback(async (seguinte: Track, duracao: number, suaveS: number) => {
    const g = oGrafo();
    const de = faixaRef.current.sourceId;
    const para = seguinte.sourceId;
    const pedido: EstadoDoAutomix = { de, para, estado: 'a-calcular', plano: null, desde: Date.now() };
    automixRef.current = pedido;
    let plano: PlanoDoAutomix | null = null;
    let motivo = 'plan has no usable transition';
    try {
      const taxaSai = ativa(g).audio.playbackRate || 1;
      const taxaEntra = seguinteRef.current?.rate ?? velocidadeDaFaixa(seguinte);
      // Com o início ou o fim marcados à mão (1/12) fica o crossfade, como no iPhone.
      const impedimento = corteAoTocar(faixaRef.current) || corteAoTocar(seguinte)
        ? 'start or end set by hand'
        : impedimentoDoAutomix({
          duracaoS: duracao > 0 ? duracao : null, rateSai: taxaSai, rateEntra: taxaEntra,
          localSai: true, localEntra: true, hls: false, comVelocidade: true,
        });
      if (impedimento) motivo = impedimento;
      else {
        let caminhoSai: string | null = null;
        try { caminhoSai = (await ponte()?.audioNaCache(de))?.caminho ?? null; } catch { caminhoSai = null; }
        const sai = await analisarRitmoComDiagnostico(de, caminhoSai ?? `/audio/${de}`);
        const entra = await analisarRitmoComDiagnostico(para, `/audio/${para}`);
        plano = planoDoAutomix({
          sai: sai.ritmo?.fim ?? null,
          entra: entra.ritmo?.inicio ?? null,
          fimMusicalS: null,
          duracaoSaiS: duracao,
          suaveS,
          taxaSai,
          taxaEntra,
          // O `<audio>` da que entra toca a qualquer velocidade: pode acertar o andamento.
          podeAcertar: true,
        });
        const faltas: string[] = [];
        if (!sai.ritmo?.fim) faltas.push(`current: ${sai.motivo ?? 'end has no usable rhythm (silence, steady sound or less than 8s)'}`);
        if (!entra.ritmo?.inicio) faltas.push(`next: ${entra.motivo ?? 'start has no usable rhythm (silence, steady sound or less than 8s)'}`);
        motivo = faltas.length ? faltas.join('; ') : `no room for transition (duration ${duracao}s, musical end ${sai.ritmo?.fim?.somS}s)`;
      }
    } catch (e: unknown) {
      plano = null;
      motivo = `planning failed while reading the audio (${String(e)})`;
    }
    // Uma resposta de uma passagem antiga não substitui a da fila atual.
    if (automixRef.current !== pedido) return;
    if (faixaRef.current.sourceId !== de || usePlayer.getState().proximaFaixaParaOMotor()?.sourceId !== para) {
      automixRef.current = null;
      return;
    }
    automixRef.current = { de, para, estado: plano ? 'pronto' : 'falhou', plano };
    registarNaFila(plano ? `${de} -> ${para}: ${descreverPlano(plano)} (PC)`
      : `${de} -> ${para}: automix without a plan: ${motivo} (crossfade instead, PC)`);
    adiantarRitmoDaDepois(de);
  }, [adiantarRitmoDaDepois]);

  /**
   * Marca a passagem no relógio do áudio (2/12): as curvas das duas vozes de uma
   * vez (`setValueCurveAtTime`), e a que entra no ponto dela, à velocidade dela
   * (com o acerto do andamento), para arrancar calada um segundo antes do
   * instante (`arranqueDaEntrada`) e acertar a fase (`cuidarDoAutomix`).
   */
  const agendarAutomix = React.useCallback((seguinte: Track, plano: PlanoDoAutomix) => {
    const a = automixRef.current;
    if (!a) return;
    const g = oGrafo();
    const sai = ativa(g);
    const entra = emEspera(g);
    const prep = seguinteRef.current;
    if (!prep?.pronta || prep.falhou || entra.id !== seguinte.sourceId) { a.estado = 'falhou'; return; }
    a.estado = 'agendado';
    const st = usePlayer.getState();
    const taxaSai = sai.audio.playbackRate || 1;
    const taxaEntra = (prep.rate || 1) * plano.acertoEntra;
    const agora = g.ctx.currentTime;
    // O instante marcado no relógio do áudio: as duas vozes passam pelo mesmo grafo,
    // por isso o atraso até à saída é o mesmo para as duas.
    const instante = agora + (plano.inicioS - sai.audio.currentTime) / taxaSai;
    const curvas = curvasDoAutomix(plano, -preparacaoDaCurva(plano.curva));
    const quando = instante + curvas.deS / taxaSai;
    const segundos = (curvas.ateS - curvas.deS) / taxaSai;
    agendarCurvas(sai, curvas.sai, quando, segundos);
    agendarCurvas(entra, curvas.entra, quando, segundos);
    const { avancoS, posicaoS } = arranqueDaEntrada(plano, taxaEntra);
    try { entra.audio.currentTime = posicaoS; } catch { /* sem metadados: o acerto corrige */ }
    entra.audio.playbackRate = taxaEntra;
    (entra.audio as any).preservesPitch = false;
    entra.audio.volume = volumeDoMotor(st.volume);
    passagemRef.current = {
      fade: plano.duracaoS,
      automix: { plano, instante, arrancaEm: instante - avancoS, arrancou: false, taxaSai, taxaEntra, desistiu: false },
    };
    void g.ctx.resume().catch(() => {});
    // As Duas luas (C9): andam sozinhas a partir do instante.
    anunciarPassagem({
      de: faixaRef.current.sourceId, para: seguinte,
      comecaEm: Date.now() + Math.max(0, instante - agora) * 1000,
      duracaoMs: (plano.duracaoS * 1000) / taxaSai,
      automix: automixAVista(plano),
    });
    registarNaFila(`${faixaRef.current.sourceId}: automix scheduled (${plano.tipo}, PC)`);
  }, []);

  /**
   * Com a seguinte preparada, o AutoMix trata desta passagem (ou está a preparar-se
   * para ela), ou fica o crossfade? (O `automixTrataDela` do iPhone.)
   */
  const automixTrata = React.useCallback((seguinte: Track, posicao: number, duracao: number, suaveS: number): boolean => {
    const g = oGrafo();
    const prep = seguinteRef.current;
    // Sem a seguinte registada na voz em espera não há o que ler: decide o crossfade.
    if (!prep || prep.sourceId !== seguinte.sourceId || prep.falhou || emEspera(g).id !== seguinte.sourceId) return false;
    const a = automixRef.current;
    if (!a || a.de !== faixaRef.current.sourceId || a.para !== seguinte.sourceId) {
      void calcularPlanoDoAutomix(seguinte, duracao, suaveS);
      return true;
    }
    if (a.estado === 'a-calcular' && Date.now() - (a.desde ?? 0) > PRAZO_DO_PLANO_MS) {
      a.estado = 'falhou';
      registarNaFila(`${a.de} -> ${a.para}: automix plan took too long (crossfade instead, PC)`);
      return false;
    }
    if (a.estado === 'a-calcular' || a.estado === 'agendado') return true;
    if (a.estado !== 'pronto' || !a.plano) return false;
    const falta = a.plano.inicioS - preparacaoDaCurva(a.plano.curva) - posicao;
    if (!prep.pronta) return falta > 0.4;
    if (deveAgendar(a.plano, posicao)) {
      agendarAutomix(seguinte, a.plano);
      return true;
    }
    // Ainda falta para a hora: espera por ela. Já passou (um salto, um evento atrasado): fica o crossfade.
    if (falta > 0.4) return true;
    a.estado = 'falhou';
    registarNaFila(`${faixaRef.current.sourceId}: automix too late (${posicao.toFixed(2)}s, planned ${a.plano.inicioS.toFixed(2)}s; crossfade instead, PC)`);
    return false;
  }, [agendarAutomix, calcularPlanoDoAutomix]);

  /**
   * Uma passagem do AutoMix a decorrer, a cada `timeupdate` (~4 por segundo): a que
   * entra arranca calada na hora, a fase acerta-se até `ACERTO_ATE_S` depois do
   * instante (calada pode saltar; à vista só a velocidade, no máximo 2 %), a que
   * sai dobra-se se o plano o pedir, e no fim a fila avança.
   */
  const cuidarDoAutomix = React.useCallback((p: PassagemDoAutomix, posicao: number, repeatUma: boolean) => {
    const g = oGrafo();
    const { plano } = p;
    const sai = ativa(g);
    const entra = emEspera(g);
    const agora = g.ctx.currentTime;
    // Em segundos da que sai desde o instante marcado.
    const decorrido = posicao - plano.inicioS;
    if (repeatUma || decorrido < -preparacaoDaCurva(plano.curva) - 1.5) { abortarPassagem(true); return; }
    if (!p.arrancou && agora >= p.arrancaEm - 0.05) {
      p.arrancou = true;
      entra.audio.play().catch(() => abortarPassagem(true));
    }
    if (p.arrancou && !p.desistiu && decorrido <= ACERTO_ATE_S) {
      const esperada = esperadaDaEntrada(plano, posicao, p.taxaSai, p.taxaEntra);
      const acerto = acertoDaEntrada(entra.audio.currentTime - esperada, agora < p.instante);
      if (acerto.saltar) {
        try { entra.audio.currentTime = Math.max(0, esperada); } catch { /* fica onde está */ }
        entra.audio.playbackRate = p.taxaEntra;
      } else if (acerto.desistir) {
        p.desistiu = true;
        entra.audio.playbackRate = p.taxaEntra;
        registarNaFila(`${faixaRef.current.sourceId}: automix phase off by ${(entra.audio.currentTime - esperada).toFixed(3)}s at the cut, left as it is (PC)`);
      } else {
        entra.audio.playbackRate = p.taxaEntra * acerto.taxa;
      }
    } else if (p.arrancou && Math.abs(entra.audio.playbackRate - p.taxaEntra) > 1e-4) {
      entra.audio.playbackRate = p.taxaEntra;
    }
    // A dobra da que sai (só na cauda e no suave, com as tonalidades a chocar).
    if (plano.semitons && decorrido >= 0) {
      const taxa = taxaDaDobra(plano.semitons, p.taxaSai, decorrido, plano.duracaoS);
      if (Math.abs(sai.audio.playbackRate - taxa) > 1e-4) sai.audio.playbackRate = taxa;
    }
    if (decorrido >= plano.duracaoS || agora >= p.instante + plano.duracaoS / p.taxaSai + 0.25) terminarPassagem();
  }, [abortarPassagem, terminarPassagem]);

  /** O crossfade, a cada `timeupdate` da voz ativa (~4 por segundo, também escondida). */
  const cuidarDaPassagem = React.useCallback((posicao: number, duracao: number) => {
    const g = oGrafo();
    const st = usePlayer.getState();
    // Numa Jam ou a seguir um amigo não há crossfade nem seguinte preparada: a
    // música seguinte é da sala (como no IFrame).
    if (emSala()) {
      if (seguinteRef.current || passagemRef.current) largarSeguinte();
      return;
    }
    // O início e o fim marcados à mão (1/12, lib/corteDaFaixa.ts). O fim conta
    // como o fim da música: a passagem acaba lá, e sem passagem salta-se para o
    // fim do ficheiro e o `ended` de sempre faz o resto (a fila, o repeat, o fim
    // da fila). Só a tocar, e uma vez por chegada.
    const corte = corteAoTocar(faixaRef.current, duracao > 0 ? duracao : null);
    const fimQueConta = fimEfectivo({ duracaoSegundos: duracao > 0 ? duracao : null, fimMusicalSegundos: corte?.fimS ?? null });
    if (!chegouAoFim(posicao, corte)) saltouDoFimMarcadoRef.current = null;
    else if (!passagemRef.current && !entregaRef.current && st.isPlaying) {
      const id = faixaRef.current.sourceId;
      if (saltouDoFimMarcadoRef.current !== id) {
        saltouDoFimMarcadoRef.current = id;
        registarNaFila(`${id}: end set by hand at ${posicao.toFixed(1)}s, skipping to the end (PC motor)`);
        const a = ativa(g).audio;
        if (duracao > 0) { try { a.currentTime = Math.max(0, duracao - 0.05); } catch { st._onYtStateChange('ended'); } }
        else st._onYtStateChange('ended');
      }
      return;
    }
    // Longe do fim não há nada a decidir (são ~4 leituras por segundo). Com o
    // AutoMix (2/12) a passagem dura o que ele diz (sem crossfade, a suave de 6 s),
    // e a seguinte prepara-se mais cedo, para ler o ritmo das duas a tempo.
    const fade = duracaoDaPassagem({ automix: st.automix, crossfadeSegundos: st.crossfadeSegundos ?? 0 });
    const avanco = ANTECEDENCIA_DO_PC_S + (st.automix ? AVANCO_DO_AUTOMIX_S : 0);
    const longe = duracao > 0 ? fimQueConta - posicao > Math.max(0, fade) + avanco + 2 : fade <= 0;
    if (!passagemRef.current && !seguinteRef.current && longe) return;
    const seguinte = st.proximaFaixaParaOMotor();
    const prep = seguinteRef.current;
    // A seguinte mudou (fila mexida, shuffle, repeat): a preparada já não serve. Também
    // com uma entrada do AutoMix agendada e ainda por arrancar (3/12, o João: "o
    // automix não atualiza para a nova próxima"): desfaz-se, e a nova prepara-se e
    // ganha o plano dela. O plano antigo era da outra.
    const porArrancar = !!passagemRef.current?.automix && !passagemRef.current.automix.arrancou;
    if (prep && (!passagemRef.current || porArrancar) && !entregaRef.current && prep.sourceId !== seguinte?.sourceId) {
      if (porArrancar) registarNaFila(`${faixaRef.current.sourceId}: next changed before the automix started (${prep.sourceId}); planning again (PC)`);
      largarSeguinte();
      automixRef.current = null;
    }
    const c: ContextoDoCrossfade = {
      duracaoDoFade: fade,
      duracaoSegundos: duracao > 0 ? duracao : null,
      posicaoSegundos: posicao,
      // Uma seguinte que já falhou neste motor vai pelo IFrame: não se prepara aqui.
      temFaixaSeguinte: !!seguinte && seguinte.source === 'youtube' && !recursoRef.current.has(seguinte.sourceId),
      repeatUma: st.repeatMode === 'one',
      backendNativo: true,
      seguinteCarregada: !!seguinteRef.current?.pronta,
      aDecorrer: !!passagemRef.current,
      // O fim marcado à mão é onde a passagem acaba (1/12).
      fimMusicalSegundos: corte?.fimS ?? null,
      // Duas faixas do mesmo disco entram uma na outra sem fade (24/10).
      mesmoDisco: seguemNoMesmoDisco(faixaRef.current, seguinte),
    };
    const passagem = passagemRef.current;
    if (passagem?.automix) { cuidarDoAutomix(passagem.automix, posicao, c.repeatUma); return; }
    if (passagem) {
      const decorrido = decorridoDaPassagem({ ...c, duracaoDoFade: passagem.fade });
      if (decorrido < -0.5 || c.repeatUma) { abortarPassagem(true); return; }
      if (decorrido >= passagem.fade) terminarPassagem();
      return;
    }
    if (entregaRef.current || !st.isPlaying) return;
    // Sem passagem possível (crossfade desligado, o mesmo disco, uma faixa curta)
    // a seguinte prepara-se na mesma: no `ended` troca-se de voz sem carregar
    // nada, e a música seguinte entra logo (21/11; num disco ao vivo, sem buraco).
    const semPassagem = !podeCrossfade(c) && c.temFaixaSeguinte && !c.repeatUma && posicao > 0 && duracao > 0 && fimQueConta - posicao <= ANTECEDENCIA_DO_PC_S;
    if (seguinte && !seguinteRef.current && (devePrepararSeguinte(c, avanco) || semPassagem)) prepararSeguinte(seguinte);
    // O AutoMix primeiro (2/12): com plano, a passagem é dele; sem plano, o crossfade de sempre.
    if (seguinte && st.automix && c.temFaixaSeguinte && !c.repeatUma && !c.mesmoDisco && automixTrata(seguinte, posicao, duracao, fade)) return;
    if (seguinte && deveComecarCrossfade(c)) {
      const e = emEspera(g);
      const rate = seguinteRef.current?.rate ?? 1;
      const velocidade = ativa(g).audio.playbackRate || 1;
      passagemRef.current = { fade: c.duracaoDoFade };
      // A velocidade DELA, e não a da que sai.
      e.audio.playbackRate = rate;
      (e.audio as any).preservesPitch = false;
      e.audio.volume = volumeDoMotor(st.volume);
      agendarPassagem(g, decorridoDaPassagem(c), c.duracaoDoFade, velocidade);
      void g.ctx.resume().catch(() => {});
      e.audio.play().catch(() => abortarPassagem(true));
      // As Duas luas (C9): daqui em diante andam sozinhas, o motor só diz se a desfaz.
      anunciarPassagem({ de: faixaRef.current.sourceId, para: seguinte, comecaEm: Date.now(), duracaoMs: (c.duracaoDoFade * 1000) / velocidade, automix: null });
    }
  }, [abortarPassagem, automixTrata, cuidarDoAutomix, largarSeguinte, prepararSeguinte, terminarPassagem]);
  const cuidarRef = useRef(cuidarDaPassagem);
  cuidarRef.current = cuidarDaPassagem;

  // Os eventos das duas vozes e os controlos: uma vez por montagem. Só a ativa fala com a loja.
  useEffect(() => {
    ligarOFetch();
    const g = oGrafo();
    const st = usePlayer.getState();
    const daAtiva = (ev: Event) => ev.target === ativa(g).audio;
    /**
     * A renovação no 403 (21/11). O googlevideo cortou o URL (a meio, ou já à
     * partida, agora que não há sonda): a casca responde 403 até haver outro.
     * Renova-se como no iPhone (`criarRenovacao`: a 1.ª com identidade nova),
     * regista-se o MESMO ficheiro com o URL novo e retoma-se no mesmo segundo.
     * Só se isso falhar é que a faixa passa ao IFrame.
     */
    const renovarOuFalhar = async (v: Voz, codigo: number) => {
      const id = faixaRef.current.sourceId;
      const reg = registados.get(id);
      const r = renovacaoRef.current?.id === id ? renovacaoRef.current : (renovacaoRef.current = { id, vezes: 0, renovar: null });
      if (!reg || v.id !== id || r.vezes >= RENOVACOES_POR_FAIXA) { aoFalhar(id, `audio error ${codigo}`); return; }
      r.vezes += 1;
      const pos = v.audio.currentTime || 0;
      const tocava = usePlayer.getState().isPlaying;
      registarNaCasca(`motor: ${id} erro ${codigo} aos ${pos.toFixed(1)} s, a renovar (${r.vezes}.ª)`);
      usePlayer.getState()._setBuffering(true);
      try {
        r.renovar ??= criarRenovacao(id, 'high', reg.formato);
        const url = await r.renovar();
        if (!url) throw new Error('sem URL do mesmo formato');
        if (faixaRef.current.sourceId !== id || ativa(g) !== v) return;
        const caminho = String(await ponte().registarAudio(id, url, reg.tamanho, reg.mime));
        aCarregarRef.current = true;
        // Outro endereço para o `<audio>` (o mesmo `src` não recarregava); a casca ignora o `?`.
        v.audio.src = `${caminho}?v=${Date.now()}`;
        v.audio.playbackRate = velocidadeDoMotor();
        (v.audio as any).preservesPitch = false;
        if (pos > 0) v.audio.addEventListener('loadedmetadata', () => { try { v.audio.currentTime = pos; } catch { /* fica no início */ } }, { once: true });
        if (tocava) await v.audio.play();
        registarNaCasca(`motor: ${id} renovado, retoma aos ${pos.toFixed(1)} s`);
      } catch (err: unknown) {
        if (faixaRef.current.sourceId === id) aoFalhar(id, `audio error ${codigo}; renovação: ${String(err)}`);
      }
    };
    st.registerYtControls({
      play: () => { void g.ctx.resume(); ativa(g).audio.play().catch(() => {}); },
      // A pausa suspende a passagem: a que entra fica parada onde ia.
      // Primeiro cala, depois repõe os faders: ao contrário, a que sai subia um instante antes de parar.
      pause: () => { ativa(g).audio.pause(); if (passagemRef.current) abortarPassagem(false); },
      seek: (ms: number) => { try { ativa(g).audio.currentTime = ms / 1000; } catch { /* sem metadados ainda */ } },
      setVolume: (vol: number) => { for (const v of g.vozes) v.audio.volume = volumeDoMotor(vol); },
    });
    const aoTocar = (ev: Event) => {
      if (!daAtiva(ev)) return;
      const m = marca;
      if (m && m.id === faixaRef.current.sourceId) {
        marca = null;
        const ms = Math.round(performance.now() - m.t0);
        registarNaCasca(`motor: ${m.id} som aos ${ms} ms (${m.origem}${m.resolvido != null ? `, resolver ${m.resolvido} ms` : ''})`);
        // O "time to first sound" do relatório do PC, e o mesmo evento que o IFrame manda ('embed').
        const origem = m.origem === 'cache' ? 'cache' : 'stream';
        anotarPrimeiroSom(m.id, tituloDaFaixa(faixaRef.current), origem, ms, Date.now() - ms, m.resolvido);
        const medida = primeiraNota(Date.now() - ms, Date.now(), origem);
        if (medida) registarEvento('primeira_nota', medida);
      }
      // O primeiro som de uma faixa da sala (ver `alinharRef`): acerta-se com a
      // sala ainda calado, e o som volta logo a seguir.
      const alinhar = alinharRef.current;
      if (alinhar && alinhar.id === faixaRef.current.sourceId) {
        if (!alinhar.saltou) {
          const a = ativa(g).audio;
          const motorMs = a.currentTime * 1000;
          const para = acertoNoPrimeiroSom(posicaoNaSala(faixaRef.current), motorMs, TOLERANCIA_MS);
          if (para != null) {
            alinhar.saltou = true;
            try { a.currentTime = para / 1000; } catch { /* fica onde está */ }
            registarNaFila(`${alinhar.id}: Jam aligned on first sound (PC motor, muted) ${(motorMs / 1000).toFixed(2)}s -> ${(para / 1000).toFixed(2)}s`);
            clearTimeout(alinhar.prazo);
            alinhar.prazo = setTimeout(soltarAlinhamento, SOM_DEPOIS_DO_ACERTO_MS);
          } else {
            soltarAlinhamento();
          }
        } else {
          soltarAlinhamento();
        }
      }
      aCarregarRef.current = false;
      const s = usePlayer.getState();
      s.setError(null); s._setBuffering(false); s._setActiveBackend('native'); s._onYtStateChange('playing');
      progresso(true);
    };
    const aoPausar = (ev: Event) => {
      if (!daAtiva(ev)) return;
      const a = ativa(g).audio;
      if (!aCarregarRef.current && !a.ended && !entregaRef.current) usePlayer.getState()._onYtStateChange('paused');
      progresso(true);
    };
    const aoAcabar = (ev: Event) => {
      if (!daAtiva(ev)) return;
      // O fim da que sai, a meio de uma passagem, é o fim da passagem, e não um
      // segundo `ended`, que saltava uma faixa.
      if (passagemRef.current || entregaRef.current) { terminarPassagem(); return; }
      usePlayer.getState()._onYtStateChange('ended');
    };
    const aoEsperar = (ev: Event) => { if (daAtiva(ev)) usePlayer.getState()._setBuffering(true); };
    const aoTempo = (ev: Event) => {
      if (!daAtiva(ev) || ativa(g).id !== faixaRef.current.sourceId) return;
      progresso();
      const a = ativa(g).audio;
      // A rampa da velocidade depois de uma passagem na batida (2/12).
      const rampa = rampaRef.current;
      if (rampa && rampa.inicio > 0) {
        if (rampa.id !== faixaRef.current.sourceId) rampaRef.current = null;
        else {
          const decorridoMs = performance.now() - rampa.inicio;
          a.playbackRate = passoDaRampa(rampa.de, rampa.para, decorridoMs, RAMPA_DA_VELOCIDADE_MS);
          if (decorridoMs >= RAMPA_DA_VELOCIDADE_MS) rampaRef.current = null;
        }
      }
      const duracao = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : (faixaRef.current.durationSeconds || 0);
      cuidarRef.current(a.currentTime, duracao);
      // A voz a andar confirma o som (22/11), como no IFrame e no iPhone: um
      // "tocar" com ela já a tocar apaga o `playbackConfirmed` e não traz
      // outro `playing`. Sem a confirmação, os amigos viam só "Online".
      if (!a.paused && a.currentTime > 0 && !aCarregarRef.current && !entregaRef.current
        && !usePlayer.getState().playbackConfirmed) usePlayer.getState()._onYtStateChange('playing');
    };
    const aoPoderTocar = (ev: Event) => {
      const e = emEspera(g);
      const prep = seguinteRef.current;
      if (ev.target === e.audio && prep && !prep.falhou && e.id === prep.sourceId) prep.pronta = true;
    };
    const aoErro = (ev: Event) => {
      const v = g.vozes.find((x) => x.audio === ev.target);
      if (!v || !v.audio.getAttribute('src')) return;
      if (v === ativa(g)) {
        // Um erro da anterior, a chegar enquanto a nova resolve, não é da nova.
        if (v.id !== faixaRef.current.sourceId) return;
        void renovarOuFalhar(v, v.audio.error?.code ?? 0);
        return;
      }
      // A preparada falhou: esquece-se, e quando chegar a vez dela vai pelo caminho de sempre.
      const prep = seguinteRef.current;
      if (prep) { prep.falhou = true; prep.pronta = false; }
      if (passagemRef.current) abortarPassagem(false);
      registarNaCasca(`motor: ${v.id ?? '?'} sem crossfade, a preparada deu erro ${v.audio.error?.code ?? 0}`);
      largarVoz(g, v);
    };
    const eventos: [string, (ev: Event) => void][] = [
      ['playing', aoTocar], ['pause', aoPausar], ['ended', aoAcabar], ['waiting', aoEsperar],
      ['timeupdate', aoTempo], ['canplay', aoPoderTocar], ['error', aoErro],
    ];
    for (const v of g.vozes) for (const [nome, f] of eventos) v.audio.addEventListener(nome, f);
    return () => {
      for (const v of g.vozes) for (const [nome, f] of eventos) v.audio.removeEventListener(nome, f);
      // O motor sai (o IFrame vai tocar esta faixa, ou a casca desmontou): cala-se.
      if (passagemRef.current) desfazerPassagem();
      passagemRef.current = null;
      seguinteRef.current = null;
      entregaRef.current = null;
      aCarregarRef.current = true;
      if (alinharRef.current) clearTimeout(alinharRef.current.prazo);
      alinharRef.current = null;
      for (const v of g.vozes) largarVoz(g, v);
    };
  }, [aoFalhar, abortarPassagem, terminarPassagem, progresso, soltarAlinhamento]);

  // Trocar de faixa.
  useEffect(() => {
    let cancelado = false;
    let vigia: ReturnType<typeof setTimeout> | undefined;
    const g = oGrafo();
    const st = usePlayer.getState();
    const id = track.sourceId;

    // CAMINHO CURTO: a faixa que entra é a preparada (o fim de uma passagem, ou
    // um "seguinte" à mão perto do fim). Trocam-se os papéis, sem carregar nada.
    const prep = seguinteRef.current;
    const e = emEspera(g);
    if (prep?.pronta && !prep.falhou && prep.sourceId === id && e.id === id) {
      const sai = ativa(g);
      g.ativa = g.ativa === 0 ? 1 : 0;
      seguinteRef.current = null;
      passagemRef.current = null;
      entregaRef.current = null;
      marca = null;
      // A que sai PARA e larga o que tinha, em vez de ficar com a música inteira na memória.
      largarVoz(g, sai);
      faderEm(g, e, 1);
      e.audio.volume = volumeDoMotor(st.volume);
      // Depois de uma passagem na batida (2/12) ela vem com o andamento acertado (até
      // 4 %): volta ao dela numa rampa, e não de um degrau que se ouvia.
      const alvo = velocidadeDoMotor();
      const r = rampaRef.current;
      if (r && r.id === id && Math.abs(e.audio.playbackRate / alvo - 1) > 0.0005 && Math.abs(e.audio.playbackRate / alvo - 1) < 0.05) {
        rampaRef.current = { id, de: e.audio.playbackRate, para: alvo, inicio: performance.now() };
      } else {
        rampaRef.current = null;
        e.audio.playbackRate = alvo;
      }
      aCarregarRef.current = false;
      st.setError(null);
      st._setBuffering(false);
      st._setActiveBackend('native');
      if (st.isPlaying || st.autoplayOnLoad) {
        void g.ctx.resume().catch(() => {});
        if (e.audio.paused) e.audio.play().catch(() => {});
        // A voz que entrou já estava a tocar: não vai mandar outro "playing".
        st._onYtStateChange('playing');
      }
      progresso(true);
      return;
    }

    // Outra faixa qualquer: a preparada cala-se, e a voz ativa carrega esta.
    largarSeguinte();
    soltarAlinhamento();
    const voz = ativa(g);
    const a = voz.audio;
    // A posição a retomar decide-se JÁ, antes de qualquer evento da anterior a
    // poder mudar: a guardada só na 1.ª carga desta montagem (o arranque da app),
    // e o "Continue here" pela retoma do handoff, como no IFrame.
    const primeira = primeiraCargaRef.current;
    primeiraCargaRef.current = false;
    const guardada = primeira && st.current?.sourceId === id && st.positionMs > 1500 ? st.positionMs : null;
    const retoma = posicaoDeArranque(st.retomaDoHandoff, id);
    if (retoma != null) usePlayer.setState({ retomaDoHandoff: null });
    // Do zero, começa no início marcado à mão, se houver (1/12, lib/corteDaFaixa.ts).
    const marcado = inicioEmMs(corteAoTocar(track));
    const inicio = (retoma ?? guardada ?? marcado) / 1000;
    // A anterior para já, e a voz deixa de ser dela: não toca por cima nem escreve a posição.
    aCarregarRef.current = true;
    voz.id = null;
    try { a.pause(); } catch { /* já parada */ }
    faderEm(g, voz, 1);
    st._setBuffering(true);
    st._setActiveBackend('resolving');
    // Só se mede o que se pediu para tocar: uma sessão restaurada em pausa contava
    // até alguém carregar em play (21/11: "som aos 932 652 ms").
    const aMedir = st.isPlaying || st.autoplayOnLoad;
    (async () => {
      const t0 = performance.now();
      marca = aMedir ? { id, t0, origem: '?', resolvido: null } : null;
      // Uma música pedida que nunca chega a "playing" (nem a erro) também fica no registo.
      vigia = setTimeout(() => {
        if (marca?.id === id && usePlayer.getState().isPlaying) registarNaCasca(`motor: ${id} sem som aos 12 s (${marca.origem}${marca.resolvido != null ? `, resolver ${marca.resolvido} ms` : ''})`);
      }, 12_000);
      const caminho = await caminhoDaFaixa(id, t0);
      if (cancelado) return;
      const agora = usePlayer.getState();
      voz.id = id;
      a.src = caminho;
      // Depois do `src` (que repõe a velocidade a 1): 1x numa Jam, a do amigo seguido.
      a.playbackRate = velocidadeDoMotor();
      (a as any).preservesPitch = false;
      a.volume = volumeDoMotor(agora.volume);
      // Numa Jam a tocar: já na posição da sala (lida agora, depois de resolver),
      // e calada até ao primeiro som. Senão, a posição guardada ou o "Continue here".
      const naSala = posicaoNaSala(faixaRef.current);
      if (naSala != null) comecarAlinhamento(voz, id);
      const comeco = naSala != null ? naSala / 1000 : inicio;
      if (comeco > 0) a.addEventListener('loadedmetadata', () => { try { a.currentTime = comeco; } catch { /* fica no início */ } }, { once: true });
      if (agora.isPlaying || agora.autoplayOnLoad) {
        try { await g.ctx.resume(); } catch { /* sem gesto ainda */ }
        await a.play();
      } else {
        aCarregarRef.current = false;
        st._setBuffering(false);
      }
    })().catch((err: unknown) => {
      if (cancelado) return;
      // Só para o diagnóstico (registarNaFila): a pessoa não vê isto, a faixa toca pelo IFrame.
      aoFalhar(id, String(err));
    });
    return () => { cancelado = true; clearTimeout(vigia); };
  }, [track.sourceId, aoFalhar, largarSeguinte, progresso, soltarAlinhamento, comecarAlinhamento]);

  // A velocidade: a escolhida; 1x numa Jam; a do amigo seguido (como no IFrame).
  const velocidadeEscolhida = usePlayer((s) => s.playbackRate);
  const emJam = useOuvirJuntos((s) => !!s.sessao);
  const ritmoSeguido = useSeguirAmigo((s) => s.ritmo);
  const velocidade = ritmoSeguido ?? velocidadeNaSessao(velocidadeEscolhida || 1, emJam);
  useEffect(() => {
    const g = oGrafo();
    // A meio da rampa de uma passagem na batida (2/12), a rampa é que lá chega.
    const rampa = rampaRef.current;
    if (rampa && rampa.inicio > 0 && rampa.id === ativa(g).id) rampa.para = velocidade;
    else ativa(g).audio.playbackRate = velocidade;
    for (const v of g.vozes) (v.audio as any).preservesPitch = false;
  }, [velocidade]);
  // Sair da Jam a meio de um arranque calado devolve o som logo.
  useEffect(() => { if (!emJam) soltarAlinhamento(); }, [emJam, soltarAlinhamento]);

  return null;
}

/**
 * Que motor toca esta faixa. O só de áudio (com crossfade, na Jam e a seguir um
 * amigo, desde 21/11), salvo numa faixa em que ele já falhou nesta sessão: essa
 * vai pelo IFrame, como hoje.
 */
function MotorDoPcTauri({ track }: { track: Track }) {
  const [recurso, setRecurso] = useState<ReadonlySet<string>>(() => new Set());
  const aoFalhar = React.useCallback((sourceId: string, porque: string) => {
    registarNaFila(`${sourceId}: motor só de áudio falhou (${porque}); toca pelo IFrame`);
    registarNaCasca(`motor: ${sourceId} FALHOU (${porque}), vai pelo IFrame`);
    setRecurso((antes) => (antes.has(sourceId) ? antes : new Set(antes).add(sourceId)));
  }, []);
  const soDeAudio = !recurso.has(track.sourceId);
  // Porque é que esta faixa vai pelo IFrame (21/11: uma audição inteira sem rasto no registo).
  useEffect(() => {
    if (!soDeAudio) registarNaCasca(`motor: ${track.sourceId} pelo IFrame (falhou antes)`);
  }, [track.sourceId, soDeAudio]);
  return soDeAudio ? <MotorDeAudio track={track} aoFalhar={aoFalhar} recurso={recurso} /> : <YouTubePlayerView track={track} />;
}

/** O motor do PC: no Electron é o `YouTubePlayerView` de sempre, sem mais nada. */
export const MotorDoPc: (props: { track: Track }) => React.ReactElement | null = haMotorSoDeAudio() ? MotorDoPcTauri : YouTubePlayerView;
