import AsyncStorage from '@react-native-async-storage/async-storage';
import type { GostoDoSpotify } from './gostoDoSpotify';
import { DURACOES_DO_CROSSFADE, type DuracaoDoCrossfade } from './crossfade';
import { lerDisposicaoEscolhida, lerFundoDoLeitor, type DisposicaoEscolhida, type FundoDoLeitor } from './leitorDoPc';
import { arredondar as arredondarRate, daPreferenciaAntiga } from './playbackRate';
import { escreverLimite, LIMITE_DE_ORIGEM, lerLimite } from './limiteDoAudio';
import {
  daPersistencia, ganhosPorOmissao, normalizar as normalizarGanhos,
  type MemoriaDeAjustes,
} from './equalizer';

const KEY_DEFAULT_YT_VIEW = 'pref:defaultYtView';
const KEY_REPEAT_MODE = 'pref:repeatMode';
const KEY_SHUFFLE = 'pref:shuffle';
const KEY_SHUFFLE_INTELIGENTE = 'pref:shuffleInteligente';
const KEY_AUDIO_QUALITY = 'pref:audioQuality';
const KEY_SHOW_DURATION = 'pref:showTrackDuration';
const KEY_SHOW_REWIND = 'pref:showRewindButton';
const KEY_HAPTICS_ENABLED = 'pref:hapticsEnabled';
const KEY_CHATS_VISTOS = 'pref:chatsVistos';
const KEY_SEARCH_HISTORY = 'pref:searchHistory';
const MAX_SEARCH_HISTORY = 10;
const KEY_POT_SERVER_URL = 'pref:potServerUrl';
const KEY_AUTOPLAY_RADIO = 'pref:autoplayRadio';
/** O "Auto pre-amp" (2/12). Ver `getPreAmpAutomatico`. */
const KEY_PRE_AMP_AUTOMATICO = 'pref:preAmpAutomatico';
/** "Allow explicit content" (1/12). Ver `getPermitirExplicitas`. */
const KEY_PERMITIR_EXPLICITAS = 'pref:permitirExplicitas';
const KEY_ATUALIZAR_IMPORTADAS = 'pref:atualizarImportadas';
const KEY_CAPA_DO_ECRA_BLOQUEADO = 'pref:capaDoEcraBloqueado';
const KEY_JAM_AUTO_FILA = 'pref:jamAutoFila';
const KEY_VOLUME_NORMALIZATION = 'pref:volumeNormalization';
const KEY_SOUND_PRESET = 'pref:soundPreset';
// Substituiu o KEY_SOUND_PRESET; a chave velha so e lida para migrar.
const KEY_PLAYBACK_RATE = 'pref:playbackRate';
const KEY_EQ_GANHOS = 'pref:eqGanhos';
/**
 * O equalizador base das Definicoes. Chave NOVA -- ver `getEqPadrao`. Desde 31/10 cada
 * plataforma tem o seu (`chaveDoEqPadrao`); esta e a de antes, partilhada, e fica so como
 * ponto de partida para quem ainda nao escolheu o da sua plataforma.
 */
const KEY_EQ_PADRAO = 'pref:eqPadrao';
const KEY_EQ_PADRAO_IOS = 'pref:eqPadrao:ios';
const KEY_EQ_PADRAO_WINDOWS = 'pref:eqPadrao:windows';
const KEY_AJUSTES_FAIXA = 'pref:ajustesPorFaixa';
// Chave antiga, escrita à mão pelo ecrã de Definições antes de haver getter.
const KEY_KEEP_AWAKE = 'pref:keepAwake';
const KEY_NOTIFICATIONS = 'pref:notifications';
const KEY_GLITCH_MODE = 'pref:glitchMode';
const KEY_EFFECT_INTENSITY = 'pref:effectIntensity';
/** A presenca do Discord, so no PC. Ver `getDiscordRichPresence`. */
const KEY_DISCORD_ON = 'pref:discordRichPresence';
const KEY_DISCORD_APP = 'pref:discordAppId';
/** A escuta privada. Ver `getEscutaPrivada`. */
const KEY_ESCUTA_PRIVADA = 'pref:escutaPrivada';
/** Mostrar o outro aparelho a tocar. Ver `getMostrarOutroAparelho`. */
export const KEY_MOSTRAR_OUTRO_APARELHO = 'pref:mostrarOutroAparelho';
/** As Liked Songs descarregadas no iPhone. Ver `getDescarregarGostadas`. */
export const KEY_DESCARREGAR_GOSTADAS = 'pref:descarregarGostadas';
/** Os artistas escolhidos no primeiro dia. Ver `getArtistasSemente`. */
const KEY_SEMENTES = 'pref:artistasSemente';
/** Os artistas favoritos, pela chave canonica. Ver `getArtistasFavoritos`. */
const KEY_ARTISTAS_FAVORITOS = 'pref:artistasFavoritos';
/** A cor da capa do Now Playing do PC: na janela toda ou só na página. */
const KEY_COR_NA_JANELA = 'pref:corNaJanela';
const KEY_DOIS_TONS = 'pref:doisTons';
/** A capa de metal em 3D do Now Playing do PC (`desktop/CapaMetal3D.web.tsx`). */
const KEY_CAPA_METAL_3D = 'pref:capaMetal3D';
const KEY_ECRA_AMBIENTE = 'pref:ecraAmbiente';
/** O layout e o fundo do Now Playing do PC (`lib/leitorDoPc.ts`). */
const KEY_DISPOSICAO_DO_LEITOR = 'pref:disposicaoDoLeitor';
const KEY_FUNDO_DO_LEITOR = 'pref:fundoDoLeitor';
/** Os atalhos fixados na lateral do PC (`lib/atalhosDaLateral.ts`). */
const KEY_ATALHOS_DA_LATERAL = 'pref:atalhosDaLateral';
/** A gaveta da Home do iPhone (`lib/gaveta.ts`): viaja na conta, para reinstalar e ficar igual. */
const KEY_GAVETA = 'pref:gaveta';
/** O gosto lido do Spotify. Ver `getGostoDoSpotify`. */
const KEY_GOSTO_SPOTIFY = 'pref:gostoDoSpotify';

export type YtViewMode = 'video' | 'photo';
export type AudioQuality = 'high' | 'saver';

async function getBool(key: string, fallback: boolean): Promise<boolean> {
  const v = await AsyncStorage.getItem(key);
  return v === null ? fallback : v === '1';
}
async function setBool(key: string, v: boolean): Promise<void> {
  await AsyncStorage.setItem(key, v ? '1' : '0');
}

export async function getDefaultYtViewMode(): Promise<YtViewMode> {
  const v = await AsyncStorage.getItem(KEY_DEFAULT_YT_VIEW);
  return v === 'photo' ? 'photo' : 'video';
}
export async function setDefaultYtViewMode(v: YtViewMode): Promise<void> {
  await AsyncStorage.setItem(KEY_DEFAULT_YT_VIEW, v);
}

export type RepeatMode = 'off' | 'all' | 'one';
export async function getRepeatMode(): Promise<RepeatMode> {
  const v = await AsyncStorage.getItem(KEY_REPEAT_MODE);
  return v === 'all' || v === 'one' ? v : 'off';
}
export async function setRepeatMode(v: RepeatMode): Promise<void> {
  await AsyncStorage.setItem(KEY_REPEAT_MODE, v);
}

export async function getShuffle(): Promise<boolean> {
  return getBool(KEY_SHUFFLE, false);
}
/** O segundo estado do botao de shuffle: intercalar sugestoes. */
export async function getShuffleInteligente(): Promise<boolean> {
  return getBool(KEY_SHUFFLE_INTELIGENTE, false);
}
export async function setShuffleInteligente(v: boolean): Promise<void> {
  await setBool(KEY_SHUFFLE_INTELIGENTE, v);
}

export async function setShuffle(v: boolean): Promise<void> {
  await setBool(KEY_SHUFFLE, v);
}

/** Rádio no fim da fila. Ligado por omissão — é o ponto da funcionalidade,
 * e as duas primeiras fontes (biblioteca e histórico) não gastam quota. */
/**
 * Dentro de um jam, a app enche a fila partilhada sozinha.
 *
 * Ligado (o que sempre fez): tocar numa música de uma lista manda o RESTO da
 * lista para a fila de toda a gente, e o anfitrião vê a fila encher-se de
 * parecidas quando ela está a acabar. Desligado: só entra o que alguém
 * escolher, uma música de cada vez.
 *
 * Existe porque isto nunca foi uma escolha de ninguém -- a 13/9 o João deu com
 * a lista do jam cheia de músicas que não tinha posto lá. É por PESSOA e não
 * por sessão: manda nos gestos de quem a liga, e o enchimento automático só
 * corre no anfitrião.
 */
export async function getJamAutoFila(): Promise<boolean> {
  return getBool(KEY_JAM_AUTO_FILA, true);
}
export async function setJamAutoFila(v: boolean): Promise<void> {
  await setBool(KEY_JAM_AUTO_FILA, v);
}

export async function getAutoplayRadio(): Promise<boolean> {
  return getBool(KEY_AUTOPLAY_RADIO, true);
}
export async function setAutoplayRadio(v: boolean): Promise<void> {
  await setBool(KEY_AUTOPLAY_RADIO, v);
}

/**
 * "Allow explicit content" (1/12, `lib/explicitas.ts`). Ligada de origem.
 * Desligada, a clean onde se conhecem as duas versões, e o Radio e as misturas
 * saltam as explícitas que se sabem. Da conta (viaja pelo prefsSync): quem a
 * desliga no iPhone quer o mesmo no PC. Quem a aplica é o `state/explicitas.ts`,
 * lido no arranque (App.tsx).
 */
export async function getPreAmpAutomaticoGuardado(): Promise<boolean> {
  return getBool(KEY_PRE_AMP_AUTOMATICO, false);
}
/**
 * O "Auto pre-amp" (2/12, `lib/equalizer.ts`): desligado de origem. Do aparelho,
 * como o EQ padrão (`prefsFusao`): os auscultadores de um não são os do outro.
 */
export async function setPreAmpAutomatico(v: boolean): Promise<void> {
  await setBool(KEY_PRE_AMP_AUTOMATICO, v);
}

export async function getPermitirExplicitas(): Promise<boolean> {
  return getBool(KEY_PERMITIR_EXPLICITAS, true);
}
export async function setPermitirExplicitas(v: boolean): Promise<void> {
  await setBool(KEY_PERMITIR_EXPLICITAS, v);
}

/**
 * As playlists importadas de um link juntam sozinhas as músicas novas ao abrir,
 * uma vez por dia (9/11, `state/origemDasPlaylists.ts`). Ligada de origem; o
 * João pediu o interruptor nas Definições a 10/11.
 */
export async function getAtualizarImportadas(): Promise<boolean> {
  return getBool(KEY_ATUALIZAR_IMPORTADAS, true);
}
export async function setAtualizarImportadas(v: boolean): Promise<void> {
  await setBool(KEY_ATUALIZAR_IMPORTADAS, v);
}

/**
 * A capa do ecrã bloqueado do iPhone a dois tons, como as capas do PC (10/11,
 * o João: "personalizar mais o locked screen"). Desligada de origem. Quem a
 * aplica no arranque é o App.tsx; o desenho é do módulo nativo.
 */
export async function getCapaDoEcraBloqueadoADoisTons(): Promise<boolean> {
  return getBool(KEY_CAPA_DO_ECRA_BLOQUEADO, false);
}
export async function setCapaDoEcraBloqueadoADoisTons(v: boolean): Promise<void> {
  await setBool(KEY_CAPA_DO_ECRA_BLOQUEADO, v);
}


/** Normalização de volume entre faixas. Ligada por omissão — sem ela o salto
 * de volume entre uploads do YouTube é constante. */
export async function getVolumeNormalization(): Promise<boolean> {
  return getBool(KEY_VOLUME_NORMALIZATION, true);
}
export async function setVolumeNormalization(v: boolean): Promise<void> {
  await setBool(KEY_VOLUME_NORMALIZATION, v);
}

/** Avisos no topo da app móvel; no desktop também controla os avisos Windows.
 * As marcas de mensagens por ler são independentes desta preferência. */
export async function getNotificationsEnabled(): Promise<boolean> {
  return getBool(KEY_NOTIFICATIONS, true);
}
export async function setNotificationsEnabled(v: boolean): Promise<void> {
  await setBool(KEY_NOTIFICATIONS, v);
}

/**
 * Glitch equalizer do Now Playing (so no desktop).
 *
 * Tres estados e nao um interruptor porque os custos sao mesmo diferentes:
 * `reactive` liga a captura de audio do frame do YouTube, `static` desenha a
 * capa uma vez e nao volta a tocar no assunto, `off` nao monta canvas nenhum.
 *
 * **`off` TEM de parar a captura.** Continuar a analisar som que ninguem ve
 * gasta CPU e mantem aberta uma permissao de captura sem motivo nenhum.
 */
export type GlitchMode = 'reactive' | 'static' | 'off';
export async function getGlitchMode(): Promise<GlitchMode> {
  const v = await AsyncStorage.getItem(KEY_GLITCH_MODE);
  return v === 'static' || v === 'off' ? v : 'reactive';
}
export async function setGlitchMode(v: GlitchMode): Promise<void> {
  await AsyncStorage.setItem(KEY_GLITCH_MODE, v);
}

export type EffectIntensity = 'subtle' | 'normal' | 'strong';
export async function getEffectIntensity(): Promise<EffectIntensity> {
  const v = await AsyncStorage.getItem(KEY_EFFECT_INTENSITY);
  return v === 'subtle' || v === 'strong' ? v : 'normal';
}
export async function setEffectIntensity(v: EffectIntensity): Promise<void> {
  await AsyncStorage.setItem(KEY_EFFECT_INTENSITY, v);
}

/**
 * Velocidade de reproducao. Substituiu os tres presets, que nem sequer
 * concordavam entre plataformas (o "fast" era 1,5 no telemovel e 1,35 no PC).
 *
 * A leitura MIGRA a preferencia antiga: quem tinha "Slowed" nao pode abrir a
 * app e encontra-la a 1x. A chave velha fica onde esta — apaga-la nao ganha
 * nada e tirava a rede de seguranca a quem instalasse uma versao anterior.
 */
export async function getPlaybackRate(): Promise<number> {
  const v = await AsyncStorage.getItem(KEY_PLAYBACK_RATE);
  if (v !== null) return arredondarRate(Number(v));
  return daPreferenciaAntiga(await AsyncStorage.getItem(KEY_SOUND_PRESET));
}
export async function setPlaybackRate(v: number): Promise<void> {
  await AsyncStorage.setItem(KEY_PLAYBACK_RATE, String(arredondarRate(v)));
}

/**
 * O padrão do equalizador é sempre Flat. Builds antigas chegaram a guardar
 * aqui a curva que estava ativa e transformaram um ajuste de uma faixa no
 * default da aplicação (a curva da captura do bug). Apagamos essa chave
 * legada no arranque; escolhas explícitas por faixa vivem noutra chave e não
 * são afetadas.
 */
export async function getEqGanhos(): Promise<number[]> {
  // A limpeza é best-effort: mesmo que o armazenamento esteja indisponível,
  // o arranque continua plano.
  await AsyncStorage.removeItem(KEY_EQ_GANHOS).catch(() => {});
  return ganhosPorOmissao();
}

/**
 * O equalizador base, escolhido nas Definições e aplicado a todas as faixas
 * que não tenham o seu.
 *
 * **Chave nova, e é de propósito.** A antiga (`pref:eqGanhos`, logo acima)
 * continua a ser apagada a cada arranque e não se toca nela: ali guardava-se a
 * curva ACTIVA sem ninguém a ter escolhido como padrão, e o resultado foi um
 * ajuste de uma faixa a passar a valer para a app inteira. Aqui só entra o que
 * alguém foi mexer às Definições de propósito, o que é outra coisa.
 *
 * Isto vive num `pref:` e por isso já viaja para a conta pelo `lib/prefsSync`
 * -- o que resolve a reinstalação. O que ainda NÃO resolve é dois aparelhos
 * vivos: a fusão do `prefsFusao` só escreve localmente uma chave que o
 * aparelho não tenha. Ver o comentário no `state/player.ts`.
 */
export async function getEqPadrao(): Promise<number[]> {
  try {
    let guardado = await AsyncStorage.getItem(chaveDoEqPadrao());
    if (guardado === null) {
      // O de antes, que era um só (até 31/10), passa a ser desta plataforma UMA vez
      // e sai (15/11): ler o partilhado sempre era o EQ de uma plataforma a chegar à
      // outra. Fica de fora do prefsSync (prefsFusao), para não voltar da conta.
      const antigo = await AsyncStorage.getItem(KEY_EQ_PADRAO);
      if (antigo !== null) {
        guardado = antigo;
        await AsyncStorage.setItem(chaveDoEqPadrao(), antigo);
        await AsyncStorage.removeItem(KEY_EQ_PADRAO);
      }
    }
    if (!guardado) return ganhosPorOmissao();
    const lido = JSON.parse(guardado);
    return Array.isArray(lido) ? normalizarGanhos(lido) : ganhosPorOmissao();
  } catch {
    // Guardado ilegível: o padrão é plano, como sempre foi.
    return ganhosPorOmissao();
  }
}

export async function setEqPadrao(ganhos: readonly number[]): Promise<void> {
  await AsyncStorage.setItem(chaveDoEqPadrao(), JSON.stringify(normalizarGanhos(ganhos)));
}

/**
 * Um equalizador base por plataforma (31/10, o João: "um preset default para o iOS e um para o
 * Windows"). O PC e o telemóvel têm auscultadores, colunas e ouvidos diferentes, e o padrão era
 * um só, na conta: escolhê-lo num apagava o do outro. Cada um guarda o seu numa chave própria
 * (`pref:` viaja na conta e restaura-se ao reinstalar a mesma plataforma; a outra não lhe toca).
 * A plataforma vem do `navigator.product`, que só o React Native põe a 'ReactNative': o iPhone.
 * Importar o `Platform` aqui arrastava o react-native para os testes que leem este módulo.
 */
export function chaveDoEqPadrao(): string {
  const noTelemovel = typeof navigator !== 'undefined' && navigator.product === 'ReactNative';
  return noTelemovel ? KEY_EQ_PADRAO_IOS : KEY_EQ_PADRAO_WINDOWS;
}

/** O que cada faixa lembra: a velocidade e os ganhos com que a deixaste. */
export async function getAjustesPorFaixa(): Promise<MemoriaDeAjustes> {
  return daPersistencia(await AsyncStorage.getItem(KEY_AJUSTES_FAIXA));
}
export async function setAjustesPorFaixa(m: MemoriaDeAjustes): Promise<void> {
  await AsyncStorage.setItem(KEY_AJUSTES_FAIXA, JSON.stringify(m));
}

export async function getKeepAwake(): Promise<boolean> {
  return getBool(KEY_KEEP_AWAKE, false);
}
export async function setKeepAwake(v: boolean): Promise<void> {
  await setBool(KEY_KEEP_AWAKE, v);
}

export async function getAudioQuality(): Promise<AudioQuality> {
  const v = await AsyncStorage.getItem(KEY_AUDIO_QUALITY);
  return v === 'saver' ? 'saver' : 'high';
}
export async function setAudioQuality(v: AudioQuality): Promise<void> {
  await AsyncStorage.setItem(KEY_AUDIO_QUALITY, v);
}

export async function getShowRewindButton(): Promise<boolean> {
  return getBool(KEY_SHOW_REWIND, false);
}
export async function setShowRewindButton(v: boolean): Promise<void> {
  await setBool(KEY_SHOW_REWIND, v);
}

export async function getShowTrackDuration(): Promise<boolean> {
  return getBool(KEY_SHOW_DURATION, true);
}
export async function setShowTrackDuration(v: boolean): Promise<void> {
  await setBool(KEY_SHOW_DURATION, v);
}

export async function getHapticsEnabled(): Promise<boolean> {
  return getBool(KEY_HAPTICS_ENABLED, false);
}
export async function setHapticsEnabled(v: boolean): Promise<void> {
  await setBool(KEY_HAPTICS_ENABLED, v);
}

/** Últimas pesquisas (mais recente primeiro, sem duplicados, máx. 10). */
export async function getSearchHistory(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(KEY_SEARCH_HISTORY);
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function addSearchHistoryEntry(query: string): Promise<string[]> {
  const q = query.trim();
  if (!q) return getSearchHistory();
  const current = await getSearchHistory();
  const next = [q, ...current.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(
    0,
    MAX_SEARCH_HISTORY
  );
  await AsyncStorage.setItem(KEY_SEARCH_HISTORY, JSON.stringify(next));
  return next;
}

export async function clearSearchHistory(): Promise<void> {
  await AsyncStorage.removeItem(KEY_SEARCH_HISTORY);
}

/** URL do servidor bgutil-ytdlp-pot-provider (ex.: http://192.168.1.10:4416).
 * Vazio = funcionalidade desligada, comportamento igual a antes. Ver
 * src/api/potProvider.ts e GUIA-POT-TOKEN.md. */
export async function getPoTokenServerUrl(): Promise<string> {
  return (await AsyncStorage.getItem(KEY_POT_SERVER_URL)) ?? '';
}
export async function setPoTokenServerUrl(v: string): Promise<void> {
  await AsyncStorage.setItem(KEY_POT_SERVER_URL, v.trim());
}

// ------------------------------------------------------------
// Cache síncrono — para preferências lidas em caminhos "quentes"
// (renderização de listas, handlers de toque) onde uma leitura assíncrona
// ao AsyncStorage seria lenta ou causaria flicker. Carregado uma vez no
// arranque da app (ver App.tsx) e atualizado sempre que o utilizador muda
// a preferência nas Definições.
// ------------------------------------------------------------

let hapticsEnabledCache = false;
let showTrackDurationCache = true;

export function isHapticsEnabledSync(): boolean {
  return hapticsEnabledCache;
}
export function setHapticsEnabledCache(v: boolean): void {
  hapticsEnabledCache = v;
}

export function isShowTrackDurationSync(): boolean {
  return showTrackDurationCache;
}
export function setShowTrackDurationCache(v: boolean): void {
  showTrackDurationCache = v;
}

export async function loadPrefsCache(): Promise<void> {
  const [haptics, duration] = await Promise.all([
    getHapticsEnabled(),
    getShowTrackDuration(),
  ]);
  hapticsEnabledCache = haptics;
  showTrackDurationCache = duration;
}

/**
 * Quando cada conversa foi aberta pela ultima vez: `friendId` -> ISO.
 *
 * E o que substitui a aba Inbox a dizer que chegou coisa nova. Fica do lado
 * de ca porque a `shared_items` nao tem coluna de "lido" e acrescentar uma
 * obrigava a uma migracao -- ver `lib/social.ts`.
 */
export async function getChatsVistos(accountId=''): Promise<Record<string, string>> {
  const raw = await AsyncStorage.getItem(`${KEY_CHATS_VISTOS}:${accountId}`);
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw);
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
  } catch {
    return {};
  }
}

/** Marca a conversa como vista agora. Devolve o mapa ja actualizado, para
 * quem chama nao ter de o voltar a ler. */
export async function marcarChatVisto(friendId: string,timestamp:string,accountId=''): Promise<Record<string, string>> {
  const actual = await getChatsVistos(accountId);
  if(!Number.isFinite(Date.parse(timestamp)))return actual;
  const novo = { ...actual, [friendId]: Date.parse(actual[friendId] || '')>Date.parse(timestamp)?actual[friendId]:timestamp };
  try {
    await AsyncStorage.setItem(`${KEY_CHATS_VISTOS}:${accountId}`, JSON.stringify(novo));
  } catch {
    // best-effort: perder a marca so faz reaparecer o ponto, nao parte nada
  }
  return novo;
}

/**
 * Segundos de passagem entre faixas. Zero desliga, e é o que vem de origem:
 * um crossfade que ninguém pediu é uma surpresa numa app de música.
 *
 * Guardado como texto, como as outras preferências, e validado à leitura contra
 * a lista das durações oferecidas — um valor estranho no armazenamento não pode
 * virar um fade de trinta segundos.
 */
const KEY_CROSSFADE = 'pref:crossfade';

export async function getCrossfadeSegundos(): Promise<DuracaoDoCrossfade> {
  const v = Number(await AsyncStorage.getItem(KEY_CROSSFADE));
  return (DURACOES_DO_CROSSFADE as readonly number[]).includes(v)
    ? (v as DuracaoDoCrossfade)
    : 0;
}

export async function setCrossfadeSegundos(v: DuracaoDoCrossfade): Promise<void> {
  await AsyncStorage.setItem(KEY_CROSSFADE, String(v));
}

/** O AutoMix (25/10): desligado de origem, como o crossfade. */
const KEY_AUTOMIX = 'pref:automix';

export async function getAutomix(): Promise<boolean> {
  return (await AsyncStorage.getItem(KEY_AUTOMIX)) === '1';
}

export async function setAutomix(v: boolean): Promise<void> {
  await AsyncStorage.setItem(KEY_AUTOMIX, v ? '1' : '0');
}

/**
 * A risca do refrão na barra do leitor (25/10, `state/refrao.ts`): desligada de
 * origem -- o João não a quer à vista sem a pedir. Por aparelho, como o EQ.
 */
const KEY_REFRAO_NA_BARRA = 'pref:refrao-na-barra';

export async function getRefraoNaBarra(): Promise<boolean> {
  return (await AsyncStorage.getItem(KEY_REFRAO_NA_BARRA)) === '1';
}

export async function setRefraoNaBarra(v: boolean): Promise<void> {
  await AsyncStorage.setItem(KEY_REFRAO_NA_BARRA, v ? '1' : '0');
}

/**
 * Como as playlists são ordenadas.
 *
 * Guardado porque não o estar era um imposto a cada visita: escolhia-se a
 * ordem, saía-se da playlist, voltava-se, e estava tudo outra vez como no
 * princípio. Uma escolha que se repete é uma preferência, e preferências
 * guardam-se.
 *
 * É uma só para todas as playlists e não uma por playlist -- quem gosta de ver
 * por título gosta de ver por título, e não faixa a faixa por lista.
 *
 * O PC passou a usá-la a 9/10 (voltava sempre a "Playlist order"). É do
 * APARELHO (`prefs:`, fora do prefsSync): cada um tem as suas ordens -- o PC
 * tem a do artista, o iPhone as das escutas.
 */
export type OrdemDaPlaylist =
  'default' | 'title' | 'artist' | 'recent' | 'played_recent' | 'played_most' | 'duration';

const KEY_ORDEM_PLAYLIST = 'prefs:ordemDaPlaylist';
const ORDENS: readonly OrdemDaPlaylist[] =
  ['default', 'title', 'artist', 'recent', 'played_recent', 'played_most', 'duration'];

export async function getOrdemDaPlaylist(): Promise<OrdemDaPlaylist> {
  const v = await AsyncStorage.getItem(KEY_ORDEM_PLAYLIST);
  // Um valor desconhecido -- de uma versão futura, ou de dados estragados --
  // não pode deixar a lista numa ordem que o ecrã não sabe desenhar.
  return ORDENS.includes(v as OrdemDaPlaylist) ? (v as OrdemDaPlaylist) : 'default';
}

export async function setOrdemDaPlaylist(v: OrdemDaPlaylist): Promise<void> {
  await AsyncStorage.setItem(KEY_ORDEM_PLAYLIST, v);
}

/**
 * Como as Liked Songs são ordenadas (9/10), pela mesma razão: voltavam sempre
 * às mais recentes. O iPhone só tem "Recent" e "A–Z" (`title`); o PC ordena
 * também pelo artista e pela duração, nas colunas.
 */
export type OrdemDasGostadas = 'recent' | 'title' | 'artist' | 'duration';

const KEY_ORDEM_GOSTADAS = 'prefs:ordemDasGostadas';
const ORDENS_DAS_GOSTADAS: readonly OrdemDasGostadas[] = ['recent', 'title', 'artist', 'duration'];

export async function getOrdemDasGostadas(): Promise<OrdemDasGostadas> {
  const v = await AsyncStorage.getItem(KEY_ORDEM_GOSTADAS);
  return ORDENS_DAS_GOSTADAS.includes(v as OrdemDasGostadas) ? (v as OrdemDasGostadas) : 'recent';
}

export async function setOrdemDasGostadas(v: OrdemDasGostadas): Promise<void> {
  await AsyncStorage.setItem(KEY_ORDEM_GOSTADAS, v);
}

/**
 * A ordem das músicas na página de um artista (10/10, lib/ordemDoArtista.ts):
 * "Most played" (as reproduções no YouTube Music) ou "Newest" (o ano do
 * álbum). Do aparelho, como as outras ordens.
 */
const KEY_ORDEM_DO_ARTISTA = 'prefs:ordemDoArtista';
export type OrdemDoArtista = 'ouvidas' | 'recentes';
export async function getOrdemDoArtista(): Promise<OrdemDoArtista> {
  const v = await AsyncStorage.getItem(KEY_ORDEM_DO_ARTISTA);
  return v === 'recentes' ? 'recentes' : 'ouvidas';
}
export async function setOrdemDoArtista(v: OrdemDoArtista): Promise<void> {
  await AsyncStorage.setItem(KEY_ORDEM_DO_ARTISTA, v);
}

/**
 * A presença do Discord: mostrar no perfil o que está a tocar.
 *
 * **Desligada de origem, e de propósito.** Isto publica o que estás a ouvir
 * para toda a gente que veja o teu perfil do Discord -- não é o género de
 * coisa que se liga sozinha a ninguém.
 *
 * Só funciona no PC: o Discord expõe-se por um socket local, e no iPhone não
 * há socket nenhum para abrir.
 */
export async function getDiscordRichPresence(): Promise<boolean> {
  return getBool(KEY_DISCORD_ON, false);
}
export async function setDiscordRichPresence(v: boolean): Promise<void> {
  await setBool(KEY_DISCORD_ON, v);
}

/**
 * O id da aplicação do Discord.
 *
 * Vem do utilizador e não embutido aqui: a presença aparece com o NOME da
 * aplicação que a publica, por isso tem de ser uma que ele tenha criado no
 * portal do Discord. Uma nossa mostraria o nosso nome no perfil dele.
 */
export async function getDiscordAppId(): Promise<string> {
  return (await AsyncStorage.getItem(KEY_DISCORD_APP)) ?? '';
}
export async function setDiscordAppId(v: string): Promise<void> {
  await AsyncStorage.setItem(KEY_DISCORD_APP, v.trim());
}

/**
 * A escuta privada: os amigos e o Discord deixam de ver o que está a tocar
 * NESTE aparelho.
 *
 * Do aparelho e não da conta, como a presença -- cada um publica a sua. Mas
 * viaja com as outras preferências (prefsSync): um aparelho acabado de limpar
 * que entra numa conta privada começa privado, que é o lado seguro de errar.
 * Quem liga e desliga é o indicador no leitor (lib/visibilidade.ts).
 */
export async function getEscutaPrivada(): Promise<boolean> {
  return getBool(KEY_ESCUTA_PRIVADA, false);
}
export async function setEscutaPrivada(v: boolean): Promise<void> {
  await setBool(KEY_ESCUTA_PRIVADA, v);
}

/**
 * Mostrar o que o outro aparelho da conta está a tocar (15/11): o aviso de
 * chegada, o botão da barra do PC, a lingueta e o mini do iPhone. Ligada de
 * origem. Do aparelho e não da conta (fica de fora do prefsSync): esconder o
 * iPhone no PC não esconde o PC no iPhone. Quem a lê é o `useHandoffSession`.
 */
export async function getMostrarOutroAparelho(): Promise<boolean> {
  return getBool(KEY_MOSTRAR_OUTRO_APARELHO, true);
}
export async function setMostrarOutroAparelho(v: boolean): Promise<void> {
  await setBool(KEY_MOSTRAR_OUTRO_APARELHO, v);
}

/**
 * "Download Liked Songs" no iPhone (15/11): todas as gostadas, e as que vierem,
 * ficam descarregadas. Desligada de origem. Do aparelho (fica de fora do
 * prefsSync): um iPhone novo na conta não começa a descarregar gigas sozinho.
 * Quem a lê é o `state/gostadasNoAparelho.ts`, chamado no arranque (App.tsx).
 */
export async function getDescarregarGostadas(): Promise<boolean> {
  return getBool(KEY_DESCARREGAR_GOSTADAS, false);
}
export async function setDescarregarGostadas(v: boolean): Promise<void> {
  await setBool(KEY_DESCARREGAR_GOSTADAS, v);
}

/**
 * Os artistas que alguém escolheu quando abriu a app pela primeira vez.
 *
 * Vive num `pref:` e por isso viaja para a conta pelo `lib/prefsSync` -- quem
 * instala no segundo aparelho não volta a ser perguntado.
 *
 * Guarda-se o NOME e não um id de catálogo: é o nome que a recomendação usa
 * em todo o lado (`getTopArtists` devolve nomes, o `chaveDeArtista` compara
 * nomes), e um id do Deezer teria de ser traduzido de volta a cada leitura.
 */
export async function getArtistasSemente(): Promise<string[]> {
  try {
    const guardado = await AsyncStorage.getItem(KEY_SEMENTES);
    if (!guardado) return [];
    const lido = JSON.parse(guardado);
    return Array.isArray(lido) ? lido.filter((n): n is string => typeof n === 'string' && !!n.trim()) : [];
  } catch {
    return [];
  }
}
export async function setArtistasSemente(nomes: readonly string[]): Promise<void> {
  await AsyncStorage.setItem(KEY_SEMENTES, JSON.stringify(nomes.slice(0, 12)));
}

/**
 * O questionário da primeira vez já foi feito (ou saltado) nesta CONTA (26/9).
 * É um `pref:`, por isso viaja pelo `lib/prefsSync`: quem respondeu no iPhone
 * não o vê outra vez no PC.
 */
const KEY_BOAS_VINDAS = 'pref:boasVindas';

/** A intensidade do Smart Shuffle (26/9). Ver `intervaloDaIntensidade`. */
const KEY_INTENSIDADE_SMART = 'pref:smartShuffleIntensidade';
export async function getIntensidadeDoSmartShuffle(): Promise<'poucas' | 'normal' | 'muitas'> {
  try {
    const v = await AsyncStorage.getItem(KEY_INTENSIDADE_SMART);
    return v === 'poucas' || v === 'muitas' ? v : 'normal';
  } catch { return 'normal'; }
}
export async function setIntensidadeDoSmartShuffle(v: 'poucas' | 'normal' | 'muitas'): Promise<void> {
  await AsyncStorage.setItem(KEY_INTENSIDADE_SMART, v);
}
export async function getBoasVindasFeitas(): Promise<boolean> {
  try { return (await AsyncStorage.getItem(KEY_BOAS_VINDAS)) === 'feito'; } catch { return false; }
}
export async function setBoasVindasFeitas(): Promise<void> {
  await AsyncStorage.setItem(KEY_BOAS_VINDAS, 'feito');
}

/**
 * Os artistas favoritos, que sobem ao topo da página dos Artists.
 *
 * Guarda-se a CHAVE canónica (`chaveDeArtista`) e não o nome mostrado: é por
 * ela que a página agrupa, e é ela que faz `Juice WRLD` e `juice wrld` serem o
 * mesmo artista. Guardar o nome punha a estrela num dos cartões e não no
 * outro, conforme a grafia da faixa que ficou à frente.
 *
 * Cache antiga, lida apenas na migração. A store `artistasFavoritos` guarda
 * agora por conta e sincroniza cada alteração e remoção imediatamente.
 */
export async function getArtistasFavoritos(): Promise<string[]> {
  try {
    const guardado = await AsyncStorage.getItem(KEY_ARTISTAS_FAVORITOS);
    if (!guardado) return [];
    const lido = JSON.parse(guardado);
    return Array.isArray(lido) ? lido.filter((c): c is string => typeof c === 'string' && !!c.trim()) : [];
  } catch {
    return [];
  }
}
export async function setArtistasFavoritos(chaves: readonly string[]): Promise<void> {
  await AsyncStorage.setItem(KEY_ARTISTAS_FAVORITOS, JSON.stringify([...new Set(chaves)]));
}

/**
 * O gosto lido do Spotify (`api/spotifyConta.ts`), já com os pesos calculados.
 *
 * Num `pref:` como as sementes, e pela mesma razão: viaja para a conta pelo
 * `lib/prefsSync`, e importar no iPhone chega para o PC recomendar igual.
 */
export async function getGostoDoSpotify(): Promise<GostoDoSpotify | null> {
  try {
    const guardado = await AsyncStorage.getItem(KEY_GOSTO_SPOTIFY);
    if (!guardado) return null;
    const lido = JSON.parse(guardado);
    if (!lido || !Array.isArray(lido.artistas) || typeof lido.lidoEm !== 'number') return null;
    const artistas = lido.artistas.filter(
      (a: any) => a && typeof a.name === 'string' && a.name.trim() && typeof a.plays === 'number' && a.plays > 0,
    );
    return { artistas, lidoEm: lido.lidoEm };
  } catch {
    return null;
  }
}
export async function setGostoDoSpotify(gosto: GostoDoSpotify | null): Promise<void> {
  if (!gosto) await AsyncStorage.removeItem(KEY_GOSTO_SPOTIFY);
  else await AsyncStorage.setItem(KEY_GOSTO_SPOTIFY, JSON.stringify(gosto));
}

export type OrdemDosArtistas = 'az' | 'played_most';
export async function getOrdemDosArtistas(): Promise<OrdemDosArtistas> {
  return await AsyncStorage.getItem('pref:ordemDosArtistas') === 'az' ? 'az' : 'played_most';
}
export async function setOrdemDosArtistas(value: OrdemDosArtistas): Promise<void> {
  await AsyncStorage.setItem('pref:ordemDosArtistas', value);
}

/**
 * Ao mudar a velocidade, o tom acompanha (falso) ou fica onde esta (verdadeiro)?
 *
 * Falso e o de sempre: reamostra, e a musica soa como uma fita abrandada.
 * Verdadeiro estica o tempo e mantem o tom.
 *
 * A escolha nao e so de gosto. No iPhone, reamostrar muda a taxa de saida, e
 * muda-la a meio obriga o AVFoundation a voltar a preparar a cadeia de audio --
 * e e esse o corte que se ouve ao mexer no deslizador da velocidade. Preservar
 * o tom nao muda a taxa e nao corta, em troca de algum artefacto nas
 * velocidades extremas. Um corte ou um artefacto: e por isso que e uma
 * preferencia e nao uma decisao escrita no codigo.
 */
/**
 * O tempo da direita na barra do leitor do iPhone: o total ("3:41") ou o que
 * falta ("−1:23"). Muda-se tocando nele (auditoria, detalhes premium, 4/10).
 */
export async function getTempoRestante(): Promise<boolean> {
  return await AsyncStorage.getItem('pref:tempoRestante') === '1';
}
export async function setTempoRestante(v: boolean): Promise<void> {
  await AsyncStorage.setItem('pref:tempoRestante', v ? '1' : '0');
}

export async function getVelocidadeMantemTom(): Promise<boolean> {
  return await AsyncStorage.getItem('pref:velocidadeMantemTom') === '1';
}
export async function setVelocidadeMantemTom(v: boolean): Promise<void> {
  await AsyncStorage.setItem('pref:velocidadeMantemTom', v ? '1' : '0');
}

/**
 * O último mês cujo resumo ("O teu mês", 7/10) já se mostrou: a chave
 * `AAAA-MM` do `lib/resumoDoMes.ts`. Viaja pela conta (`pref:`): visto no
 * iPhone, o PC não o mostra outra vez.
 */
export async function getResumoVistoEm(): Promise<string | null> {
  return AsyncStorage.getItem('pref:resumoVistoEm');
}
export async function setResumoVistoEm(chave: string): Promise<void> {
  await AsyncStorage.setItem('pref:resumoVistoEm', chave);
}

/**
 * O último ano cuja story ("Your 2026", 2/12/2026) já apareceu sozinha. Viaja pela
 * conta, como o do resumo: vista no iPhone, o PC não a mostra outra vez.
 */
export async function getAnoVistoEm(): Promise<string | null> {
  return AsyncStorage.getItem('pref:anoVistoEm');
}
export async function setAnoVistoEm(ano: string): Promise<void> {
  await AsyncStorage.setItem('pref:anoVistoEm', ano);
}

/**
 * No modo carro, o ecra fica ligado?
 *
 * Ligado por omissao, porque e metade do que o modo carro e: um ecra que
 * apaga a cada trinta segundos num suporte obriga a toca-lo para o acordar,
 * que e exactamente o que nao se quer estar a fazer a conduzir.
 *
 * Desligavel na mesma: quem tem o telemovel a carregar no carro nao precisa,
 * e quem nao o tem pode preferir a bateria. Isto NAO mexe no
 * "manter o ecra ligado" geral -- sao duas definicoes, e o modo carro usa
 * uma etiqueta propria para nao apagar a escolha da outra.
 */
export async function getCarroMantemEcra(): Promise<boolean> {
  return await AsyncStorage.getItem('pref:carroMantemEcra') !== '0';
}
export async function setCarroMantemEcra(v: boolean): Promise<void> {
  await AsyncStorage.setItem('pref:carroMantemEcra', v ? '1' : '0');
}

/**
 * O teto do áudio guardado no iPhone (11/11, `lib/limiteDoAudio.ts`). Nunca
 * atira: o arranque espera por isto antes da primeira limpeza, e uma falha a
 * ler fica nos 300 MB de sempre em vez de parar a cadeia.
 */
export async function getLimiteDoAudio(): Promise<number> {
  try { return lerLimite(await AsyncStorage.getItem('pref:limiteDoAudio')); }
  catch { return LIMITE_DE_ORIGEM; }
}
export async function setLimiteDoAudio(bytes: number): Promise<void> {
  await AsyncStorage.setItem('pref:limiteDoAudio', escreverLimite(bytes));
}

/**
 * A cor da capa no Now Playing do PC (26/9, pedido do João): `janela` enche a
 * janela inteira -- lateral, barra de título e leitor --, `pagina` fica só na
 * página, como era. A janela é o de origem.
 */
export type CorDoLeitor = 'janela' | 'pagina';
export async function getCorNaJanela(): Promise<CorDoLeitor> {
  try { return (await AsyncStorage.getItem(KEY_COR_NA_JANELA)) === 'pagina' ? 'pagina' : 'janela'; } catch { return 'janela'; }
}
export async function setCorNaJanela(v: CorDoLeitor): Promise<void> {
  await AsyncStorage.setItem(KEY_COR_NA_JANELA, v);
}

/**
 * As capas a dois tons no PC (30/10): **desligadas de origem**, a pedido do João.
 * Ligadas, as capas das prateleiras e das grelhas ficam entre dois tons até o
 * rato lhes tocar (`desktop/duotone.web.tsx`).
 */
export async function getDoisTons(): Promise<boolean> {
  try { return (await AsyncStorage.getItem(KEY_DOIS_TONS)) === '1'; } catch { return false; }
}
export async function setDoisTons(v: boolean): Promise<void> {
  await AsyncStorage.setItem(KEY_DOIS_TONS, v ? '1' : '0');
}

/**
 * A capa de metal em 3D do Now Playing do PC (5/11): **desligada de origem**, a
 * pedido do João. Ligada, a capa fica numa caixa de metal que afunda onde está
 * o rato e roda a arrastar (`desktop/CapaMetal3D.web.tsx`).
 */
export async function getCapaMetal3D(): Promise<boolean> {
  try { return (await AsyncStorage.getItem(KEY_CAPA_METAL_3D)) === '1'; } catch { return false; }
}
export async function setCapaMetal3D(v: boolean): Promise<void> {
  await AsyncStorage.setItem(KEY_CAPA_METAL_3D, v ? '1' : '0');
}

/**
 * O ecrã ambiente do PC (25/11): com a música a tocar e a app sozinha um minuto,
 * ela passa ao modo limpo em ecrã inteiro (`lib/ecraAmbiente.ts`). **Ligado de
 * origem**, a pedido do João; só existe na casca em Tauri.
 */
export async function getEcraAmbiente(): Promise<boolean> {
  try { return (await AsyncStorage.getItem(KEY_ECRA_AMBIENTE)) !== '0'; } catch { return true; }
}
export async function setEcraAmbiente(v: boolean): Promise<void> {
  await AsyncStorage.setItem(KEY_ECRA_AMBIENTE, v ? '1' : '0');
}

/**
 * O layout do Now Playing do PC (5/11): "classico" (o de origem) ou "cinema".
 * E o fundo: "capa" (a capa desfocada, o de origem) ou "artista" (a foto do
 * artista, com a capa quando não há foto). Ver `lib/leitorDoPc.ts`.
 */
export async function getDisposicaoDoLeitor(): Promise<DisposicaoEscolhida> {
  try { return lerDisposicaoEscolhida(await AsyncStorage.getItem(KEY_DISPOSICAO_DO_LEITOR)); } catch { return 'classico'; }
}
export async function setDisposicaoDoLeitor(v: DisposicaoEscolhida): Promise<void> {
  await AsyncStorage.setItem(KEY_DISPOSICAO_DO_LEITOR, v);
}
export async function getFundoDoLeitor(): Promise<FundoDoLeitor> {
  try { return lerFundoDoLeitor(await AsyncStorage.getItem(KEY_FUNDO_DO_LEITOR)); } catch { return 'capa'; }
}
export async function setFundoDoLeitor(v: FundoDoLeitor): Promise<void> {
  await AsyncStorage.setItem(KEY_FUNDO_DO_LEITOR, v);
}

/** Os atalhos da lateral do PC, crus: quem os valida é `lerAtalhos`. */
export async function getAtalhosDaLateral(): Promise<unknown> {
  try {
    const bruto = await AsyncStorage.getItem(KEY_ATALHOS_DA_LATERAL);
    return bruto ? JSON.parse(bruto) : [];
  } catch { return []; }
}
export async function setAtalhosDaLateral(lista: readonly unknown[]): Promise<void> {
  await AsyncStorage.setItem(KEY_ATALHOS_DA_LATERAL, JSON.stringify(lista));
}

/** A gaveta da Home, crua: quem a valida é `lerGaveta`. `null` quando ainda não há. */
export async function getGaveta(): Promise<unknown> {
  try {
    const bruto = await AsyncStorage.getItem(KEY_GAVETA);
    return bruto ? JSON.parse(bruto) : null;
  } catch { return null; }
}
export async function setGaveta(gaveta: unknown): Promise<void> {
  await AsyncStorage.setItem(KEY_GAVETA, JSON.stringify(gaveta));
}

/**
 * A Jam em que ESTE aparelho esteve, e quando (18/10, ver `aoAbrirAApp` em
 * lib/jam.ts). Só do aparelho: a conta já sabe de quem é membro, e é isso que
 * arrastava um aparelho para a Jam de outro.
 */
const JAM_DESTE_APARELHO = 'duotone:jam-deste-aparelho:v1';
export async function getJamDesteAparelho(): Promise<{ id: string; em: number } | null> {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(JAM_DESTE_APARELHO)) ?? 'null');
    return v && typeof v.id === 'string' && typeof v.em === 'number' ? v : null;
  } catch {
    return null;
  }
}
export async function setJamDesteAparelho(v: { id: string; em: number } | null): Promise<void> {
  try {
    if (v) await AsyncStorage.setItem(JAM_DESTE_APARELHO, JSON.stringify(v));
    else await AsyncStorage.removeItem(JAM_DESTE_APARELHO);
  } catch {
    // Perder isto só faz não voltar sozinho à Jam: entra-se à mão.
  }
}
