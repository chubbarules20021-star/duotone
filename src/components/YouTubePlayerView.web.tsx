import React, { useCallback, useEffect, useRef } from 'react';
import { procurarCopia } from '../api/copiaDaFaixa';
import { rememberPlaybackAlternative } from '../lib/playbackAlternatives';
import {
  classificar, deveAvisarArranquePreso, mensagem as mensagemDaFalha,
  recuperacao, registar, type TipoFalha,
} from '../lib/playbackDiagnostics';
import { baterSessao } from '../lib/sessionSync';
import { posicaoDeArranque } from '../lib/handoff';
import { velocidadeNaSessao } from '../lib/jam';
import { ritmoDeQuemSigo, useSeguirAmigo } from '../state/seguirAmigo';
import { aoTocar, chaveDaFaixa } from '../lib/equalizer';
import { arredondar as arredondarRate } from '../lib/playbackRate';
import { corteAoTocar, usePlayer } from '../state/player';
import { chegouAoFim, pertoDoFim } from '../lib/corteDaFaixa';
import { useOuvirJuntos } from '../state/ouvirJuntos';
import { registar as registarEvento } from '../lib/eventos';
import { primeiraNota } from '../lib/tocarEnquantoDescarrega';
import { miniLeitorEstaAberto } from '../desktop/usePonteDoLeitor.web';
import type { Track } from '../types';
import { volumeParaOMotor } from '../lib/curvaDoVolume';
import { abafoDoRefrao, seguirOAbafo } from '../state/refrao';
import { acertoNoPrimeiroSom, posicaoDaSalaParaFaixa } from '../lib/arranqueDaSala';
import { TOLERANCIA_MS } from '../lib/sincronizacao';
import { registarNaFila } from '../lib/playbackDiagnostics';
import {
  ANTECEDENCIA_DO_PC_S, decorridoDaPassagem, deveComecarCrossfade, devePrepararSeguinte, fimEfectivo, podeCrossfade, seguemNoMesmoDisco,
  volumesDoCrossfade, type ContextoDoCrossfade,
} from '../lib/crossfade';
import { anunciarPassagem, desfazerPassagem } from '../state/passagemAVista';

/**
 * A velocidade a que o motor anda AGORA: a escolhida, ou 1x dentro de um Jam.
 *
 * O iPhone já fazia isto e o PC não: um PC com a velocidade guardada em 1,1x
 * tocava o Jam a 1,1x, e a posição da sessão -- que é tempo de parede --
 * fugia-lhe um segundo a cada dez. Ver `velocidadeNaSessao`.
 */
function velocidadeDoMotor(): number {
  // A seguir um amigo, à velocidade dele (state/seguirAmigo.ts).
  return ritmoDeQuemSigo() ?? velocidadeNaSessao(usePlayer.getState().playbackRate, !!useOuvirJuntos.getState().sessao);
}

/**
 * A velocidade com que uma faixa VAI tocar: a dela, se tiver ajuste guardado,
 * senão o padrão -- a mesma conta que a loja faz no `playTrack`. A preparada
 * do crossfade entrava à velocidade da que saía e mudava de repente na troca
 * (João, 24/9).
 */
function velocidadeDaFaixa(t: Track): number {
  const st = usePlayer.getState();
  const r = aoTocar(st.ajustesPorFaixa, chaveDaFaixa(t), { rate: st.padraoRate, ganhos: st.padraoGanhos }).rate;
  return ritmoDeQuemSigo() ?? velocidadeNaSessao(arredondarRate(r), !!useOuvirJuntos.getState().sessao);
}

/** O player do IFrame está neste vídeo? Sem maneira de saber, assume-se que sim. */
function estaNoVideo(player: any, sourceId: string): boolean {
  try {
    const id = player?.getVideoData?.()?.video_id;
    return !id || id === sourceId;
  } catch {
    return true;
  }
}

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

type RecoveryRun = {
  original: Track;
  failedIds: Set<string>;
  replacements: number;
};

// As alternativas pertencentes à mesma tentativa partilham esta informação.
// Assim, se a primeira substituição também estiver bloqueada, não se entra
// num ciclo a alternar eternamente entre dois vídeos indisponíveis.
const recoveryByVideoId = new Map<string, RecoveryRun>();

/** O aviso vai com o tipo (A1, 31/10): quase todos são de uma música que falhou. */
function playbackNotice(message: string, tipo: 'erro' | 'info' | 'feito' = 'erro') {
  window.dispatchEvent(new CustomEvent('duotone:playback-notice', { detail: { texto: message, tipo } }));
}

async function recoverUnavailableVideo(track: Track, tipo: TipoFalha) {
  const state = usePlayer.getState();
  const run = recoveryByVideoId.get(track.sourceId) ?? {
    original: track,
    failedIds: new Set<string>(),
    replacements: 0,
  };
  run.failedIds.add(track.sourceId);
  recoveryByVideoId.set(track.sourceId, run);

  // Uma substituição automática chega. Se essa cópia também estiver
  // bloqueada, insistir noutras versões aumenta muito o risco de acabar num
  // remix ou numa gravação errada; nesse caso avança-se imediatamente.
  if (run.replacements >= 1) {
    if (state.current?.sourceId === track.sourceId) {
      playbackNotice('That replacement is also unavailable. Skipping this track.');
      await state.skipUnavailableTrack(track.sourceId);
    }
    return;
  }

  state.setError(null);
  // A frase diz a razao VERDADEIRA — "removido" e "bloqueado no teu pais" nao
  // sao a mesma coisa para quem esta a ouvir, e ate aqui eram a mesma frase.
  playbackNotice(mensagemDaFalha(tipo));
  state._setBuffering(true);

  try {
    // A mesma procura do iPhone (`api/copiaDaFaixa.ts`): as canções do YouTube
    // Music primeiro, os vídeos depois, e a pontuação do importador, que
    // penaliza live, remix, slowed, karaoke, instrumental, etc.
    const alternative = await procurarCopia(run.original, run.failedIds);

    if (alternative) {
      run.replacements += 1;
      recoveryByVideoId.set(alternative.sourceId, run);
      if (usePlayer.getState().replaceUnavailableTrack(track.sourceId, alternative)) {
        void rememberPlaybackAlternative(track.sourceId, alternative.sourceId);
        playbackNotice('Found a playable copy and saved it for next time.', 'feito');
        return;
      }
      // A faixa mudou enquanto a pesquisa decorria; não saltar a nova.
      return;
    }
  } catch (error) {
    console.warn('[YouTubePlayer] Automatic replacement search failed', error);
  }

  // Sem cópia segura: avançar é melhor do que deixar a reprodução bloqueada.
  if (usePlayer.getState().current?.sourceId === track.sourceId) {
    playbackNotice('No safe equivalent was found. Skipping this track.');
    await usePlayer.getState().skipUnavailableTrack(track.sourceId);
  }
}

/** Quanto tempo uma música pode ficar a carregar, com o embed pronto, antes de saltar. */
export const SEM_ARRANQUE_MS = 6000;
/** Saltos seguidos por músicas que não arrancam, antes de parar e dizer porquê. */
export const SALTOS_SEGUIDOS_NO_MAXIMO = 4;
export const MENSAGEM_DO_SALTO = "This song didn't load. Skipping to the next one.";
export const MENSAGEM_SEM_RESPOSTA = "Songs aren't loading right now. Try again in a moment.";
let saltosSeguidos = 0;
/**
 * Vídeos seguidos recusados pelo embed (removido, região, dono proibiu) antes
 * de parar (23/10). Um amigo do João, na 5.3.1: 60 recusas em 20 s, todas com o
 * código 150, até de áudios oficiais que aqui tocavam -- o YouTube recusava
 * tudo àquela ligação. Cada recusa procurava outra cópia (uma pesquisa) e
 * saltava, sem limite: a fila inteira em segundos, e uma rajada de pedidos que
 * só piora o bloqueio. Três seguidas, de duas músicas, já não é o dono de um
 * vídeo: pára-se e diz-se, sem pesquisar nem saltar. Um "a tocar" zera.
 */
export const RECUSAS_SEGUIDAS_NO_MAXIMO = 3;
export const MENSAGEM_DAS_RECUSAS = 'Songs are being blocked on this connection right now. Try again later, or on another network.';
let recusasSeguidas = 0;

/**
 * Quanto tempo a passagem espera que a fila avance depois de pedir o `ended`.
 * Se a loja não mudar para a faixa preparada (fim da fila sem rádio, repeat
 * ligado a meio), quem entrou é calado -- em vez de ficar a tocar sem ninguém
 * saber, com os controlos a mexer no player que já acabou.
 */
const ESPERA_PELA_ENTREGA_MS = 3000;

/** Uma faixa de um Jam fica calada no máximo isto à espera do primeiro som (rede lenta, erro). */
const PRAZO_DO_ALINHAMENTO_MS = 10_000;
/** Depois do salto do acerto, o som volta quando o vídeo já está no sítio novo. */
const SOM_DEPOIS_DO_ACERTO_MS = 250;
/**
 * O volume mais baixo que a faixa que entra recebe numa passagem (23/10). Nunca
 * 0: o player do YouTube conta um volume 0 como mudo, e o `unMute` devolve o
 * volume de antes. Ver o começo da passagem em `cuidarDaPassagem`.
 */
const VOLUME_MINIMO_DA_QUE_ENTRA = 1;

/** A posição da sala para esta faixa, só com a sala a tocar (fora de um Jam, `null`). */
function posicaoNaSala(faixa: Pick<Track, 'source' | 'sourceId'>): number | null {
  const j = useOuvirJuntos.getState();
  if (!j.sessao?.aTocar) return null;
  return posicaoDaSalaParaFaixa(faixa, j.sessao, j.posicaoAgora);
}

/**
 * O motor do PC: o IFrame oficial do YouTube -- DOIS, para o crossfade.
 *
 * O CROSSFADE (24/9). O IFrame não mistura nada: cada player é um vídeo. Por
 * isso há um segundo player escondido (o "em espera"), que só nasce quando há
 * crossfade nas Definições. Perto do fim ele carrega a faixa seguinte CALADO
 * (`ANTECEDENCIA_DO_PC_S`), e na janela da passagem os dois volumes cruzam-se
 * pela curva de igual potência do lib/crossfade.ts -- a mesma do iPhone. No
 * fim, a fila avança pelo `ended` de sempre (quem sabe de repeat, rádio e
 * shuffle), e quando a loja muda para a faixa preparada os papéis trocam-se:
 * o que estava em espera passa a ser o ATIVO, sem carregar nada.
 *
 * - Só o ATIVO fala com a loja (posição, a tocar, fim, erros). O outro, a
 *   preparar-se ou a entrar, não diz nada.
 * - Seguinte à mão com a faixa preparada: troca-se na hora (quem entra é quem
 *   se pediu). Outra faixa qualquer: a preparada cala-se.
 * - Pausa a meio: a passagem suspende (a que entra fica parada onde ia) e
 *   retoma pela posição. Seek para trás: aborta, e a preparada volta ao 0.
 * - Com a janela no tabuleiro o Chromium estrangula os temporizadores, e a
 *   curva andava a degraus de um segundo: perto do fim pede-se ao processo
 *   principal que não o faça (`naoEstrangular`), e devolve-se depois.
 * - Dentro de um Jam não há crossfade: manda a posição partilhada.
 */
/**
 * O volume do motor com a pré-escuta do refrão a soar por cima (25/10,
 * `state/refrao.ts`): mais baixo, sem nunca calar o que não estava calado.
 */
function abafado(volume: number): number {
  return volume > 0 ? Math.max(1, Math.round(volume * abafoDoRefrao())) : 0;
}

/**
 * Onde o `YT.Player` se instala (28/11): uma `<div>` criada aqui, DENTRO da caixa
 * que o React desenhou. O `YT.Player` troca o alvo pelo iframe dele, e o alvo era a
 * `<div>` do próprio React: quando este leitor saía de cena (no Tauri ele é o
 * recurso de uma música que o motor só de áudio não tocou, e a seguinte volta ao
 * motor), o React tentava tirar uma `<div>` que já lá não estava -- o "NotFoundError:
 * The node to be removed is not a child of this node" do painel de saúde, apanhado
 * pela barreira do leitor. A caixa é sempre filha de quem o React pensa que é.
 */
function alvoNaCaixa(caixa: HTMLDivElement | null, id: string): HTMLElement | string {
  if (!caixa) return id;
  const alvo = document.createElement('div');
  alvo.id = id;
  caixa.appendChild(alvo);
  return alvo;
}

export function YouTubePlayerView({ track }: { track: Track }) {
  const hostA = useRef(`duotone-player-${Math.random().toString(36).slice(2)}`);
  const hostB = useRef(`duotone-player-${Math.random().toString(36).slice(2)}`);
  /** As caixas do React onde os dois players se instalam (`alvoNaCaixa`). */
  const caixaA = useRef<HTMLDivElement | null>(null);
  const caixaB = useRef<HTMLDivElement | null>(null);
  /** O player que representa a faixa da loja. */
  const ativoRef = useRef<any>(null);
  /** O outro: nasce com o primeiro crossfade e prepara a seguinte. */
  const esperaRef = useRef<any>(null);
  const aCriarEsperaRef = useRef(false);
  /** A faixa carregada no player em espera; `pronta` quando já está parada no 0, calada. */
  const seguinteRef = useRef<{ sourceId: string; pronta: boolean; rate: number } | null>(null);
  /** Há uma passagem a decorrer (duração do fade dela; `vigiada`: já se viu se entrou alta). */
  const passagemRef = useRef<{ fade: number; vigiada?: boolean } | null>(null);
  /** A passagem acabou e pediu o `ended`; à espera que a loja mude de faixa. */
  const entregaRef = useRef<{ deQual: string; quando: number } | null>(null);
  /** Já se saltou para o fim do vídeo por causa do fim marcado à mão (1/12): uma vez por chegada. */
  const saltouDoFimMarcadoRef = useRef<string | null>(null);
  const estrangularRef = useRef(true);

  // A faixa actual, lida por referência: agora as callbacks do player
  // sobrevivem à troca de música e não podem ficar presas à primeira.
  const faixaRef = useRef(track);
  faixaRef.current = track;
  const progressoRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const atualizarProgressoRef = useRef<(() => void) | null>(null);
  const vigiaRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const prontoRef = useRef(false);
  const arrancouRef = useRef(false);
  const primeiraRef = useRef(true);
  /**
   * Quando se pediu a faixa atual, para o `primeira_nota` do PC. Uma sessão
   * restaurada em pausa não mede: o som vem quando alguém carregar em play.
   */
  const notaRef = useRef<{ id: string; em: number } | null>(null);
  /**
   * Uma faixa de um Jam a carregar CALADA (15/10; reposto a 20/10, pedido do
   * João: "o início das músicas na jam dá um estalo e avança um segundo").
   * Começava sempre do 0:00 enquanto o relógio da sala já andava, e o corretor
   * do desvio acertava-a aos 7-9 s com um salto a meio do som. Agora carrega já
   * na posição da sala, sem som, e ao primeiro "a tocar" acerta o que a sala
   * andou entretanto -- e só então se ouve. Saiu na volta ao motor da 5.0.1
   * (16/10) com o resto da 5.1.x; o que deixava o PC sem som era o player em
   * pausa, não isto. Nunca fica calada mais de `PRAZO_DO_ALINHAMENTO_MS`, e
   * solta-se ao trocar de faixa, num erro e ao sair do Jam.
   */
  const alinharRef = useRef<{ sourceId: string; prazo: ReturnType<typeof setTimeout> | undefined; saltou: boolean } | null>(null);
  const soltarAlinhamento = useCallback(() => {
    const a = alinharRef.current;
    if (!a) return;
    clearTimeout(a.prazo);
    alinharRef.current = null;
    // O som volta no volume de quem ouve (23/10, João: "na jam, se eu tiver
    // em mute, a música seguinte ignora o mute e toca"). O mudo do PC é o
    // volume 0, e o `unMute` do player do YouTube devolve o volume de antes
    // do mudo: cada música nova da Jam saía do alinhamento alta. Com o volume
    // a 0 fica calada; com outro, volta a ser o da barra.
    const st = usePlayer.getState();
    const volume = abafado(volumeParaOMotor(st.volume * (st.closeGain ?? 1)));
    try {
      const p = ativoRef.current;
      if (volume > 0) p?.unMute?.();
      p?.setVolume?.(volume);
    } catch {}
  }, []);
  const comecarAlinhamento = useCallback((p: any, sourceId: string) => {
    if (alinharRef.current) clearTimeout(alinharRef.current.prazo);
    try { p?.mute?.(); } catch {}
    alinharRef.current = { sourceId, saltou: false, prazo: setTimeout(() => soltarAlinhamento(), PRAZO_DO_ALINHAMENTO_MS) };
  }, [soltarAlinhamento]);
  useEffect(() => {
    notaRef.current = usePlayer.getState().autoplayOnLoad ? { id: track.sourceId, em: Date.now() } : null;
  }, [track.sourceId]);
  const querTocar = usePlayer((s) => s.isPlaying);
  // A pré-escuta do refrão a começar ou a acabar: o volume volta a pôr-se. A
  // meio de uma passagem não, que é ela que o põe a cada passo (já abafado).
  useEffect(() => seguirOAbafo(() => {
    if (passagemRef.current) return;
    const st = usePlayer.getState();
    st._yt?.setVolume?.(st.volume * (st.closeGain ?? 1));
  }), []);

  // Ao restaurar a janela, não esperar pelos cinco segundos do ritmo de
  // background para atualizar a barra e a posição da sessão.
  useEffect(() => {
    const visibilidade = () => {
      if (!document.hidden) atualizarProgressoRef.current?.();
    };
    document.addEventListener('visibilitychange', visibilidade);
    return () => document.removeEventListener('visibilitychange', visibilidade);
  }, []);

  /**
   * O watchdog é por FAIXA, não por player.
   *
   * A IFrame API não tem timeout nenhum. Se o embed nunca ficar pronto (rede,
   * IP marcado pela Google, embed bloqueado no vídeo), o onReady/onStateChange
   * nunca dispara — e como são os ÚNICOS sítios que limpam o `buffering`, a UI
   * ficava em ampulheta para sempre e sem erro nenhum. Com o player agora
   * reutilizado entre faixas, isto tem de ser re-armado a cada troca.
   */
  /**
   * Uma música que não arranca salta logo (16/10, pedido do João: "nem dar a
   * impressão de que está ali a carregar infinito"). O YouTube deixa alguns
   * vídeos em "a carregar" com 0% sem erro nenhum -- medido nesse dia, numa
   * ligação que ele estava a travar. Com o embed pronto e sem som ao fim de
   * `SEM_ARRANQUE_MS`, passa à seguinte. Não salta num Jam nem a seguir um
   * amigo (a música é deles), nem sem rede (o embed nem ficou pronto: aí
   * espera os 15 s de sempre e diz que é a rede), e pára ao fim de
   * `SALTOS_SEGUIDOS_NO_MAXIMO` seguidos, para não varrer a fila toda quando
   * o YouTube não responde a nada.
   */
  const armarVigia = useCallback(() => {
    clearTimeout(vigiaRef.current);
    arrancouRef.current = false;
    const desde = Date.now();
    const vigiar = (esperaMs: number) => {
      vigiaRef.current = setTimeout(() => {
        const state = usePlayer.getState();
        if (!deveAvisarArranquePreso(state.isPlaying, arrancouRef.current)) return;
        // O embed ainda nem ficou pronto: o mais provável é a rede. Espera
        // até aos 15 s antes de o dizer.
        if (!prontoRef.current && Date.now() - desde < 15000) { vigiar(15000 - (Date.now() - desde)); return; }
        state._setBuffering(false);
        const tipo: TipoFalha = prontoRef.current ? 'tempo-esgotado' : 'sem-rede';
        const segundos = Math.round((Date.now() - desde) / 1000);
        registar({
          quando: Date.now(),
          videoId: faixaRef.current.sourceId,
          titulo: faixaRef.current.title,
          fase: 'watchdog',
          tipo,
          detalhe: `sem arranque em ${segundos}s (embed ${prontoRef.current ? 'pronto' : 'nunca ficou pronto'})`,
        });
        const daSala = !!useOuvirJuntos.getState().sessao || !!useSeguirAmigo.getState().seguindo;
        if (tipo === 'tempo-esgotado' && !daSala && saltosSeguidos < SALTOS_SEGUIDOS_NO_MAXIMO) {
          saltosSeguidos++;
          playbackNotice(MENSAGEM_DO_SALTO);
          void state.skipUnavailableTrack(faixaRef.current.sourceId);
          return;
        }
        state.setError(saltosSeguidos >= SALTOS_SEGUIDOS_NO_MAXIMO ? MENSAGEM_SEM_RESPOSTA : mensagemDaFalha(tipo));
        playbackNotice(saltosSeguidos >= SALTOS_SEGUIDOS_NO_MAXIMO ? MENSAGEM_SEM_RESPOSTA : mensagemDaFalha(tipo));
      }, esperaMs);
    };
    vigiar(SEM_ARRANQUE_MS);
  }, []);

  // Uma sessão restaurada em pausa não está a tentar arrancar. A vigia nasce
  // quando há intenção real de tocar (incluindo um Play posterior) e também é
  // renovada quando se muda de faixa durante a reprodução.
  useEffect(() => {
    clearTimeout(vigiaRef.current);
    arrancouRef.current = false;
    if (querTocar) armarVigia();
    return () => clearTimeout(vigiaRef.current);
  }, [querTocar, track.sourceId, armarVigia]);

  /** Deixar (ou não) o Chromium estrangular os temporizadores com a janela escondida. */
  const estrangular = useCallback((permitir: boolean) => {
    if (estrangularRef.current === permitir) return;
    estrangularRef.current = permitir;
    try { window.duotoneDesktop?.naoEstrangular?.(!permitir); } catch {}
  }, []);

  /** A que entrava cala-se e para; a que sai volta ao volume dela. `rebobinar`: a preparada volta ao 0. */
  const abortarPassagem = useCallback((rebobinar: boolean) => {
    const espera = esperaRef.current;
    if (passagemRef.current) desfazerPassagem();
    passagemRef.current = null;
    try { espera?.pauseVideo?.(); espera?.mute?.(); espera?.setVolume?.(0); } catch {}
    if (rebobinar) {
      // De volta ao início dela: o marcado à mão, se tiver (1/12).
      const prep = seguinteRef.current;
      const dela = usePlayer.getState().proximaFaixaParaOMotor();
      const inicio = prep && dela?.sourceId === prep.sourceId ? corteAoTocar(dela)?.inicioS ?? 0 : 0;
      try { espera?.seekTo?.(inicio, true); } catch {}
    }
    try { ativoRef.current?.setVolume?.(volumeParaOMotor(usePlayer.getState().volume)); } catch {}
  }, []);

  /** A preparada deixou de servir (outra faixa, fila mexida): fica calada e esquecida. */
  const largarSeguinte = useCallback(() => {
    if (!seguinteRef.current && !passagemRef.current) return;
    abortarPassagem(false);
    // Parada de vez, e não só em pausa: uma música carregada que já não vai
    // tocar é memória presa no processo do YouTube (27/9, RAM da app).
    try { esperaRef.current?.stopVideo?.(); } catch {}
    seguinteRef.current = null;
    entregaRef.current = null;
  }, [abortarPassagem]);

  /** Carrega a seguinte no player em espera, calado. */
  const carregarNaEspera = useCallback(() => {
    const espera = esperaRef.current;
    const prep = seguinteRef.current;
    if (!espera || !prep || prep.pronta) return;
    try {
      espera.mute?.();
      espera.setVolume?.(0);
      espera.setPlaybackRate?.(prep.rate);
      espera.loadVideoById(prep.sourceId);
    } catch {
      seguinteRef.current = null;
    }
  }, []);

  const aoMudarEstadoRef = useRef<(event: any) => void>(() => {});
  const aoErroRef = useRef<(event: any) => void>(() => {});

  /** O segundo player nasce no primeiro crossfade, e fica. */
  const garantirEspera = useCallback(() => {
    if (esperaRef.current || aCriarEsperaRef.current || !window.YT?.Player) return;
    aCriarEsperaRef.current = true;
    // eslint-disable-next-line no-new
    new window.YT.Player(alvoNaCaixa(caixaB.current, hostB.current), {
      host: 'https://www.youtube-nocookie.com',
      height: '1',
      width: '1',
      playerVars: {
        autoplay: 0,
        controls: 0,
        playsinline: 1,
        ...(window.location.protocol.startsWith('http') ? { origin: window.location.origin } : {}),
      },
      events: {
        onReady: (event: any) => {
          aCriarEsperaRef.current = false;
          try { event.target.mute(); event.target.setVolume(0); } catch {}
          esperaRef.current = event.target;
          carregarNaEspera();
        },
        onStateChange: (event: any) => aoMudarEstadoRef.current(event),
        onError: (event: any) => aoErroRef.current(event),
      },
    });
  }, [carregarNaEspera]);

  /** A passagem chegou ao fim: a fila avança pelo `ended` de sempre. */
  const terminarPassagem = useCallback(() => {
    if (!passagemRef.current) return;
    passagemRef.current = null;
    try { esperaRef.current?.setVolume?.(volumeParaOMotor(usePlayer.getState().volume)); } catch {}
    try { ativoRef.current?.pauseVideo?.(); } catch {}
    const deQual = faixaRef.current.sourceId;
    entregaRef.current = { deQual, quando: Date.now() };
    usePlayer.getState()._onYtStateChange('ended');
    // Rede de segurança: a fila não avançou para a preparada.
    setTimeout(() => {
      const e = entregaRef.current;
      if (!e || e.deQual !== deQual || faixaRef.current.sourceId !== deQual) return;
      registarEvento('entrega_falhada');
      largarSeguinte();
    }, ESPERA_PELA_ENTREGA_MS);
  }, [largarSeguinte]);

  /**
   * O crossfade, a cada leitura da posição da faixa que sai. Devolve de quanto
   * em quanto tempo quer a leitura seguinte (null: o ritmo de sempre).
   */
  const cuidarDaPassagem = useCallback((posicao: number, duracao: number): number | null => {
    const st = usePlayer.getState();
    const emJam = !!useOuvirJuntos.getState().sessao;
    const seguinte = emJam ? null : st.proximaFaixaParaOMotor();
    const prep = seguinteRef.current;
    // A seguinte mudou (fila mexida, shuffle, repeat): a preparada já não serve.
    if (prep && !passagemRef.current && prep.sourceId !== seguinte?.sourceId) largarSeguinte();
    // O início e o fim marcados à mão (1/12, lib/corteDaFaixa.ts); null na Jam.
    const corte = corteAoTocar(faixaRef.current, duracao > 0 ? duracao : null);
    const c: ContextoDoCrossfade = {
      duracaoDoFade: emJam ? 0 : st.crossfadeSegundos,
      duracaoSegundos: duracao > 0 ? duracao : null,
      posicaoSegundos: posicao,
      temFaixaSeguinte: !!seguinte && seguinte.source === 'youtube',
      repeatUma: st.repeatMode === 'one',
      backendNativo: true,
      seguinteCarregada: !!seguinteRef.current?.pronta,
      aDecorrer: !!passagemRef.current,
      // O fim marcado à mão é onde a passagem acaba (o PC não analisa a cauda).
      fimMusicalSegundos: corte?.fimS ?? null,
      // Duas faixas do mesmo disco entram uma na outra sem fade (24/10).
      mesmoDisco: seguemNoMesmoDisco(faixaRef.current, seguinte),
    };

    const passagem = passagemRef.current;
    if (passagem) {
      const decorrido = decorridoDaPassagem({ ...c, duracaoDoFade: passagem.fade });
      if (decorrido < -0.5 || c.repeatUma) { abortarPassagem(true); return null; }
      const volume = abafado(volumeParaOMotor(st.volume));
      const v = volumesDoCrossfade(decorrido, passagem.fade, volume, volume);
      const entra = Math.max(VOLUME_MINIMO_DA_QUE_ENTRA, Math.round(v.entra));
      try { ativoRef.current?.setVolume?.(Math.round(v.sai)); } catch {}
      try { esperaRef.current?.setVolume?.(entra); } catch {}
      // Para o relatório: se a que entra ainda soar alta logo depois de começar,
      // o player do YouTube voltou a mexer-lhe no volume.
      if (!passagem.vigiada && decorrido >= 0.3) {
        passagem.vigiada = true;
        let ouvido: number | null = null;
        try { ouvido = esperaRef.current?.isMuted?.() ? 0 : Number(esperaRef.current?.getVolume?.()); } catch {}
        if (ouvido != null && Number.isFinite(ouvido) && ouvido > entra + 25) {
          registarNaFila(`${seguinteRef.current?.sourceId ?? '?'}: crossfade start was loud (PC), volume ${ouvido} for ${entra}`);
        }
      }
      if (decorrido >= passagem.fade) { terminarPassagem(); return null; }
      return 100;
    }
    // O fim marcado à mão, sem passagem (1/12): salta-se para o fim do vídeo, e
    // o "ended" de sempre faz o resto (a fila, o repeat, o fim da fila). Só a
    // tocar: um salto em pausa para depois do fim não arranca a seguinte.
    if (!chegouAoFim(posicao, corte)) saltouDoFimMarcadoRef.current = null;
    else if (!entregaRef.current && st.isPlaying) {
      const id = faixaRef.current.sourceId;
      if (saltouDoFimMarcadoRef.current !== id) {
        saltouDoFimMarcadoRef.current = id;
        registarNaFila(`${id}: end set by hand at ${posicao.toFixed(1)}s, skipping to the end (PC)`);
        if (duracao > 0) { try { ativoRef.current?.seekTo?.(duracao, true); } catch {} }
        else st._onYtStateChange('ended');
      }
      return null;
    }
    if (entregaRef.current || !st.isPlaying) return null;

    if (seguinte && !seguinteRef.current && devePrepararSeguinte(c, ANTECEDENCIA_DO_PC_S)) {
      seguinteRef.current = { sourceId: seguinte.sourceId, pronta: false, rate: velocidadeDaFaixa(seguinte) };
      if (esperaRef.current) carregarNaEspera(); else garantirEspera();
    }
    if (deveComecarCrossfade(c)) {
      passagemRef.current = { fade: c.duracaoDoFade };
      try {
        const espera = esperaRef.current;
        // O som volta ANTES do volume, e o volume nunca é 0 (23/10, João, na
        // 5.3.2: "quando começa o crossfade dá um segundo da próxima música e
        // depois começa o crossfade"). Era `setVolume(0)` e depois `unMute()`:
        // para o player do YouTube um volume 0 é mudo, e o `unMute` devolve o
        // volume de antes do mudo -- a seguinte arrancava alta até a primeira
        // leitura da curva a baixar, e só então subia devagar. A guarda da
        // 5.3.1 (calar o em espera a cada evento) olhava para a preparação, 15 s
        // antes, e não para este instante.
        espera.unMute();
        espera.setVolume(VOLUME_MINIMO_DA_QUE_ENTRA);
        // A velocidade DELA, e não a da que sai.
        espera.setPlaybackRate?.(seguinteRef.current?.rate ?? velocidadeDoMotor());
        espera.playVideo();
        // As Duas luas (C9): daqui em diante andam sozinhas, o motor só diz se a desfaz.
        anunciarPassagem({ de: faixaRef.current.sourceId, para: seguinte!, comecaEm: Date.now(), duracaoMs: (c.duracaoDoFade * 1000) / velocidadeDoMotor(), automix: null });
      } catch {
        abortarPassagem(true);
        return null;
      }
      return 100;
    }
    // Do fim que conta: o marcado à mão, se houver (1/12).
    const perto = podeCrossfade(c) && fimEfectivo(c) - posicao <= c.duracaoDoFade + ANTECEDENCIA_DO_PC_S;
    // Perto do fim marcado lê-se a posição mais vezes, também com a janela escondida.
    const pertoDoCorte = pertoDoFim(posicao, corte);
    estrangular(!(perto || pertoDoCorte));
    return perto || pertoDoCorte ? 250 : null;
  }, [abortarPassagem, carregarNaEspera, estrangular, garantirEspera, largarSeguinte, terminarPassagem]);
  const cuidarDaPassagemRef = useRef(cuidarDaPassagem);
  cuidarDaPassagemRef.current = cuidarDaPassagem;

  /**
   * Os eventos dos DOIS players passam por aqui. Só o ativo fala com a loja; o
   * em espera só avisa que a preparada ficou pronta (parada no 0, calada).
   */
  aoMudarEstadoRef.current = (event: any) => {
    const state = usePlayer.getState();
    const s = event.data;
    // Antes do `onReady` do primeiro ainda não há ativo: tudo o que chega é dele.
    if (ativoRef.current && event.target !== ativoRef.current) {
      const prep = seguinteRef.current;
      // Fora de uma passagem, o em espera NUNCA soa (20/10, João: "quando o
      // crossfade começa dá um segundo da próxima música, para, e depois começa
      // o crossfade normal"). O mudo ia uma vez, antes do `loadVideoById`, e o
      // player do YouTube -- que vem do servidor deles e muda sem uma versão
      // nossa -- pode repor o som ao carregar outro vídeo: a preparada ouvia-se
      // até ao primeiro "a tocar", em que a pausamos. Agora volta a calar-se a
      // cada evento dela (sem arranque, a carregar, pronta, a tocar), que chegam
      // antes do som. A passagem tira o mudo quando começa; e na entrega (a
      // passagem acabou e a fila ainda não trocou os papéis) a que entrou já é
      // a que se ouve -- não se lhe toca.
      if (!passagemRef.current && !entregaRef.current && s !== 0 && s !== 2) {
        let tinhaSom = false;
        try { tinhaSom = s === 1 && event.target.isMuted?.() === false; } catch {}
        try { event.target.mute?.(); event.target.setVolume?.(0); } catch {}
        if (tinhaSom && prep) registarNaFila(`${prep.sourceId}: crossfade prep was audible on load (PC), muted again`);
      }
      if (prep && !prep.pronta && s === 1 && estaNoVideo(event.target, prep.sourceId)) {
        // Parada no início dela: o marcado à mão, se tiver (1/12), que é de onde a passagem a faz entrar.
        const dela = usePlayer.getState().proximaFaixaParaOMotor();
        const inicio = dela?.sourceId === prep.sourceId ? corteAoTocar(dela)?.inicioS ?? 0 : 0;
        try { event.target.pauseVideo(); event.target.seekTo(inicio, true); } catch {}
        prep.pronta = true;
        // O tom acompanha a velocidade também na que entra (o processo
        // principal trata dos dois frames). Sem isto, com velocidade própria,
        // ela entrava esticada e o tom mudava no instante da troca.
        void window.duotoneDesktop?.naoEsticarOTempo?.();
      }
      return;
    }
    // O fim da que sai, a meio de uma passagem, é o fim da passagem -- e não um
    // segundo `ended`, que saltava uma faixa.
    if (s === 0 && (passagemRef.current || entregaRef.current)) {
      if (passagemRef.current) terminarPassagem();
      return;
    }
    // O primeiro som de uma faixa de um Jam (ver `alinharRef`): acerta-se com a
    // sala ainda calado, e o som volta logo a seguir.
    const alinhar = alinharRef.current;
    if (alinhar && alinhar.sourceId === faixaRef.current.sourceId && estaNoVideo(event.target, alinhar.sourceId)) {
      if (s === 1 && !alinhar.saltou) {
        let motorMs: number | null = null;
        try { motorMs = Number(event.target.getCurrentTime?.()) * 1000; } catch { motorMs = null; }
        const para = acertoNoPrimeiroSom(posicaoNaSala(faixaRef.current), motorMs, TOLERANCIA_MS);
        if (para != null) {
          alinhar.saltou = true;
          try { event.target.seekTo(para / 1000, true); } catch {}
          registarNaFila(`${alinhar.sourceId}: Jam aligned on first sound (PC, muted) ${((motorMs ?? 0) / 1000).toFixed(2)}s -> ${(para / 1000).toFixed(2)}s`);
          clearTimeout(alinhar.prazo);
          alinhar.prazo = setTimeout(() => soltarAlinhamento(), SOM_DEPOIS_DO_ACERTO_MS);
        } else {
          soltarAlinhamento();
        }
      } else if (s === 3 && alinhar.saltou) {
        // O salto foi para onde ainda não havia vídeo: o som espera que toque
        // (e nunca mais do que o prazo), em vez de voltar a meio do carregar.
        clearTimeout(alinhar.prazo);
        alinhar.prazo = setTimeout(() => soltarAlinhamento(), PRAZO_DO_ALINHAMENTO_MS);
      } else if (s === 1) {
        soltarAlinhamento();
      }
    }
    if (s === 1 || s === 2) arrancouRef.current = true;
    // A tocar, em pausa ou em espera (5): o vídeo desta faixa está
    // carregado. Sem isto o `activeBackend` ficava em 'resolving' para
    // sempre no PC -- só o leitor do iPhone o mudava --, e o Jam via o PC
    // eternamente em "Loading · 0%" e nunca lhe corrigia o desvio.
    //
    // Só se o evento for do vídeo DESTA faixa, quando o player o sabe
    // dizer: ao trocar de música, a pausa do vídeo anterior pode chegar
    // depois de a faixa nova ter começado a carregar. Não é blindado --
    // o IFrame às vezes já responde com o id novo --, e aí vale a
    // correção do desvio, que agora também corre no PC.
    if ((s === 1 || s === 2 || s === 5) && estaNoVideo(event.target, faixaRef.current.sourceId)) {
      state._setActiveBackend('webview');
    }
    if (s === 1) {
      saltosSeguidos = 0;
      recusasSeguidas = 0;
      const nota = notaRef.current;
      if (nota && nota.id === faixaRef.current.sourceId && estaNoVideo(event.target, nota.id)) {
        notaRef.current = null;
        const medida = primeiraNota(nota.em, Date.now(), 'embed');
        if (medida) registarEvento('primeira_nota', medida);
      }
      clearTimeout(vigiaRef.current);
      state.setError(null);
      state._onYtStateChange('playing');
    }
    else if (s === 2) state._onYtStateChange('paused');
    else if (s === 0) state._onYtStateChange('ended');
    if (s === 3) state._setBuffering(true);
    if (s === 1 || s === 2) state._setBuffering(false);
  };

  aoErroRef.current = (event: any) => {
    const state = usePlayer.getState();
    // A preparada falhou: esquece-se. Quando chegar a vez dela, o caminho de
    // sempre carrega-a no ativo e trata o erro como sempre.
    if (ativoRef.current && event.target !== ativoRef.current) {
      largarSeguinte();
      return;
    }
    soltarAlinhamento();
    // Códigos da IFrame API: 2 id inválido, 5 erro do player HTML5,
    // 100 vídeo removido/privado, 101/150 embed proibido pelo dono.
    // São números e não texto, por isso classificam-se sem adivinhar.
    arrancouRef.current = true;
    state._setBuffering(false);
    const code = Number(event?.data);
    const tipo = classificar({ codigoEmbed: Number.isFinite(code) ? code : null });
    registar({
      quando: Date.now(),
      videoId: faixaRef.current.sourceId,
      titulo: faixaRef.current.title,
      fase: 'embed',
      tipo,
      detalhe: 'iframe code=' + code,
    });
    if (recuperacao(tipo).alternativa) {
      recusasSeguidas++;
      if (recusasSeguidas >= RECUSAS_SEGUIDAS_NO_MAXIMO) {
        registarNaFila(`${faixaRef.current.sourceId}: stopped after ${recusasSeguidas} refused videos in a row (PC)`);
        state.setError(MENSAGEM_DAS_RECUSAS);
        playbackNotice(MENSAGEM_DAS_RECUSAS);
        return;
      }
      void recoverUnavailableVideo(faixaRef.current, tipo);
    } else {
      state.setError(mensagemDaFalha(tipo));
      playbackNotice(mensagemDaFalha(tipo));
    }
  };

  /**
   * O player principal nasce UMA vez e fica.
   *
   * Estava preso a `[track.sourceId]`, e a limpeza dele chamava `destroy()`:
   * por cada música deitava-se fora o iframe, construía-se outro, e esperava-se
   * que o YouTube carregasse o player dele antes de haver som. Era esse o
   * silêncio entre faixas no PC. Agora a troca é um `loadVideoById` no player
   * que já está quente — ver o efeito a seguir.
   */
  useEffect(() => {
    let player: any;
    let disposed = false;
    const state = usePlayer.getState();

    const mount = () => {
      if (disposed || !window.YT?.Player) return;
      player = new window.YT.Player(alvoNaCaixa(caixaA.current, hostA.current), {
        // O mesmo player, servido do dominio sem cookies de publicidade. A app
        // do PC fica horas aberta, e o embed normal ia deixando esse rasto
        // dentro dela. O `main.cjs` ja procura os frames por
        // `(youtube|youtube-nocookie).com`, por isso o equalizador e o tom
        // continuam a chegar la dentro.
        host: 'https://www.youtube-nocookie.com',
        height: '1',
        width: '1',
        videoId: faixaRef.current.sourceId,
        playerVars: {
          autoplay: 1,
          controls: 0,
          playsinline: 1,
          ...(window.location.protocol.startsWith('http') ? { origin: window.location.origin } : {}),
        },
        events: {
          onReady: (event: any) => {
            prontoRef.current = true;
            ativoRef.current = event.target;
            try {
              event.target.setVolume(volumeParaOMotor(state.volume));
            } catch (err) {
              console.warn('Failed to set initial volume on YT player', err);
            }
            // Medido: o IFrame aceita QUALQUER valor, nao so os oito que
            // anuncia — 0,3 a 2 saem exatos. So o 0,2 e que ele prende em
            // 0,25, e por isso a barra nao desce abaixo disso.
            try {
              event.target.setPlaybackRate?.(velocidadeDoMotor());
            } catch {}
            const initialPos = usePlayer.getState().positionMs;
            const naSala = posicaoNaSala(faixaRef.current);
            if (naSala != null) {
              comecarAlinhamento(event.target, faixaRef.current.sourceId);
              event.target.seekTo(naSala / 1000, true);
            } else if (initialPos > 1500) {
              event.target.seekTo(initialPos / 1000, true);
            } else {
              // Do zero: do início marcado à mão, se houver (1/12).
              const inicio = corteAoTocar(faixaRef.current)?.inicioS ?? 0;
              if (inicio > 0) event.target.seekTo(inicio, true);
            }
            if (usePlayer.getState().isPlaying) {
              event.target.playVideo();
            } else {
              event.target.pauseVideo();
            }
            // Os controlos falam sempre com o ATIVO, que muda de player a cada
            // passagem -- por isso leem a referência e não o `event.target`.
            state.registerYtControls({
              play: () => {
                ativoRef.current?.playVideo();
                // Uma passagem suspensa pela pausa retoma pela posição.
              },
              pause: () => {
                // A pausa suspende a passagem: a que entra fica parada onde ia.
                if (passagemRef.current) abortarPassagem(false);
                ativoRef.current?.pauseVideo();
              },
              seek: (ms) => ativoRef.current?.seekTo(ms / 1000, true),
              setVolume: (vol) => {
                try {
                  // A barra numa curva de ouvido (16/10, lib/curvaDoVolume.ts).
                  const volume = abafado(volumeParaOMotor(vol));
                  const ativo = ativoRef.current;
                  // Subir o volume tira o mudo do player (24/10, João: "na jam
                  // dou mute, dou skip, e quando aumento o volume não dá som").
                  // A música nova da Jam carrega com `mute()`, e com o volume a
                  // 0 o alinhamento larga-a assim de propósito -- mas o
                  // `setVolume` sozinho não tira um `mute()`, e ela ficava calada
                  // até à seguinte. A meio do alinhamento não: é ele que devolve
                  // o som, no volume da barra. O `unMute` vem antes do
                  // `setVolume`, senão punha o volume de antes do mudo.
                  if (volume > 0 && !alinharRef.current && ativo?.isMuted?.()) ativo.unMute?.();
                  ativo?.setVolume(volume);
                } catch (err) {
                  console.warn('Failed to set volume on YT player', err);
                }
              },
            });
            state._setBuffering(false);
            const atualizarProgresso = () => {
              clearTimeout(progressoRef.current);
              if (disposed) return;
              const ativo = ativoRef.current;
              if (!ativo) return;
              const duration = Number(ativo.getDuration?.() || 0);
              const position = Number(ativo.getCurrentTime?.() || 0);
              usePlayer.getState()._setProgress(position * 1000, duration * 1000);
              // O motor a andar confirma o som (22/11), como no iPhone
              // (`YouTubePlayerView.tsx`). Numa Jam, cada confirmação da sala é
              // um "tocar" forçado (`_forcarReproducao`), que apaga o
              // `playbackConfirmed`; com o IFrame já a tocar não vem outro
              // "playing", e a confirmação não voltava. Sem ela a presença
              // deixava de anunciar a música (os amigos viam só "Online") e a
              // correção do desvio da Jam parava.
              const confirmada = usePlayer.getState().playbackConfirmed;
              if (!confirmada && position > 0 && ativo.getPlayerState?.() === 1
                && estaNoVideo(ativo, faixaRef.current.sourceId)) usePlayer.getState()._onYtStateChange('playing');
              // O batimento da sessão de handoff anda com o relógio do
              // player e não com um temporizador à parte -- com a janela
              // escondida o Chromium estrangula os temporizadores, e a
              // posição publicada tem de ser a que acabámos de ler.
              baterSessao();
              // Com a janela escondida basta manter uma posição recente para
              // handoff/restauro. Não há barra visível que justifique acordar
              // React duas vezes por segundo. Visível, 1 Hz é suficiente e
              // coincide com o player nativo. Perto do fim de uma faixa com
              // crossfade, o ritmo é o da passagem.
              const ritmo = cuidarDaPassagemRef.current(position, duration);
              // Com o mini leitor aberto a posição é lida a cada segundo mesmo
              // no tabuleiro: é ele que a mostra.
              const escondida = document.hidden && !miniLeitorEstaAberto();
              progressoRef.current = setTimeout(atualizarProgresso, ritmo ?? (escondida ? 5000 : 1000));
            };
            atualizarProgressoRef.current = atualizarProgresso;
            atualizarProgresso();
          },
          onStateChange: (event: any) => aoMudarEstadoRef.current(event),
          onError: (event: any) => aoErroRef.current(event),
        },
      });
    };

    if (window.YT?.Player) {
      mount();
    } else {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { previous?.(); mount(); };
      if (!document.querySelector('script[data-duotone-youtube]')) {
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.dataset.duotoneYoutube = 'true';
        // Sem isto, um script bloqueado (rede/firewall) ficava em silêncio.
        script.onerror = () => {
          if (disposed) return;
          arrancouRef.current = true;
          state._setBuffering(false);
          registar({
            quando: Date.now(),
            videoId: faixaRef.current.sourceId,
            titulo: faixaRef.current.title,
            fase: 'iframe-api',
            tipo: 'sem-rede',
            detalhe: 'o script iframe_api nao carregou (rede ou firewall)',
          });
          state.setError(mensagemDaFalha('sem-rede'));
          playbackNotice(mensagemDaFalha('sem-rede'));
        };
        document.body.appendChild(script);
      }
    }

    return () => {
      disposed = true;
      clearTimeout(vigiaRef.current);
      clearTimeout(progressoRef.current);
      atualizarProgressoRef.current = null;
      for (const p of [ativoRef.current, esperaRef.current, player]) {
        try { p?.mute?.(); } catch {}
        try { p?.destroy?.(); } catch {}
      }
      ativoRef.current = null;
      esperaRef.current = null;
      seguinteRef.current = null;
      passagemRef.current = null;
      try { window.duotoneDesktop?.naoEstrangular?.(false); } catch {}
    };
    // O motor monta uma vez; as funções da passagem são estáveis (useCallback sem estado).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Trocar de faixa.
   *
   * CAMINHO CURTO: a faixa que agora entra é a que estava preparada no player
   * em espera -- no fim de uma passagem, ou num "seguinte" à mão perto do fim.
   * Trocam-se os papéis, e a música continua sem carregar nada. Senão é o
   * caminho de sempre: um `loadVideoById` no ativo, e a preparada cala-se.
   *
   * A primeira já foi carregada pelo `videoId` da criação, por isso este efeito
   * salta-a — senão pedia-se o mesmo vídeo duas vezes ao arrancar.
   */
  useEffect(() => {
    if (primeiraRef.current) { primeiraRef.current = false; return; }
    const state = usePlayer.getState();
    const prep = seguinteRef.current;
    const espera = esperaRef.current;
    if (prep?.pronta && espera && prep.sourceId === track.sourceId) {
      const sai = ativoRef.current;
      ativoRef.current = espera;
      esperaRef.current = sai;
      seguinteRef.current = null;
      passagemRef.current = null;
      entregaRef.current = null;
      notaRef.current = null;
      // A que sai PARA (e larga o que tinha carregado), em vez de ficar em
      // pausa com a música inteira na memória até à passagem seguinte. Os
      // eventos do player em espera só contam quando ele começa a tocar, por
      // isso o "parado" não se confunde com "pronto".
      try { sai?.mute?.(); sai?.setVolume?.(0); sai?.stopVideo?.(); } catch {}
      // "Continue here" com a faixa de outro aparelho já preparada aqui: a
      // preparada arranca do início, por isso salta-se para onde o outro ia.
      const retoma = posicaoDeArranque(state.retomaDoHandoff, track.sourceId);
      if (retoma != null) {
        usePlayer.setState({ retomaDoHandoff: null });
        try { espera.seekTo?.(retoma / 1000, true); } catch {}
      }
      try {
        espera.unMute();
        espera.setVolume(volumeParaOMotor(state.volume));
        espera.setPlaybackRate?.(velocidadeDoMotor());
        if (state.isPlaying || state.autoplayOnLoad) espera.playVideo();
      } catch {}
      arrancouRef.current = true;
      clearTimeout(vigiaRef.current);
      state.setError(null);
      state._setBuffering(false);
      state._setActiveBackend('webview');
      // O player que entrou já estava a tocar: não vai mandar outro "playing".
      if (state.isPlaying || state.autoplayOnLoad) state._onYtStateChange('playing');
      estrangular(true);
      atualizarProgressoRef.current?.();
      return;
    }
    // Outra faixa qualquer: a preparada cala-se (`abortar`).
    largarSeguinte();
    estrangular(true);
    const p = ativoRef.current;
    if (!p?.loadVideoById) return;
    state._setBuffering(true);
    soltarAlinhamento();
    try { p.unMute?.(); p.setVolume?.(volumeParaOMotor(state.volume)); } catch {}
    // Num Jam a tocar: já na posição da sala, e calada até ao primeiro som.
    const naSala = posicaoNaSala(track);
    if (naSala != null) {
      comecarAlinhamento(p, track.sourceId);
      try { p.loadVideoById({ videoId: track.sourceId, startSeconds: naSala / 1000 }); } catch {}
      return;
    }
    // "Continue here" (30/10): o leitor já existe, por isso o `onReady` não volta
    // a ler a posição, e sem ponto de partida a faixa do telemóvel começava do
    // zero. A retoma é só do `adoptSession`, da faixa adotada, e usa-se uma vez.
    const retoma = posicaoDeArranque(state.retomaDoHandoff, track.sourceId);
    if (retoma != null) {
      usePlayer.setState({ retomaDoHandoff: null });
      try { p.loadVideoById({ videoId: track.sourceId, startSeconds: retoma / 1000 }); } catch {}
      return;
    }
    // Do zero: do início marcado à mão, se houver (1/12, lib/corteDaFaixa.ts).
    const inicio = corteAoTocar(track)?.inicioS ?? 0;
    if (inicio > 0) {
      try { p.loadVideoById({ videoId: track.sourceId, startSeconds: inicio }); } catch {}
      return;
    }
    try { p.loadVideoById(track.sourceId); } catch {}
  }, [track.sourceId, estrangular, largarSeguinte, soltarAlinhamento, comecarAlinhamento]);

  const velocidadeEscolhida = usePlayer((s) => s.playbackRate);
  // Entrar e sair de um Jam também muda a velocidade do motor: a 1x lá dentro,
  // e de volta à escolhida à saída.
  const emJam = useOuvirJuntos((s) => !!s.sessao);
  // Sair do Jam a meio de um arranque calado devolve o som logo.
  useEffect(() => { if (!emJam) soltarAlinhamento(); }, [emJam, soltarAlinhamento]);
  const ritmoSeguido = useSeguirAmigo((s) => s.ritmo);
  const playbackRate = ritmoSeguido ?? velocidadeNaSessao(velocidadeEscolhida, emJam);
  useEffect(() => {
    // O ativo pode ainda ser null (o IFrame monta-se depois). Antes havia
    // aqui um `if (!p) return` que abortava o efeito inteiro — e como ele so
    // volta a correr quando a velocidade muda, o pedido do tom nunca chegava a
    // ser agendado na primeira faixa.
    try {
      ativoRef.current?.setPlaybackRate?.(playbackRate);
    } catch {}
    // O tom tem de ACOMPANHAR a velocidade. Sem isto o browser estica o tempo
    // para o manter, e a 0,5x um time-stretch tem de inventar metade do sinal
    // — sao esses os artefactos que se ouviam em camara lenta.
    //
    // Isto vive no processo principal porque os iframes sao de OUTRA ORIGEM
    // (e agora sao dois: o processo principal trata de ambos).
    //
    // O atraso da tempo ao iframe de trocar de <video> na mudanca de faixa.
    const t = setTimeout(() => { void window.duotoneDesktop?.naoEsticarOTempo?.(); }, 400);
    return () => clearTimeout(t);
  }, [playbackRate, track.sourceId]);

  return (
    <>
      {/* Sem opacidade 0 na caixa: o iframe que trocava a <div> antiga ficava à vista
          (1x1), e escondido o navegador e o YouTube podem travá-lo. */}
      <div ref={caixaA} style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden' }} />
      <div ref={caixaB} style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden' }} />
    </>
  );
}
