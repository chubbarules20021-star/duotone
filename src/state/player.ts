import { proximaFaixa, decisaoDeControlo, restoDaLista, restoBaralhado, baralhada, type PonteJam } from '../lib/jam';
import { faixasParaAdiantar } from '../lib/adiantarFaixas';
import { abrirNoToque, esperarQueAssente } from './aberturaNoToque';
import { juntarSessao, partirSessao, SUFIXO_DA_FILA } from '../lib/sessaoPartida';
import { passoLinear, primeiraTocavelAoRestaurar, saltarAteTocavel } from '../lib/filaSemRede';
import { retomaDoHandoff, type RetomaDoHandoff } from '../lib/handoff';
import {ensureLyrics} from './lyrics';
import { useConnectivity } from './connectivity';
import {
  aprenderComEscutaDeRecomendacao,aprenderComSaltoDeRecomendacao,filterSuggestions,
} from './recommendationFeedback';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { persist, type PersistStorage, type StorageValue } from 'zustand/middleware';
import { temAudioNativo } from '../../modules/duotone-audio';
import {
  recordPlayInSupabase, registarInicioDaFaixa,
} from '../api/plays';
import { contagensNoAparelho, incrementPlayCount } from '../lib/playCounts';
import { barraParaACurva, curvaDe30DbParaANova, curvaQuadraticaParaDb, ganhoFinoDaBarra } from '../lib/curvaDoVolume';
import { avancarEscuta, novaEscuta, type Escuta } from '../lib/contagemDeEscuta';
import { afastarAsUltimas, reconcileOrder, shuffleKeys, stepIndex, trackKey, upcomingIndexes } from '../lib/shuffle';
import {
  chavesRecentesDoSmartShuffle, deveSugerir, intervaloDaIntensidade, intervaloParaALista, type IntensidadeDoSmartShuffle,
  escolherSugestao, foiSugeridaRecentemente, JANELA_SEM_REPETIR_MS,
  lerHistoricoDoSmartShuffle, modoDeShuffle, posicaoDaSugestao, proximoModo,
  juntarHistoricos, registarNoHistoricoDoSmartShuffle, type SugestaoNoHistorico,
} from '../lib/smartShuffle';
import {
  espalharArtistas, JANELA_DAS_OUVIDAS_MS, ouvidaEm, radioSeeds, shouldExtendWithRadio, tentativasDoRadio, type TentativaDoRadio,
} from '../lib/radio';
import { juntarAoLote } from '../lib/lancamentosNoRadio';
import { chaveDoArtistaPrincipal, lancamentoParaOLote } from './lancamentosNoRadio';
import { fetchRadioTracks } from '../api/radio';
import { ancorasDoRadio, rememberRadioListen, rememberRadioSkip, radioSessionSeeds, type RadioListeningSession } from '../lib/radioSession';
import { comecaListaNova, origemAoTocar, valeGuardarAFilaDeixada, type OrigemDaFila, type ResumoDaFila } from '../lib/origemDaFila';
import { chaveDoBaralho, inicioAoAcaso, ouvidasParaOFim } from '../lib/baralhoDoShuffle';
import { marcarOuvida, ouvidasDaLista } from './baralhoDoShuffle';
import { candidatasParaDescoberta, loteDaMix } from '../api/descoberta';
import { lerPerfilDeRecomendacoes } from '../api/perfilDeRecomendacoes';
import { getLibrary } from '../api/library';
import { cacheGet, cacheSet } from '../api/cache';
import { lerFaixas } from '../lib/cacheDaBiblioteca';
import { chavesDaMusica, chavesDeTodas } from '../lib/identidadeDaMusica';
import { aEvitar, lembrarLote, lerMemoriaDoRadio, naoRepetir, ultimoLote, type MemoriaDoRadio } from '../lib/radioSemRepetir';
import { baralharDepois, chavesLogoASeguir, porLogoASeguir, postasAMaoAFrente, tirarIndices } from '../lib/filaEmLote';
import { chaveDeArtista, displayArtist } from '../lib/artistName';
import {
  intervaloDosPontos, ordenarParaInserir, type Proveniencia,
} from '../lib/escolhaDaSugestao';
import {
  setShuffle as persistShuffle, setShuffleInteligente as persistShuffleInteligente,
  setPlaybackRate as persistPlaybackRate, setEqPadrao as persistEqPadrao,
} from '../lib/prefs';
import { queueTrackAdjustment } from './trackAdjustments';
import { registarNaFila, registarNaVelocidade } from '../lib/playbackDiagnostics';
import { movido } from '../lib/arrastarFila';
import { useAuth } from './auth';
import { applyPlaybackAlternative } from '../lib/playbackAlternatives';
import {
  pauseMountedSourceBeforeChange,
  replayMountedSource,
  requestPause,
  requestPlay,
  restoredPlaybackState,
  samePlaybackSource,
  type PlaybackControls,
} from '../lib/playerLifecycle';
import {
  prazoDoTemporizador, restanteDoTemporizador, saltoAposFalha,
  colocarASeguir, porVariasNaFila, postasAMao, sessaoParaGuardar, substituicaoDe,
} from '../lib/playerQueue';
import {
  derivados, INICIAL as MAQUINA_INICIAL, transicao,
  type EstadoDeReproducao, type Evento,
} from '../lib/playbackMachine';
import { arredondar as arredondarRate, RATE_NORMAL } from '../lib/playbackRate';
import {
  aoTocar as ajusteAoTocar, chaveDaFaixa, CHAVE_DO_PADRAO, compensacaoLinear, definirPreAmpAutomatico, fundirAjustes,
  normalizar as normalizarGanhos, padraoGuardado, PLANO, type Ganhos, type MemoriaDeAjustes,
} from '../lib/equalizer';
import { chaveDoCorte, corteDaLinha, duracaoQueConta, inicioEmMs, linhaParaGuardar, type Corte } from '../lib/corteDaFaixa';
import type { Track } from '../types';
import {
  contextoDoRadioAutomatico, contextoDoSmartShuffle, contextoParaAnalytics,
  type DiscoveryContext,
} from '../lib/contextoDaDescoberta';
import { registar } from '../lib/eventos';
import { contarEscolha } from '../lib/ultimaEscolha';

/** Controlo do player YouTube (registado pelo YouTubePlayerView). */
/** Que Radio é: o de uma música, ou o Mix de tudo o que se ouve (18/10). */
export type TipoDeRadio = 'musica' | 'mix';

export type YtControls = PlaybackControls;

/**
 * A posição e o instante a que ela se refere andam SEMPRE juntos.
 *
 * Escrever `positionMs` sozinho deixava o `positionAt` a apontar para a
 * posição anterior -- e o handoff, que extrapola a partir dele, mostrava no
 * outro dispositivo uma posição que nunca existiu. Passando por aqui, o par
 * não se pode separar por distração.
 */
const posicao = (ms: number) => ({ positionMs: ms, positionAt: Date.now() });

/**
 * Quanto tempo a sugestao do shuffle inteligente espera antes de entrar.
 *
 * Ela deixou de travar o botao de seguinte, e por isso passou a correr em
 * paralelo com a mudanca de faixa -- o que a punha a competir com o `playTrack`
 * pela fila. Este atraso poe-na depois de tudo assentar.
 *
 * Exportado para os testes poderem esperar por ela sem adivinhar o numero.
 */
export const ATRASO_DA_SUGESTAO_MS = 2000;

/**
 * O percurso aleatório representa músicas, não uploads. Uma playlist pode ter
 * o videoclipe e o Official Audio do mesmo tema; ambos continuam visíveis na
 * fila, mas só um entra em cada volta do shuffle. A faixa atual ganha sempre,
 * para reconciliar uma fila já em reprodução sem a fazer saltar.
 */
function filaSemMusicasRepetidas(queue: Track[], currentIndex: number): Track[] {
  const indices = queue[currentIndex]
    ? [currentIndex, ...queue.map((_, i) => i).filter((i) => i !== currentIndex)]
    : queue.map((_, i) => i);
  const vistas = new Set<string>();
  const unicas: Track[] = [];
  for (const index of indices) {
    const track = queue[index];
    const chaves = chavesDaMusica(track);
    if (chaves.some((chave) => vistas.has(chave))) continue;
    unicas.push(track);
    for (const chave of chaves) vistas.add(chave);
  }
  return unicas;
}

/**
 * Uma ordem nova, com as que já tocaram desta lista no fim (27/11, o baralho do
 * shuffle, `lib/baralhoDoShuffle.ts`): carregar outra vez em Shuffle, ou a app
 * reaberta, continua pelas que faltam em vez de sortear outra vez de entre todas.
 * Sem `origem`, a da fila que está (o `playTrack` de uma lista nova passa a dela).
 */
function novaOrdemDoShuffle(queue: Track[], currentIndex: number, origem: OrigemDaFila | null = origemDaFilaAtual()): string[] {
  const ordem = shuffleKeys(filaSemMusicasRepetidas(queue, currentIndex), 0);
  return ouvidasParaOFim(ordem, ouvidasDaLista(chaveDoBaralho(origem)));
}

function reconciliarOrdemDoShuffle(
  order: string[], queue: Track[], currentIndex: number, origem: OrigemDaFila | null = origemDaFilaAtual(),
): string[] {
  // Sem percurso (a app reaberta: a ordem não se guarda), é uma ordem nova.
  if (!order.length) return novaOrdemDoShuffle(queue, currentIndex, origem);
  return reconcileOrder(order, filaSemMusicasRepetidas(queue, currentIndex), 0);
}

/** A origem da fila que está agora (a store é criada mais abaixo; só se chama depois). */
function origemDaFilaAtual(): OrigemDaFila | null {
  return usePlayer.getState().origemDaFila;
}

/** Registada sincronamente pela store Jam, sem depender da montagem do player. */
let ouvirJuntos: () => PonteJam | null = () => null;
export function registarOuvirJuntos(fn: typeof ouvirJuntos): void { ouvirJuntos = fn; }

/**
 * A seguir um amigo ("Listen along", state/seguirAmigo.ts): quem manda na
 * música seguinte é ele. Registada por quem segue, sem a store o importar.
 */
let seguindoAmigo: () => boolean = () => false;
export function registarSeguirAmigo(fn: typeof seguindoAmigo): void { seguindoAmigo = fn; }

/**
 * O início e o fim que esta faixa tem marcados (1/12, lib/corteDaFaixa.ts), ou
 * `null`. É isto que os três motores leem ao arrancar e a cada leitura da
 * posição. Na Jam e a seguir um amigo não vale: a sala ouve a mesma música do
 * mesmo sítio, e um fim só deste aparelho tirava-o de sincronia.
 */
export function corteAoTocar(faixa: Track | null | undefined, duracaoS?: number | null): Corte | null {
  if (!faixa || ouvirJuntos() || seguindoAmigo()) return null;
  const linha = usePlayer.getState().ajustesPorFaixa[chaveDoCorte(faixa)];
  return corteDaLinha(linha, duracaoS ?? faixa.durationSeconds);
}

/**
 * Guarda o início e o fim de uma faixa (a folha "Start and end"). Sem corte
 * (início 0 e sem fim) também se guarda: a reposição tem de chegar ao outro
 * aparelho. Vai pela mesma fila dos ajustes: offline espera, e o Realtime leva-o.
 */
export function guardarCorte(faixa: Track, inicioS: number, fimS: number | null, duracaoS: number | null): void {
  const chave = chaveDoCorte(faixa);
  const value = linhaParaGuardar(inicioS, fimS, duracaoS, Date.now());
  usePlayer.setState({ ajustesPorFaixa: fundirAjustes(usePlayer.getState().ajustesPorFaixa, { [chave]: value }) });
  const auth = useAuth.getState(), userId = auth.session?.user.id ?? auth.offlineUserId;
  if (userId) queueTrackAdjustment(userId, chave, value);
}

/** Contexto sem conteúdo: acompanha a fila apenas em memória. */
let contextosDaFila=new Map<string,DiscoveryContext>();
let contextoAtual:DiscoveryContext|null=null;
export function contextoDaRecomendacaoAtual():DiscoveryContext|null{return contextoAtual;}

/**
 * Quando se pediu a faixa atual. Serve o `saltou_antes_do_som`: carregar em
 * seguinte (ou noutra música) antes de a faixa dar som mede a paciência que a
 * app pede a quem ouve (relatório premium, §1.1).
 */
let faixaPedida:{chave:string;em:number}|null=null;
function registarSaltoAntesDoSom(track:Track|null,confirmada:boolean,gesto:'seguinte'|'outra'):void{
  // A faixa atual pode ter chegado sem `playTrack` (handoff, sessão restaurada):
  // aí não se sabe desde quando se espera, e não se mede.
  if(confirmada||!track||faixaPedida?.chave!==trackKey(track))return;
  const ms=Date.now()-faixaPedida.em;
  if(ms<0||ms>600_000)return;
  registar('saltou_antes_do_som',{ms,gesto});
}

function registarSaltoDeRecomendacao(positionMs:number,track:Track|null,confirmada:boolean):void{
  if(!contextoAtual)return;
  registar('recomendacao_saltada',{
    ...contextoParaAnalytics(contextoAtual),
    antes_30s:positionMs<30_000,
    posicao_s:Math.max(0,Math.round(positionMs/1000)),
  });
  // Uma falha antes do primeiro som não é gosto, e um skip isolado também não:
  // o estado de feedback só reduz após três músicas distintas deste artista.
  if(confirmada&&track&&positionMs<30_000)aprenderComSaltoDeRecomendacao(track);
  // O Radio ligado aprende já, nesta sessão (`ancorasDoRadio`, 5/10); a
  // aprendizagem de cima é lenta de propósito (três músicas em 30 dias).
  const p=usePlayer.getState();
  if(confirmada&&track&&positionMs<30_000&&p.radioMode==='on'&&contextoAtual.surface==='autoplay_radio')
    usePlayer.setState({radioListeningSession:rememberRadioSkip(p.radioListeningSession,donoDoSmartShuffle(),track)});
}

/**
 * A escuta da faixa que está a tocar: quanto já se ouviu dela, e se já contou.
 * Ver lib/contagemDeEscuta.ts.
 *
 * Em memória e não na store: muda a cada leitura da posição e nenhum ecrã a
 * mostra. A `faixaDaEscuta` é a que CONTA, que nem sempre é a que toca -- uma
 * cópia aprendida (`applyPlaybackAlternative`) ou a substituta de uma que
 * falhou contam como a original, que é a que está na biblioteca.
 */
let escuta: Escuta | null = null;
let faixaDaEscuta: Track | null = null;

function comecarEscuta(conta: Track, chave: string, duracaoMs: number | null, jaOuvidoMs = 0): Escuta {
  escuta = novaEscuta(chave, duracaoMs, jaOuvidoMs);
  faixaDaEscuta = conta;
  // O início fica registado à parte, porque deixou de haver outro registo
  // dele: é por aqui que o Rare Finds não volta a oferecer como novidade uma
  // música que se saltou.
  registarInicioDaFaixa(conta).catch(() => {});
  scrobbler?.agora(conta);
  return escuta;
}

/** Cada leitura da posição, dos dois motores. Conta a faixa quando ela passa do limiar. */
function medirEscuta(
  s: { current: Track | null; playbackRate: number; isPlaying: boolean },
  posicaoMs: number,
  duracaoMs: number,
): void {
  const atual = s.current;
  if (!atual) return;
  const chave = trackKey(atual);
  // Uma faixa que não se viu começar -- o handoff, a sessão restaurada no
  // arranque, a seguinte depois de se remover a que tocava. O que já passou
  // conta como ouvido: se foi noutro dispositivo, foi lá que contou.
  // Com início e fim marcados (1/12), conta o que fica entre os dois.
  const e = escuta && escuta.chave === chave
    ? escuta
    : comecarEscuta(atual, chave, duracaoQueConta(atual.durationSeconds ? atual.durationSeconds * 1000 : duracaoMs || null, corteAoTocar(atual)), posicaoMs);
  const r = avancarEscuta(e, {
    posicaoMs, instante: Date.now(), ritmo: s.playbackRate, aTocar: s.isPlaying, duracaoMs,
  });
  escuta = r.escuta;
  if (r.contar && faixaDaEscuta) {
    usePlayer.setState({ radioListeningSession: rememberRadioListen(usePlayer.getState().radioListeningSession, donoDoSmartShuffle(), faixaDaEscuta) });
    // Local; alimenta o "Most played" e o perfil.
    incrementPlayCount(faixaDaEscuta).catch(() => {});
    // No Supabase, para as recomendações e para "A tua escuta". 16/10 (logs):
    // vai SEMPRE pela fila do disco, que sai em lote (state/escutasPorEnviar.ts)
    // -- eram dois pedidos por música (o catálogo e a escuta), um lote por
    // dez minutos chega. Com a hora a que se ouviu, e sem rede espera.
    const faixa = faixaDaEscuta;
    const em = new Date();
    const comecouEm = new Date(em.getTime() - posicaoMs / Math.max(0.25, s.playbackRate || 1));
    if (guardarEscutaPorEnviar) guardarEscutaPorEnviar(faixa, em, comecouEm);
    else recordPlayInSupabase(faixa).catch(() => {});
    scrobbler?.contou(faixa, comecouEm);
    if(contextoAtual)aprenderComEscutaDeRecomendacao(faixaDaEscuta);
  }
}

/** Erros de comandos ficam visíveis na barra e nunca caem em reprodução local. */
async function comandarJam(acao: (s: PonteJam) => Promise<void>): Promise<void> {
  const s = ouvirJuntos();
  if (!s) return;
  try { await acao(s); } catch { s.avisarErro(); }
}

const getInitialVolume = () => {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const stored = window.localStorage.getItem('duotone-volume');
      if (stored !== null) {
        const parsed = Number(stored);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
          // A barra mudou de curva três vezes (lib/curvaDoVolume.ts): linear
          // até 16/10, quadrática até 4/11, em dB com o fundo a -30 até 5/11,
          // e agora com o fundo a -50. De cada vez, o volume guardado muda de
          // sítio na barra para soar igual ao de antes. A marca diz em que
          // curva ele está.
          const marca = window.localStorage.getItem('duotone-volume-curva');
          if (marca !== '3') {
            const naCurva = marca === '2' ? curvaDe30DbParaANova(parsed)
              : marca === '1' ? curvaQuadraticaParaDb(parsed) : barraParaACurva(parsed);
            window.localStorage.setItem('duotone-volume', String(naCurva));
            window.localStorage.setItem('duotone-volume-curva', '3');
            return naCurva;
          }
          return parsed;
        }
      }
      window.localStorage.setItem('duotone-volume-curva', '3');
    } catch (e) {
      console.warn('Failed to read volume from localStorage', e);
    }
  }
  return 80;
};

/** off = pára no fim · all = repete a fila · one = repete a música atual. */
export type RepeatMode = 'off' | 'all' | 'one';

/** A fila antes de uma remoção, para o "Undo" (3/10, `reporFila`). */
export type FotografiaDaFila = {
  queue: Track[]; queueIndex: number; shuffleOrder: string[]; atual: string | null;
  /** Só o Undo de Clear repõe também o reabastecimento que a limpeza desligou. */
  radio?: Pick<PlayerState, 'radioMode' | 'radioTipo' | 'radioContext' | 'radioOwner' | 'radioStopped' | 'radioActive' | 'doRadio' | 'radioListeningSession'>;
};

/**
 * A fila que se deixou ao começar outra lista (9/11): o "Back to …" da fila.
 * Uma só, e só em memória. Ver `valeGuardarAFilaDeixada` em lib/origemDaFila.ts.
 */
export type FilaAnterior = {
  faixa: Track; queue: Track[]; queueIndex: number; posicaoMs: number;
  origem: OrigemDaFila | null;
  shuffle: boolean; shuffleInteligente: boolean; shuffleOrder: string[];
  /** Quantas ficaram por ouvir: é o que a linha diz ("43 left"). */
  faltam: number;
};

/** O que vale no carro -- ver `carro` no estado. */
/**
 * O preset que vale pela SAÍDA, por cima do de cada faixa: o do carro (30/9)
 * ou o de um auscultador ou coluna (11/10). O nome ficou o do carro, que foi o
 * primeiro.
 */
export type CarroNoLeitor = {
  presetId: string; nome: string; base: Ganhos; ganhos: Ganhos;
  /** De onde vem: o carro, ou um aparelho (com o nome dele). */
  onde?: 'carro' | 'aparelho';
  aparelho?: string;
};

/** Os ganhos que se OUVEM: Jam, Listening with, carro ou faixa. */
export function ganhosEmVigor(s: { carro: CarroNoLeitor | null; eqGanhos: Ganhos; eqDaEscuta?: Ganhos | null; eqDaJam?: Ganhos | null }): Ganhos {
  return s.eqDaJam ?? s.eqDaEscuta ?? s.carro?.ganhos ?? s.eqGanhos;
}

interface PlayerState {
  current: Track | null;
  queue: Track[];
  queueIndex: number;
  isPlaying: boolean;
  playbackConfirmed: boolean;
  closing: boolean;
  closeGain: number;
  /** A verdade sobre a reproducao. `isPlaying`/`buffering` derivam daqui. */
  maquina: EstadoDeReproducao;
  /** overlay Now Playing expandido vs mini-player */
  expanded: boolean;
  /** modo de repetição (botão no player) */
  repeatMode: RepeatMode;
  /** ordem aleatória ao avançar (botão no player) */
  shuffle: boolean;
  /** Percurso do shuffle, por chave de faixa. Materializado (Fisher-Yates)
   * em vez de sorteado a cada `next()`: só assim cada faixa toca uma vez e o
   * "anterior" volta pelo caminho por onde veio. Ver lib/shuffle.ts.
   * Não é persistido — regenera-se sozinho. */
  shuffleOrder: string[];
  /**
   * Segundo estado do botão de shuffle: intercala faixas que NÃO estão na
   * fila, relacionadas com o que se anda a ouvir.
   *
   * Vive à parte do `shuffle` em vez de o transformar num modo de três
   * valores porque o `shuffle` booleano é lido em quinze sítios — o ciclo do
   * botão está no `lib/smartShuffle.ts` e a UI pergunta-lhe o modo.
   * "Inteligente" só existe com o shuffle ligado.
   */
  shuffleInteligente: boolean;
  /** Faixas normais tocadas desde a última sugestão. */
  desdeASugestao: number;
  /** Últimas faixas com reprodução confirmada, da mais recente para trás.
   * Só nesta sessão/lista e conta; não se persiste nem se infere da fila. */
  escutasDaSessao: { dono: string | null; faixas: Track[] } | null;
  /** IDs que marcam na fila o que veio do Smart Shuffle. A memória de 30 dias,
   * incluindo artista+título, vive separada mais abaixo. */
  sugeridas: string[];
  /** De onde veio a fila que toca ("From Chill Vibes" no Now Playing do PC).
   * Só muda quando começa uma lista nova -- ver lib/origemDaFila.ts. */
  origemDaFila: OrigemDaFila | null;
  /** A fila que se deixou ao começar outra (9/11), para voltar a ela. */
  filaAnterior: FilaAnterior | null;
  /** Chaves das faixas que o rádio acrescentou: essas não vieram da origem. */
  doRadio: string[];
  /** Chaves das postas na fila à mão ("Play next", "Add to queue") e ainda
   * por tocar: o "Add to queue" seguinte entra depois delas (lib/playerQueue.ts).
   * Não se persiste: depois de reabrir a app entra logo a seguir à atual. */
  postasAMao: string[];
  /** O último next/prev, para o "Recuo subtil" da capa saber o sentido
   * (lib/transicaoDaCapa.ts). Não se persiste: é sobre o instante. */
  saltoDaFaixa: { direcao: 1 | -1; em: number } | null;
  /** Rádio: quando a fila acaba, continuar com música parecida em vez de
   * ficar em silêncio. Preferência do utilizador (Definições). */
  autoplayRadio: boolean;
  /** true enquanto a cauda da fila veio do rádio — só para a UI o dizer. */
  radioActive: boolean;
  radioMode: 'off' | 'preparing' | 'on';
  /**
   * Que Radio é (18/10): "Songs like this one" (`musica`, parte da música que
   * toca) ou "Mix" (`mix`, de tudo o que se ouve -- `loteDaMix`). Escolhe-se no
   * menu da pastilha; fica o último escolhido.
   */
  radioTipo: TipoDeRadio;
  radioContext: Track[];
  radioOwner: string | null;
  radioStopped: boolean;
  radioError: string | null;
  radioListeningSession: RadioListeningSession | null;
  /**
   * `daMusica`: o Radio parte só da música que toca, e não do que se ouviu na
   * sessão -- é o de tocar numa música com o Radio ligado (`tocarMusica`).
   */
  startRadio: (daMusica?: boolean, tipo?: TipoDeRadio) => Promise<boolean>;
  stopRadio: () => void;
  /**
   * Tocar numa MÚSICA de uma lista (a linha, o cartão, o "Play now" de um
   * menu). **Com o Radio ligado, ele fica ligado** (7/10): toca essa e o Up
   * next recomeça o Radio a partir dela; num Jam com o Radio da sala, toca
   * essa sem a lista atrás. Sem Radio, é o `playTrack` de sempre. O Play e o
   * Shuffle de uma lista não passam por aqui: tocam a lista e desligam o Radio
   * (foi a lista que se pediu).
   */
  tocarMusica: (track: Track, lista?: Track[], shouldExpand?: boolean, discoveryContext?: DiscoveryContext, origem?: OrigemDaFila | null) => Promise<void>;
  /** Normalizar o volume entre faixas (iOS). O YouTube não masteriza nada e
   * o salto de volume entre uploads é o defeito mais audível da fonte.
   * Ver lib/loudness.ts. */
  volumeNormalization: boolean;
  /**
   * O "Auto pre-amp" (2/12, `lib/equalizer.ts`): o master baixa pelo pico da curva.
   * Aqui para o motor do iPhone voltar a aplicar o EQ quando muda.
   */
  preAmpAutomatico: boolean;
  /** Segundos de passagem entre faixas. 0 desliga. Vive aqui e nao so nas
   * preferencias porque o player le-o a cada tique, dentro de um intervalo. */
  crossfadeSegundos: number;
  /**
   * O AutoMix (25/10, só iPhone): as passagens na batida, como um DJ. Ligado,
   * há passagem mesmo com o crossfade a 0 (ver `duracaoDaPassagem`). Vive na
   * store pela mesma razão do crossfade: o leitor lê-o a cada tique.
   */
  automix: boolean;
  /** Quantas músicas novas o Smart Shuffle mete (Definições, 26/9). */
  intensidadeSmartShuffle: IntensidadeDoSmartShuffle;
  /** mostrar o botão de recuar 15s no player expandido (preferência das Definições) */
  showRewindButton: boolean;
  positionMs: number;
  /**
   * O instante (Date.now) a que a `positionMs` se refere.
   *
   * Existe por causa do handoff: o outro dispositivo extrapola a posição a
   * partir daqui, e se este carimbo fosse o da ESCRITA em vez do da amostra,
   * mostrava a posição de um momento qualquer. Ver `instanteDaAmostra` em
   * src/lib/handoff.ts. Não se persiste -- uma posição guardada volta a ser
   * verdade no instante em que a app abre, e é isso que o restauro carimba.
   */
  positionAt: number;
  durationMs: number;
  /** a resolver/descarregar a faixa (ainda não começou a tocar áudio) */
  buffering: boolean;
  error: string | null;
  sleepTimerTimeLeft: number;
  /** Instante absoluto (Date.now) em que o sleep timer expira. É a fonte de
   * verdade: um contador decrementado por setInterval congela em background
   * (o iOS suspende timers JS), mas um deadline absoluto verificado também
   * no timeUpdate do player nativo (que continua a disparar em background)
   * pausa a música à hora certa mesmo com o ecrã bloqueado. */
  sleepTimerEndsAt: number | null;
  /**
   * "End of track" no temporizador (16/10): a música para no FIM natural de
   * uma faixa -- a que estiver a tocar quando acabar --, em vez de avançar.
   */
  pararNoFimDaFaixa: boolean;
  /** Velocidade de reproducao, 0,25 a 2 em degraus de 0,1 (ver
   * `lib/playbackRate.ts`). Substituiu os tres presets. */
  playbackRate: number;
  /** Os dez ganhos do equalizador, em dB, aplicados pelo motor de cada plataforma. */
  eqGanhos: Ganhos;
  /** Curva temporária do amigo; não entra nas preferências nem na memória da faixa. */
  eqDaEscuta: Ganhos | null;
  eqDaJam: Ganhos | null;
  eqDaJamAtivo: boolean;
  _aplicarEqDaJam: (ganhos: Ganhos | null, aReceber: boolean) => void;
  _aplicarEqDaEscuta: (ganhos: Ganhos | null) => void;
  /** O que cada faixa lembra da ultima vez que a ouviste. */
  ajustesPorFaixa: MemoriaDeAjustes;
  /**
   * O padrão para faixas SEM registo. A velocidade vem das Definições; o EQ é
   * sempre Flat. É outra coisa do que `playbackRate`/`eqGanhos`, aplicados agora.
   *
   * Sem esta separacao os ajustes pingavam: a faixa seguinte nao tinha registo,
   * nada a repunha, e ficava com o que a anterior deixou.
   */
  padraoRate: number;
  padraoGanhos: Ganhos;
  /**
   * O Recommended (25/10): a curva medida para os auscultadores ligados, que
   * passa a ser a BASE deste aparelho em vez do `padraoGanhos` -- vale para
   * as faixas sem EQ próprio e muda sozinha quando se troca de aparelho.
   * `null` com ele desligado. Quem o liga, e o recalcula a cada saída nova, é
   * o `state/recomendado.ts`; o padrão sincronizado fica como estava, porque
   * a curva certa no iPhone não é a do PC.
   */
  eqRecomendado: Ganhos | null;
  /** false quando o grafo do EQ nao pegou. A UI tem de o dizer em vez de
   * mostrar deslizadores que nao fazem nada. */
  eqAtivo: boolean;
  /**
   * No carro (30/9): o preset escolhido para o carro, por cima de TODAS as
   * faixas -- também das que têm equalizador guardado, que era o bass boost de
   * uma música a estourar as colunas. `ganhos` é o que se ouve: começa no
   * preset (`base`) e muda se se mexer no equalizador durante a viagem, sem
   * tocar no que cada faixa guardou. `null` fora do carro, ou sem preset.
   * Quem o liga e desliga é o `state/carro.ts`.
   */
  carro: CarroNoLeitor | null;
  _definirCarro: (preset: { id: string; nome: string; ganhos: Ganhos; onde?: 'carro' | 'aparelho'; aparelho?: string } | null) => void;
  /** O Recommended como base, ou `null` para voltar ao padrão (`state/recomendado.ts`). */
  _definirRecomendado: (ganhos: Ganhos | null) => void;
  /** O Recommended carregado no leitor: a faixa deixa o EQ dela e segue a base. */
  seguirORecomendado: () => void;
  /**
   * Sem `comoPadrao`: muda ESTA faixa e passa a lembrar-se dela.
   * Com `comoPadrao`: muda só o equalizador base das Definições, que vale para
   * as faixas que não tenham o seu -- e NÃO toca na que está a tocar.
   */
  setEqGanhos: (g: number[], comoPadrao?: boolean) => void;
  _carregarAjustes: (m: MemoriaDeAjustes, ganhos: number[], rate: number) => void;
  /** O padrão que chegou de outro aparelho, sem mexer na faixa que toca. */
  _carregarPadrao: (m: MemoriaDeAjustes) => void;
  /** Progresso (0..1) do download da faixa atual, ou null se não está a descarregar. */
  downloadProgress: number | null;
  /** false quando a faixa vem do restauro da sessão anterior — o player
   * prepara o áudio mas não começa a tocar até o utilizador carregar em play. */
  autoplayOnLoad: boolean;
  /** Posição (ms) a retomar após restauro da sessão; consumida uma vez. */
  resumePositionMs: number | null;
  /** De onde a faixa adotada de outro aparelho arranca no PC (`adoptSession`); caduca em 10 s e quem a usa limpa-a. Ver `lib/handoff.ts`. Não se persiste. */
  retomaDoHandoff: RetomaDoHandoff | null;
  volume: number;
  setVolume: (v: number) => void;

  /**
   * `interno`: esta chamada NAO e uma escolha do utilizador.
   *
   * Serve para o `next`, o `prev`, o radio e o motor da sessao -- que fazem a
   * fila andar, e nao querem que um toque seja reinterpretado. Tudo o resto e,
   * por definicao, alguem a tocar numa musica.
   */
  /** `origem`: de onde vem a lista (`null` = de lado nenhum; sem nada dito,
   * só uma lista nova a apaga). Ver lib/origemDaFila.ts. */
  playTrack: (track: Track, queue?: Track[], shouldExpand?: boolean, interno?: boolean, discoveryContext?: DiscoveryContext, origem?: OrigemDaFila | null) => Promise<void>;
  /** Troca apenas a fonte da faixa atual depois de um vídeo indisponível.
   * Não conta uma segunda reprodução e mantém a posição da faixa na fila. */
  replaceUnavailableTrack: (failedSourceId: string, replacement: Track) => boolean;
  /** Remove da sessão uma fonte que não toca e avança sem esperar pelo rádio. */
  /**
   * Salta uma faixa que não toca. Com `limitar` (o iPhone, 28/11, E18 da análise):
   * à segunda falha seguida, ou sem nada a seguir, pára na que falhou com o aviso
   * e o "Try again", em vez de varrer a fila em silêncio e fechar o leitor.
   */
  skipUnavailableTrack: (failedSourceId: string, o?: { limitar?: boolean }) => Promise<void>;
  /** Pára na faixa que falhou, com o aviso (que traz o "Try again" e o "Skip"). */
  pararNaFalha: (mensagem: string) => void;
  /** Volta a tentar a faixa que falhou (o "Try again" do aviso): o motor resolve-a de novo. */
  tentarDeNovo: () => void;
  /** Muda a cada "Try again": o motor do iPhone ouve-o para resolver a mesma faixa outra vez. */
  tentativaDaFaixa: number;
  /** Assume uma sessão vinda de outro dispositivo (handoff), a partir de uma
   * posição. O que já passou conta como ouvido: se a origem passou do limiar,
   * a reprodução já foi contada lá, e contá-la outra vez inflacionava o "Most
   * played" sempre que se trocasse de dispositivo. Se não passou, conta aqui
   * quando passar. Ver lib/contagemDeEscuta.ts. */
  adoptSession: (session: {
    track: Track;
    queue: Track[];
    queueIndex: number;
    positionMs: number;
  }) => void;
  /**
   * Toca uma lista inteira em modo aleatório (botões "Shuffle" da biblioteca e
   * das playlists). Com `inteligente`, liga também o shuffle que intercala
   * sugestões — é o mesmo modo do botão do leitor, para não haver dois
   * "inteligentes" diferentes na app.
   */
  playShuffled: (tracks: Track[], inteligente?: boolean, origem?: OrigemDaFila | null) => Promise<void>;
  /**
   * O botão Play de uma LISTA -- Songs, uma playlist, as guardadas.
   *
   * Existe para dar a este gesto um significado próprio dentro de um jam.
   * Tocar numa música é "esta agora"; carregar em Play na tua biblioteca é
   * "quero ouvir isto", e isso não pode apagar o que toda a gente está a
   * ouvir. Lá dentro a lista vai para a fila partilhada; só arranca sozinha
   * quando não há nada a dar.
   *
   * Fora de um jam não muda nada: é o que os botões já faziam.
   */
  tocarLista: (tracks: Track[], aleatorio: boolean, inteligente?: boolean, origem?: OrigemDaFila | null) => Promise<void>;
  playNext: (track: Track) => void;
  addToQueue: (track: Track) => void;
  /** Uma lista inteira no fim da fila, de uma vez (o "Add to queue" de uma playlist, 28/9). */
  addManyToQueue: (tracks: Track[]) => void;
  togglePlay: () => Promise<void>;
  _sincronizarPausa: (aTocar: boolean) => void;
  /** Como o `_sincronizarPausa`, mas sem a guarda da intenção. Ver lá. */
  _forcarReproducao: (aTocar: boolean) => void;
  next: (manual?: boolean) => Promise<void>;
  prev: () => Promise<void>;
  close: () => Promise<void>;
  prepararFecho: () => Promise<boolean>;
  setExpanded: (v: boolean) => void;
  setRepeatMode: (m: RepeatMode) => void;
  cycleRepeat: () => void;
  setShuffle: (v: boolean) => void;
  setSleepTimer: (minutes: number) => void;
  setSleepTimerNoFimDaFaixa: () => void;
  tickSleepTimer: () => void;
  /** Verifica o deadline do sleep timer (chamado no tick de foreground E no
   * timeUpdate do player nativo, para funcionar em background). */
  checkSleepTimer: () => void;
  _setDownloadProgress: (p: number | null) => void;
  setPlaybackRate: (rate: number, comoPadrao?: boolean) => void;
  pausePlayback: () => void;
  toggleShuffle: () => void;
  /** Mete na fila uma faixa relacionada. Devolve se conseguiu. */
  /** Semeia varias sugestoes de uma vez. Devolve quantas entraram. */
  semearSugestoes: () => Promise<number>;
  intercalarSugestao: () => Promise<boolean>;
  setShowRewindButton: (v: boolean) => void;
  setError: (e: string | null) => void;
  /** Reordena o que se vê em "Up next" -- com shuffle ligado também. */
  reordenarProximas: (de: number, para: number) => void;
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  removeFromQueue: (index: number) => void;
  /**
   * Tira TUDO o que vem a seguir (o "Clear" do Up next), e só isso: a faixa
   * que toca e as que já tocaram ficam, para o "anterior" continuar a ter
   * para onde voltar. Com shuffle, "a seguir" é o percurso que falta, não a
   * ordem da fila. Num Jam não faz nada -- a fila é de todos. Devolve quantas
   * saíram. Desliga o reabastecimento e cancela respostas pendentes: limpar
   * é uma escolha explícita, não o fim natural da fila.
   */
  limparProximas: () => number;
  /**
   * Baralha outra vez o que vem a seguir (16/11, lib/filaEmLote.ts): as postas
   * à mão ficam à frente, e nunca sai a mesma ordem. Devolve quantas mexeram
   * (0: nada para baralhar, numa Jam, a seguir um amigo).
   */
  baralharProximas: () => number;
  /** Tira várias de uma vez (16/11), pelos índices REAIS da fila. Nunca a que toca; numa Jam, nada. */
  tirarVarias: (indices: readonly number[]) => number;
  /** Põe várias logo a seguir à que toca (16/11), pela ordem em que estavam. */
  porVariasASeguir: (indices: readonly number[]) => number;
  /** Uma cópia da fila, tirada ANTES de uma remoção, para o "Undo" (3/10). */
  fotografiaDaFila: () => FotografiaDaFila;
  /**
   * O "Undo" de tirar da fila: repõe a fotografia, mas só se a música que toca
   * ainda for a mesma -- com outra lista a tocar, repor era trocar-lha. Devolve
   * se repôs. Num Jam não faz nada (a fila é de todos).
   */
  reporFila: (foto: FotografiaDaFila, opcoes?: { radio?: boolean }) => boolean;
  /** Volta à fila que se deixou, na música e no segundo onde se ia; a de agora fica no lugar dela. */
  voltarAFilaAnterior: () => boolean;
  /** O X do "Back to …" (28/11): esquece a fila que se deixou, e a linha sai. */
  esquecerFilaAnterior: () => void;

  seekTo: (ms: number, interno?: boolean) => Promise<void>;

  /**
   * A seguinte para o MOTOR preparar (o crossfade e a passagem): nenhuma com o
   * "End of track" ligado, para a música acabar a sério e parar. A seta
   * "seguinte" e a Jam continuam a usar a `proximaFaixa`.
   */
  proximaFaixaParaOMotor: () => Track | null;
  /** Decisão da fila pessoal. Consumidores devem usar proximaFaixa. */
  peekNextTrack: () => Track | null;
  /** Única decisão pública: fila Jam durante a sessão, fila pessoal fora dela. */
  proximaFaixa: () => Track | null;
  /** Sessão restaurada sem rede cuja faixa não está no telemóvel: passa, em
   * pausa, para a primeira da fila que está. Devolve se mudou. */
  ajustarSessaoSemRede: () => boolean;
  /** As próximas `quantas` faixas a ter prontas, a começar pela `proximaFaixa`
   * e pela ordem em que vão tocar. Ver lib/adiantarFaixas.ts. */
  proximasFaixas: (quantas: number) => Track[];

  /** As faixas que vêm a seguir, pela ordem em que vão MESMO tocar, com o
   * índice real na fila (para remover/reordenar). Com shuffle ligado isto
   * não é `queue.slice(queueIndex + 1)` — a lista "Up next" mentia. */
  upcomingQueue: () => { track: Track; index: number }[];

  setAutoplayRadio: (v: boolean) => void;
  setVolumeNormalization: (v: boolean) => void;
  /** Liga ou desliga o "Auto pre-amp" e ouve-se já (quem chama guarda-o). */
  setPreAmpAutomatico: (v: boolean) => void;
  /** Acrescenta faixas do rádio à fila, se fizer sentido agora. Devolve se
   * chegou mesmo a acrescentar. Chamado de dois sítios: em antecipação
   * (useAutoplayRadio, para não haver silêncio) e no `next()` como rede de
   * segurança. */
  extendQueueWithRadio: () => Promise<boolean>;

  /** interno — devolve o percurso do shuffle alinhado com a fila atual,
   * gerando-o se ainda não existir. Sem isto, remover uma faixa da fila
   * deixava o percurso a apontar para uma chave que já lá não está e o
   * `next()` julgava a fila acabada. */
  _ensureShuffleOrder: () => string[];

  /** interno — ponte com o WebView do YouTube */
  _yt: YtControls | null;
  registerYtControls: (c: YtControls | null) => void;
  _onYtStateChange: (s: 'playing' | 'paused' | 'ended') => void;
  _setProgress: (positionMs: number, durationMs: number) => void;
  _setIsPlaying: (v: boolean) => void;
  _setBuffering: (v: boolean) => void;
  activeBackend: 'resolving' | 'native' | 'webview';
  _setActiveBackend: (backend: 'resolving' | 'native' | 'webview') => void;
}

// Sem rede, a fila só pára no que está no telemóvel (lib/filaSemRede.ts). Quem
// sabe o que está no disco é o `tocaSemRede` do lib/descarregarFaixa.ts, que
// arrasta a cache de áudio -- por isso entra por aqui, ligado no App.tsx só no
// iPhone. Sem ligação (PC, testes), ou com rede, pode-se tocar tudo.
let podeTocarSemRede: ((t: Track) => boolean) | null = null;
/**
 * O scrobbling (16/11, state/scrobbling.ts, ligado no App.tsx): "a tocar agora"
 * quando uma música começa, e a escuta quando conta. Direto ao ListenBrainz.
 */
let scrobbler: { agora: (t: Track) => void; contou: (t: Track, comecouEm: Date) => void } | null = null;
export function definirScrobbler(s: typeof scrobbler): void { scrobbler = s; }
/** Guarda uma escuta que não chegou ao Supabase (state/escutasPorEnviar.ts, ligado no App.tsx). */
let guardarEscutaPorEnviar: ((t: Track, em: Date, comecouEm: Date) => void) | null = null;
export function definirGuardarEscutaPorEnviar(f: ((t: Track, em: Date, comecouEm: Date) => void) | null): void {
  guardarEscutaPorEnviar = f;
}
export function definirPodeTocarSemRede(f: ((t: Track) => boolean) | null): void { podeTocarSemRede = f; }
/** A app está em segundo plano (o `App.tsx` liga-o; a store não importa o React Native). */
let emSegundoPlano: () => boolean = () => false;
export function definirEmSegundoPlano(f: () => boolean): void { emSegundoPlano = f; }
function podeTocarAgora(t: Track): boolean {
  if (!podeTocarSemRede || !useConnectivity.getState().offline) return true;
  return podeTocarSemRede(t);
}

// O middleware `persist` chama o storage em CADA `set`, incluindo o progresso.
// `createJSONStorage` faria o JSON.stringify ANTES de chegar a um debounce e,
// numa fila com 2.000 faixas, serializava-a várias vezes por segundo mesmo que
// só escrevesse no disco de três em três. Este storage adia também a própria
// serialização: durante o intervalo guarda apenas a referência para o retrato
// mais recente.
//
// E a fila vive noutra chave (lib/sessaoPartida.ts): a posição muda a cada
// segundo, e a fila inteira ia atrás dela para o disco de três em três.
//
// Em segundo plano a janela é de 30 s (1/10): com o ecrã desligado ninguém
// está a ver a posição, e eram escritas no disco de três em três segundos a
// música inteira. O preço é a sessão restaurada depois de o iOS matar a app
// poder voltar até 30 s atrás. Com a app à frente fica nos 3 s.
const ESCRITA_A_FRENTE_MS = 3000;
const ESCRITA_EM_SEGUNDO_PLANO_MS = 30_000;
function deferredJsonStorage(): PersistStorage<any> {
  let pendingName: string | null = null;
  let pendingValue: StorageValue<any> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** A fila da última escrita que chegou ao disco (referência, não conteúdo). */
  let filaNoDisco: unknown = undefined;
  return {
    getItem: async (name: string) => {
      const [raw, fila] = await Promise.all([
        AsyncStorage.getItem(name), AsyncStorage.getItem(name + SUFIXO_DA_FILA),
      ]);
      return juntarSessao(raw, fila) as StorageValue<any> | null;
    },
    setItem: (name: string, value: StorageValue<any>) => {
      pendingName = name;
      pendingValue = value;
      if (!timer) {
        timer = setTimeout(() => {
          timer = null;
          const key = pendingName;
          const v = pendingValue;
          pendingName = null;
          pendingValue = null;
          if (key && v != null) {
            // Só aqui — uma vez por janela — se serializa, e a fila só se
            // ela mudou. Fila primeiro: a sessão nunca aponta para uma fila
            // que ainda não está no disco.
            const partes = partirSessao(v as any, filaNoDisco);
            const fila = partes.fila == null ? Promise.resolve()
              : AsyncStorage.setItem(key + SUFIXO_DA_FILA, partes.fila).then(() => { filaNoDisco = partes.filaEscrita; });
            fila.then(() => AsyncStorage.setItem(key, partes.sessao)).catch(() => {});
          }
        }, emSegundoPlano() ? ESCRITA_EM_SEGUNDO_PLANO_MS : ESCRITA_A_FRENTE_MS);
      }
    },
    removeItem: (name: string) => {
      if (pendingName === name) {
        pendingName = null;
        pendingValue = null;
        if (timer) clearTimeout(timer);
        timer = null;
      }
      filaNoDisco = undefined;
      return AsyncStorage.multiRemove([name, name + SUFIXO_DA_FILA]);
    },
  };
}

/**
 * O `isPlaying` e o `buffering` deixaram de se escrever a mao: saem da maquina
 * de estados (`lib/playbackMachine.ts`), que e onde as combinacoes sem sentido
 * ficam impossiveis. Escrevia-os em 23 sitios diferentes; agora ha um evento.
 */
function passo(estado: EstadoDeReproducao, tipo: Evento['tipo']) {
  const maquina = transicao(estado, { tipo } as Evento);
  return { maquina, ...derivados(maquina),
    ...(tipo === 'a-tocar' ? {playbackConfirmed:true} : tipo === 'motor-pronto' ? {} : {playbackConfirmed:false}),
    ...(tipo === 'faixa-escolhida' || tipo === 'parou-tudo' ? {closing:false,closeGain:1} : {}),
  };
}

/**
 * Manda os ganhos ao processo principal, que os instala DENTRO do frame do
 * YouTube. Uma falha aqui nao estraga o som — sem grafo o video toca na mesma —
 * mas tem de se saber, para a UI nao mostrar um EQ ligado que nao faz nada.
 *
 * Vai junto a MARGEM (`compensacao`), calculada aqui e nao no processo
 * principal, para a conta viver so num sitio: o `lib/equalizer.ts`, que e o
 * unico que sabe as bandas e o que elas somam quando se sobrepoem.
 */
async function aplicarEqNoMotor(ganhos: number[]): Promise<void> {
  const st = usePlayer.getState();
  ganhos = st.eqDaJam ?? st.eqDaEscuta ?? ganhos;
  const ponte = typeof window !== 'undefined' ? window.duotoneDesktop : undefined;
  if (!ponte?.aplicarEqualizador) {
    // No telemovel nao ha ponte nenhuma: quem aplica os ganhos e o modulo
    // nativo, a partir do YouTubePlayerView. O que se decide aqui e so se a
    // UI pode dizer que o EQ esta ligado — e no iOS isso depende de o binario
    // incluir o modulo, que numa build antiga ou no Expo Go nao inclui.
    usePlayer.setState({ eqAtivo: temAudioNativo });
    return;
  }
  try {
    // A "compensação" é o nó `margem` do grafo, e leva também o ganho fino do
    // volume (5/11, lib/curvaDoVolume.ts): o que o inteiro do player não
    // consegue baixar. Nunca acima de 1 -- a ponte trata um valor maior como 1.
    ganhoFinoEnviado = ganhoFinoDaBarra(st.volume);
    const compensacao = Math.min(1, compensacaoLinear(ganhos) * ganhoFinoEnviado);
    const r = await ponte.aplicarEqualizador({ ganhos, compensacao });
    usePlayer.setState({ eqAtivo: !!r?.ok });
  } catch {
    usePlayer.setState({ eqAtivo: false });
  }
}

/** O último ganho fino que chegou ao grafo: com a barra em cima é sempre 1. */
let ganhoFinoEnviado = 1;
let ganhoFinoAgendado: ReturnType<typeof setTimeout> | null = null;
/**
 * O ganho fino acompanha a barra (5/11). Só há o que mandar quando ele muda --
 * em cima da barra é sempre 1 e não sai pedido nenhum. A arrastar, um envio a
 * cada 60 ms chega: a ponte põe o ganho numa rampa de 20 ms.
 */
function acompanharGanhoFino(volume: number): void {
  if (typeof window === 'undefined' || !window.duotoneDesktop?.aplicarEqualizador) return;
  if (Math.abs(ganhoFinoDaBarra(volume) - ganhoFinoEnviado) < 0.002) return;
  if (ganhoFinoAgendado) return;
  ganhoFinoAgendado = setTimeout(() => {
    ganhoFinoAgendado = null;
    void aplicarEqNoMotor(ganhosEmVigor(usePlayer.getState()));
  }, 60);
}

/**
 * A base do EQ das faixas sem ajuste próprio: o Recommended quando está
 * ligado, senão o padrão das Definições.
 */
export function baseDoEq(s: { eqRecomendado: Ganhos | null; padraoGanhos: Ganhos }): Ganhos {
  return s.eqRecomendado ?? s.padraoGanhos;
}

/** A faixa toca com a base (sem EQ próprio)? É o que o Recommended pode mudar sozinho. */
export function segueABase(s: { current: Track | null; ajustesPorFaixa: MemoriaDeAjustes }): boolean {
  if (!s.current) return false;
  const linha = s.ajustesPorFaixa[chaveDaFaixa(s.current)];
  return !linha || !linha.ganhos;
}

/** Guarda também 1×/Flat: a reposição precisa de viajar para o outro aparelho. */
function lembrarDaFaixa(semGanhos = false): void {
  const st = usePlayer.getState();
  const { current, playbackRate, eqGanhos, ajustesPorFaixa } = st;
  if (!current) return;
  const chave = chaveDaFaixa(current);
  // Mudar só a velocidade de uma faixa que segue a base não lhe congela a curva: os ganhos
  // ficam a null, e ela continua a seguir o que for a base (o Recommended desta saída, 25/10, ou
  // o EQ padrão da plataforma, 31/10). Só mexer no EQ da própria faixa a faz diferente.
  const base = baseDoEq(st);
  const continuaNaBase = semGanhos || (segueABase(st)
    && normalizarGanhos(eqGanhos).every((v, i) => v === base[i]));
  const value={rate:playbackRate,ganhos:continuaNaBase?null:normalizarGanhos(eqGanhos),visto:Date.now()};
  const nova=fundirAjustes(ajustesPorFaixa,{[chave]:value});
  usePlayer.setState({ajustesPorFaixa:nova});
  const auth=useAuth.getState(),userId=auth.session?.user.id??auth.offlineUserId;
  if(userId)queueTrackAdjustment(userId,chave,value);

}

/**
 * O equalizador BASE, escrito onde ele sincroniza mesmo.
 *
 * Gémeo do `lembrarDaFaixa` aqui em cima, e de propósito: é a mesma memória, a
 * mesma fusão por data e a mesma fila de envio. O que muda é só a chave -- ver
 * o `CHAVE_DO_PADRAO` no `lib/equalizer.ts` para o porquê de ela viver aqui e
 * não numa preferência.
 *
 * O `pref:eqPadrao` continua a ser escrito por quem chama: é o que a app lê
 * antes de a sincronização acordar, e é o que resta quando não há conta.
 *
 * O ritmo vai sempre concreto (1× também): uma linha com os dois campos a null é
 * deitada fora pelo `daPersistencia`, e voltar a velocidade a 1× é uma escolha tão
 * explícita como qualquer outra -- tem de viajar como as outras.
 */
function guardarOPadrao(rate: number): void {
  // O EQ padrão já não viaja aqui (31/10): cada plataforma tem o seu (`pref:eqPadrao:ios` e
  // `pref:eqPadrao:windows`, em `lib/prefs.ts`). Os ganhos ficam a null, e um aparelho que ainda
  // leia esta linha com o código de antes fica com o EQ dele em vez de adotar o do outro.
  const value = { rate, ganhos: null, visto: Date.now() };
  usePlayer.setState({
    ajustesPorFaixa: fundirAjustes(usePlayer.getState().ajustesPorFaixa, { [CHAVE_DO_PADRAO]: value }),
  });
  const auth = useAuth.getState(), userId = auth.session?.user.id ?? auth.offlineUserId;
  if (userId) queueTrackAdjustment(userId, CHAVE_DO_PADRAO, value);
}

/** Guarda contra duas idas à rede do rádio em simultâneo. */
let radioInFlight = false;
let radioRequest = 0;
/** Impede que uma resolucao lenta de uma faixa antiga substitua um clique mais recente. */
let playRequestId = 0;
/**
 * O `playShuffled` liga o shuffle e apaga o percurso ANTES de chamar o
 * `playTrack`: a fotografia da fila que se deixa tira-se lá, e viaja por aqui.
 */
let fotoAntesDoShuffle: FilaAnterior | null = null;

/** A fila de agora, como se deixa: para o "Back to …" (9/11). */
function fotoParaVoltar(s: PlayerState): FilaAnterior | null {
  if (!s.current || !s.queue.length) return null;
  return {
    faixa: s.current, queue: s.queue, queueIndex: s.queueIndex, posicaoMs: s.positionMs,
    origem: s.origemDaFila, shuffle: s.shuffle, shuffleInteligente: s.shuffleInteligente,
    shuffleOrder: s.shuffleOrder, faltam: s.upcomingQueue().length,
  };
}

function resumoDaFila(queue: Track[], origem: OrigemDaFila | null): ResumoDaFila {
  const ultima = queue[queue.length - 1];
  return { origem, tamanho: queue.length, primeira: queue[0] ? trackKey(queue[0]) : null, ultima: ultima ? trackKey(ultima) : null };
}

/**
 * Quantas candidatas se pedem por sugestao, e de quantos artistas.
 *
 * Os valores por omissao do `candidatasParaDescoberta` sao 12 e 2 -- estreitos
 * de mais para uma coisa que corre de quatro em quatro faixas durante horas.
 */
const POR_SUGESTAO = 30;
const ALVOS_DA_SUGESTAO = 4;

/**
 * Memória do Smart Shuffle, separada da fila.
 *
 * `sugeridas` continua a marcar com uma estrela as faixas que ESTA fila
 * recebeu. Esta é a memória de recomendação propriamente dita: dura 30 dias,
 * é por conta e reconhece a mesma música noutro upload do YouTube.
 */
const CHAVE_DO_HISTORICO = 'smart-shuffle:historico:v1';
const historicosDoSmartShuffle = new Map<string, SugestaoNoHistorico[]>();
const leiturasDoSmartShuffle = new Map<string, Promise<SugestaoNoHistorico[]>>();
const escritasDoSmartShuffle = new Map<string, Promise<void>>();
let historicoSemConta: SugestaoNoHistorico[] = [];
type SessaoDoSmartShuffle = { geracao: number; dono: string | null };
let geracaoDoSmartShuffle = 0;
let mudancasDoShuffle = 0;
let pedidoDoSmartShuffle: SessaoDoSmartShuffle | null = null;

/** Uma lista nova abandona as respostas antigas e pode procurar de imediato.
 * O finally antigo só pode libertar o seu próprio pedido, nunca o novo. */
function invalidarPedidosDoSmartShuffle(): void {
  geracaoDoSmartShuffle++;
  pedidoDoSmartShuffle = null;
}

function donoDoSmartShuffle(): string | null {
  const auth = useAuth.getState();
  return auth.session?.user.id ?? auth.offlineUserId;
}

function sessaoDoSmartShuffle(): SessaoDoSmartShuffle {
  return { geracao: geracaoDoSmartShuffle, dono: donoDoSmartShuffle() };
}

function sessaoDoSmartShuffleValida(sessao: SessaoDoSmartShuffle): boolean {
  const s = usePlayer.getState();
  return sessao.geracao === geracaoDoSmartShuffle && sessao.dono === donoDoSmartShuffle()
    && s.shuffle && s.shuffleInteligente && !!s.current && s.queue.length > 0
    && !useConnectivity.getState().offline && !ouvirJuntos();
}

function iniciarPedidoDoSmartShuffle(): SessaoDoSmartShuffle | null {
  if (pedidoDoSmartShuffle && sessaoDoSmartShuffleValida(pedidoDoSmartShuffle)) return null;
  const pedido = sessaoDoSmartShuffle();
  if (!sessaoDoSmartShuffleValida(pedido)) return null;
  pedidoDoSmartShuffle = pedido;
  return pedido;
}

/** A escolhida dá o contexto inicial; as anteriores só entram se deram som.
 * A posição na fila e o shuffleOrder dizem o que pode tocar, não o que tocou. */
function contextoParaSmartShuffle(s: Pick<PlayerState, 'current' | 'escutasDaSessao'>): Track[] {
  if (!s.current) return [];
  const ouvidas = s.escutasDaSessao?.dono === donoDoSmartShuffle() ? s.escutasDaSessao.faixas : [];
  const atual = trackKey(s.current);
  // Como na 4.1.4 (5/10, a pedido do João: "estava bom").
  return [s.current, ...ouvidas.filter(t => trackKey(t) !== atual)].slice(0, 3);
}

/**
 * As candidatas do Smart Shuffle pela ordem de entrada, só as de confiança.
 * A âncora da música que está a tocar vem primeiro. Ver lib/escolhaDaSugestao.ts.
 */
function ordenarSugestoes(
  candidatas: readonly Track[],
  proveniencias: ReadonlyMap<string, Proveniencia>,
  contexto: readonly Track[],
): Track[] {
  const ancoras = contexto.map((t) => chaveDeArtista(displayArtist(t)));
  // As preferências explícitas continuam a mandar: o `filterSuggestions`
  // reparte por grupos sem mexer na ordem dentro de cada um.
  return filterSuggestions(
    ordenarParaInserir(candidatas, (t) => proveniencias.get(trackKey(t)), ancoras),
  );
}

/** Sem conteúdo pessoal: a origem e os pontos em intervalos. */
function proveniencaParaAnalytics(p: Proveniencia | undefined): Record<string, string> {
  return p ? { origem: p.propria ? 'propria' : 'semelhante', pontos: intervaloDosPontos(p.pontos) } : {};
}

/** O upload, a chave antiga e as variantes da música. Ver lib/identidadeDaMusica.ts. */
/**
 * De quantas em quantas músicas entra uma sugestão: a intensidade escolhida, e mais
 * vezes numa lista curta (`intervaloParaALista`, 3/12). A lista conta-se sem as
 * sugestões que já lá entraram.
 */
function intervaloDasSugestoes(s: Pick<PlayerState, 'queue' | 'sugeridas' | 'intensidadeSmartShuffle'>): number {
  const sugeridas = new Set(s.sugeridas);
  const daLista = s.queue.reduce((n, t) => n + (sugeridas.has(trackKey(t)) ? 0 : 1), 0);
  return intervaloParaALista(intervaloDaIntensidade(s.intensidadeSmartShuffle), daLista);
}

function chavesDaFaixaSugerida(
  track: Pick<Track, 'source' | 'sourceId' | 'title' | 'artist'>,
): string[] {
  return chavesDaMusica(track);
}

async function lerHistoricoGuardado(dono: string | null): Promise<SugestaoNoHistorico[]> {
  if (!dono) {
    historicoSemConta = lerHistoricoDoSmartShuffle(historicoSemConta);
    return historicoSemConta;
  }
  const emMemoria = historicosDoSmartShuffle.get(dono);
  if (emMemoria) return emMemoria;
  const emCurso = leiturasDoSmartShuffle.get(dono);
  if (emCurso) return emCurso;

  const leitura = AsyncStorage.getItem(`${CHAVE_DO_HISTORICO}:${dono}`).then((raw) => {
    let valor: unknown = [];
    try { valor = raw ? JSON.parse(raw) : []; } catch { /* começa vazio */ }
    const historico = lerHistoricoDoSmartShuffle(valor);
    historicosDoSmartShuffle.set(dono, historico);
    return historico;
  }).catch(() => {
    const historico: SugestaoNoHistorico[] = [];
    historicosDoSmartShuffle.set(dono, historico);
    return historico;
  }).finally(() => leiturasDoSmartShuffle.delete(dono));
  leiturasDoSmartShuffle.set(dono, leitura);
  return leitura;
}

async function registarSugestoesGuardadas(dono: string | null, tracks: readonly Track[]): Promise<void> {
  if (tracks.length === 0) return;
  const lido = await lerHistoricoGuardado(dono);
  const atual = dono ? (historicosDoSmartShuffle.get(dono) ?? lido) : historicoSemConta;
  const historico = registarNoHistoricoDoSmartShuffle(atual, tracks.map(chavesDaFaixaSugerida));
  if (!dono) { historicoSemConta = historico; return; }
  historicosDoSmartShuffle.set(dono, historico);
  await gravarHistoricoLocal(dono, historico);
  enviarHistoricoParaAConta(dono, historico);
}

function gravarHistoricoLocal(dono: string, historico: SugestaoNoHistorico[]): Promise<void> {
  const anterior = escritasDoSmartShuffle.get(dono) ?? Promise.resolve();
  const escrita = anterior.catch(() => {}).then(() =>
    AsyncStorage.setItem(`${CHAVE_DO_HISTORICO}:${dono}`, JSON.stringify(historico)));
  escritasDoSmartShuffle.set(dono, escrita);
  return escrita.catch(() => {});
}

/**
 * A memória também viaja pela CONTA, e não só pelo aparelho.
 *
 * Vivia só no AsyncStorage, e uma sugestão saltada não conta como escuta (só a
 * metade ouvida conta): saltada no iPhone, voltava no PC no dia seguinte. Era o
 * "recomenda-me músicas repetidas" do João a 14/9, com a memória de 30 dias já
 * feita. Vai para o `yt_cache` da conta (uma linha por pessoa, com RLS), junta-se
 * SEMPRE com o que lá está antes de escrever, e é best-effort: sem rede fica a
 * memória local, que era o que havia.
 */
const CADA_QUANTO_REVER_A_CONTA_MS = 10 * 60 * 1000;
const contaLidaEm = new Map<string, number>();
const enviosParaAConta = new Map<string, Promise<void>>();

function contaComRede(dono: string): boolean {
  return useAuth.getState().session?.user.id === dono && !useConnectivity.getState().offline;
}

/** Em fila por conta: dois envios em paralelo liam a mesma versão e um apagava o outro. */
function enviarHistoricoParaAConta(dono: string, historico: SugestaoNoHistorico[]): void {
  if (!contaComRede(dono)) return;
  const anterior = enviosParaAConta.get(dono) ?? Promise.resolve();
  const envio = anterior.catch(() => {}).then(async () => {
    const naConta = await cacheGet<unknown>(CHAVE_DO_HISTORICO, JANELA_SEM_REPETIR_MS);
    await cacheSet(CHAVE_DO_HISTORICO, juntarHistoricos(historico, naConta));
  });
  enviosParaAConta.set(dono, envio);
  envio.catch(() => {});
}

async function trazerHistoricoDaConta(dono: string | null): Promise<void> {
  if (!dono || !contaComRede(dono)) return;
  const agora = Date.now();
  if ((contaLidaEm.get(dono) ?? 0) > agora - CADA_QUANTO_REVER_A_CONTA_MS) return;
  contaLidaEm.set(dono, agora);
  const naConta = await cacheGet<unknown>(CHAVE_DO_HISTORICO, JANELA_SEM_REPETIR_MS);
  if (!naConta) return;
  const local = await lerHistoricoGuardado(dono);
  const junto = juntarHistoricos(historicosDoSmartShuffle.get(dono) ?? local, naConta);
  historicosDoSmartShuffle.set(dono, junto);
  await gravarHistoricoLocal(dono, junto);
}

/**
 * A biblioteca dele (guardadas e playlists) como identidades de MÚSICA.
 *
 * O Smart Shuffle é para descobrir, e sugeria músicas já favoritas (João, 14/9)
 * por duas razões: a exclusão da descoberta compara só o upload -- outro vídeo
 * da mesma música passava -- e o `getLibraryKeys` lia só as primeiras 1000
 * linhas. Aqui entra o upload E o `artista|título`, pelo mesmo
 * `chavesDaFaixaSugerida` da memória dos 30 dias. A lista vem da cache da
 * biblioteca (meia hora) e as chaves calculam-se uma vez por lista. Falhar não
 * impede a sugestão.
 */
async function chavesDaBiblioteca(): Promise<Set<string>> {
  try {
    // A mesma cache que a descoberta usa para saltar músicas antes de pesquisar.
    return chavesDeTodas(await lerFaixas(getLibrary));
  } catch {
    return new Set();
  }
}

/**
 * Traz o passado que já existia antes desta versão. Depois desta primeira
 * leitura, cada sugestão fica também na memória local no instante em que entra
 * na fila — mesmo que seja saltada antes de contar como reprodução.
 */
const escutasRecentesPorConta = new Map<string, { ate: number; pedido: Promise<Set<string>> }>();
async function chavesDasEscutasRecentes(dono: string | null): Promise<Set<string>> {
  // 16/10 (logs): do histórico de escutas do APARELHO (`contagensNoAparelho`,
  // que a sincronização das contagens junta com o do outro aparelho), e não
  // das últimas 300 pedidas ao Supabase de 30 em 30 min. Zero pedidos, e sem
  // o teto das 300. Sem conta não há Smart Shuffle a bloquear por escutas.
  if (!dono) return new Set();
  const agora = Date.now();
  const guardada = escutasRecentesPorConta.get(dono);
  if (guardada && guardada.ate > agora) return guardada.pedido;
  const pedido = contagensNoAparelho().then((contagens) => {
    const chaves = new Set<string>();
    for (const c of contagens) {
      if (!c?.sourceId || !c.lastPlayed || c.lastPlayed < agora - JANELA_SEM_REPETIR_MS) continue;
      const faixa: Track = {
        source: c.source, sourceId: c.sourceId, title: c.title, artist: c.artist,
        album: null, artworkUrl: c.artworkUrl, durationSeconds: c.durationSeconds,
      };
      for (const chave of chavesDaFaixaSugerida(faixa)) chaves.add(chave);
    }
    return chaves;
  }).catch(() => new Set<string>());
  escutasRecentesPorConta.set(dono, { ate: agora + 5 * 60 * 1000, pedido });
  return pedido;
}

/**
 * As músicas descobertas nos últimos 30 dias -- pelo Smart Shuffle ou pelo
 * rádio (28/9) -- como identidades. Falhar dá o conjunto vazio: a memória
 * nunca pode impedir a música de continuar.
 */
/**
 * O que se ouviu, por identidade da música -> quando (15/10). Do histórico de
 * escutas do aparelho (`playCounts`, que a sincronização junta com o do outro
 * aparelho): zero pedidos. É o que impede o Radio e o autoplay de repor o que
 * se ouviu nas últimas 24 h -- a fila que chega de um handoff vem cortada, e
 * as tuas músicas nunca entravam na memória de 30 dias. Lido no máximo de 5
 * em 5 min: o que se ouviu entretanto está na fila, e a fila já se exclui.
 */
let ouvidasEmCache: { ate: number; pedido: Promise<Map<string, number>> } | null = null;
const OUVIDAS_DURANTE_MS = 30 * 24 * 60 * 60 * 1000;
/**
 * A memória do Radio, para o Radio da Jam (23/10, João: "às vezes repete
 * músicas na radio"): as sugestões dos últimos 30 dias e as que se ouviram há
 * pouco -- as mesmas que o Radio de sempre evita. A Jam pedia sem nenhuma.
 */
export async function memoriaDoRadio(): Promise<{ dono: string | null; jaDescobertas: ReadonlySet<string>; ouvidas: ReadonlyMap<string, number> }> {
  const dono = donoDoSmartShuffle();
  const [jaDescobertas, ouvidas] = await Promise.all([chavesDasDescobertasRecentes(dono), identidadesOuvidas()]);
  return { dono, jaDescobertas, ouvidas };
}

/** As que o Radio da Jam pôs entram na memória dos 30 dias, como as do Radio de sempre (as da biblioteca não). */
export async function lembrarSugestoesDoRadio(dono: string | null, tracks: readonly Track[]): Promise<void> {
  const daBiblioteca = await chavesDaBiblioteca();
  await registarSugestoesGuardadas(dono, tracks.filter((t) => !chavesDaFaixaSugerida(t).some((chave) => daBiblioteca.has(chave))));
}

function identidadesOuvidas(): Promise<Map<string, number>> {
  const agora = Date.now();
  if (ouvidasEmCache && ouvidasEmCache.ate > agora) return ouvidasEmCache.pedido;
  const pedido = contagensNoAparelho().then((contagens) => {
    const mapa = new Map<string, number>();
    for (const c of contagens) {
      if (!c?.sourceId || !Number.isFinite(c.lastPlayed) || c.lastPlayed < agora - OUVIDAS_DURANTE_MS) continue;
      const faixa: Track = {
        source: c.source, sourceId: c.sourceId, title: c.title, artist: c.artist,
        album: null, artworkUrl: c.artworkUrl, durationSeconds: c.durationSeconds,
      };
      for (const k of chavesDaMusica(faixa)) if ((mapa.get(k) ?? 0) < c.lastPlayed) mapa.set(k, c.lastPlayed);
    }
    return mapa;
  }).catch(() => new Map<string, number>());
  ouvidasEmCache = { ate: agora + 5 * 60 * 1000, pedido };
  return pedido;
}

/**
 * O crivo de uma música de um lançamento novo antes de entrar no lote (16/10):
 * o mesmo do Radio -- nem na fila (o upload, e a música nas últimas 60 e no
 * lote), nem ouvida nas últimas 24 h, nem sugerida nos últimos 30 dias, nem
 * "não me interessa", nem de um artista que se saltou duas vezes.
 */
function crivoDoLancamento(
  fila: readonly Track[], lote: readonly Track[], jaDescobertas: ReadonlySet<string>,
  ouvidas: ReadonlyMap<string, number>, evitado: (t: Track) => boolean,
): (t: Track) => boolean {
  const naFila = new Set(fila.map(trackKey));
  const identidades = new Set([...fila.slice(-60), ...lote].flatMap((t) => chavesDaMusica(t)));
  const desde = Date.now() - JANELA_DAS_OUVIDAS_MS;
  return (t) => {
    if (naFila.has(trackKey(t)) || evitado(t) || !filterSuggestions([t]).length) return false;
    const chaves = chavesDaMusica(t);
    return !chaves.some((k) => identidades.has(k) || jaDescobertas.has(k)) && ouvidaEm(chaves, ouvidas) <= desde;
  };
}

/**
 * Um lançamento novo de um artista que se está a ouvir, no início do lote
 * (16/10, `state/lancamentosNoRadio.ts`). Devolve o lote (com ou sem ele) e
 * quem marca o lançamento como usado -- só depois de o lote entrar na fila.
 */
async function comLancamentoNovo(
  lote: Track[], sementes: readonly Track[], ouvidasNaSessao: readonly Track[], podeEntrar: (t: Track) => boolean,
): Promise<{ lote: Track[]; marcar: (() => void) | null }> {
  if (!lote.length) return { lote, marcar: null };
  const novo = await lancamentoParaOLote({ sementes, ouvidasNaSessao, podeEntrar }).catch(() => null);
  if (!novo) return { lote, marcar: null };
  registarNaFila(`radio: new release "${novo.lancamento.titulo}" (${novo.lancamento.artista}) -> ${novo.faixa.sourceId}`);
  return { lote: juntarAoLote(lote, novo.faixa, chaveDoArtistaPrincipal), marcar: novo.marcar };
}

// O Radio nunca devolve a mesma fila (16/11, lib/radioSemRepetir.ts): os
// últimos lotes de cada semente, só no aparelho (nenhum pedido ao Supabase).
const CHAVE_DA_MEMORIA_DO_RADIO = 'duotone:radio-lotes:v1';
let lotesDoRadio: MemoriaDoRadio | null = null;
async function lerMemoriaDoRadioGuardada(): Promise<MemoriaDoRadio> {
  if (lotesDoRadio) return lotesDoRadio;
  try {
    const raw = await AsyncStorage.getItem(CHAVE_DA_MEMORIA_DO_RADIO);
    lotesDoRadio = lerMemoriaDoRadio(raw ? JSON.parse(raw) : {});
  } catch {
    lotesDoRadio = {};
  }
  return lotesDoRadio;
}
/** Para os testes: um Radio como o primeiro de sempre. */
export function esquecerLotesDoRadio(): void {
  lotesDoRadio = {};
}
function lembrarLoteDoRadio(semente: string, tracks: readonly Track[]): void {
  const m = lembrarLote(lotesDoRadio ?? {}, semente, tracks.map(trackKey), tracks.flatMap((t) => chavesDaMusica(t)));
  lotesDoRadio = m;
  void AsyncStorage.setItem(CHAVE_DA_MEMORIA_DO_RADIO, JSON.stringify(m)).catch(() => {});
}

async function chavesDasDescobertasRecentes(dono: string | null): Promise<Set<string>> {
  try {
    await trazerHistoricoDaConta(dono);
    // Lido DEPOIS da conta: é ela que traz o que o outro aparelho sugeriu.
    return chavesRecentesDoSmartShuffle(await lerHistoricoGuardado(dono));
  } catch {
    return new Set();
  }
}

async function chavesBloqueadasNoSmartShuffle(dono: string | null): Promise<Set<string>> {
  const [descobertas, escutadas, daBiblioteca] = await Promise.all([
    chavesDasDescobertasRecentes(dono),
    chavesDasEscutasRecentes(dono),
    chavesDaBiblioteca(),
  ]);
  return new Set([...descobertas, ...escutadas, ...daBiblioteca]);
}

/**
 * As faixas seguidas que não tocaram (28/11, E18 da análise do iPhone). Vai a zero
 * quando uma toca e quando o utilizador escolhe uma. O PC tem o seu limite no motor
 * (`SALTOS_SEGUIDOS_NO_MAXIMO`, 4); o iPhone pede este com o `limitar`.
 */
let falhasSeguidas = 0;
const FALHAS_SEGUIDAS_NO_MAXIMO = 2;
/** A mesma frase do PC quando as músicas deixam de carregar. */
export const MENSAGEM_DE_FALHAS_SEGUIDAS = "Songs aren't loading right now. Try again in a moment.";
const MENSAGEM_DA_FALHA = "This song didn't load.";

export const usePlayer = create<PlayerState>()(
  persist(
    (set, get) => ({
  current: null,
  queue: [],
  queueIndex: 0,
  isPlaying: false,
  maquina: MAQUINA_INICIAL,
  playbackConfirmed: false,
  closing: false,
  closeGain: 1,
  expanded: false,
  tentativaDaFaixa: 0,
  repeatMode: 'off',
  shuffle: false,
  shuffleOrder: [],
  shuffleInteligente: false,
  desdeASugestao: 0,
  escutasDaSessao: null,
  sugeridas: [],
  origemDaFila: null,
  doRadio: [],
  postasAMao: [],
  saltoDaFaixa: null,
  autoplayRadio: true,
  radioActive: false,
  radioMode: 'off', radioTipo: 'musica', radioContext: [], radioOwner: null, radioStopped: false, radioError: null,
  radioListeningSession: null,
  volumeNormalization: true,
  preAmpAutomatico: false,
  crossfadeSegundos: 0,
  automix: false,
  intensidadeSmartShuffle: 'normal',
  showRewindButton: false,
  positionMs: 0,
  positionAt: Date.now(),
  durationMs: 0,
  buffering: false,
  error: null,
  sleepTimerTimeLeft: 0,
  sleepTimerEndsAt: null,
  pararNoFimDaFaixa: false,
  playbackRate: RATE_NORMAL,
  eqGanhos: PLANO,
  eqDaEscuta: null,
  eqDaJam: null,
  eqDaJamAtivo: false,
  carro: null,
  ajustesPorFaixa: {},
  padraoRate: RATE_NORMAL,
  padraoGanhos: PLANO,
  eqRecomendado: null,
  eqAtivo: false,
  downloadProgress: null,
  autoplayOnLoad: true,
  resumePositionMs: null,
  retomaDoHandoff: null,
  filaAnterior: null,
  volume: getInitialVolume(),
  _yt: null,
  activeBackend: 'resolving',

  playTrack: async (track, queue, shouldExpand, interno = false, discoveryContext, origem) => {
    // O último toque ganha: um Mix que ainda espera pela rede desiste
    // (lib/ultimaEscolha.ts).
    if (!interno) { contarEscolha(); falhasSeguidas = 0; }
    if (!interno && ouvirJuntos()) {
      contextosDaFila.clear();
      contextoAtual=null;
      await comandarJam(async s => {
        // Sem licença para mandar, tocar numa música é propô-la -- e propõe-se
        // uma, não a playlist de onde saiu: encher a fila dos outros sem
        // autorização não é sugerir, é tomar conta.
        if (decisaoDeControlo(s) === 'sugerir') { await s.sugerir(track); return; }
        await s.anunciarFaixa(track);
        // A lista vai atrás da faixa. Dar play num álbum dentro do jam tem de
        // dar o álbum, senão a sessão pára no fim da primeira música à espera
        // que alguém acrescente a seguinte à mão.
        //
        // Isto é o gesto AUTOMÁTICO, e é o que o interruptor do painel do Jam
        // desliga: tocar numa música passa a pôr essa e mais nada. Dar play
        // numa LISTA continua a pôr a lista -- isso é o pedido.
        if (!s.semearAoTocar) return;
        // Com o shuffle aceso, o resto vai baralhado: é a fila partilhada que
        // faz de percurso, e pela ordem saía sempre a mesma (lib/jam.ts).
        const resto = get().shuffle ? restoBaralhado(queue, track) : restoDaLista(queue, track);
        if (resto.length) await s.semearFila(resto);
      });
      return;
    }
    const anterior=get().current;
    // O leitor do iPhone abre no próprio toque (30/11, state/aberturaNoToque.ts):
    // antes de qualquer espera e de qualquer `set`, com esta música à vista. Sem
    // quem o abra (o PC, ou a primeira música), abre como sempre, no `set` dela.
    const abriuNoToque = !interno && shouldExpand && !get().expanded ? abrirNoToque(track) : false;
    // De onde vem a fila, decidido AGORA: o `queue` que chegou comparado com o
    // da store antes dos awaits, que a podem mudar. Ver lib/origemDaFila.ts.
    const chamada={interno,mesmaFila:!!queue&&queue===get().queue};
    const origemSeguinte=origemAoTocar(get().origemDaFila,origem,chamada);
    const listaNova=comecaListaNova(origem,chamada);
    // A fila que se deixa (9/11), lida AGORA: o `set` de baixo já lhe apaga as marcas.
    const deixada = fotoAntesDoShuffle ?? (listaNova ? fotoParaVoltar(get()) : null);
    fotoAntesDoShuffle = null;
    if (listaNova) { invalidarPedidosDoSmartShuffle(); radioRequest++; set({ radioMode: 'off', radioContext: [], radioOwner: null, radioStopped: false, radioError: null, radioActive: false }); }
    // `applyPlaybackAlternative` e o download podem demorar. O backend da
    // faixa anterior tem de se calar no proprio gesto, antes desses awaits;
    // esperar pelo efeito do componente deixava a capa nova com o som velho.
    pauseMountedSourceBeforeChange(anterior, track, get()._yt);
    // Tocar numa música abre o leitor (iPhone). As listas pedem-no com o
    // `shouldExpand`; a linha que o fazia saiu por engano num commit do
    // equalizador do PC (be71db0), e desde aí ficava só a barra de baixo
    // (João, 24/9). No PC o `expanded` não é lido.
    //
    // Abre no MESMO `set` que põe a faixa nova (2/10), e não antes das
    // esperas: aberto antes, o leitor abria com a capa da ANTERIOR e trocava a
    // meio da animação (com o recuo do skip por cima), e sem faixa nenhuma a
    // app de trás escurecia sem leitor à frente. A espera é a do mapa das
    // alternativas, que depois da primeira vez está em memória. A mesma faixa
    // não espera por nada: abre já.
    const abrir = !!shouldExpand && !get().expanded;
    if (abrir && anterior && samePlaybackSource(anterior, track)) set({ expanded: true });
    if(!interno){
      if(anterior&&trackKey(anterior)!==trackKey(track))
        registarSaltoAntesDoSom(anterior,get().playbackConfirmed,'outra');
      if(contextoAtual&&anterior&&trackKey(anterior)!==trackKey(track))
        registarSaltoDeRecomendacao(get().positionMs,anterior,get().playbackConfirmed);
      contextosDaFila.clear();
      if(discoveryContext){
        for(const item of queue?.length?queue:[track])contextosDaFila.set(trackKey(item),discoveryContext);
      }
    }
    const contextoSeguinte=discoveryContext??contextosDaFila.get(trackKey(track))??null;
    const mudou=!anterior||trackKey(anterior)!==trackKey(track);
    contextoAtual=contextoSeguinte;
    if(contextoSeguinte&&mudou)registar('recomendacao_tocada',contextoParaAnalytics(contextoSeguinte));
    // As letras começam em paralelo com a resolução do áudio, antes de abrir a capa.
    void ensureLyrics(track);
    const requestId = ++playRequestId;
    set({closing:false,closeGain:1,playbackConfirmed:false});
    faixaPedida={chave:trackKey(track),em:Date.now()};
    get()._yt?.setVolume?.(get().volume);
    // Fast path dentro do gesto do utilizador: importante para a faixa
    // restaurada, cujo iframe ja existe e pode estar sujeito a autoplay.
    const immediateControls = replayMountedSource(get().current, track, get()._yt);
    // Conta as faixas desde a ultima sugestao, para o shuffle inteligente
    // saber quando e a proxima. O `intercalarSugestao` poe isto a zero.
    set({ desdeASugestao: get().desdeASugestao + 1 });
    const originalQueue = queue && queue.length > 0 ? queue : [track];
    const index = Math.max(
      0,
      originalQueue.findIndex(
        (t) => t.source === track.source && t.sourceId === track.sourceId
      )
    );
    // Se esta fonte já falhou antes e foi encontrada uma cópia segura, usar o
    // ID aprendido sem alterar título, capa, histórico ou playlist guardada.
    // Numa sessão todos recebem o mesmo sourceId. Uma alternativa lembrada
    // só neste dispositivo não pode trocar a faixa por baixo da sincronização.
    const playableTrack = ouvirJuntos() ? track : await applyPlaybackAlternative(track).catch(() => track);
    if (requestId !== playRequestId) return;
    // Aberto no toque (1/12): a música nova só entra quando a folha assenta à vista.
    // Era este `set` (o motor a trocar de fonte, o ecrã bloqueado, os componentes
    // que leem a `current`) que, aos ~110 ms, parava a thread que desenha ~300 ms a
    // partir dos ~250 ms, com a folha quase no sítio (as medições da 7.6.0). A
    // prévia mostra a música tocada até lá; o som velho já se calou no gesto.
    if (abriuNoToque) {
      await esperarQueAssente();
      if (requestId !== playRequestId) return;
    }
    // Durante a resolução ainda se via a fila antiga. Uma procura iniciada
    // nesse intervalo também não pertence à lista que vai ser instalada.
    if (listaNova) invalidarPedidosDoSmartShuffle();
    // Ao escolher de novo a faixa restaurada do arranque, o sourceId nao
    // muda e o YouTubePlayerView nao remonta. Guardar os controlos existentes
    // permite reiniciar esse mesmo player depois de atualizar o estado.
    const reusedControls = immediateControls
      ?? replayMountedSource(get().current, playableTrack, get()._yt);
    const q = originalQueue.slice();
    if (q[index]) q[index] = playableTrack;
    // O percurso nasce com a fila, não só no primeiro Next. Uma lista nova
    // sorteia de raiz; os saltos dentro da audição mantêm a ordem percorrida.
    const shuffleOrder = get().shuffle
      ? listaNova ? novaOrdemDoShuffle(q, index, origemSeguinte) : reconciliarOrdemDoShuffle(get().shuffleOrder, q, index, origemSeguinte)
      : [];
    // O baralho do shuffle (27/11): esta já saiu desta lista.
    if (get().shuffle) marcarOuvida(chaveDoBaralho(origemSeguinte), trackKey(playableTrack), shuffleOrder.length);
    set({
      current: playableTrack,
      queue: q,
      queueIndex: index,
      shuffleOrder,
      origemDaFila: origemSeguinte,
      ...(abrir ? { expanded: true } : {}),
      // Outra lista, e a de antes tinha músicas por ouvir: fica guardada para se voltar.
      ...(listaNova && deixada && valeGuardarAFilaDeixada(
        { ...resumoDaFila(deixada.queue, deixada.origem), faltam: deixada.faltam }, resumoDaFila(q, origemSeguinte))
        ? { filaAnterior: deixada } : {}),
      // Numa lista nova, as marcas do rádio da anterior deixam de valer.
      ...(listaNova ? { doRadio: [], postasAMao: [], escutasDaSessao: null } : {}),
      error: null,
      ...posicao(0),
      durationMs: (playableTrack.durationSeconds ?? 0) * 1000,
      // Faixa nova: volta a resolver, e leva a intencao atras — quem estava a
      // ouvir e carregou em "seguinte" continua a querer ouvir. Se o motor foi
      // reaproveitado nao ha nada a carregar, por isso ja fica pronto.
      ...(reusedControls
        ? passo(transicao(get().maquina, { tipo: 'faixa-escolhida' }), 'motor-pronto')
        : passo(get().maquina, 'faixa-escolhida')),
      activeBackend: reusedControls ? get().activeBackend : 'resolving',
      downloadProgress: null,
      autoplayOnLoad: true,
      resumePositionMs: null,
    });
    // A reprodução já não conta no clique: conta quando se ouve metade, ou
    // quatro minutos, e quem mede é o `_setProgress`. Conta a `track` e não a
    // `playableTrack`, porque a cópia aprendida conta como a original.
    // Com início e fim marcados (1/12), a metade é a do que se ouve entre os dois.
    comecarEscuta(track, trackKey(playableTrack), duracaoQueConta(
      playableTrack.durationSeconds ? playableTrack.durationSeconds * 1000 : null, corteAoTocar(playableTrack)));

    // O que ESTA faixa lembra. Sem registo volta ao padrao, de proposito: o
    // ajuste de uma musica nao pode pingar para a seguinte, senao ouvias tudo
    // com o EQ que puseste numa so.
    {
      const st = get();
      // O padrão NÃO vem do que a faixa anterior deixou: velocidade das
      // Definições e EQ Flat. Era esse o bug: sem registo nada era reposto e a
      // música seguinte herdava a velocidade e o EQ da anterior.
      const aplicar = ajusteAoTocar(
        st.ajustesPorFaixa,
        chaveDaFaixa(playableTrack),
        { rate: st.padraoRate, ganhos: baseDoEq(st) },
      );
      set({ playbackRate: arredondarRate(aplicar.rate), eqGanhos: aplicar.ganhos });
      // O grafo vive dentro do frame do YouTube, que muda de video a cada
      // faixa — os ganhos tem de ser reaplicados sempre, mesmo quando sao os
      // mesmos. O atraso da tempo ao iframe de trocar de <video>.
      const ganhos = get().eqGanhos;
      setTimeout(() => { void aplicarEqNoMotor(ganhos); }, 900);
    }
  },

  replaceUnavailableTrack: (failedSourceId, replacement) => {
    const jam = ouvirJuntos();
    if (jam) {
      if (!jam.anfitriao || get().current?.sourceId !== failedSourceId) return false;
      void comandarJam(s => s.anunciarFaixa(replacement));
      return true;
    }
    let replaced = false;
    const falhada = get().current;
    set((state) => {
      // A decisao vive em `lib/playerQueue.ts` e tem teste em Node puro: o que
      // sobra aqui e so escrever o resultado na store.
      const troca = substituicaoDe(state, failedSourceId, replacement, trackKey);
      if (!troca) return {};
      replaced = true;
      return {
        ...troca,
        error: null,
        ...posicao(0),
        durationMs: (troca.current.durationSeconds ?? 0) * 1000,
        ...passo(state.maquina, 'faixa-escolhida'),
        activeBackend: 'resolving' as const,
        downloadProgress: null,
        autoplayOnLoad: true,
        resumePositionMs: null,
      };
    });
    // A substituta é a mesma música noutro upload: a escuta continua, e conta
    // como a original. Sem isto o `_setProgress` via uma faixa nova e contava
    // a substituta.
    const substituta = get().current;
    if (replaced && escuta && falhada && substituta && escuta.chave === trackKey(falhada)) {
      escuta = { ...escuta, chave: trackKey(substituta), posicaoMs: null, instante: null };
    }
    return replaced;
  },

  skipUnavailableTrack: async (failedSourceId, o) => {
    const state = get();
    if (!state.current || state.current.sourceId !== failedSourceId) return;
    if (ouvirJuntos()) {
      get().pausePlayback();
      await comandarJam(s => s.avancar(true));
      return;
    }
    if (o?.limitar) falhasSeguidas++;

    const { alvo, fila, ordem } = saltoAposFalha(
      { ...state, shuffleOrder: state.shuffle ? state._ensureShuffleOrder() : state.shuffleOrder },
      { trackKey, stepIndex, shuffleKeys: novaOrdemDoShuffle },
    );
    if (ordem !== state.shuffleOrder) set({ shuffleOrder: ordem });

    // O iPhone pára à segunda seguida (E18): sem rede, ou com o YouTube a bloquear,
    // varria a fila toda em segundos e fechava o leitor sem dizer nada. Sem nada a
    // seguir também pára, na que falhou, em vez de fechar.
    if (o?.limitar && (falhasSeguidas >= FALHAS_SEGUIDAS_NO_MAXIMO || !alvo)) {
      const motivo = falhasSeguidas >= FALHAS_SEGUIDAS_NO_MAXIMO || !state.error || /skipping/i.test(state.error)
        ? (falhasSeguidas >= FALHAS_SEGUIDAS_NO_MAXIMO ? MENSAGEM_DE_FALHAS_SEGUIDAS : MENSAGEM_DA_FALHA)
        : state.error;
      get().pararNaFalha(motivo);
      return;
    }

    if (alvo) {
      await get().playTrack(alvo, fila, false, true);
      return;
    }

    // Era a ultima faixa reproduzivel. Terminar ja, sem a chamada de rede do
    // radio automatico que deixava "Skipping..." visivel indefinidamente.
    set({
      current: null,
      queue: fila,
      queueIndex: 0,
      shuffleOrder: ordem,
      ...passo(state.maquina, 'parou-tudo'),
      error: null,
      ...posicao(0),
      durationMs: 0,
      activeBackend: 'resolving',
      downloadProgress: null,
    });
  },

  pararNaFalha: (mensagem) => {
    set({ ...passo(get().maquina, 'falhou'), error: mensagem, downloadProgress: null });
  },

  tentarDeNovo: () => {
    const { current, maquina, tentativaDaFaixa } = get();
    if (!current) return;
    falhasSeguidas = 0;
    set({
      tentativaDaFaixa: tentativaDaFaixa + 1, error: null, ...passo(maquina, 'faixa-escolhida'),
      activeBackend: 'resolving', downloadProgress: null, autoplayOnLoad: true,
    });
  },

  adoptSession: ({ track, queue, queueIndex, positionMs }) => {
    if (ouvirJuntos()) return; // O handoff pessoal não substitui a sessão partilhada.
    contarEscolha();
    radioRequest++;
    invalidarPedidosDoSmartShuffle();
    // A escuta recomeça no `_setProgress`, com o que já se ouviu no outro
    // dispositivo como ouvido: se lá passou do limiar, já contou lá. Mesmo que
    // seja a faixa que este tinha, é outra escuta.
    escuta = null;
    const q = queue.length > 0 ? queue : [track];
    const index = Math.max(0, Math.min(queueIndex, q.length - 1));
    set({
      current: track,
      queue: q,
      queueIndex: index,
      error: null,
      ...posicao(positionMs),
      durationMs: (track.durationSeconds ?? 0) * 1000,
      ...passo(get().maquina, 'faixa-escolhida'),
      activeBackend: 'resolving',
      downloadProgress: null,
      autoplayOnLoad: true,
      shuffleOrder: get().shuffle ? reconciliarOrdemDoShuffle(get().shuffleOrder, q, index) : [],
      // Os dois motores retomam por caminhos diferentes: o nativo consome o
      // `resumePositionMs` no beginPlayback, o do desktop lê o `positionMs`
      // no onReady do IFrame. Preencher os dois é o que faz o handoff cair
      // no segundo certo nas duas plataformas.
      resumePositionMs: positionMs > 1500 ? positionMs : null,
      // O PC com o leitor já criado só troca de faixa: a posição vai por aqui.
      retomaDoHandoff: retomaDoHandoff(track.sourceId, positionMs),
      // A sessão de outro aparelho não traz de onde veio a fila.
      origemDaFila: null,
      doRadio: [],
      postasAMao: [],
      escutasDaSessao: null,
      radioMode: 'off', radioContext: [], radioOwner: null, radioStopped: false,
      radioActive: false, radioError: null, radioListeningSession: null,
    });
  },

  tocarLista: async (tracks, aleatorio, inteligente = false, origem) => {
    if (tracks.length === 0) return;
    if (ouvirJuntos()) {
      const lista = aleatorio ? baralhada(tracks) : tracks;
      await comandarJam(async s => {
        // Há música a dar para toda a gente: a lista vai para a fila e não
        // interrompe nada. Carregar em Play na tua biblioteca não é motivo
        // para apagar o que os outros estavam a ouvir -- para isso toca-se
        // numa música, que continua a querer dizer "esta agora".
        if (s.temFaixa || decisaoDeControlo(s) === 'sugerir') {
          await s.semearFila(lista);
          return;
        }
        // Sessão parada, sem nada a dar: aí Play quer mesmo dizer play.
        await s.anunciarFaixa(lista[0]);
        const resto = restoDaLista(lista, lista[0]);
        if (resto.length) await s.semearFila(resto);
      });
      return;
    }
    if (aleatorio) { await get().playShuffled(tracks, inteligente, origem ?? null); return; }
    await get().playTrack(tracks[0], tracks, true, false, undefined, origem ?? null);
  },

  playShuffled: async (tracks, inteligente = false, origem = null) => {
    if (tracks.length === 0) return;
    contarEscolha();
    if (ouvirJuntos()) {
      const lista = baralhada(tracks);
      await get().playTrack(lista[0], lista, true);
      return;
    }
    // O que estava nos botões era `sort(() => Math.random() - 0.5)`: um
    // baralhamento enviesado (comparador inconsistente — o TimSort do V8
    // deixa os elementos perto de onde estavam) que além disso NÃO ligava o
    // modo aleatório do player. Resultado: o botão Shuffle e o interruptor
    // do player discordavam, e a fila ficava fisicamente desordenada face à
    // biblioteca. Agora liga-se o modo a sério e a ordem é Fisher-Yates.
    // A primeira ao acaso entre as que ainda não tocaram desta lista (27/11, o baralho).
    const start = inicioAoAcaso(tracks.map(trackKey), ouvidasDaLista(chaveDoBaralho(origem)));
    fotoAntesDoShuffle = fotoParaVoltar(get());
    // Percurso limpo: sem isto o reconcile aproveitaria a ordem da fila
    // anterior e a primeira faixa podia cair no fim do percurso.
    set({
      shuffle: true,
      shuffleOrder: [],
      shuffleInteligente: inteligente,
      // A contagem recomeça: as sugestões contam-se a partir do início desta
      // audição, não do que ficou de uma sessão anterior.
      desdeASugestao: 0,
    });
    persistShuffle(true).catch(() => {});
    persistShuffleInteligente(inteligente).catch(() => {});
    await get().playTrack(tracks[start], tracks, true, true, undefined, origem);
    // SEMEAR AQUI, e depois do `playTrack`. O botão da barra inferior
    // (`toggleShuffle`) já semeava, mas este caminho -- o Play das Liked
    // Songs e das playlists -- não: montava uma fila nova por cima da que
    // tinha sido semeada e ficava sem sugestão nenhuma. O modo dizia "smart
    // shuffle" e não entrava nada na fila até à quarta faixa, e só voltava
    // ao normal quem desligasse e ligasse outra vez o botão de baixo.
    //
    // Depois e não antes porque é o `playTrack` que monta a fila, e o
    // `semearSugestoes` semeia na fila que existe nesse momento.
    if (inteligente) void get().semearSugestoes();
  },

  playNext: (track) => {
    // NUMA SESSAO, "a seguir" tem de querer dizer a seguir. Isto mandava a
    // faixa para o FUNDO da fila partilhada, e com a fila cheia era o mesmo
    // que "adicionar" -- nao havia forma nenhuma de ouvir uma musica a seguir
    // a esta sem carregar nela e atropelar o som de toda a gente.
    if (ouvirJuntos()) { void comandarJam(s => s.sugerir(track, true)); return; }
    const { queue } = get();
    if (queue.length === 0) {
      // Sem nada a tocar, "a seguir" é agora. Passar pelo caminho normal é
      // importante: só ele resolve e arranca o áudio.
      void get().playTrack(track, [track], true);
      return;
    }
    const estado = get();
    const shuffleOrder = estado.shuffle ? estado._ensureShuffleOrder() : [];
    const novo = colocarASeguir({ ...estado, shuffleOrder }, track, trackKey);
    set({ ...novo, postasAMao: postasAMao({ ...novo, shuffle: estado.shuffle }, estado.postasAMao, [trackKey(track)], trackKey) });
  },

  addToQueue: (track) => {
    if (ouvirJuntos()) { void comandarJam(s => s.sugerir(track)); return; }
    const { queue } = get();
    if (queue.length > 0) {
      // Depois das que já se puseram à mão, e não no fim da fila (9/10).
      const estado = get();
      const shuffleOrder = estado.shuffle ? estado._ensureShuffleOrder() : [];
      const novo = colocarASeguir({ ...estado, shuffleOrder }, track, trackKey, new Set(estado.postasAMao));
      set({ ...novo, postasAMao: postasAMao({ ...novo, shuffle: estado.shuffle }, estado.postasAMao, [trackKey(track)], trackKey) });
      return;
    }
    invalidarPedidosDoSmartShuffle();
    set({
      current: track,
      queue: [track],
      queueIndex: 0,
      escutasDaSessao: null,
      postasAMao: [],
      ...passo(get().maquina, 'faixa-escolhida'),
      ...posicao(0),
      durationMs: (track.durationSeconds ?? 0) * 1000,
    });
  },

  addManyToQueue: (tracks) => {
    if (tracks.length === 0) return;
    // Num Jam cada uma é uma sugestão, pela ordem da lista.
    if (ouvirJuntos()) { void comandarJam(async (s) => { for (const t of tracks) await s.sugerir(t); }); return; }
    // Com a fila vazia, a primeira entra como o `addToQueue` a poria (pronta, sem
    // tocar); as outras juntam-se num `set` só -- uma a uma eram N escritas.
    let aJuntar = tracks;
    if (get().queue.length === 0) { get().addToQueue(tracks[0]); aJuntar = tracks.slice(1); }
    if (aJuntar.length === 0) return;
    // Como o "Add to queue" de uma só: depois das postas à mão, pela ordem.
    const estado = get();
    const shuffleOrder = estado.shuffle ? estado._ensureShuffleOrder() : [];
    const novo = porVariasNaFila({ ...estado, shuffleOrder }, aJuntar, trackKey, new Set(estado.postasAMao));
    set({ ...novo, postasAMao: postasAMao({ ...novo, shuffle: estado.shuffle }, estado.postasAMao, aJuntar.map(trackKey), trackKey) });
  },

  _sincronizarPausa: (aTocar) => {
    set({ autoplayOnLoad: aTocar });
    const { isPlaying, _yt, activeBackend } = get();
    if (isPlaying === aTocar) return;
    set(aTocar
      ? { ...requestPlay(activeBackend === 'resolving' ? null : _yt), ...passo(get().maquina, 'quer-tocar') }
      : { ...requestPause(_yt), ...passo(get().maquina, 'quer-parar') });
  },

  /**
   * O mesmo, sem a guarda -- e a guarda existe por uma razão que aqui não vale.
   *
   * O `isPlaying` é a INTENÇÃO, não "o motor está a dar som" (ver a
   * `playbackMachine`). Numa faixa que acabou sozinha a intenção continua a ser
   * "tocar", e é isso que se quer: quem estava a ouvir continua a querer ouvir.
   *
   * Só que numa sessão isso deixava o convidado parado. A faixa acabava, o
   * motor emitia `ended`, o anfitrião avançava, e a confirmação chegava ao
   * convidado com `aTocar = true` -- igual à intenção que já lá estava. O
   * `_sincronizarPausa` saía pela guarda sem mandar nada ao motor, e o arranque
   * ficava dependente de o `autoplayOnLoad` sobreviver à troca de faixa. Quando
   * não sobrevivia, ficava tudo nos 0:00 e só pausar e retomar curava -- porque
   * só uma transição verdadeira chegava a chamar `play()` no motor.
   *
   * Aqui a ordem vai sempre, mesmo que a intenção já concorde. Numa sessão a
   * confirmação do servidor é uma ORDEM, não uma opinião sobre o que já se
   * queria: quem a aplica não pode presumir nada sobre o estado do motor.
   */
  _forcarReproducao: (aTocar) => {
    set({ autoplayOnLoad: aTocar });
    const { _yt } = get();
    set(aTocar
      ? { ...requestPlay(_yt), ...passo(get().maquina, 'quer-tocar') }
      : { ...requestPause(_yt), ...passo(get().maquina, 'quer-parar') });
  },

  togglePlay: async () => {
    if (ouvirJuntos()) {
      await comandarJam(async s => { if (decisaoDeControlo(s) === 'anunciar') await s.alternarPausa(); });
      return;
    }
    const { current, isPlaying, _yt } = get();
    if (!current) return;
    // Os helpers do `playerLifecycle` fazem o efeito (play/pause no motor) e
    // tratam do `error`/`autoplayOnLoad`, mas NAO podem mandar no `isPlaying`:
    // quem manda nisso e a maquina, e o `passo` vem depois de proposito para
    // ganhar ao que eles devolvem. Sem isto a pausa nao pegava — a confirmacao
    // do motor chegava a seguir e repunha o estado anterior.
    if (isPlaying) {
      // Se o iframe ainda nao estiver pronto, a pausa tem de ficar registada
      // para o onReady nao arrancar alguns milissegundos depois.
      set({ ...requestPause(_yt), ...passo(get().maquina, 'quer-parar') });
    } else {
      // No restauro `_yt` pode ainda ser null. Antes o clique perdia-se; agora
      // fica como intencao pendente e o onReady do player chama playVideo().
      set({ ...requestPlay(_yt), ...passo(get().maquina, 'quer-tocar') });
    }
  },

  next: async (manual = true) => {
    if (manual) contarEscolha();
    // O sentido da capa: seguinte vem da direita. Antes do jam, para lá valer também.
    set({ saltoDaFaixa: { direcao: 1, em: Date.now() } });
    if (ouvirJuntos()) { await comandarJam(s => s.avancar(false)); return; }
    if (get().queue.length === 0) return;
    if(manual){
      registarSaltoAntesDoSom(get().current,get().playbackConfirmed,'seguinte');
      registarSaltoDeRecomendacao(get().positionMs,get().current,get().playbackConfirmed);
    }

    // SHUFFLE INTELIGENTE: de quatro em quatro faixas entra uma que nao esta
    // na fila, relacionada com o que se anda a ouvir. Sai daqui e nao do
    // percurso do shuffle de proposito — a sugestao ENTRA na fila, para
    // aparecer na lista e se poder saltar ou guardar como qualquer outra.
    //
    // Se a rede falhar nao acontece nada: cai no shuffle normal. Uma
    // funcionalidade de descoberta nao pode partir a reproducao.
    if (deveSugerir(modoDeShuffle(get().shuffle, get().shuffleInteligente), get().desdeASugestao, intervaloDasSugestoes(get()))) {
      // NAO SE ESPERA POR ISTO. Era `await`, e era a resposta a pergunta "porque
      // e que o botao de seguinte demora": a sugestao e uma ida a rede -- duas
      // consultas ao Supabase mais uma pesquisa no YouTube -- e acontecia de
      // quatro em quatro faixas ANTES de a musica sequer mudar. O utilizador
      // carregava e ficava a olhar para a faixa antiga enquanto a app procurava
      // uma sugestao para dali a umas musicas.
      //
      // A sugestao entra na fila para uma posicao mais a frente: nao ha razao
      // nenhuma para ela travar a faixa que se quer ouvir AGORA. Vai para tras
      // e insere-se na fila que existir quando chegar.
      //
      // FALHAR REPOE O CONTADOR NA MESMA. Sem isto, a partir do primeiro
      // falhanco a condicao ficava verdadeira para sempre e CADA mudanca de
      // faixa ia a rede, que tem quota diaria.
      // DEPOIS de a faixa mudar, e nao ao mesmo tempo.
      //
      // Correr isto em paralelo com o avanco reintroduzia a corrida que o
      // comentario mais abaixo descreve: a sugestao inseria-se na fila e o
      // `playTrack`, que recebe a fila por argumento, gravava a copia ANTIGA
      // por cima -- a sugestao desaparecia sem deixar rasto. O atraso poe-na
      // depois de tudo assentar, e a insercao ja usa a fila que existir nessa
      // altura.
      //
      // Dois segundos nao custam nada a uma descoberta que so vai tocar dali a
      // umas faixas, e custam tudo se estiverem a travar o botao de seguinte.
      const sessaoDaSugestao = sessaoDoSmartShuffle();
      setTimeout(() => {
        if (!sessaoDoSmartShuffleValida(sessaoDaSugestao)) return;
        void get().intercalarSugestao().then((entrou) => {
          if (!entrou && sessaoDoSmartShuffleValida(sessaoDaSugestao)) set({ desdeASugestao: 0 });
        });
      }, ATRASO_DA_SUGESTAO_MS);
    }

    // A FILA LÊ-SE AQUI, DEPOIS DA SUGESTÃO, e não no início da função.
    //
    // Isto era o bug que fazia o shuffle inteligente calar-se depois das
    // primeiras faixas semeadas: o `intercalarSugestao` mete uma faixa na
    // fila e a chave dela no percurso, mas quem estivesse com a cópia de
    // ANTES via um percurso que já a conhecia e uma fila que ainda não. Duas
    // consequências, as duas más:
    //
    //  - o `stepIndex` procurava a chave nessa fila velha, não a encontrava
    //    e devolvia `null` -- a sugestão era saltada, e ia-se parar ao rádio
    //    do fim da fila como se o percurso tivesse acabado;
    //  - e o `playTrack` recebe a fila por argumento e GRAVA-A por cima da
    //    que está na loja, portanto apagava a sugestão que acabara de
    //    entrar. Nunca chegava a aparecer no "Up next".
    //
    // As semeadas no arranque sobreviviam porque entram pelo `toggleShuffle`
    // e pelo `playShuffled`, fora daqui -- daí parecer que o modo funcionava
    // duas ou três vezes e desistia.
    const { queue, queueIndex, repeatMode, shuffle, playTrack } = get();

    // Fim da fila: em vez de silêncio, o rádio. Normalmente já estendeu a
    // fila em antecipação (useAutoplayRadio) e nem se chega aqui; isto é a
    // rede de segurança para quando a rede foi lenta. Não recursa em ciclo:
    // se estender, a fila cresceu e a chamada seguinte encontra faixa; se
    // não estender, pára.
    const stopOrRadio = async () => {
      if (await get().extendQueueWithRadio()) {
        await get().next(false);
        return;
      }
      set(passo(get().maquina, 'quer-parar'));
    };

    // Shuffle: seguir o percurso materializado, não sortear.
    //
    // O que estava aqui antes sorteava um índice diferente do atual a cada
    // chamada. Isso repete faixas antes de tocar as outras todas — numa fila
    // de 20, ouvir as 20 sem repetição era praticamente impossível.
    if (shuffle && queue.length > 1) {
      const order = get()._ensureShuffleOrder();
      const target = saltarAteTocavel(queue, queueIndex, (i) => stepIndex(order, queue, i, 1), podeTocarAgora);
      if (target !== null) {
        await playTrack(queue[target], queue, false, true);
        return;
      }
      // Percurso esgotado: com repeat "all" baralha-se outra vez (como a
      // Spotify) em vez de repetir a mesma ordem.
      if (repeatMode === 'all') {
        // Com o Smart Shuffle, cada volta traz sugestões NOVAS (3/12, "only 3 to 4
        // songs show and just stay on repeat"): as da volta que acabou saem da fila
        // (a lista é a da pessoa; quem gostou de uma guardou-a), a que toca fica, e
        // semeiam-se outras na ordem nova. Sem isto, numa lista curta voltavam as
        // mesmas, e as sugestões passavam a fazer parte da lista para sempre.
        let filaDaVolta = queue;
        let indiceDaVolta = queueIndex;
        const inteligente = get().shuffleInteligente;
        if (inteligente) {
          const sugeridas = new Set(get().sugeridas);
          const atualK = queue[queueIndex] ? trackKey(queue[queueIndex]) : null;
          const semSugestoes = queue.filter((t) => trackKey(t) === atualK || !sugeridas.has(trackKey(t)));
          if (semSugestoes.length > 1 && semSugestoes.length < queue.length) {
            filaDaVolta = semSugestoes;
            indiceDaVolta = Math.max(0, semSugestoes.findIndex((t) => trackKey(t) === atualK));
            set({ queue: filaDaVolta, queueIndex: indiceDaVolta });
          }
        }
        // E não começa pelas que acabaram de tocar (`afastarAsUltimas`).
        const fresh = afastarAsUltimas(novaOrdemDoShuffle(filaDaVolta, indiceDaVolta), order);
        set({ shuffleOrder: fresh });
        const first = saltarAteTocavel(filaDaVolta, indiceDaVolta, (i) => stepIndex(fresh, filaDaVolta, i, 1), podeTocarAgora);
        if (first !== null) {
          await playTrack(filaDaVolta[first], filaDaVolta, false, true);
          if (inteligente) {
            const sessaoDaVolta = sessaoDoSmartShuffle();
            setTimeout(() => {
              if (sessaoDoSmartShuffleValida(sessaoDaVolta)) void get().semearSugestoes();
            }, ATRASO_DA_SUGESTAO_MS);
          }
          return;
        }
      }
      await stopOrRadio();
      return;
    }

    // Sem rede, passa por cima do que não está no telemóvel (com rede, é a
    // seguinte, e com repeat "all" dá a volta).
    const alvo = saltarAteTocavel(queue, queueIndex, passoLinear(queue.length, 1, repeatMode === 'all'), podeTocarAgora);
    if (alvo !== null) await playTrack(queue[alvo], queue, false, true);
    else await stopOrRadio();
  },

  prev: async () => {
    contarEscolha();
    // O sentido da capa: anterior vem da esquerda. Um "anterior" que só recomeça
    // a faixa não muda a capa, e a marca caduca sozinha (`janelaDoSaltoMs`).
    set({ saltoDaFaixa: { direcao: -1, em: Date.now() } });
    if (ouvirJuntos()) {
      // A mesma regra de sempre primeiro: passados 3 s, "anterior" recomeça.
      if (get().positionMs > 3000) { await get().seekTo(0); return; }
      let recuou = false;
      await comandarJam(async s => { recuou = await s.recuar(); });
      // Sem percurso (entrou a meio) ou sem licença para mandar: recomeça,
      // que era o que fazia sempre.
      if (!recuou) await get().seekTo(0);
      return;
    }
    const { queue, queueIndex, repeatMode, playTrack, positionMs, seekTo, current } = get();
    // Recomeçar é voltar ao início marcado (1/12, lib/corteDaFaixa.ts): é lá
    // que a música começa. Os 3 s contam-se a partir dele.
    const inicio = inicioEmMs(corteAoTocar(current));
    // Comportamento standard (Spotify/Apple Music): com mais de 3s de
    // reprodução, "anterior" recomeça a faixa atual em vez de recuar na fila.
    if (positionMs > inicio + 3000) {
      await seekTo(inicio);
      return;
    }
    // Com shuffle, "anterior" volta pelo caminho por onde veio — impossível
    // enquanto a ordem era sorteada a cada salto.
    if (get().shuffle && queue.length > 1) {
      const order = get()._ensureShuffleOrder();
      const target = saltarAteTocavel(queue, queueIndex, (i) => stepIndex(order, queue, i, -1), podeTocarAgora);
      if (target !== null) {
        await playTrack(queue[target], queue, false, true);
        return;
      }
      if (repeatMode === 'all') {
        // A última do percurso que se possa tocar (com rede, é a última).
        for (let k = order.length - 1; k >= 0; k--) {
          const i = queue.findIndex((t) => trackKey(t) === order[k]);
          if (i >= 0 && podeTocarAgora(queue[i])) { await playTrack(queue[i], queue, false, true); return; }
        }
      }
      // Sem anterior, recomeça (3/10): o botão não fica morto na primeira.
      await seekTo(inicio);
      return;
    }
    const alvo = saltarAteTocavel(queue, queueIndex, passoLinear(queue.length, -1, repeatMode === 'all'), podeTocarAgora);
    // Na primeira faixa não há para onde recuar: recomeça-a, como o Apple
    // Music (3/10). O botão estava apagado e a primeira música nunca se
    // recomeçava por ele, nem passados 3 s.
    if (alvo !== null) await playTrack(queue[alvo], queue, false, true);
    else await seekTo(inicio);
  },

  prepararFecho: async () => {
    const s = ouvirJuntos();
    if (!s) return true;
    try { return await s.sairAoFechar(); } catch { s.avisarErro(); return false; }
  },

  close: async () => {
    if (!await get().prepararFecho()) return;
    set({ filaAnterior: null });
    contarEscolha();
    invalidarPedidosDoSmartShuffle();
    ++playRequestId; // Respostas de uma resolução antiga não reabrem o player.
    radioRequest++;
    // Parar o áudio ANTES de desmontar o player (com staysActiveInBackground
    // a media podia continuar a tocar mesmo depois de fechar o ecrã).
    get()._yt?.pause();
    set({
      closing: false, closeGain: 1,
      current: null,
      queue: [],
      queueIndex: 0,
      escutasDaSessao: null,
      radioListeningSession: null, radioMode: 'off', radioContext: [], radioOwner: null, radioStopped: false, radioError: null, radioActive: false,
      ...passo(get().maquina, 'parou-tudo'),
      expanded: false,
      ...posicao(0),
      durationMs: 0,
      error: null,
      activeBackend: 'resolving',
    });
    contextosDaFila.clear();
    contextoAtual=null;
  },

  setAutoplayRadio: (v) => set({ autoplayRadio: v }),

  startRadio: async (daMusica = false, tipo: TipoDeRadio = 'musica') => {
    const before = get(), current = before.current;
    if (!current || before.radioMode === 'preparing' || ouvirJuntos() || seguindoAmigo() || useConnectivity.getState().offline) return false;
    const request = ++radioRequest, owner = donoDoSmartShuffle(), playbackRequest = playRequestId;
    // O Radio parte SEMPRE da música que está a tocar (16/10). A pastilha
    // partia dos artistas mais ouvidos na sessão, com a música atual só como
    // recurso: um amigo do João que tinha ouvido funk brasileiro ligou-o num
    // rap do DaBaby e recebeu funk. A sessão continua a ensinar, mas só o que
    // se ouve DEPOIS de o ligar (a sessão recomeça ao ligar; `ancorasDoRadio`).
    void daMusica;
    const context = [current];
    const past = before.shuffle && before.shuffleOrder.length
      ? before.shuffleOrder.slice(0, Math.max(0,before.shuffleOrder.indexOf(trackKey(current))))
        .map(key => before.queue.find(t=>trackKey(t)===key)).filter((t): t is Track => !!t)
      : before.queue.slice(0,before.queueIndex);
    set({ radioMode: 'preparing', radioError: null });
    const valid = () => request === radioRequest && playbackRequest === playRequestId && get().current === current && get().queue === before.queue
      && get().radioMode === 'preparing' && donoDoSmartShuffle() === owner && !ouvirJuntos() && !seguindoAmigo() && !useConnectivity.getState().offline;
    try {
      const [discovered, ouvidas, memoria] = await Promise.all([
        chavesDasDescobertasRecentes(owner), identidadesOuvidas(), lerMemoriaDoRadioGuardada(),
      ]);
      if (!valid()) return false;
      // O que os últimos Radios desta semente levaram (as tuas também) vai para o
      // fim: ligar outra vez traz outras (16/11, lib/radioSemRepetir.ts).
      const semente = tipo === 'mix' ? 'mix' : trackKey(current);
      const evitar = aEvitar(memoria, semente);
      const comMemoria = new Set([...discovered, ...evitar]);
      const heard = before.radioListeningSession?.owner === owner ? before.radioListeningSession.tracks : [];
      // Like this substitui Up next. Essas sugestões ainda podem servir;
      // excluem-se a música atual e o percurso que já se ouviu.
      const excluir = [...(tipo === 'mix' ? before.queue : [...past, current]), ...heard];
      // O Mix (18/10) parte de tudo o que se ouve, e não desta música.
      let lote: Track[] = [];
      if (tipo === 'mix') lote = await loteDaMix(12, excluir, comMemoria, ouvidas);
      else {
        // Um lote já mostrado fica na memória de sugestões. Uma nova escolha
        // explícita pode reutilizá-lo, sempre com a mesma música como âncora.
        const tentativas = tentativasDoRadio([
          { sementes: context, semMemoria: false },
          { sementes: context, semMemoria: true },
          { sementes: context, semMemoria: true, comRepetidas: true },
        ], trackKey);
        for (const tentativa of tentativas) {
          // "Sem memória" é sem a das sugestões de toda a app; a desta semente fica sempre.
          lote = filterSuggestions(await fetchRadioTracks([...tentativa.sementes], excluir, 12,
            tentativa.semMemoria ? evitar : comMemoria, tentativa.comRepetidas ? 'automatic' : 'session', ouvidas));
          if (!valid()) return false;
          if (lote.length) break;
        }
      }
      if (!valid()) return false;
      // Ao ligar, só um lançamento do artista desta música: os da sessão de
      // antes (outro género, às vezes) não são deste Radio. O Mix não é desta
      // música: sem lançamento ao ligar.
      const comNovo = tipo === 'mix' ? { lote, marcar: undefined } : await comLancamentoNovo(lote, context, [],
        crivoDoLancamento(excluir, lote, discovered, ouvidas, () => false));
      // Quase o mesmo lote da última vez (uma semente com poucas parecidas): baralha-se antes de espalhar os artistas.
      const tracks = espalharArtistas(naoRepetir(comNovo.lote, ultimoLote(memoria, semente), trackKey),
        (t) => chaveDeArtista(displayArtist(t)), [chaveDeArtista(displayArtist(current))]);
      if (!valid()) return false;
      if (!tracks.length) { set({ radioMode: 'off', radioStopped: true, radioError: 'No related music found for this session. Your queue is unchanged.' }); return false; }
      lembrarLoteDoRadio(semente, tracks);
      invalidarPedidosDoSmartShuffle();
      // Preservar o percurso passado e a faixa atual; substituir só Up next.
      const queue = [...past, current, ...tracks];
      const discovery = contextoDoRadioAutomatico();
      for (const track of tracks) contextosDaFila.set(trackKey(track),discovery);
      set({ queue, queueIndex: past.length, radioMode: 'on', radioTipo: tipo, radioContext: context, radioOwner: owner,
        radioListeningSession: null,
        radioStopped: false, radioActive: true, radioError: null, doRadio: tracks.map(trackKey),
        shuffle: false, shuffleInteligente: false, shuffleOrder: [], repeatMode: 'off', sugeridas: [] });
      comNovo.marcar?.();
      void chavesDaBiblioteca().then(known=>registarSugestoesGuardadas(owner,tracks.filter(t=>!chavesDaFaixaSugerida(t).some(k=>known.has(k))))).catch(()=>{});
      return true;
    } catch {
      if (valid()) set({ radioMode: 'off', radioStopped: true, radioError: "Couldn't start Radio. Your queue is unchanged. Try again." });
      return false;
    } finally {
      if (request === radioRequest && get().radioMode === 'preparing') set({ radioMode: 'off' });
    }
  },

  stopRadio: () => { radioRequest++; set({ radioMode: 'off', radioStopped: true, radioError: null }); },

  tocarMusica: async (track, lista, shouldExpand, discoveryContext, origem) => {
    // O Radio ligado é um MODO e fica ligado (7/10, pedido do João: "algo
    // toggleable no player" em vez de uma opção nas Definições): é a pastilha
    // do Up next. Num Jam conta o Radio da sala.
    const jam = ouvirJuntos();
    const comRadio = jam ? jam.radio?.ligado === true : get().radioMode !== 'off';
    // Sem rede o Radio não arranca; a seguir um amigo, tocar noutra música
    // deixa de o seguir e é o caminho de sempre que trata disso.
    if (!comRadio || useConnectivity.getState().offline || seguindoAmigo()) {
      return get().playTrack(track, lista, shouldExpand, false, discoveryContext, origem);
    }
    // O tipo de Radio que estava ligado: o Mix continua Mix depois desta música.
    const tipo = get().radioTipo;
    // Só esta música: o resto da lista não vai atrás (nem para a fila do Jam,
    // que o Radio da sala continua a encher).
    await get().playTrack(track, [track], shouldExpand, false, discoveryContext, origem);
    if (jam) return;
    // O `playTrack` de uma lista nova desligou-o; volta a partir desta. O
    // `startRadio` confirma ele próprio que a música ainda é esta (outro toque
    // entretanto muda o pedido e ele desiste).
    if (get().radioMode === 'off') await get().startRadio(true, tipo);
  },

  setVolumeNormalization: (v) => set({ volumeNormalization: v }),
  // O PC reaplica aqui (o nó `margem` do grafo); o iPhone, no efeito do motor que lê isto.
  setPreAmpAutomatico: (v) => {
    definirPreAmpAutomatico(v);
    set({ preAmpAutomatico: v });
    void aplicarEqNoMotor(ganhosEmVigor(get()));
  },

  extendQueueWithRadio: async () => {
    if (ouvirJuntos() || seguindoAmigo()) return false;
    const { autoplayRadio, current, queue, queueIndex, repeatMode, radioMode, radioStopped, radioContext, radioOwner, radioTipo } = get();
    if (radioMode === 'preparing' || radioStopped) return false;
    if (
      radioMode === 'on' ? !current || repeatMode !== 'off' || get().upcomingQueue().length > 3
        : !shouldExtendWithRadio(autoplayRadio, !!current, get().upcomingQueue().length, repeatMode)
    ) {
      return false;
    }
    // Duas idas à rede em simultâneo (o efeito de antecipação e o `next()`
    // disparam quase ao mesmo tempo) duplicavam as faixas na fila.
    if (radioInFlight) return false;
    radioInFlight = true;
    try {
      // A mesma memória de 30 dias do Smart Shuffle (28/9): sem ela o rádio
      // repunha sempre as mesmas novas no fim de cada lista.
      const dono = donoDoSmartShuffle();
      // Ao abrir a app a conta ainda não foi lida: espera-se por ela em vez de
      // desligar o Radio que vinha da sessão anterior.
      if (radioMode === 'on' && !dono) return false;
      if (radioMode === 'on' && dono !== radioOwner) { get().stopRadio(); return false; }
      const request = radioRequest;
      const [jaDescobertas, ouvidas] = await Promise.all([chavesDasDescobertasRecentes(dono), identidadesOuvidas()]);
      // O Radio aprende com a sessão (5/10, `ancorasDoRadio`): as âncoras de
      // quando se ligou são o núcleo, o que se ouve até ao fim pesa a favor e o
      // que se salta cedo pesa contra. O autoplay do fim da fila é o de sempre
      // (o da 4.1.4, também com o Smart Shuffle).
      const ancoras = radioMode === 'on'
        ? ancorasDoRadio(radioContext, get().radioListeningSession, dono, displayArtist, chaveDeArtista)
        : { sementes: radioSeeds(queue, queueIndex), evitar: new Set<string>() };
      const seeds = ancoras.sementes;
      if (!seeds.length) return false;
      // O Radio não acaba (5/10): com o lote vazio, tenta outras sementes em
      // vez de deixar a fila parar (ver `tentativasDoRadio`). 15/10: primeiro
      // caminha COM a memória (o que se ouviu, as últimas que tocaram), depois
      // larga-a, e só no fim aceita repetidas -- as ouvidas há mais tempo. O
      // autoplay do fim da fila fica com uma tentativa, que já acaba assim (sem
      // o Flow geral desde 15/10: ver api/radio.ts).
      const daSessao = radioMode === 'on'
        ? radioSessionSeeds(get().radioListeningSession, dono, current!, displayArtist, chaveDeArtista) : [];
      const daFila = radioSeeds(queue, queueIndex);
      const tentativas: TentativaDoRadio<Track>[] = radioMode !== 'on' ? [{ sementes: seeds, semMemoria: false }] : tentativasDoRadio([
        { sementes: seeds, semMemoria: false },
        { sementes: daSessao, semMemoria: false },
        { sementes: daFila, semMemoria: false },
        { sementes: seeds, semMemoria: true },
        { sementes: daSessao, semMemoria: true },
        { sementes: daFila, semMemoria: true },
        { sementes: seeds, semMemoria: true, comRepetidas: true },
      ], trackKey);
      const doArtistaEvitado = (t: Track) => ancoras.evitar.has(chaveDeArtista(displayArtist(t)));
      let tracks: Track[] = [];
      // O Mix (18/10): o lote seguinte da roda dos teus artistas. Não caminha
      // pelas sementes desta música -- não é dela.
      const doMix = radioMode === 'on' && radioTipo === 'mix';
      if (doMix) {
        tracks = (await loteDaMix(12, [...queue, ...(get().radioListeningSession?.owner === dono ? get().radioListeningSession!.tracks : [])], jaDescobertas, ouvidas))
          .filter((x) => !doArtistaEvitado(x));
      }
      for (let i = 0; !doMix && i < tentativas.length; i++) {
        const t = tentativas[i];
        // A última do Radio pede como o autoplay: no fim aceita repetidas.
        tracks = filterSuggestions(await fetchRadioTracks([...t.sementes], queue, radioMode === 'on' ? 12 : undefined,
          t.semMemoria ? new Set<string>() : jaDescobertas, radioMode === 'on' && !t.comRepetidas ? 'session' : 'automatic', ouvidas))
          .filter((x) => !doArtistaEvitado(x));
        if (tracks.length && i > 0) registarNaFila(`radio: the usual seeds ran dry, kept going (try ${i + 1})`);
        if (tracks.length || get().queue !== queue || request !== radioRequest) break;
      }
      // Um lançamento novo de um artista que se está a ouvir (16/10).
      const daSessaoOuvida = get().radioListeningSession?.owner === dono ? get().radioListeningSession!.tracks : [];
      const comNovo = doMix ? { lote: tracks, marcar: undefined } : await comLancamentoNovo(tracks, seeds, daSessaoOuvida,
        crivoDoLancamento(queue, tracks, jaDescobertas, ouvidas, doArtistaEvitado));
      tracks = comNovo.lote;
      // Sem o mesmo artista colado, também contra o fim da fila que já lá está.
      tracks = espalharArtistas(tracks, (t) => chaveDeArtista(displayArtist(t)),
        queue.slice(-3).map((t) => chaveDeArtista(displayArtist(t))));
      if(useConnectivity.getState().offline||get().queue!==queue||ouvirJuntos()||seguindoAmigo()||donoDoSmartShuffle()!==dono||request!==radioRequest
        ||(radioMode === 'on' ? get().radioMode !== 'on' : !get().autoplayRadio || get().radioStopped || get().radioMode !== 'off'))return false;
      if (tracks.length === 0) return false;

      // A fila pode ter mudado enquanto isto foi à rede — reler o estado,
      // nunca usar o que foi capturado no início.
      const live = get();
      const merged = [...live.queue, ...tracks];
      const contexto=contextoDoRadioAutomatico();
      for(const track of tracks)contextosDaFila.set(trackKey(track),contexto);
      set({
        queue: merged,
        radioActive: true,
        radioError: null,
        // Estas não vieram da lista: o Now Playing diz "From Radio" nelas.
        doRadio: [...live.doRadio, ...tracks.map((t) => trackKey(t))].slice(-200),
        shuffleOrder: live.shuffle
          ? reconciliarOrdemDoShuffle(live.shuffleOrder, merged, live.queueIndex)
          : [],
      });
      comNovo.marcar?.();
      registar('recomendacao_mostrada',{...contextoParaAnalytics(contexto),quantidade:tracks.length});
      // As novas (fora da biblioteca) entram na memória, como uma sugestão do
      // Smart Shuffle: nem ele nem o rádio as trazem outra vez durante 30 dias.
      const daBiblioteca = await chavesDaBiblioteca();
      await registarSugestoesGuardadas(dono, tracks.filter((t) =>
        !chavesDaFaixaSugerida(t).some((chave) => daBiblioteca.has(chave))));
      return true;
    } catch {
      return false;
    } finally {
      radioInFlight = false;
    }
  },

  upcomingQueue: () => {
    const { queue, queueIndex, shuffle, shuffleOrder } = get();
    if (queue.length === 0) return [];
    if (!shuffle || shuffleOrder.length === 0) {
      return queue
        .slice(queueIndex + 1)
        .map((track, i) => ({ track, index: queueIndex + 1 + i }));
    }
    return upcomingIndexes(shuffleOrder, queue, queueIndex).map((index) => ({
      track: queue[index],
      index,
    }));
  },

  _ensureShuffleOrder: () => {
    const { queue, queueIndex, shuffleOrder } = get();
    const order = reconciliarOrdemDoShuffle(shuffleOrder, queue, queueIndex);
    set({ shuffleOrder: order });
    return order;
  },

  proximaFaixa: () => proximaFaixa(ouvirJuntos(), get().peekNextTrack),
  proximaFaixaParaOMotor: () => (get().pararNoFimDaFaixa ? null : get().proximaFaixa()),

  proximasFaixas: (quantas) => {
    // Numa sessão manda a fila partilhada; fora dela, a pessoal com o shuffle.
    const sessao = ouvirJuntos();
    const seguintes = sessao
      ? sessao.fila.map((item) => item.track)
      : get().upcomingQueue().map((u) => u.track);
    return faixasParaAdiantar(get().proximaFaixa(), seguintes, get().current?.sourceId ?? null, quantas);
  },

  peekNextTrack: () => {
    const { queue, queueIndex, repeatMode, shuffle, shuffleOrder } = get();
    if (queue.length === 0) return null;
    // Repeat "one" volta à mesma faixa: já está em cache, nada a pré-carregar.
    if (repeatMode === 'one') return null;

    if (shuffle && queue.length > 1) {
      // Sem percurso ainda (shuffle acabado de ligar sem nenhum salto), não
      // se adivinha — gerar aqui daria uma ordem diferente da que o `next()`
      // vai usar, e pré-carregava-se a faixa errada.
      if (shuffleOrder.length === 0) return null;
      const target = saltarAteTocavel(queue, queueIndex, (i) => stepIndex(shuffleOrder, queue, i, 1), podeTocarAgora);
      // Fim do percurso com repeat "all": vai baralhar outra vez, é
      // imprevisível por definição. Melhor não pré-carregar nada.
      return target !== null ? queue[target] : null;
    }

    const alvo = saltarAteTocavel(queue, queueIndex, passoLinear(queue.length, 1, repeatMode === 'all'), podeTocarAgora);
    return alvo !== null ? queue[alvo] : null;
  },

  ajustarSessaoSemRede: () => {
    const { queue, queueIndex, current, isPlaying } = get();
    if (isPlaying || !current || !podeTocarSemRede || !useConnectivity.getState().offline) return false;
    const i = primeiraTocavelAoRestaurar(queue, queueIndex, podeTocarAgora);
    if (i === null) return false;
    const faixa = queue[i];
    set({
      current: faixa, queueIndex: i, positionMs: 0, resumePositionMs: null, error: null,
      durationMs: Math.max(0, (faixa.durationSeconds ?? 0) * 1000),
    });
    return true;
  },

  seekTo: async (ms, interno = false) => {
    if (!interno && ouvirJuntos()) {
      await comandarJam(async s => { if (decisaoDeControlo(s) === 'anunciar') await s.procurar(ms); });
      return;
    }
    const { current, _yt, durationMs, activeBackend } = get();
    if (!current) return;
    const clamped = Math.max(0, Math.min(ms, durationMs));
    set(posicao(clamped));
    // Numa confirmação Jam recebida durante a troca, estes controlos ainda
    // podem ser da faixa anterior. A retoma guardada alinha a nova ao carregar.
    if (!(interno && activeBackend === 'resolving')) _yt?.seek(clamped);
  },

  setExpanded: (v) => set({ expanded: v }),
  setRepeatMode: (m) => set({ repeatMode: m }),
  cycleRepeat: () =>
    set((s) => ({
      repeatMode: s.repeatMode === 'off' ? 'all' : s.repeatMode === 'all' ? 'one' : 'off',
    })),
  // Ligar o shuffle gera o percurso de raiz (com a faixa atual à cabeça);
  // desligar deita-o fora, para a próxima vez começar limpo.
  setShuffle: (v) => {
    ++mudancasDoShuffle;
    if (!v) invalidarPedidosDoSmartShuffle();
    set((s) => ({
      shuffle: v,
      shuffleOrder: v ? novaOrdemDoShuffle(s.queue, s.queueIndex) : [],
    }));
  },
  /** O botão cicla off → normal → inteligente → off. */
  toggleShuffle: () => {
    const mudanca = ++mudancasDoShuffle;
    const atual = get();
    const seguinte = proximoModo(modoDeShuffle(atual.shuffle, atual.shuffleInteligente));
    const ligado = seguinte !== 'off', inteligente = seguinte === 'inteligente';
    if (!ligado) invalidarPedidosDoSmartShuffle();
    // Normal → inteligente conserva o percurso; o botão publica os dois
    // estados juntos antes de guardar preferências ou procurar sugestões.
    set({ shuffle: ligado, shuffleInteligente: inteligente,
      shuffleOrder: !ligado ? [] : atual.shuffle && atual.shuffleOrder.length
        ? atual.shuffleOrder : novaOrdemDoShuffle(atual.queue, atual.queueIndex) });
    const sessao = sessaoDoSmartShuffle();
    const depoisDePintar = () => {
      if (mudanca !== mudancasDoShuffle || sessao.dono !== donoDoSmartShuffle()
        || get().shuffle !== ligado || get().shuffleInteligente !== inteligente) return;
      persistShuffle(ligado).catch(() => {});
      persistShuffleInteligente(inteligente).catch(() => {});
      if (inteligente && sessaoDoSmartShuffleValida(sessao)) void get().semearSugestoes();
    };
    // Caches e sugestões podem resolver numa cadeia de microtasks. Dar um
    // frame ao botão antes desse trabalho torna o toque visível primeiro.
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(depoisDePintar, 0));
    else setTimeout(depoisDePintar, 0);
  },

  /**
   * Mete VARIAS sugestoes na fila de uma vez, espalhadas pelo que vem a
   * seguir. E o que faz ligar o modo ter efeito visivel.
   *
   * Espalhadas e nao todas juntas: tres seguidas fariam a playlist parecer
   * outra. Vao de tres em tres faixas, que e o mesmo ritmo com que entram
   * depois.
   */
  semearSugestoes: async () => {
    const { queue, sugeridas } = get();
    if (queue.length === 0) return 0;
    const pedido = iniciarPedidoDoSmartShuffle();
    if (!pedido) return 0;
    const { dono } = pedido;
    try {
      const contexto = contextoParaSmartShuffle(get());
      if (contexto.length === 0) return 0;
      const naFila = new Set(queue.map((t) => trackKey(t)));
      const [bloqueadas, perfil] = await Promise.all([
        chavesBloqueadasNoSmartShuffle(dono),
        lerPerfilDeRecomendacoes(),
      ]);
      if (!sessaoDoSmartShuffleValida(pedido) || pedidoDoSmartShuffle !== pedido) return 0;
      // A mesma música noutro upload também conta como já estando na fila.
      for (const t of queue) for (const chave of chavesDaFaixaSugerida(t)) bloqueadas.add(chave);
      const proveniencias = new Map<string, Proveniencia>();
      const candidatas = await candidatasParaDescoberta(
        contexto, naFila, new Set([...sugeridas, ...bloqueadas]),
        // Mais fundo e mais largo, e e isto que corrige o "aparecem sempre as
        // mesmas".
        //
        // Estava a usar os valores por omissao: DOIS alvos, tirados apenas das
        // ultimas tres faixas ouvidas. Dentro de uma playlist essas tres sao
        // quase sempre do mesmo mundo, portanto os dois alvos eram sempre os
        // mesmos, os vizinhos deles eram sempre os mesmos, e a lista de onde
        // se escolhe era sempre a mesma meia duzia. O `sugeridas` evitava o
        // repetido exacto; nao evitava o poco ser raso.
        //
        // Quatro alvos e o que a descoberta ja usa. Nesta sessao, as faixas
        // realmente ouvidas escolhem as ancoras; o perfil global ajuda a
        // ordenar os semelhantes sem trocar o ambiente actual.
        POR_SUGESTAO, ALVOS_DA_SUGESTAO, perfil.escutas, undefined, perfil.externos, 'estrito',
        proveniencias,
      );
      if (!sessaoDoSmartShuffleValida(pedido) || pedidoDoSmartShuffle !== pedido) return 0;
      if (candidatas.length === 0) {
        // Sem rasto, um Smart Shuffle que não sugere nada parecia avariado (26/9).
        registarNaFila(`smart shuffle: nothing to suggest for ${contexto.map((t) => displayArtist(t)).join(', ')}`);
        return 0;
      }

      // Pela pontuação e só as de confiança: sem nenhuma, não entra nada.
      const filtradas=ordenarSugestoes(candidatas, proveniencias, contexto)
        .filter((t) => !foiSugeridaRecentemente(chavesDaFaixaSugerida(t), bloqueadas));
      const quantas = Math.min(3, filtradas.length);
      let fila = [...get().queue];
      let ordem = [...get().shuffleOrder];
      const novas: string[] = [];
      const escolhidas: Track[] = [];
      const base = get().queueIndex;
      // O mesmo ritmo das sugestões uma a uma: o da intensidade escolhida.
      const intervalo=intervaloDasSugestoes(get());
      const contextoDaSugestao=contextoDoSmartShuffle();

      for (let i = 0; i < quantas; i++) {
        const t = filtradas[i];
        const chave = trackKey(t);
        const identidades = chavesDaFaixaSugerida(t);
        if (!chave || fila.some((q) => trackKey(q) === chave
          || chavesDaFaixaSugerida(q).some(k => identidades.includes(k)))
          || foiSugeridaRecentemente(identidades, bloqueadas)) continue;
        const posicao = Math.min(base + 1 + (i + 1) * intervalo, fila.length);
        fila = [...fila.slice(0, posicao), t, ...fila.slice(posicao)];
        if (ordem.length > 0) {
          const actual = fila[base] ? trackKey(fila[base]) : null;
          const onde = actual ? ordem.indexOf(actual) : -1;
          const alvo = onde >= 0 ? Math.min(onde + 1 + (i + 1) * intervalo, ordem.length) : ordem.length;
          ordem = [...ordem.slice(0, alvo), chave, ...ordem.slice(alvo)];
        }
        novas.push(chave);
        escolhidas.push(t);
        for (const identidade of identidades) bloqueadas.add(identidade);
        contextosDaFila.set(chave,contextoDaSugestao);
      }
      if (novas.length === 0) {
        registarNaFila(`smart shuffle: ${candidatas.length} found, all already suggested or in the queue`);
        return 0;
      }
      registarNaFila(`smart shuffle: +${novas.length} (${escolhidas.map((t) => displayArtist(t)).join(', ')})`);

      set({
        queue: fila,
        shuffleOrder: ordem,
        sugeridas: [...sugeridas, ...novas].slice(-200),
        desdeASugestao: 0,
      });
      await registarSugestoesGuardadas(dono, escolhidas);
      registar('recomendacao_mostrada',{
        ...contextoParaAnalytics(contextoDaSugestao),
        quantidade:novas.length,
        ...proveniencaParaAnalytics(proveniencias.get(novas[0])),
      });
      return novas.length;
    } catch {
      return 0;
    } finally {
      if (pedidoDoSmartShuffle === pedido) pedidoDoSmartShuffle = null;
    }
  },

  /**
   * Mete na fila uma faixa relacionada e toca-a. Devolve se conseguiu.
   *
   * As candidatas vêm da descoberta (`api/descoberta.ts`), que já sabe
   * partir das últimas ouvidas e excluir o que já lá está. Falhar aqui NÃO é
   * um erro: quem falha volta ao shuffle normal e o utilizador nem dá por
   * isso — uma funcionalidade de descoberta não pode partir a reprodução.
   */
  intercalarSugestao: async () => {
    const { queue, sugeridas } = get();
    if (queue.length === 0) return false;
    const pedido = iniciarPedidoDoSmartShuffle();
    if (!pedido) return false;
    const { dono } = pedido;
    try {
      // A atual e as últimas confirmadas pelo motor, mesmo com shuffle,
      // saltos manuais ou a fila reordenada entretanto.
      const contexto = contextoParaSmartShuffle(get());
      if (contexto.length === 0) return false;
      const naFila = new Set(queue.map((t) => trackKey(t)));
      const [bloqueadas, perfil] = await Promise.all([
        chavesBloqueadasNoSmartShuffle(dono),
        lerPerfilDeRecomendacoes(),
      ]);
      if (!sessaoDoSmartShuffleValida(pedido) || pedidoDoSmartShuffle !== pedido) return false;
      for (const t of queue) for (const chave of chavesDaFaixaSugerida(t)) bloqueadas.add(chave);
      const proveniencias = new Map<string, Proveniencia>();
      const candidatas = await candidatasParaDescoberta(
        contexto, naFila, new Set([...sugeridas, ...bloqueadas]),
        // Mais fundo e mais largo, e e isto que corrige o "aparecem sempre as
        // mesmas".
        //
        // Estava a usar os valores por omissao: DOIS alvos, tirados apenas das
        // ultimas tres faixas ouvidas. Dentro de uma playlist essas tres sao
        // quase sempre do mesmo mundo, portanto os dois alvos eram sempre os
        // mesmos, os vizinhos deles eram sempre os mesmos, e a lista de onde
        // se escolhe era sempre a mesma meia duzia. O `sugeridas` evitava o
        // repetido exacto; nao evitava o poco ser raso.
        //
        // Quatro alvos e o que a descoberta ja usa. Nesta sessao, as faixas
        // realmente ouvidas escolhem as ancoras; o perfil global ajuda a
        // ordenar os semelhantes sem trocar o ambiente actual.
        POR_SUGESTAO, ALVOS_DA_SUGESTAO, perfil.escutas, undefined, perfil.externos, 'estrito',
        proveniencias,
      );
      if (!sessaoDoSmartShuffleValida(pedido) || pedidoDoSmartShuffle !== pedido) return false;
      const escolhida = escolherSugestao(
        ordenarSugestoes(candidatas, proveniencias, contexto)
          .filter((t) => !foiSugeridaRecentemente(chavesDaFaixaSugerida(t), bloqueadas)),
        (t) => trackKey(t), naFila, new Set(sugeridas),
      );
      if (!escolhida) {
        registarNaFila(`smart shuffle: nothing new for ${contexto.map((t) => displayArtist(t)).join(', ')} (${candidatas.length} found)`);
        return false;
      }
      // Quantas havia, para um relatório dizer se o poço é raso (3/12: "as mesmas 3 ou 4").
      registarNaFila(`smart shuffle: +1 (${displayArtist(escolhida)}) of ${candidatas.length} found`);

      // A fila atual, mas apenas da mesma sessão: next e reordenação podem
      // tê-la mudado; uma lista nova já teria invalidado o pedido acima.
      const filaAgora = get().queue;
      const indiceAgora = get().queueIndex;
      if (filaAgora.length === 0) return false;
      // Entretanto pode ter entrado por outro caminho.
      const identidadesDaEscolhida = chavesDaFaixaSugerida(escolhida);
      if (filaAgora.some((t) => trackKey(t) === trackKey(escolhida)
        || chavesDaFaixaSugerida(t).some((chave) => identidadesDaEscolhida.includes(chave)))) return false;

      const posicao = posicaoDaSugestao(filaAgora.length, indiceAgora);
      const nova = [...filaAgora.slice(0, posicao), escolhida, ...filaAgora.slice(posicao)];
      const chave = trackKey(escolhida);
      contextosDaFila.set(chave,contextoDoSmartShuffle());

      // O PERCURSO DO SHUFFLE NAO SE LIMPA: enfia-se a chave logo a seguir a
      // atual. Limpa-lo obrigava a gerar um percurso novo, e num percurso novo
      // as faixas JA OUVIDAS voltam a entrar -- o shuffle inteligente partia a
      // garantia de cada faixa tocar uma vez, que e o que este percurso existe
      // para dar. Apanhado numa captura de ecra do utilizador, com uma faixa
      // ja tocada de volta no "Up next".
      const ordem = get().shuffleOrder;
      let novaOrdem = ordem;
      if (ordem.length > 0) {
        const actual = filaAgora[indiceAgora] ? trackKey(filaAgora[indiceAgora]) : null;
        const onde = actual ? ordem.indexOf(actual) : -1;
        novaOrdem = onde >= 0
          ? [...ordem.slice(0, onde + 1), chave, ...ordem.slice(onde + 1)]
          : [...ordem, chave];
      }

      // NAO interrompe: a sugestao entra na fila e toca quando la chegar. A
      // tocar de imediato nunca chegava a estar no "Up next" -- e no iOS, onde
      // trocar de faixa descarrega o ficheiro primeiro, calava a musica
      // durante segundos.
      set({
        queue: nova,
        shuffleOrder: novaOrdem,
        sugeridas: [...sugeridas, chave].slice(-200),
        desdeASugestao: 0,
      });
      await registarSugestoesGuardadas(dono, [escolhida]);
      registar('recomendacao_mostrada',{
        ...contextoParaAnalytics(contextoDoSmartShuffle()),
        quantidade:1,
        ...proveniencaParaAnalytics(proveniencias.get(chave)),
      });
      return true;
    } catch (e: any) {
      registarNaFila(`smart shuffle: failed (${String(e?.message ?? e).slice(0, 80)})`);
      return false;
    } finally {
      if (pedidoDoSmartShuffle === pedido) pedidoDoSmartShuffle = null;
    }
  },
  setShowRewindButton: (v) => set({ showRewindButton: v }),
  setError: (e) => set({ error: e }),

  setVolume: (v) => {
    const clamped = Math.max(0, Math.min(100, v));
    set({ volume: clamped });
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem('duotone-volume', String(clamped));
      } catch (e) {
        console.warn('Failed to save volume to localStorage', e);
      }
    }
    get()._yt?.setVolume?.(clamped * get().closeGain);
    // O que o inteiro do player não baixa, baixa-o o grafo (lib/curvaDoVolume.ts).
    acompanharGanhoFino(clamped);
  },

  registerYtControls: (c) => {
    set({ _yt: c });
    if (c && c.setVolume) {
      c.setVolume(get().volume * get().closeGain);
    }
  },

  _setActiveBackend: (b) => set({ activeBackend: b }),

  _onYtStateChange: (s) => {
    if (get().closing && s === 'ended') return;
    // A seguir um amigo, o fim desta não avança a fila: a seguinte é a dele,
    // e chega pela presença (state/seguirAmigo.ts).
    if (s === 'ended' && seguindoAmigo()) return;
    // "End of track" (16/10): o fim natural desta faixa para a música, em vez
    // de avançar -- também com o repeat de uma. Desliga-se ao parar.
    if (s === 'ended' && get().pararNoFimDaFaixa) {
      set({ pararNoFimDaFaixa: false });
      get().pausePlayback();
      return;
    }
    if (s === 'ended') {
      if (ouvirJuntos()) { void comandarJam(jam => jam.avancar(true)); return; }
      const { repeatMode, _yt, current } = get();
      if (repeatMode === 'one') {
        // Repete do início marcado (1/12), que é onde a música começa.
        _yt?.seek(inicioEmMs(corteAoTocar(current)));
        _yt?.play();
        return;
      }
      get().next(false);
      return;
    }
    // Confirmacao DO MOTOR: mexe na fase, nunca na intencao. Uma confirmacao
    // atrasada ressuscitava a reproducao depois de o utilizador pausar.
    // Tocou: as falhas deixam de ser seguidas (E18).
    if (s === 'playing') falhasSeguidas = 0;
    set(passo(get().maquina, s === 'playing' ? 'a-tocar' : 'em-pausa'));
    if (s === 'playing' && get().isPlaying && !get().closing) {
      set({ escutasDaSessao: { dono: donoDoSmartShuffle(), faixas: contextoParaSmartShuffle(get()) } });
    }
  },

  _setProgress: (positionMs, durationMs) => {
    set({ ...posicao(positionMs), durationMs });
    medirEscuta(get(), positionMs, durationMs);
  },

  _setIsPlaying: (v) => set(passo(get().maquina, v ? 'quer-tocar' : 'quer-parar')),

  _setBuffering: (v) => {
    const antes = get();
    const novo = passo(antes.maquina, v ? 'a-encher' : 'motor-pronto');
    // O motor confirma "pronto" a cada posição, até 20 vezes por segundo
    // numa passagem. Um aviso igual não volta a notificar a interface nem a
    // preparar uma escrita da sessão. A confirmação de som é independente:
    // entrar em buffering ainda a limpa, mesmo com a mesma fase.
    if (novo.maquina === antes.maquina && novo.isPlaying === antes.isPlaying
      && novo.buffering === antes.buffering
      && (novo.playbackConfirmed === undefined || novo.playbackConfirmed === antes.playbackConfirmed)) return;
    set(novo);
  },

  setSleepTimer: (minutes) => {
    const { fimEm, restanteS } = prazoDoTemporizador(minutes, Date.now());
    set({ sleepTimerEndsAt: fimEm, sleepTimerTimeLeft: restanteS, pararNoFimDaFaixa: false });
  },

  setSleepTimerNoFimDaFaixa: () => set({ sleepTimerEndsAt: null, sleepTimerTimeLeft: 0, pararNoFimDaFaixa: true }),

  tickSleepTimer: () => get().checkSleepTimer(),

  checkSleepTimer: () => {
    const { sleepTimerEndsAt, sleepTimerTimeLeft } = get();
    if (!sleepTimerEndsAt) return;
    const { restanteS, terminou } = restanteDoTemporizador(sleepTimerEndsAt, Date.now());
    if (restanteS !== sleepTimerTimeLeft) set({ sleepTimerTimeLeft: restanteS });
    if (terminou) {
      set({ sleepTimerEndsAt: null });
      get().pausePlayback();
    }
  },

  _setDownloadProgress: (p) => set({ downloadProgress: p }),

  _aplicarEqDaJam: (g, aReceber) => {
    const anterior = get().eqDaJam, ganhos = g === null ? null : normalizarGanhos(g);
    const igual = anterior === ganhos || !!anterior && !!ganhos && anterior.every((v, i) => v === ganhos[i]);
    if (igual && get().eqDaJamAtivo === aReceber) return;
    set({ eqDaJam: igual ? anterior : ganhos, eqDaJamAtivo: aReceber });
    if (!igual) void aplicarEqNoMotor(ganhosEmVigor(get()));
  },

  _aplicarEqDaEscuta: (g) => {
    const anterior = get().eqDaEscuta;
    const ganhos = g === null ? null : normalizarGanhos(g);
    if (anterior === ganhos || (anterior && ganhos && anterior.every((v, i) => v === ganhos[i]))) return;
    set({ eqDaEscuta: ganhos });
    void aplicarEqNoMotor(ganhosEmVigor(get()));
  },

  setEqGanhos: (g, comoPadrao = false) => {
    if (!comoPadrao && get().eqDaJamAtivo) return;
    const ganhos = normalizarGanhos(g);
    if (comoPadrao) {
      // SÓ o padrão -- é a mesma decisão, e a mesma razão, do `setPlaybackRate`
      // aqui em baixo. Mexer na definição não pode alterar a música que está a
      // tocar: é o que o próprio controlo promete ("aplica-se às faixas que não
      // tenham equalizador próprio"), e escrever também o `eqGanhos` fazia dele
      // um equalizador disfarçado de definição. O valor passa a valer a partir
      // da faixa seguinte que não tenha ajuste seu -- ver `ajusteAoTocar`.
      //
      // Persistido aqui e não nos ecrãs de Definições: são dois, o do telemóvel
      // e o do PC, e assim nenhum se pode esquecer.
      // E só deste aparelho (31/10): o iPhone e o PC têm um padrão cada, nada vai para a conta
      // pela linha das faixas.
      set({ padraoGanhos: ganhos });
      persistEqPadrao(ganhos).catch(() => {});
      // A música que toca SEM EQ próprio já está a usar o padrão: ouve a mudança
      // na hora (1/12, o feedback de um amigo: "tens de mudar de música para o
      // EQ aplicar"). É o que o Recommended já fazia (`_definirRecomendado`). A
      // promessa do controlo continua: uma música com EQ seu fica com o dela, e
      // nada se guarda como EQ da música. No carro manda a curva da viagem; na
      // Jam e a ouvir com um amigo, o `aplicarEqNoMotor` manda a deles.
      const st = get();
      if (!segueABase(st) || st.carro) return;
      const base = baseDoEq(st);
      if (base.every((v, i) => v === st.eqGanhos[i])) return;
      set({ eqGanhos: base });
      void aplicarEqNoMotor(base);
      return;
    }
    // No carro mexe-se na curva da viagem, e a faixa não aprende nada: o que
    // se afina a pensar nas colunas do carro não é o que se quer ouvir nos
    // auscultadores.
    const carro = get().carro;
    if (carro) {
      set({ carro: { ...carro, ganhos } });
      void aplicarEqNoMotor(ganhos);
      return;
    }
    set({ eqGanhos: ganhos });
    void aplicarEqNoMotor(ganhos);
    lembrarDaFaixa();
  },

  _definirCarro: (preset) => {
    const antes = get().carro;
    if (!preset) {
      if (!antes) return;
      set({ carro: null });
      void aplicarEqNoMotor(get().eqGanhos);
      return;
    }
    const base = normalizarGanhos(preset.ganhos);
    // O mesmo preset com a mesma curva: continua a viagem, com o que se mexeu
    // nela. Preset outro, ou a curva dele editada nas Definições: recomeça.
    const mesmo = antes && antes.presetId === preset.id && antes.base.every((v, i) => v === base[i])
      && antes.onde === preset.onde && antes.aparelho === preset.aparelho;
    const carro = mesmo
      ? { ...antes, nome: preset.nome }
      : { presetId: preset.id, nome: preset.nome, base, ganhos: base, onde: preset.onde, aparelho: preset.aparelho };
    set({ carro });
    if (!mesmo) void aplicarEqNoMotor(carro.ganhos);
  },

  _definirRecomendado: (g) => {
    const antes = get().eqRecomendado;
    const novo = g ? normalizarGanhos(g) : null;
    if (antes === novo || (antes && novo && antes.every((v, i) => v === novo[i]))) return;
    set({ eqRecomendado: novo });
    // Trocou o aparelho (ou ligou-se/desligou-se o Recommended): a faixa que
    // segue a base muda já, sem esperar pela seguinte. No carro e com um
    // preset do aparelho manda o deles, e a faixa só lhes volta depois.
    const st = get();
    if (!segueABase(st)) return;
    const base = baseDoEq(st);
    if (base.every((v, i) => v === st.eqGanhos[i])) return;
    set({ eqGanhos: base });
    if (!st.carro) void aplicarEqNoMotor(base);
  },

  seguirORecomendado: () => {
    const st = get();
    if (!st.eqRecomendado) return;
    // No carro mexe-se na curva da viagem, como nos outros presets.
    if (st.carro) { st.setEqGanhos(st.eqRecomendado); return; }
    set({ eqGanhos: st.eqRecomendado });
    void aplicarEqNoMotor(st.eqRecomendado);
    if (st.current) lembrarDaFaixa(true);
  },

  /** Hidratação e atualizações remotas; aplica também à faixa já aberta. */
  _carregarAjustes: (m, ganhos, rate) => {
    // A LINHA GANHA À PREFERÊNCIA. Ela é a única das duas que atravessa
    // aparelhos vivos -- e chega aqui já fundida pela data, com a edição mais
    // recente de qualquer aparelho por cima. Sem linha nenhuma (ninguém ainda
    // tocou no controlo depois desta versão) vale o que veio das preferências,
    // que é o comportamento de sempre.
    const doServidor = padraoGuardado(m);
    // O EQ padrão é o desta plataforma (31/10): vem das preferências e não da linha, que só
    // leva o ritmo. Era a linha que mandava, e o iPhone e o PC tinham de ter o mesmo.
    const g = normalizarGanhos(ganhos);
    const r = arredondarRate(doServidor?.rate ?? rate);
    // O ritmo escrito também na preferência local: é dela que o arranque seguinte lê,
    // antes de a sincronização acordar, e é ela que os dois ecrãs de Definições
    // mostram. NÃO se chama o `guardarOPadrao` aqui -- isto é a chegada de uma
    // edição, não uma edição, e reenviá-la era um ciclo.
    if (doServidor) persistPlaybackRate(r).catch(() => {});
    // O PADRAO e o que vem das Definicoes. Ate aqui era tambem o que ficava
    // aplicado, e isso era um bug que se lia como "nao guardou": a sessao
    // restaura a faixa PAUSADA, sem passar pelo `playTrack` — e o `playTrack`
    // e o unico sitio que aplicava o que a faixa lembra. Resultado: mexias no
    // EQ, fechavas a app, e ao voltar aparecia tudo a zero. Os dados estavam
    // guardados; o que faltava era aplica-los ao restaurar.
    const faixa = get().current;
    const aplicar = faixa
      ? ajusteAoTocar(m, chaveDaFaixa(faixa), { rate: r, ganhos: get().eqRecomendado ?? g })
      : { rate: r, ganhos: get().eqRecomendado ?? g };
    const ganhosMudaram=aplicar.ganhos.some((v,i)=>v!==get().eqGanhos[i]);
    const velocidadeNova = arredondarRate(aplicar.rate);
    if (velocidadeNova !== get().playbackRate) {
      registarNaVelocidade(`sync changed it: ${get().playbackRate} -> ${velocidadeNova} (track adjustment from the account)`);
    }
    set({
      ajustesPorFaixa: m,
      padraoGanhos: g,
      padraoRate: r,
      eqGanhos: aplicar.ganhos.every((v,i)=>v===get().eqGanhos[i])?get().eqGanhos:aplicar.ganhos,
      playbackRate: arredondarRate(aplicar.rate),
    });
    if(ganhosMudaram)void aplicarEqNoMotor(aplicar.ganhos);
  },

  /**
   * O padrão (velocidade e EQ das Definições) que chegou de outro aparelho,
   * SEM mexer na faixa que toca.
   *
   * O App.tsx só chamava o `_carregarAjustes` quando o ajuste da faixa ATUAL
   * mudava; no resto gravava a memória e deixava o `padraoRate` como estava.
   * Como há quase sempre uma faixa carregada (a sessão restaura-a), a velocidade
   * padrão escolhida no iPhone nunca chegava ao PC, e os dois ecrãs de
   * Definições mostravam números diferentes (João, 14/9). A faixa que toca não
   * muda a meio: o padrão vale a partir da seguinte, como no próprio aparelho.
   */
  _carregarPadrao: (m) => {
    const doServidor = padraoGuardado(m);
    if (!doServidor) { set({ ajustesPorFaixa: m }); return; }
    const r = arredondarRate(doServidor.rate ?? get().padraoRate);
    // Só o ritmo chega de outro aparelho: o EQ padrão é de cada plataforma (31/10).
    const mudou = r !== get().padraoRate;
    set({ ajustesPorFaixa: m, padraoRate: r });
    // Na preferência também: é dela que o arranque seguinte e as Definições leem.
    if (mudou) persistPlaybackRate(r).catch(() => {});
  },

  setPlaybackRate: (rate, comoPadrao = false) => {
    const v = arredondarRate(rate);
    if (comoPadrao) {
      // SÓ o padrão. Mexer na definição não pode alterar a música que está a
      // tocar — é o que o próprio controlo promete ("the default for tracks
      // you have not set individually"), e escrever também o `playbackRate`
      // fazia dele um controlo de velocidade disfarçado de definição. O valor
      // passa a valer a partir da faixa seguinte que não tenha ajuste próprio
      // (ver `ajusteAoTocar`, onde o padrão é aplicado a cada mudança).
      set({ padraoRate: v });
      // Persistido aqui e não nos ecrãs de Definições: são dois (telemóvel e
      // desktop) e assim nenhum se pode esquecer. Antes o preset voltava a
      // "normal" a cada arranque, apesar de estar apresentado como definição.
      persistPlaybackRate(v).catch(() => {});
      guardarOPadrao(v);
    } else {
      registarNaVelocidade(`asked ${v} (was ${get().playbackRate})`);
      if (get().playbackRate === v) return;
      set({ playbackRate: v });
      lembrarDaFaixa();
    }
  },

  /**
   * Reordena o que se VÊ em "Up next", com shuffle ligado ou desligado.
   *
   * Com o shuffle desligado o que está à frente do utilizador é a fila, e
   * mexer na fila chega. Com o shuffle ligado não é: a ordem visível sai do
   * `shuffleOrder`, que é uma lista de chaves, e a fila por baixo pode estar
   * em qualquer ordem. Mover a FILA nesse caso não mudava nada do que se via
   * -- e era por isso que reordenar estava simplesmente desligado com o
   * shuffle ligado.
   *
   * Desligar o gesto era a resposta certa para as setas, que só sabiam mexer
   * na fila. Para o arrasto a resposta certa é outra: mexer no sítio onde a
   * ordem vive mesmo.
   */
  reordenarProximas: (de, para) => {
    if (de === para) return;
    const proximas = get().upcomingQueue();
    const origem = proximas[de], destino = proximas[para];
    if (!origem || !destino) return;
    if (!get().shuffle) {
      get().moveQueueItem(origem.index, destino.index);
      return;
    }
    const ordem = get()._ensureShuffleOrder();
    const i = ordem.indexOf(trackKey(origem.track));
    const j = ordem.indexOf(trackKey(destino.track));
    if (i < 0 || j < 0) return;
    set({ shuffleOrder: movido(ordem, i, j) });
  },

  moveQueueItem: (fromIndex, toIndex) => {
    const { queue, queueIndex } = get();
    if (fromIndex < 0 || fromIndex >= queue.length || toIndex < 0 || toIndex >= queue.length) return;

    const newQueue = [...queue];
    const [movedItem] = newQueue.splice(fromIndex, 1);
    newQueue.splice(toIndex, 0, movedItem);

    let newIndex = queueIndex;
    if (fromIndex === queueIndex) {
      newIndex = toIndex;
    } else if (fromIndex < queueIndex && toIndex >= queueIndex) {
      newIndex = queueIndex - 1;
    } else if (fromIndex > queueIndex && toIndex <= queueIndex) {
      newIndex = queueIndex + 1;
    }

    // Arrastada à mão para outro sítio, deixa de ser a referência do "Add to
    // queue": levada para o fundo, a seguinte ia lá parar com ela.
    const movida = trackKey(movedItem);
    set({ queue: newQueue, queueIndex: newIndex, postasAMao: get().postasAMao.filter((k) => k !== movida) });
  },

  limparProximas: () => {
    if (ouvirJuntos()) return 0;
    const proximas = get().upcomingQueue();
    invalidarPedidosDoSmartShuffle();
    radioRequest++;
    const parado = { radioMode: 'off' as const, radioStopped: true, radioError: null,
      radioActive: false, radioContext: [], radioOwner: null, doRadio: [], sugeridas: [] };
    if (proximas.length === 0) { set(parado); return 0; }
    const sai = new Set(proximas.map((p) => p.index));
    const { queue, queueIndex, shuffle } = get();
    const antes = [...sai].filter((i) => i < queueIndex).length;
    set({ queue: queue.filter((_, i) => !sai.has(i)), queueIndex: queueIndex - antes, postasAMao: [], ...parado });
    // O percurso do shuffle guarda chaves; as que saíram deixam de ter faixa.
    if (shuffle) get()._ensureShuffleOrder();
    return proximas.length;
  },

  baralharProximas: () => {
    if (ouvirJuntos() || seguindoAmigo()) return 0;
    const s = get();
    const proximas = s.upcomingQueue();
    const fixas = postasAMaoAFrente(proximas, new Set(s.postasAMao), (p) => trackKey(p.track));
    if (proximas.length - fixas < 2) return 0;
    if (s.shuffle && s.shuffleOrder.length) {
      const ordem = get()._ensureShuffleOrder();
      const atual = s.queue[s.queueIndex] ? trackKey(s.queue[s.queueIndex]) : null;
      const i = atual ? ordem.indexOf(atual) : -1;
      if (i < 0) return 0;
      set({ shuffleOrder: [...ordem.slice(0, i + 1), ...baralharDepois(ordem.slice(i + 1), fixas)] });
    } else {
      set({ queue: [...s.queue.slice(0, s.queueIndex + 1), ...baralharDepois(s.queue.slice(s.queueIndex + 1), fixas)] });
    }
    return proximas.length - fixas;
  },

  tirarVarias: (indices) => {
    if (ouvirJuntos()) return 0;
    const s = get();
    const r = tirarIndices(s.queue, s.queueIndex, indices);
    if (!r.tiradas) return 0;
    const ficam = new Set(r.queue.map(trackKey));
    set({ queue: r.queue, queueIndex: r.queueIndex, postasAMao: s.postasAMao.filter((k) => ficam.has(k)) });
    if (s.shuffle) get()._ensureShuffleOrder();
    return r.tiradas;
  },

  porVariasASeguir: (indices) => {
    if (ouvirJuntos() || seguindoAmigo()) return 0;
    const s = get();
    const validos = [...new Set(indices)].filter((i) => i >= 0 && i < s.queue.length && i !== s.queueIndex);
    if (!validos.length) return 0;
    if (s.shuffle && s.shuffleOrder.length) {
      const ordem = get()._ensureShuffleOrder();
      const atual = s.queue[s.queueIndex] ? trackKey(s.queue[s.queueIndex]) : null;
      if (!atual) return 0;
      set({ shuffleOrder: chavesLogoASeguir(ordem, atual, validos.map((i) => trackKey(s.queue[i]))) });
    } else {
      const r = porLogoASeguir(s.queue, s.queueIndex, validos);
      set({ queue: r.queue, queueIndex: r.queueIndex });
    }
    return validos.length;
  },

  fotografiaDaFila: () => {
    const s = get();
    return { queue: s.queue, queueIndex: s.queueIndex, shuffleOrder: s.shuffleOrder, atual: s.current ? trackKey(s.current) : null,
      radio: {
        radioMode: s.radioMode === 'preparing' ? 'off' : s.radioMode,
        radioStopped: s.radioMode === 'preparing' || s.radioStopped,
        radioTipo: s.radioTipo, radioContext: s.radioContext, radioOwner: s.radioOwner,
        radioActive: s.radioActive, doRadio: s.doRadio, radioListeningSession: s.radioListeningSession,
      } };
  },

  reporFila: (foto, opcoes) => {
    if (ouvirJuntos()) return false;
    const s = get();
    const atual = s.current ? trackKey(s.current) : null;
    if (!atual || atual !== foto.atual) return false;
    // O índice da fotografia, se ainda aponta para ela (a mesma música pode
    // estar duas vezes na fila); senão, onde ela estiver.
    const i = foto.queue[foto.queueIndex] && trackKey(foto.queue[foto.queueIndex]) === atual
      ? foto.queueIndex
      : foto.queue.findIndex((t) => trackKey(t) === atual);
    if (i < 0) return false;
    const radio = opcoes?.radio ? foto.radio : undefined;
    if (radio) radioRequest++;
    set({ queue: foto.queue, queueIndex: i, shuffleOrder: foto.shuffleOrder, ...(radio ? { ...radio, radioError: null } : {}) });
    return true;
  },

  voltarAFilaAnterior: () => {
    const f = get().filaAnterior;
    if (!f || ouvirJuntos() || seguindoAmigo()) return false;
    // A que se deixa agora fica no lugar dela: voltar outra vez troca as duas.
    const agora = fotoParaVoltar(get());
    const troca = agora && valeGuardarAFilaDeixada(
      { ...resumoDaFila(agora.queue, agora.origem), faltam: agora.faltam }, resumoDaFila(f.queue, f.origem)) ? agora : null;
    ++mudancasDoShuffle;
    set({ shuffle: f.shuffle, shuffleInteligente: f.shuffleInteligente });
    // O mesmo caminho do "Continue here": instala a fila e retoma no segundo
    // certo nos dois motores. Não abre o leitor nem mexe no Radio (fica desligado).
    get().adoptSession({ track: f.faixa, queue: f.queue, queueIndex: f.queueIndex, positionMs: f.posicaoMs });
    set({ origemDaFila: f.origem, filaAnterior: troca, ...(f.shuffle ? { shuffleOrder: f.shuffleOrder } : {}) });
    persistShuffle(f.shuffle).catch(() => {});
    persistShuffleInteligente(f.shuffleInteligente).catch(() => {});
    return true;
  },

  esquecerFilaAnterior: () => { if (get().filaAnterior) set({ filaAnterior: null }); },

  removeFromQueue: (index) => {
    if (ouvirJuntos()) return; // A fila Jam usa retirarSugestao, por id do servidor.
    const { queue, queueIndex } = get();
    if (index < 0 || index >= queue.length) return;

    const newQueue = [...queue];
    newQueue.splice(index, 1);

    let newIndex = queueIndex;
    if (index === queueIndex) {
      if (newQueue.length === 0) {
        invalidarPedidosDoSmartShuffle();
        radioRequest++;
        set({ current: null, queue: [], queueIndex: 0, escutasDaSessao: null, radioMode:'off',radioContext:[],radioOwner:null,radioStopped:false,radioActive:false,radioError:null,radioListeningSession:null, ...passo(get().maquina, 'parou-tudo') });
        return;
      }
      newIndex = Math.min(queueIndex, newQueue.length - 1);
      set({ queue: newQueue, queueIndex: newIndex, current: newQueue[newIndex] });
      return;
    } else if (index < queueIndex) {
      newIndex = queueIndex - 1;
    }

    set({ queue: newQueue, queueIndex: newIndex });
  },

  pausePlayback: () => {
    const { isPlaying, _yt } = get();
    if (isPlaying) {
      _yt?.pause();
      // O mesmo do `requestPause`: com a faixa ainda a carregar, sem isto o
      // temporizador ou uns auscultadores tirados pausavam o ecrã e a música
      // arrancava na mesma quando ficasse pronta.
      set({ autoplayOnLoad: false, ...passo(get().maquina, 'quer-parar') });
    }
  },
    }),
    {
      name: 'player-session',
      storage: deferredJsonStorage(),
      // Persistimos apenas o necessário para "continuar a ouvir" após a app
      // ser morta: faixa atual, fila e posição. Repeat/shuffle já vivem nas
      // prefs; o resto é estado transitório.
      // O Radio sobrevive a reabrir a app (5/10): ficava parado (`radioStopped`)
      // e a fila acabava sem ninguém o ter desligado. Uma preparação a meio não
      // conta como ligado.
      partialize: s => ({...sessaoParaGuardar(s),radioStopped:s.radioStopped,
        ...(s.radioMode === 'on' ? { radioMode: 'on' as const, radioTipo: s.radioTipo, radioContext: s.radioContext, radioOwner: s.radioOwner } : {})}),
      // No restauro, a sessão volta PAUSADA: o player prepara o áudio
      // (autoplayOnLoad=false) e retoma na posição guardada quando o
      // utilizador carregar em play.
      merge: (persisted: any, current) => {
        if (!persisted?.current) return current;
        invalidarPedidosDoSmartShuffle();
        return {
          ...current,
          ...persisted,
          // Sem histórico confirmado deste arranque, a atual é a única semente.
          escutasDaSessao: null,
          radioListeningSession:null,radioError:null,radioActive:!!persisted.doRadio?.length,
          ...(persisted.radioMode === 'on' && Array.isArray(persisted.radioContext) && persisted.radioContext.length && persisted.radioOwner
            ? { radioMode:'on' as const, radioTipo:persisted.radioTipo==='mix'?'mix' as const:'musica' as const, radioContext:persisted.radioContext, radioOwner:persisted.radioOwner }
            : { radioMode:'off' as const, radioContext:[], radioOwner:null }),
          radioStopped:persisted.radioStopped===true,
          // Uma sessao gravada por uma versao anterior nao tem estes dois
          // campos. Sem o `??`, o `sugeridas` chegava `undefined` e a lista da
          // fila rebentava no primeiro `includes` -- a app parte ao ABRIR, na
          // primeira vez depois da atualizacao.
          sugeridas: persisted.sugeridas ?? current.sugeridas,
          desdeASugestao: persisted.desdeASugestao ?? current.desdeASugestao,
          // O mesmo cuidado para os campos do "From ...": sem o `??` a lista
          // do radio chegava `undefined` e o primeiro `includes` partia.
          origemDaFila: persisted.origemDaFila ?? current.origemDaFila,
          doRadio: persisted.doRadio ?? current.doRadio,
          ...restoredPlaybackState(persisted.positionMs),
          // A posição guardada é verdade AGORA: a sessão volta em pausa,
          // portanto não andou nada desde que foi gravada. Sem este carimbo
          // o handoff publicava-a com a hora do arranque do módulo.
          positionAt: Date.now(),
          // A cache de ajustes pode chegar antes da sessão. Aplicá-la aqui
          // cobre essa ordem sem iniciar reprodução nem alterar a posição.
          ...(() => {
            const adjustment=ajusteAoTocar(current.ajustesPorFaixa,chaveDaFaixa(persisted.current),{rate:current.padraoRate,ganhos:baseDoEq(current)});
            return {playbackRate:arredondarRate(adjustment.rate),eqGanhos:adjustment.ganhos};
          })(),
          // A maquina TEM de acompanhar o restauro. Sem isto ficava em
          // `sem-faixa` com uma faixa carregada, e como a maquina ignora
          // ordens sem faixa, o botao de play deixava de responder ao abrir a
          // app. Pausado e por resolver e exatamente o que o restauro e.
          maquina: { intencao: 'parar', fase: 'a-resolver' } as const,
        };
      },
    }
  )
);
