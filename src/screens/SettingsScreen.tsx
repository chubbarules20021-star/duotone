import * as Updates from 'expo-updates';
import { PainelDeSaude } from '../components/PainelDeSaude';
import { RelatarProblema } from '../components/RelatarProblema';
import { FolhaDoListenBrainz } from '../components/FolhaDoListenBrainz';
import { FRASES_DO_SCROBBLING } from '../lib/scrobbling';
import { useScrobbling } from '../state/scrobbling';
import { TrackActionsSheet } from '../components/TrackActionsSheet';
import { FRASES_DA_EXPORTACAO, nomeDoFicheiro, paraCSV, paraJSON } from '../lib/exportarBiblioteca';
import { recolherBiblioteca } from '../lib/recolherBiblioteca';
import { guardarExportacao } from '../lib/guardarExportacao';
import { souAdministrador } from '../api/painelDeSaude';
import { loadCapaIOS, useCapaIOS } from '../state/capaIOS';
import { ESTILOS_DA_CAPA } from '../lib/aparencia';
import { ENDERECO_DA_PRIVACIDADE, ENDERECO_DO_APOIO, ROTULOS } from '../lib/rotulosDasDefinicoes';
import { getCarroMantemEcra, setCarroMantemEcra } from '../lib/prefs';
import { useNotifications } from '../state/notifications';
import { RecommendationPreferences } from '../components/RecommendationPreferences';
import { useOfflineMode } from '../hooks/useOfflineMode';
import { removeOwnProfileMedia } from '../lib/profileMedia';
import { apagarAsMinhasCapas } from '../api/capasDasPlaylists';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, {useEffect, useMemo, useState, useRef } from 'react';
import { lerMarcaDoRefrao, ligarMarcaDoRefrao, useMarcaDoRefrao } from '../state/refrao';
import { lerMostrarOutroAparelho, mostrarOutroAparelho, useMostrarOutroAparelho } from '../state/outroAparelho';
import { lerPermitirExplicitas, permitirExplicitas, usePermitirExplicitas } from '../state/explicitas';
import {
  CHAVE_DAS_GOSTADAS, contarGostadas, faixasGostadas, lerDescarregarGostadas, ligarDescarregarGostadas,
  tirarDownloadsDasGostadas, useDescarregarGostadas,
} from '../state/gostadasNoAparelho';
import { useDownloadDaLista } from '../lib/descarregarFaixa';
import { bytesEstimados, textoDoTamanho } from '../lib/downloadDaLista';
import type { Track } from '../types';
import { Alert, Animated, Linking, StyleSheet, Text, View, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme, STEEL } from '../state/theme';
import { clearLibrary, reporGuardadas } from '../api/library';
import { avisarRemocao, contarMusicas, avisarErro, avisarFeito } from '../lib/avisoDeRemocao';
import { useSaved } from '../state/saved';
import { clearPoTokenMemo } from '../api/potProvider';
import { clearStreamMemo, clearVisitorData, streamEmMemoria } from '../api/ytstream';
import {
  efeitoDaNormalizacao, efeitoDaQualidade, efeitoDeLimparACache, efeitoDeManterOEcra,
  efeitoDoCrossfade, efeitoDoSmartShuffle, efeitoDoGostoDoSpotify, efeitoDoPadrao, efeitoDoRadio,
  efeitoDoAutomix, efeitoDoRecomendado, efeitoDoTemporizador, efeitoDaMarcaDoRefrao, efeitoDoOutroAparelho,
  efeitoDasGostadas, efeitoDoIdioma, efeitoDasExplicitas, efeitoDoPreAmp,
} from '../lib/efeitoDasDefinicoes';
import { IDIOMAS, idiomaAtual, idiomaEscolhido, type Idioma } from '../i18n';
import { escolherIdioma } from '../i18n/escolher';
import { temAutomixNativo } from '../../modules/duotone-audio';
import { estadoDeEnergia } from '../../modules/duotone-diagnostico';
import { quantoPoupar } from '../lib/adiantarFaixas';
import type { GostoDoSpotify } from '../lib/gostoDoSpotify';
import { getGostoDoSpotify } from '../lib/prefs';
import { getLoudnessDb } from '../lib/loudnessCache';
import { limparTodosOsDownloads } from '../lib/descarregarFaixa';
import { idsPedidos } from '../lib/downloadsFixados';
import { supabase } from '../lib/supabase';
import { APP_VERSION } from '../lib/buildInfo';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { Screen, useCabecalhoQueEncolhe } from '../components/Screen';
import { hapticNotification, hapticSelection } from '../lib/haptics';
import {
  getAudioQuality,
  getHapticsEnabled,
  getShowTrackDuration,
  setAudioQuality,
  setAutoplayRadio as persistAutoplayRadio,
  getKeepAwake,
  getNotificationsEnabled,
  setNotificationsEnabled as persistNotifications,
  setKeepAwake as persistKeepAwake,
  setVolumeNormalization as persistVolumeNormalization,
  setPreAmpAutomatico as persistPreAmpAutomatico,
  setHapticsEnabled,
  setHapticsEnabledCache,
  setShowRewindButton as persistShowRewindButton,
  setShowTrackDuration as persistShowTrackDuration,
  setShowTrackDurationCache,
  type AudioQuality,
  getCrossfadeSegundos,
  setAutomix,
  setCrossfadeSegundos,
  setIntensidadeDoSmartShuffle,
  getAtualizarImportadas,
  setAtualizarImportadas,
  getCapaDoEcraBloqueadoADoisTons,
  setCapaDoEcraBloqueadoADoisTons,
  setLimiteDoAudio,
} from '../lib/prefs';
import { definirEstiloDaCapaDoEcraBloqueado } from '../../modules/duotone-remote-commands';
import {
  definirLimiteDoAudioGuardado, formatCacheSize, getAudioCacheBytes, isAudioCached, limiteDoAudioGuardado, useAudioCache,
} from '../lib/youtubeCache';
import { limiteParaGuardar, rotuloDoLimite } from '../lib/limiteDoAudio';
import { BarraDoLimite } from '../components/BarraDoLimite';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { useAuth } from '../state/auth';
import { BarraVelocidade } from '../components/BarraVelocidade';
import { Equalizador, ReporEqualizador } from '../components/Equalizador';
import { EscolhaDoModelo, LinhaDoRecomendado } from '../components/RecomendadoDoEq';
import { ligarRecomendado, useRecomendado } from '../state/recomendado';
import { BottomSheet, BottomSheetGestureGuard } from '../components/BottomSheet';
import { RecuperarPassword } from '../components/RecuperarPassword';
import { Grupo, GrupoQueAbre, Linha, LinhaAlta, LinhaInterruptor, RealceDaLinha } from '../components/ListaAgrupada';
import { Input } from '../components/Input';
import { NOMES_DAS_SECCOES_DO_IPHONE, procurarDefinicoes, type DefinicaoProcuravel, type SeccaoDoIphone } from '../lib/procuraDasDefinicoes';
import { guardarSeccoesAbertas, lerSeccoesAbertas } from '../state/seccoesAbertas';
import { MenuFlutuante, type Ancora } from '../components/MenuFlutuante';
import type { PlayerAction } from '../components/PlayerActionsSheet';
import { chaveDaFaixa, ePlano, PLANO } from '../lib/equalizer';
import { presetDosGanhos, presetsVisiveis, resumoDosPresets } from '../lib/presetsDoEqualizador';
import { usePresets } from '../state/presets';
import { PresetsSheet } from '../components/PresetsSheet';
import { usePlayer } from '../state/player';
import { getLibrary } from '../api/library';
import { DURACOES_DO_CROSSFADE, type DuracaoDoCrossfade } from '../lib/crossfade';
import { resumoDoVarrimento, varrerCatalogo } from '../state/catalogoDeFaixas';
import { partilharRelatorioDeReproducao } from '../lib/relatorioDeReproducao';
import { colors, spacing, type } from '../theme';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { useTemaDaAparencia } from '../state/aparencia';
import { TEMAS } from '../lib/aparencia';


type Props = NativeStackScreenProps<RootStackParamList, 'Settings'>;

export function SettingsScreen({ navigation }: Props) {
  // O painel de saúde (7/10): a entrada só aparece na conta de quem gere a app.
  const contaDoPainel = useAuth((s) => s.session?.user.id ?? null);
  const [administrador, setAdministrador] = useState(false);
  const [painelAberto, setPainelAberto] = useState(false);
  // "Report a problem" (15/11, components/RelatarProblema.tsx).
  const [relatoAberto, setRelatoAberto] = useState(false);
  // O scrobbling (16/11, state/scrobbling.ts).
  const [listenBrainzAberto, setListenBrainzAberto] = useState(false);
  const utilizadorDoListenBrainz = useScrobbling((s) => s.utilizador);
  // Exportar a biblioteca (16/11): escolhe-se o formato, e a folha de partilha guarda-o.
  const [exportarAberto, setExportarAberto] = useState(false);
  const [aExportar, setAExportar] = useState(false);
  const exportarBiblioteca = async (formato: 'json' | 'csv') => {
    setExportarAberto(false);
    if (aExportar) return;
    setAExportar(true);
    try {
      const exportacao = await recolherBiblioteca();
      const agora = new Date(exportacao.exportedAt);
      if (formato === 'json') await guardarExportacao(nomeDoFicheiro(agora, 'json'), paraJSON(exportacao), 'application/json');
      else await guardarExportacao(nomeDoFicheiro(agora, 'csv'), paraCSV(exportacao), 'text/csv');
    } catch (e) {
      avisarErro(mensagemDeErro(e, FRASES_DA_EXPORTACAO.falhou));
    } finally {
      setAExportar(false);
    }
  };
  useEffect(() => { let vivo = true; void souAdministrador(contaDoPainel).then((v) => { if (vivo) setAdministrador(v); }); return () => { vivo = false; }; }, [contaDoPainel]);
  const offline=useOfflineMode();
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const updateState = Updates.useUpdates();
  const checkForAppUpdate = async () => {
    if (checkingUpdate) return;
    if (!Updates.isEnabled) { Alert.alert('Updates unavailable', 'This build does not support over-the-air updates.'); return; }
    setCheckingUpdate(true);
    try {
      if (updateState.isUpdatePending) { Alert.alert('Update ready', 'Close and reopen Duotone when you have finished listening.'); return; }
      const result = await Updates.checkForUpdateAsync();
      if (!result.isAvailable) { Alert.alert('Up to date', 'No compatible update is available.'); return; }
      await Updates.fetchUpdateAsync();
      Alert.alert('Update ready', 'Close and reopen Duotone when you have finished listening.');
    } catch (error) { Alert.alert('Unable to check for updates', error instanceof Error ? error.message : 'Please try again later.'); }
    finally { setCheckingUpdate(false); }
  };
  // O título encolhe ao rolar (3/10, lib/tituloQueEncolhe.ts).
  const cab = useCabecalhoQueEncolhe();
  // As secções que abrem (27/11): quais estão abertas (lembram-se no aparelho), a
  // procura, e a linha encontrada que acende um instante.
  const rolo = useRef<any>(null);
  const [abertas, setAbertas] = useState<Set<SeccaoDoIphone>>(() => new Set());
  useEffect(() => { void lerSeccoesAbertas().then((a) => setAbertas(new Set(a))); }, []);
  const alternar = (id: SeccaoDoIphone) => {
    hapticSelection();
    setAbertas((antes) => {
      const depois = new Set(antes);
      if (depois.has(id)) depois.delete(id); else depois.add(id);
      void guardarSeccoesAbertas([...depois]);
      return depois;
    });
  };
  const ondeEsta = useRef<Partial<Record<SeccaoDoIphone, number>>>({});
  const inicioDasSeccoes = useRef(0);
  const medir = (id: SeccaoDoIphone) => (y: number) => { ondeEsta.current[id] = y; };
  const [procura, setProcura] = useState('');
  const encontradas = useMemo(() => procurarDefinicoes(procura, 'iphone'), [procura]);
  const [realce, setRealce] = useState<string | null>(null);
  const irParaDefinicao = (d: DefinicaoProcuravel) => {
    const seccao = d.iphone!;
    setProcura('');
    setAbertas((antes) => (antes.has(seccao) ? antes : new Set([...antes, seccao])));
    setRealce(d.rotulo);
    // Depois de a secção voltar a ver-se (e abrir): rola até ela, e a linha acende 1,8 s.
    setTimeout(() => {
      const y = ondeEsta.current[seccao];
      if (y !== undefined) rolo.current?.scrollTo?.({ y: Math.max(0, inicioDasSeccoes.current + y - cab.espaco), animated: true });
    }, 60);
    setTimeout(() => setRealce((r) => (r === d.rotulo ? null : r)), 1800);
  };
  const coverStyle = useCapaIOS(s => s.style);
  const temaDaAparencia = useTemaDaAparencia();
  const nomeDoTema = TEMAS.find((t) => t.id === temaDaAparencia)?.nome ?? 'Custom';
  const [carroMantemEcra, setCarroMantemEcraState] = useState(true);
  useEffect(() => {
    let vivo = true;
    void getCarroMantemEcra().then((v) => { if (vivo) setCarroMantemEcraState(v); }).catch(() => {});
    return () => { vivo = false; };
  }, []);
  useEffect(() => { if (Platform.OS === 'ios') void loadCapaIOS(); }, []);
  const [recommendationsOpen,setRecommendationsOpen]=useState(false);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const memoriaDosPresets = usePresets((s) => s.memoria);
  const presetsNaFila = useMemo(() => presetsVisiveis(memoriaDosPresets), [memoriaDosPresets]);
  // O gosto do Spotify, para a frase por baixo da Library. Desde 11/11 sai da
  // biblioteca importada pela conta (api/gostoDaBiblioteca.ts), e não do login
  // oficial, que só aceitava as cinco contas registadas no painel do Spotify.
  const [gostoDoSpotify, setGostoDoSpotifyNoEcra] = useState<GostoDoSpotify | null>(null);
  useEffect(() => {
    let vivo = true;
    void getGostoDoSpotify().then((g) => { if (vivo) setGostoDoSpotifyNoEcra(g); }).catch(() => {});
    return () => { vivo = false; };
  }, []);
  const insets = useSafeAreaInsets();
  const session = useAuth((s) => s.session);
  const signOut = useAuth((s) => s.signOut);
  // A palavra-passe muda-se com um código por email (22/11): o link antigo abria o
  // localhost:3000 do painel do Supabase, onde não corre nada.
  const [aRepor, setARepor] = useState(false);

  const showRewindButton = usePlayer((s) => s.showRewindButton);
  const autoplayRadio = usePlayer((s) => s.autoplayRadio);
  const setAutoplayRadio = usePlayer((s) => s.setAutoplayRadio);
  const volumeNormalization = usePlayer((s) => s.volumeNormalization);
  const setVolumeNormalization = usePlayer((s) => s.setVolumeNormalization);
  const preAmpAutomatico = usePlayer((s) => s.preAmpAutomatico);
  const setShowRewindButton = usePlayer((s) => s.setShowRewindButton);
  // O padrao, e nao a velocidade da faixa a tocar: e isso que este controlo
  // define, e mostrar a outra fazia a barra saltar a cada mudanca de musica.
  const padraoRate = usePlayer((s) => s.padraoRate);
  const padraoGanhos = usePlayer((s) => s.padraoGanhos);
  const setEqGanhos = usePlayer((s) => s.setEqGanhos);
  const setPlaybackRate = usePlayer((s) => s.setPlaybackRate);
  // O Recommended como EQ padrão (25/10).
  const recomendadoLigado = useRecomendado((s) => s.ligado);
  const modeloRecomendado = useRecomendado((s) => s.recomendacao.modelo);
  const sleepTimerTimeLeft = usePlayer((s) => s.sleepTimerTimeLeft);
  const setSleepTimer = usePlayer((s) => s.setSleepTimer);
  const pararNoFimDaFaixa = usePlayer((s) => s.pararNoFimDaFaixa);
  // O que está a tocar AGORA, para cada opção dizer o efeito que tem nesta
  // música -- ver lib/efeitoDasDefinicoes.ts.
  const atual = usePlayer((s) => s.current);
  const motor = usePlayer((s) => s.activeBackend);
  const repeatUma = usePlayer((s) => s.repeatMode === 'one');
  const intensidadeSmart = usePlayer((s) => s.intensidadeSmartShuffle);
  const smartLigado = usePlayer((s) => s.shuffle && s.shuffleInteligente);
  const rateDaFaixa = usePlayer((s) => s.playbackRate);
  const ganhosDaFaixa = usePlayer((s) => s.eqGanhos);
  const ajusteDaFaixa = usePlayer((s) => (s.current ? s.ajustesPorFaixa[chaveDaFaixa(s.current)] : undefined));
  const radioActivo = usePlayer((s) => s.radioActive);
  const modo = useTheme((s) => s.mode);
  const setMode = useTheme((s) => s.setMode);
  // O que a capa a tocar está a dar agora. Serve de amostra na própria
  // escolha: uma opção chamada "segue a capa" tem de mostrar qual é a capa.
  const temaActual = useTheme((s) => s.theme);
  const activeTheme = useTheme((s) => s.theme);

  const [audioQuality, setAudioQualityState] = useState<AudioQuality>('high');
  const [crossfade, setCrossfadeState] = useState<DuracaoDoCrossfade>(0);
  const [showDuration, setShowDuration] = useState(true);
  // As playlists importadas a atualizar-se sozinhas (10/11): ligado de origem.
  const [atualizarImportadas, setAtualizarImportadasEstado] = useState(true);
  // A capa do ecrã bloqueado a dois tons (10/11): desligada de origem.
  const [capaADoisTons, setCapaADoisTons] = useState(false);
  const [hapticsOn, setHapticsOn] = useState(false);
  const [keepAwakeOn, setKeepAwakeOn] = useState(false);
  const [notificationsOn, setNotificationsOn] = useState(true);
  const [cacheBytes, setCacheBytes] = useState(0);
  // O teto do áudio guardado (11/11): vive no youtubeCache, e cada mudança dele
  // (ou uma limpeza, ou um download novo) sobe a revisão.
  const revisaoDaCache = useAudioCache((s) => s.revision);
  const limiteDoAudio = limiteDoAudioGuardado();
  const [limitePorConfirmar, setLimitePorConfirmar] = useState<number | null>(null);
  // Identificação da biblioteca contra um catálogo a sério. Só corre quando
  // se pede: são uma ou duas chamadas de rede por faixa.
  const [aIdentificar, setAIdentificar] = useState(false);
  const [progresso, setProgresso] = useState<{ feitas: number; total: number } | null>(null);
  const [resumoDoCatalogo, setResumoDoCatalogo] = useState<string | null>(null);
  const pararIdentificacao = useRef(false);

  const [signOutOpen, setSignOutOpen] = useState(false);
  const [clearLibraryOpen, setClearLibraryOpen] = useState(false);
  const [clearingLibrary, setClearingLibrary] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);


  useEffect(() => {
    getAudioQuality().then(setAudioQualityState);
    getCrossfadeSegundos().then(setCrossfadeState);
    getShowTrackDuration().then(setShowDuration);
    getAtualizarImportadas().then(setAtualizarImportadasEstado);
    getCapaDoEcraBloqueadoADoisTons().then(setCapaADoisTons);
    getHapticsEnabled().then(setHapticsOn);

    // Só reflete o estado — quem o aplica no arranque é o App.tsx.
    getKeepAwake().then(setKeepAwakeOn);
    getNotificationsEnabled().then(setNotificationsOn);
  }, []);

  // Quanto espaço o "Clear cache" vai libertar. Lê o filesystem: ao abrir o
  // ecrã e de cada vez que a cache muda (baixar o teto apaga músicas).
  useEffect(() => { setCacheBytes(getAudioCacheBytes()); }, [revisaoDaCache]);

  // "Download Liked Songs" (15/11, state/gostadasNoAparelho.ts). A conta volta a
  // fazer-se a cada download que acaba (a revisão da cache sobe).
  const gostadasLigada = useDescarregarGostadas((s) => s.ligada);
  useEffect(lerDescarregarGostadas, []);
  const loteDasGostadas = useDownloadDaLista(CHAVE_DAS_GOSTADAS);
  const [contaDasGostadas, setContaDasGostadas] = useState({ total: 0, descarregadas: 0 });
  useEffect(() => {
    if (Platform.OS !== 'ios' || !gostadasLigada) return;
    let vivo = true;
    void faixasGostadas().then((f) => { if (vivo) setContaDasGostadas(contarGostadas(f)); }).catch(() => {});
    return () => { vivo = false; };
  }, [gostadasLigada, revisaoDaCache, loteDasGostadas.aCorrer]);
  const [gostadasPorConfirmar, setGostadasPorConfirmar] = useState<
    | { tipo: 'subir'; quantas: number; tamanho: string; limite: number }
    | { tipo: 'tirar'; faixas: Track[]; descarregadas: number }
    | null
  >(null);
  const mudarGostadas = async (v: boolean) => {
    hapticSelection();
    const faixas = await faixasGostadas().catch(() => [] as Track[]);
    if (v) {
      // O limite manda: acima dele saem os mais antigos, downloads incluídos.
      const duracoes = faixas.map((t) => t.durationSeconds);
      const limite = limiteParaGuardar(bytesEstimados(duracoes), limiteDoAudioGuardado());
      // Sem a lista (sem rede e sem cache) não há conta a fazer: liga, e descarrega quando der.
      if (faixas.length > 0 && limite !== null) {
        setGostadasPorConfirmar({ tipo: 'subir', quantas: faixas.length, tamanho: textoDoTamanho(duracoes), limite });
        return;
      }
      void ligarDescarregarGostadas(true);
      return;
    }
    const { descarregadas } = contarGostadas(faixas);
    if (descarregadas > 0) { setGostadasPorConfirmar({ tipo: 'tirar', faixas, descarregadas }); return; }
    void ligarDescarregarGostadas(false);
  };

  const aplicarLimite = (bytes: number) => {
    definirLimiteDoAudioGuardado(bytes);
    void setLimiteDoAudio(bytes).catch(() => {});
  };
  // Um teto abaixo do que já está guardado apaga músicas, downloads incluídos:
  // pergunta antes. Acima, ou sem limite, aplica logo.
  const mudarLimite = (bytes: number) => {
    if (bytes < getAudioCacheBytes()) { setLimitePorConfirmar(bytes); return; }
    aplicarLimite(bytes);
  };

  const changeAudioQuality = async (i: number) => {
    const v: AudioQuality = i === 1 ? 'saver' : 'high';
    setAudioQualityState(v);
    hapticSelection();
    await setAudioQuality(v);
  };

  const toggleNotifications = async (v: boolean) => {
    setNotificationsOn(v);
    if (!v) useNotifications.getState().clearBanners();
    hapticSelection();
    await persistNotifications(v);
  };

  const toggleVolumeNormalization = async (v: boolean) => {
    setVolumeNormalization(v);
    hapticSelection();
    await persistVolumeNormalization(v);
  };
  // O "Auto pre-amp" (2/12): ouve-se já, na música que toca.
  const togglePreAmp = async (v: boolean) => {
    usePlayer.getState().setPreAmpAutomatico(v);
    hapticSelection();
    await persistPreAmpAutomatico(v);
  };

  // O AutoMix (25/10): na store, porque o leitor lê-o a cada tique.
  const automix = usePlayer((s) => s.automix);
  const toggleAutomix = (v: boolean) => {
    usePlayer.setState({ automix: v });
    hapticSelection();
    void setAutomix(v);
  };

  // A risca do refrão na barra do Now Playing (25/10, desligada de origem).
  const marcaDoRefrao = useMarcaDoRefrao((s) => s.ligada);
  useEffect(lerMarcaDoRefrao, []);
  // A língua (15/11, src/i18n): vale quando a app voltar a abrir.
  const [idioma, setIdioma] = useState<Idioma>(idiomaEscolhido());
  // O PC a tocar (15/11): o aviso, a lingueta e o mini. Ligada de origem.
  const mostrarOutro = useMostrarOutroAparelho((s) => s.mostrar);
  useEffect(lerMostrarOutroAparelho, []);
  // "Allow explicit content" (1/12): ligada de origem.
  const comExplicitas = usePermitirExplicitas((s) => s.permitir);
  useEffect(lerPermitirExplicitas, []);

  const toggleAutoplayRadio = async (v: boolean) => {
    setAutoplayRadio(v);
    hapticSelection();
    await persistAutoplayRadio(v);
  };

  const toggleShowRewind = async (v: boolean) => {
    setShowRewindButton(v);
    hapticSelection();
    await persistShowRewindButton(v);
  };

  const toggleShowDuration = async (v: boolean) => {
    setShowDuration(v);
    setShowTrackDurationCache(v);
    hapticSelection();
    await persistShowTrackDuration(v);
  };

  const toggleHaptics = async (v: boolean) => {
    if (v) setHapticsEnabledCache(true);
    hapticSelection();
    setHapticsOn(v);
    setHapticsEnabledCache(v);
    await setHapticsEnabled(v);
  };

  const toggleKeepAwake = async (v: boolean) => {
    setKeepAwakeOn(v);
    hapticSelection();
    await persistKeepAwake(v);
    if (v) {
      await activateKeepAwakeAsync();
    } else {
      deactivateKeepAwake();
    }
  };

  const changeCrossfade = (indice: number) => {
    const valor = DURACOES_DO_CROSSFADE[indice] ?? 0;
    setCrossfadeState(valor);
    usePlayer.setState({ crossfadeSegundos: valor });
    void setCrossfadeSegundos(valor);
  };

  const identificarBiblioteca = async () => {
    setAIdentificar(true);
    setResumoDoCatalogo(null);
    pararIdentificacao.current = false;
    try {
      const faixas = await getLibrary();
      const r = await varrerCatalogo(
        faixas,
        (feitas, total) => setProgresso(total ? { feitas, total } : null),
        () => pararIdentificacao.current,
      );
      setResumoDoCatalogo(resumoDoVarrimento(r));
    } catch {
      setResumoDoCatalogo("Couldn't finish. Check your connection and try again.");
    } finally {
      setProgresso(null);
      setAIdentificar(false);
    }
  };

  const doClearCache = async () => {
    // Todo o áudio, os downloads pedidos incluídos, e os que estão a meio
    // (ver o efeito por baixo do botão, que o diz antes de carregar).
    await limparTodosOsDownloads();
    clearStreamMemo();
    clearPoTokenMemo();
    // O visitorData sobrevivia ao "Clear cache" (24h no AsyncStorage). Se a
    // Google o marcasse, limpar a cache nao resolvia nada ate ele expirar.
    clearVisitorData();
    setCacheBytes(getAudioCacheBytes());
    // Um aviso que não interrompe (3/10): era um alerta com "OK".
    avisarRemocao({ texto: 'Cache cleared', detalhe: 'Downloaded songs and saved links' });
  };

  const doClearLibrary = async () => {
    setClearingLibrary(true);
    try {
      const tiradas = await clearLibrary();
      setClearLibraryOpen(false);
      // Com "Undo" (3/10): as mesmas linhas voltam, com as datas de antes.
      avisarRemocao({
        texto: 'Liked Songs cleared',
        detalhe: contarMusicas(tiradas.length),
        desfazer: async () => { await reporGuardadas(tiradas); void useSaved.getState().refresh(); },
      });
    } catch (e: any) {
      avisarErro(mensagemDeErro(e, "Couldn't clear the library."));
    } finally {
      setClearingLibrary(false);
    }
  };

  const doDeleteAccount = async () => {
    setDeletingAccount(true);
    try {
      await removeOwnProfileMedia();
      await apagarAsMinhasCapas();
      const { error } = await supabase.rpc('delete_user_account');
      if (error) throw error;
      setDeleteAccountOpen(false);
      hapticNotification();
      await signOut();
      Alert.alert('Deleted', 'Your account has been deleted.');
    } catch (e: any) {
      avisarErro(mensagemDeErro(e, "Couldn't delete your account."));
    } finally {
      setDeletingAccount(false);
    }
  };

  // O que cada opção está a fazer agora -- a linha por baixo de cada uma. As
  // frases vivem em lib/efeitoDasDefinicoes.ts, testadas; aqui só se junta o
  // estado que elas pedem.
  const doYouTube = !!atual && atual.source === 'youtube';
  const descarregadaAgora = doYouTube && isAudioCached(atual!.sourceId);
  const streamAgora = doYouTube ? streamEmMemoria(atual!.sourceId, audioQuality) : null;
  const efeitos = {
    smart: efeitoDoSmartShuffle({ intensidade: intensidadeSmart, ligado: smartLigado }),
    qualidade: efeitoDaQualidade({
      escolha: audioQuality, motor: atual ? motor : null, descarregada: descarregadaAgora,
      kbps: streamAgora?.kbps ?? null, codec: streamAgora?.codec ?? null,
    }),
    crossfade: efeitoDoCrossfade({ segundos: crossfade, repeatUma }),
    automix: efeitoDoAutomix({ ligado: automix, crossfadeS: crossfade, aPoupar: quantoPoupar(estadoDeEnergia()) === 'tudo' }),
    refrao: efeitoDaMarcaDoRefrao({ ligada: marcaDoRefrao }),
    velocidade: efeitoDoPadrao({
      tipo: 'velocidade', temFaixa: !!atual,
      temAjusteProprio: !!ajusteDaFaixa && ajusteDaFaixa.rate !== null,
      igualAoPadrao: Math.abs(rateDaFaixa - padraoRate) < 0.005,
      valorDaFaixa: `${Number(rateDaFaixa.toFixed(2))}×`,
    }),
    equalizador: recomendadoLigado ? efeitoDoRecomendado({ modelo: modeloRecomendado }) : efeitoDoPadrao({
      tipo: 'equalizador', temFaixa: !!atual,
      temAjusteProprio: !!ajusteDaFaixa && ajusteDaFaixa.ganhos !== null,
      igualAoPadrao: ganhosDaFaixa.length === padraoGanhos.length
        && ganhosDaFaixa.every((g, i) => Math.abs(g - padraoGanhos[i]) < 0.05),
    }),
    temporizador: efeitoDoTemporizador({ restanteS: sleepTimerTimeLeft, agora: new Date(), noFimDaFaixa: pararNoFimDaFaixa }),
    normalizacao: efeitoDaNormalizacao({
      ligada: volumeNormalization, temFaixa: doYouTube,
      loudnessDb: doYouTube ? getLoudnessDb(atual!.sourceId) : null,
    }),
    radio: efeitoDoRadio({ ligado: autoplayRadio, aTocarRadio: radioActivo }),
    explicitas: efeitoDasExplicitas(comExplicitas),
    preAmp: efeitoDoPreAmp(preAmpAutomatico),
    ecra: efeitoDeManterOEcra(keepAwakeOn),
    outroAparelho: efeitoDoOutroAparelho({ mostrar: mostrarOutro, outro: 'PC' }),
    idioma: efeitoDoIdioma({
      escolhido: idioma, emVigor: idiomaAtual(), nomeDoEscolhido: IDIOMAS.find(([id]) => id === idioma)?.[1] ?? 'English',
    }),
    gostadas: efeitoDasGostadas({
      ligada: gostadasLigada, total: contaDasGostadas.total, descarregadas: contaDasGostadas.descarregadas,
      aCorrer: loteDasGostadas.aCorrer, espera: loteDasGostadas.espera,
    }),
    cache: efeitoDeLimparACache({ bytes: cacheBytes, downloads: idsPedidos().filter(isAudioCached).length }),
    spotify: efeitoDoGostoDoSpotify({
      artistas: gostoDoSpotify?.artistas.length ?? 0, lidoEm: gostoDoSpotify?.lidoEm ?? null, agora: Date.now(),
    }),
  };

  // As escolhas abrem um menu junto ao dedo (variante B, 4/10): a linha mostra
  // o valor, e o menu tem o ✓ na escolhida.
  const indiceDoTemporizador = pararNoFimDaFaixa ? 5 : sleepTimerTimeLeft === 0 ? 0
    : sleepTimerTimeLeft <= 15 * 60 ? 1
    : sleepTimerTimeLeft <= 30 * 60 ? 2
    : sleepTimerTimeLeft <= 45 * 60 ? 3 : 4;
  const escolhas: Record<string, { opcoes: string[]; atual: number; escolher: (i: number) => void }> = {
    smart: {
      opcoes: ['Few', 'Some', 'Lots'],
      atual: ['poucas', 'normal', 'muitas'].indexOf(intensidadeSmart),
      escolher: (i) => {
        const v = (['poucas', 'normal', 'muitas'] as const)[i] ?? 'normal';
        usePlayer.setState({ intensidadeSmartShuffle: v });
        void setIntensidadeDoSmartShuffle(v);
      },
    },
    crossfade: {
      opcoes: ['Off', '3 seconds', '6 seconds', '9 seconds'],
      atual: DURACOES_DO_CROSSFADE.indexOf(crossfade),
      escolher: changeCrossfade,
    },
    temporizador: {
      opcoes: ['Off', '15 minutes', '30 minutes', '45 minutes', '1 hour', 'End of track'],
      atual: indiceDoTemporizador,
      escolher: (i) => (i === 5 ? usePlayer.getState().setSleepTimerNoFimDaFaixa() : setSleepTimer([0, 15, 30, 45, 60][i] ?? 0)),
    },
    qualidade: { opcoes: ['High', 'Data saver'], atual: audioQuality === 'saver' ? 1 : 0, escolher: (i) => void changeAudioQuality(i) },
    destaque: { opcoes: ['Steel', 'Cover'], atual: modo === 'cover' ? 1 : 0, escolher: (i) => void setMode(i === 1 ? 'cover' : 'steel') },
    idioma: {
      opcoes: IDIOMAS.map(([, nome]) => nome),
      atual: Math.max(0, IDIOMAS.findIndex(([id]) => id === idioma)),
      escolher: (i) => { const v = IDIOMAS[i]?.[0] ?? 'en'; setIdioma(v); escolherIdioma(v); },
    },
    capa: {
      opcoes: ESTILOS_DA_CAPA.map((e) => e.nome),
      atual: Math.max(0, ESTILOS_DA_CAPA.findIndex((e) => e.valor === coverStyle)),
      escolher: (i) => useCapaIOS.getState().setStyle(ESTILOS_DA_CAPA[i]?.valor ?? 'floating'),
    },
  };
  const [menu, setMenu] = useState<{ chave: string; ancora: Ancora } | null>(null);
  const abrirMenu = (chave: string) => (ancora: Ancora) => setMenu({ chave, ancora });
  const valorDe = (chave: string) => escolhas[chave].opcoes[escolhas[chave].atual] ?? null;
  const accoesDoMenu: PlayerAction[] = menu
    ? escolhas[menu.chave].opcoes.map((nome, i) => ({
      label: nome,
      icon: 'checkmark',
      escolhida: i === escolhas[menu.chave].atual,
      onPress: () => { escolhas[menu.chave].escolher(i); setMenu(null); },
    }))
    : [];

  // O equalizador padrão saiu da página para uma folha (4/10); a linha diz o
  // preset que ele é, se for um.
  const [eqAberto, setEqAberto] = useState(false);
  const presetDoPadrao = presetDosGanhos(presetsNaFila, padraoGanhos);
  const valorDoEq = recomendadoLigado ? 'Recommended' : presetDoPadrao?.nome ?? (ePlano(padraoGanhos) ? 'Flat' : 'Custom');
  const amostraDoDestaque = modo === 'cover' ? temaActual : STEEL;

  return (
    <Screen title="Settings" onBack={() => navigation.goBack()} encolhe={cab}>
      <RecommendationPreferences visible={recommendationsOpen} onClose={()=>setRecommendationsOpen(false)}/>
      <PresetsSheet visible={presetsOpen} onClose={() => setPresetsOpen(false)} ganhosIniciais={padraoGanhos} />
      <EqualizadorPadrao visivel={eqAberto} aoFechar={() => setEqAberto(false)} ganhos={padraoGanhos} presets={presetsNaFila} efeito={efeitos.equalizador} />
      <MenuFlutuante visivel={!!menu} ancora={menu?.ancora ?? null} accoes={accoesDoMenu} aoFechar={() => setMenu(null)} />
      <Animated.ScrollView
        ref={rolo}
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
        onScroll={cab.onScroll}
        scrollEventThrottle={cab.scrollEventThrottle}
        scrollIndicatorInsets={{ top: cab.espaco }}
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingTop: cab.espaco,
          paddingBottom: insets.bottom + 48,
          gap: spacing.xl,
        }}
      >
        {/* Arrumadas a 26/9 (pedido do João): o que se usa, e mais nada. A 4/10
            passaram à lista agrupada dos Ajustes do iPhone, com o que cada opção faz
            no rodapé (lib/efeitoDasDefinicoes.ts). A 27/11, por secções que abrem
            (`docs/definicoes-por-seccoes-maquete.html`): cada uma mostra as uma ou
            duas que mais se mexem, e "More" abre o resto ali mesmo; a procura em
            cima encontra qualquer uma (`lib/procuraDasDefinicoes.ts`). */}
        <Input icon="search" placeholder="Search settings" value={procura} onChangeText={setProcura}
          onClear={() => setProcura('')} autoCorrect={false} autoCapitalize="none" returnKeyType="search" />
        {procura.trim() ? (
          encontradas.length ? (
            <Grupo titulo="Results">
              {encontradas.map((d) => (
                <Linha key={d.rotulo} icone="search" rotulo={d.rotulo} valor={NOMES_DAS_SECCOES_DO_IPHONE[d.iphone!]} chevron
                  aoTocar={() => irParaDefinicao(d)} />
              ))}
            </Grupo>
          ) : <Text style={styles.semResultados}>No settings match.</Text>
        ) : null}

        {/* O espaço entre as secções (28/11, E8 da análise do iPhone): o `gap` do
            ScrollView não chega cá dentro, e o título de cada secção colava-se à
            nota da anterior. */}
        <View style={[styles.seccoes, procura.trim() ? styles.escondidas : undefined]} onLayout={(e) => { inicioDasSeccoes.current = e.nativeEvent.layout.y; }}>
        <RealceDaLinha.Provider value={realce}>
        <GrupoQueAbre titulo="Playback" aberto={abertas.has('playback')} aoAlternar={() => alternar('playback')} aoMedir={medir('playback')}
          rodape={[{ rotulo: ROTULOS.smartShuffle, frase: efeitos.smart }, { rotulo: ROTULOS.crossfade, frase: efeitos.crossfade }]}
          rodapeDoResto={[{ rotulo: ROTULOS.automix, frase: efeitos.automix }, { rotulo: ROTULOS.refraoNaBarra, frase: efeitos.refrao },
            { rotulo: ROTULOS.velocidade, frase: efeitos.velocidade }, { rotulo: ROTULOS.temporizador, frase: efeitos.temporizador },
            { rotulo: ROTULOS.autoplay, frase: efeitos.radio }, { rotulo: ROTULOS.explicitas, frase: efeitos.explicitas }]}
          resto={<>
            {/* O AutoMix (25/10): só com o binário que sabe agendar a entrada.
                Sem ele seria uma opção que não faz nada. */}
            {temAutomixNativo ? (
              <LinhaInterruptor icone="pulse" rotulo={ROTULOS.automix} valor={automix} aoMudar={toggleAutomix} />
            ) : null}
            <LinhaInterruptor icone="flag-outline" rotulo={ROTULOS.refraoNaBarra} valor={marcaDoRefrao}
              aoMudar={(v) => { hapticSelection(); ligarMarcaDoRefrao(v); }} />
            <LinhaAlta icone="speedometer-outline" rotulo={ROTULOS.velocidade}>
              <BarraVelocidade valor={padraoRate} aoMudar={(v) => setPlaybackRate(v, true)} />
            </LinhaAlta>
            <Linha
              icone="moon"
              rotulo={ROTULOS.temporizador}
              valor={sleepTimerTimeLeft > 0 ? formatTimeLeft(sleepTimerTimeLeft) : 'Off'}
              chevron
              aoTocar={abrirMenu('temporizador')}
            />
            <LinhaInterruptor icone="radio-outline" rotulo={ROTULOS.autoplay} valor={autoplayRadio} aoMudar={toggleAutoplayRadio} />
            <LinhaInterruptor icone="alert-circle-outline" rotulo={ROTULOS.explicitas} valor={comExplicitas}
              aoMudar={(v) => { hapticSelection(); permitirExplicitas(v); }} />
          </>}>
          <Linha icone="sparkles" rotulo={ROTULOS.smartShuffle} valor={valorDe('smart')} chevron aoTocar={abrirMenu('smart')} />
          <Linha icone="swap-horizontal" rotulo={ROTULOS.crossfade} valor={valorDe('crossfade')} chevron aoTocar={abrirMenu('crossfade')} />
        </GrupoQueAbre>

        <GrupoQueAbre titulo="Sound" aberto={abertas.has('sound')} aoAlternar={() => alternar('sound')} aoMedir={medir('sound')}
          rodape={[{ rotulo: ROTULOS.equalizador, frase: efeitos.equalizador }, { rotulo: 'Audio quality', frase: efeitos.qualidade }]}
          rodapeDoResto={[{ rotulo: 'Even out volume', frase: efeitos.normalizacao }, { rotulo: ROTULOS.preAmp, frase: efeitos.preAmp ?? 'Lowers the whole song by your biggest boost, so boosts stay clean instead of compressed. Songs sound quieter.' }, { rotulo: 'Presets', frase: resumoDosPresets(memoriaDosPresets) }]}
          resto={<>
            <LinhaInterruptor icone="volume-medium" rotulo="Even out volume" valor={volumeNormalization} aoMudar={toggleVolumeNormalization} />
            <LinhaInterruptor icone="trending-down-outline" rotulo={ROTULOS.preAmp} valor={preAmpAutomatico} aoMudar={togglePreAmp} />
            <Linha icone="list" rotulo="Presets" valor={String(presetsNaFila.length)} chevron aoTocar={() => setPresetsOpen(true)} />
          </>}>
          <Linha icone="options" rotulo={ROTULOS.equalizador} valor={valorDoEq} chevron aoTocar={() => setEqAberto(true)} />
          <Linha icone="pulse" rotulo="Audio quality" valor={valorDe('qualidade')} chevron aoTocar={abrirMenu('qualidade')} />
        </GrupoQueAbre>

        <GrupoQueAbre titulo="Appearance" aberto={abertas.has('appearance')} aoAlternar={() => alternar('appearance')} aoMedir={medir('appearance')}
          rodapeDoResto={[{ rotulo: ROTULOS.idioma, frase: efeitos.idioma }, { rotulo: ROTULOS.acento, frase: 'Cover follows the artwork of whatever is playing, and the sheets show it blurred.' }]}
          resto={<>
            <Linha icone="language-outline" rotulo={ROTULOS.idioma} valor={valorDe('idioma')} chevron aoTocar={abrirMenu('idioma')} />
            {Platform.OS === 'ios' && (
              <Linha icone="cube-outline" rotulo="Artwork style" valor={valorDe('capa')} chevron aoTocar={abrirMenu('capa')} />
            )}
            {/* O ecrã bloqueado (10/11): a capa que o iOS mostra no cartão, em grande e no fundo. */}
            {Platform.OS === 'ios' && (
              <LinhaInterruptor icone="contrast-outline" rotulo="Two-tone lock screen" valor={capaADoisTons}
                aoMudar={(v: boolean) => { setCapaADoisTons(v); definirEstiloDaCapaDoEcraBloqueado(v ? 'duotone' : 'original'); void setCapaDoEcraBloqueadoADoisTons(v); }} />
            )}
            <LinhaInterruptor icone="time-outline" rotulo={ROTULOS.duracao} valor={showDuration} aoMudar={toggleShowDuration} />
            <LinhaInterruptor icone="play-back" rotulo={ROTULOS.recuo} valor={showRewindButton} aoMudar={toggleShowRewind} />
          </>}>
          {/* A personalização (10/10): temas, o fundo, as listas e o leitor. */}
          {Platform.OS === 'ios' && (
            <Linha icone="color-wand-outline" rotulo="Customise" valor={nomeDoTema} chevron aoTocar={() => navigation.navigate('Personalizar')} />
          )}
          <Linha
            icone="color-palette"
            rotulo={ROTULOS.acento}
            antesDoValor={
              <LinearGradient colors={amostraDoDestaque.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.amostra} />
            }
            valor={valorDe('destaque')}
            chevron
            aoTocar={abrirMenu('destaque')}
          />
        </GrupoQueAbre>

        <GrupoQueAbre titulo="General" aberto={abertas.has('general')} aoAlternar={() => alternar('general')} aoMedir={medir('general')}
          rodapeDoResto={[{ rotulo: ROTULOS.outroAparelhoNoIphone, frase: efeitos.outroAparelho }, { rotulo: 'Keep screen awake', frase: efeitos.ecra }]}
          resto={<>
            <LinhaInterruptor icone="desktop-outline" rotulo={ROTULOS.outroAparelhoNoIphone} valor={mostrarOutro}
              aoMudar={(v: boolean) => { hapticSelection(); mostrarOutroAparelho(v); }} />
            <LinhaInterruptor icone="sunny" rotulo="Keep screen awake" valor={keepAwakeOn} aoMudar={toggleKeepAwake} />
            <LinhaInterruptor
              icone="car"
              rotulo="Keep screen on in car mode"
              valor={carroMantemEcra}
              aoMudar={(v) => { setCarroMantemEcraState(v); void setCarroMantemEcra(v).catch(() => {}); }}
            />
          </>}>
          <LinhaInterruptor icone="phone-portrait-outline" rotulo="Haptic feedback" valor={hapticsOn} aoMudar={toggleHaptics} />
          <LinhaInterruptor icone="notifications" rotulo={ROTULOS.mensagens} valor={notificationsOn} aoMudar={toggleNotifications} />
        </GrupoQueAbre>

        <GrupoQueAbre titulo="Library" aberto={abertas.has('library')} aoAlternar={() => alternar('library')} aoMedir={medir('library')}
          rodapeDoResto={[
            { rotulo: ROTULOS.recomendacoes, frase: offline ? 'Connect to the internet to change your recommendations.' : Platform.OS === 'ios' ? efeitos.spotify : 'Songs you hid and artists you want to hear less often.' },
            { rotulo: ROTULOS.identificar, frase: resumoDoCatalogo ?? 'Fix artist names, titles and covers with a music catalogue, or find duplicates and songs that no longer play.' },
            { rotulo: ROTULOS.atualizarImportadas, frase: 'Playlists you imported from a link pick up the songs added there since, once a day when you open them.' },
          ]}
          resto={<>
            <Linha icone="heart" rotulo={ROTULOS.recomendacoes} chevron desativada={offline} aoTocar={() => setRecommendationsOpen(true)} />
            {/* A conta do Spotify (11/11): o cartão está no ecrã de importar, com o login do próprio Spotify. */}
            {Platform.OS === 'ios' && (
              <Linha icone="musical-notes" rotulo={ROTULOS.contaDoSpotify} chevron desativada={offline}
                aoTocar={() => navigation.navigate('ImportYouTube')} />
            )}
            <Linha
              icone="pricetag"
              rotulo={aIdentificar ? 'Stop identifying' : ROTULOS.identificar}
              acao
              valor={progresso ? `${progresso.feitas} of ${progresso.total}` : null}
              aCarregar={aIdentificar && !progresso}
              desativada={offline && !aIdentificar}
              aoTocar={aIdentificar ? () => { pararIdentificacao.current = true; } : () => void identificarBiblioteca()}
            />
            <Linha icone="download" rotulo={ROTULOS.exportarBiblioteca} chevron aCarregar={aExportar} desativada={offline || aExportar} aoTocar={() => setExportarAberto(true)} />
            <LinhaInterruptor icone="refresh" rotulo={ROTULOS.atualizarImportadas} valor={atualizarImportadas}
              aoMudar={(v: boolean) => { setAtualizarImportadasEstado(v); void setAtualizarImportadas(v); }} />
          </>}>
          <Linha icone="checkmark-done" rotulo={ROTULOS.libraryCheck} chevron aoTocar={() => navigation.navigate('LibraryCheck')} />
        </GrupoQueAbre>

        {/* O "Clear cache" apaga TODO o áudio guardado, os downloads feitos de
            propósito incluídos -- e o rodapé di-lo antes de se carregar. */}
        <GrupoQueAbre titulo="Storage" aberto={abertas.has('storage')} aoAlternar={() => alternar('storage')} aoMedir={medir('storage')}
          rodape={['Songs are kept on the phone so they play with the screen locked.',
            Number.isFinite(limiteDoAudio)
              ? 'Above the limit, the oldest cached songs and downloads are removed automatically.'
              : 'With no limit, songs stay on the phone until you clear the cache.']}
          rodapeDoResto={[{ rotulo: ROTULOS.descarregarGostadas, frase: efeitos.gostadas }, { rotulo: 'Storage limit', frase: efeitos.cache }]}
          resto={<>
            {Platform.OS === 'ios' && (
              <LinhaInterruptor icone="heart-circle" rotulo={ROTULOS.descarregarGostadas} valor={gostadasLigada}
                aoMudar={(v: boolean) => { void mudarGostadas(v); }} />
            )}
            <Linha icone="trash" rotulo="Clear cache" acao aoTocar={() => void doClearCache()} />
          </>}>
          <Linha icone="arrow-down-circle" rotulo="Downloads" valor={formatCacheSize(cacheBytes)} chevron aoTocar={() => navigation.navigate('Downloads')} />
          {/* O teto (11/11): era 300 MB fixos. */}
          <LinhaAlta icone="server" rotulo="Storage limit">
            <BarraDoLimite valor={limitePorConfirmar ?? limiteDoAudio} aoMudar={mudarLimite} />
          </LinhaAlta>
        </GrupoQueAbre>

        <GrupoQueAbre titulo="Account" aberto={abertas.has('account')} aoAlternar={() => alternar('account')} aoMedir={medir('account')}
          rodape={offline ? 'Offline · connect to manage your account.' : null}
          resto={<>
            <Linha icone="key" rotulo={ROTULOS.reporPassword} acao desativada={offline} aoTocar={() => setARepor(true)} />
            <Linha icone="log-out-outline" rotulo={ROTULOS.sair} acao aoTocar={() => setSignOutOpen(true)} />
            <Linha icone="heart-dislike" rotulo="Clear Liked Songs" perigo desativada={offline} aoTocar={() => setClearLibraryOpen(true)} />
            <Linha icone="trash" rotulo={ROTULOS.apagarConta} perigo desativada={offline} aoTocar={() => setDeleteAccountOpen(true)} />
          </>}>
          <Linha icone="mail" rotulo={ROTULOS.email} valor={session?.user?.email ?? '—'} />
        </GrupoQueAbre>

        {/* As escutas vão do iPhone direto ao ListenBrainz (16/11): nada passa pelo servidor do Duotone. */}
        <GrupoQueAbre titulo="Scrobbling" aberto={false} aoAlternar={() => {}} aoMedir={medir('scrobbling')}
          rodape="Songs count at half their length, or four minutes. Private listening sends nothing.">
          <Linha icone="radio" rotulo={FRASES_DO_SCROBBLING.titulo} chevron desativada={offline}
            valor={utilizadorDoListenBrainz ?? FRASES_DO_SCROBBLING.desligado} aoTocar={() => setListenBrainzAberto(true)} />
        </GrupoQueAbre>
        <FolhaDoListenBrainz visible={listenBrainzAberto} onClose={() => setListenBrainzAberto(false)} />

        {/* O relatório vai pela folha de partilha: quem precisa dele é quem o
            vai mandar a alguém. */}
        <GrupoQueAbre titulo="About" aberto={abertas.has('about')} aoAlternar={() => alternar('about')} aoMedir={medir('about')}
          rodape="If a song won't play, send this so it can be fixed."
          resto={<>
            <Linha icone="information-circle" rotulo={ROTULOS.versao} valor={APP_VERSION} />
            {Platform.OS === 'ios' && <>
              <Linha icone="refresh-outline" rotulo="Check for Updates" valor={checkingUpdate ? 'Checking…' : updateState.isUpdatePending ? 'Ready to install' : null} chevron aoTocar={() => { void checkForAppUpdate(); }} />
              <Linha icone="information-circle-outline" rotulo="Update channel" valor={Updates.channel || 'Not enabled'} />
              <Linha icone="checkmark-circle-outline" rotulo="OTA revision" valor={Updates.isEmbeddedLaunch ? 'CarPlay V13 – Midnight Deluxe' : 'CarPlay V13 OTA'} />
            </>}
            <Linha icone="stats-chart-outline" rotulo="Listening statistics" chevron aoTocar={() => navigation.navigate('ListeningStats')} />
            <Linha icone="cafe" rotulo={ROTULOS.apoiar} chevron aoTocar={() => { void Linking.openURL(ENDERECO_DO_APOIO).catch(() => {}); }} />
            <Linha icone="shield-checkmark" rotulo={ROTULOS.privacidade} chevron aoTocar={() => { void Linking.openURL(ENDERECO_DA_PRIVACIDADE).catch(() => {}); }} />
            <Linha
              icone="paper-plane"
              rotulo="Send playback report"
              acao
              aoTocar={() => { void partilharRelatorioDeReproducao().catch(() => {}); }}
            />
            {/* Só na conta do João (7/10, supabase/painel-de-saude.sql). */}
            {administrador ? <Linha icone="pulse" rotulo="App health" chevron aoTocar={() => setPainelAberto(true)} /> : null}
          </>}>
          {/* Com uma descrição, direto para o João (15/11): várias pessoas
              adicionavam-no como amigo só para dizer que algo falhava. */}
          <Linha icone="bug" rotulo={ROTULOS.relatarProblema} acao desativada={offline} aoTocar={() => setRelatoAberto(true)} />
        </GrupoQueAbre>
        </RealceDaLinha.Provider>
        </View>
        <PainelDeSaude visivel={painelAberto} aoFechar={() => setPainelAberto(false)} />
        <RelatarProblema visible={relatoAberto} onClose={() => setRelatoAberto(false)} />
        <TrackActionsSheet
          visible={exportarAberto}
          track={null}
          onClose={() => setExportarAberto(false)}
          cabecalho={{ titulo: FRASES_DA_EXPORTACAO.rotulo, subtitulo: FRASES_DA_EXPORTACAO.descricao, capas: [] }}
          actions={[
            { icon: 'grid-outline' as any, label: FRASES_DA_EXPORTACAO.csv, onPress: () => void exportarBiblioteca('csv') },
            { icon: 'document-text-outline' as any, label: FRASES_DA_EXPORTACAO.json, onPress: () => void exportarBiblioteca('json') },
          ]}
        />
      </Animated.ScrollView>

      <ConfirmSheet
        visible={signOutOpen}
        title="Sign out"
        message={session?.user?.email ?? undefined}
        confirmLabel="Sign out"
        destructive
        onClose={() => setSignOutOpen(false)}
        onConfirm={() => {
          setSignOutOpen(false);
          // O signOut fecha o leitor (state/auth.ts).
          signOut();
        }}
      />

      <ConfirmSheet
        visible={limitePorConfirmar !== null}
        title="Lower the storage limit?"
        message={limitePorConfirmar === null ? undefined
          : `Duotone is using ${formatCacheSize(cacheBytes)}. The oldest songs, downloads included, will be removed until it fits in ${rotuloDoLimite(limitePorConfirmar)}.`}
        confirmLabel="Lower limit"
        destructive
        onClose={() => setLimitePorConfirmar(null)}
        onConfirm={() => {
          if (limitePorConfirmar !== null) aplicarLimite(limitePorConfirmar);
          setLimitePorConfirmar(null);
        }}
      />

      {/* "Download Liked Songs" (15/11): ligar com o limite curto pede para o subir. */}
      <ConfirmSheet
        visible={gostadasPorConfirmar?.tipo === 'subir'}
        title="Raise the storage limit?"
        message={gostadasPorConfirmar?.tipo !== 'subir' ? undefined
          : `Your ${gostadasPorConfirmar.quantas} liked songs need ${gostadasPorConfirmar.tamanho}. Duotone keeps up to ${rotuloDoLimite(limiteDoAudio)} now, and removes the oldest songs above that.`}
        confirmLabel={gostadasPorConfirmar?.tipo === 'subir' ? `Raise to ${rotuloDoLimite(gostadasPorConfirmar.limite)}` : 'Raise limit'}
        onClose={() => setGostadasPorConfirmar(null)}
        onConfirm={() => {
          if (gostadasPorConfirmar?.tipo === 'subir') {
            aplicarLimite(gostadasPorConfirmar.limite);
            void ligarDescarregarGostadas(true);
          }
          setGostadasPorConfirmar(null);
        }}
      />
      {/* Desligar com músicas já cá: tirá-las, ou deixá-las e só parar. Fechar não muda nada. */}
      <ConfirmSheet
        visible={gostadasPorConfirmar?.tipo === 'tirar'}
        title="Remove downloaded liked songs?"
        message={gostadasPorConfirmar?.tipo !== 'tirar' ? undefined
          : `${gostadasPorConfirmar.descarregadas === 1 ? '1 liked song is' : `${gostadasPorConfirmar.descarregadas} liked songs are`} on this iPhone. Remove them, or keep them and stop downloading new ones.`}
        confirmLabel="Remove downloads"
        destructive
        cancelLabel="Keep them"
        onCancel={() => { setGostadasPorConfirmar(null); void ligarDescarregarGostadas(false); }}
        onClose={() => setGostadasPorConfirmar(null)}
        onConfirm={() => {
          const pedido = gostadasPorConfirmar;
          setGostadasPorConfirmar(null);
          if (pedido?.tipo !== 'tirar') return;
          void ligarDescarregarGostadas(false)
            .then(() => tirarDownloadsDasGostadas(pedido.faixas))
            .then(() => avisarFeito('Removed the downloads of your liked songs'))
            .catch((e: any) => avisarErro(mensagemDeErro(e, "Couldn't remove the downloads.")));
        }}
      />

      <ConfirmSheet
        visible={clearLibraryOpen}
        title="Clear Liked Songs"
        message="All your Liked Songs will be permanently removed. Playlists are not affected. This cannot be undone."
        confirmLabel="Clear Liked Songs"
        destructive
        loading={clearingLibrary}
        onClose={() => setClearLibraryOpen(false)}
        onConfirm={doClearLibrary}
      />

      <ConfirmSheet
        visible={deleteAccountOpen}
        title="Delete Account"
        message="Your account and all your profile data will be permanently deleted. This cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={deletingAccount}
        onClose={() => setDeleteAccountOpen(false)}
        onConfirm={doDeleteAccount}
      />
      <BottomSheet visible={aRepor} onClose={() => setARepor(false)} titulo={ROTULOS.reporPassword}>
        <RecuperarPassword emailInicial={session?.user?.email ?? ''} emailFixo rotuloDoVoltar="Cancel" aoVoltar={() => setARepor(false)}
          aoMudar={() => { setARepor(false); avisarFeito('Password changed', 'Use the new one the next time you sign in.'); }} />
      </BottomSheet>
    </Screen>
  );
}

/**
 * O equalizador padrão numa folha (4/10): vale para as faixas que não têm o
 * seu, e não mexe na que está a tocar -- por isso escreve com `padrao`.
 */
function EqualizadorPadrao({ visivel, aoFechar, ganhos: padrao, presets, efeito }: {
  visivel: boolean;
  aoFechar: () => void;
  ganhos: number[];
  presets: ReturnType<typeof presetsVisiveis>;
  efeito: string | null;
}) {
  const setEqGanhos = usePlayer((s) => s.setEqGanhos);
  // O Recommended como padrão (25/10): mostra a curva dele, e qualquer outra
  // escolha (um preset, uma banda, o Reset) passa a ser o padrão e desliga-o.
  const ligado = useRecomendado((s) => s.ligado);
  const curva = useRecomendado((s) => s.recomendacao.ganhos);
  const ganhos = ligado ? curva : padrao;
  const mudar = (novo: number[]) => { setEqGanhos(novo, true); ligarRecomendado(false); };
  const [aEscolherModelo, setAEscolherModelo] = useState(false);
  const fechar = () => { setAEscolherModelo(false); aoFechar(); };
  if (aEscolherModelo) {
    return (
      <BottomSheet visible={visivel} onClose={fechar}>
        <EscolhaDoModelo aoFechar={() => setAEscolherModelo(false)} />
      </BottomSheet>
    );
  }
  return (
    <BottomSheet visible={visivel} onClose={fechar}>
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xs }}>
        <View style={styles.cabecalhoDoEq}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={type.title}>Equaliser</Text>
            <Text style={[type.caption, { marginTop: 2 }]}>This iPhone's default, for every song that has no EQ of its own. The PC has its own.</Text>
          </View>
          <ReporEqualizador desativado={!ligado && ePlano(ganhos)} aoRepor={() => mudar(PLANO.slice())} />
        </View>
        <BottomSheetGestureGuard>
          <Equalizador
            ganhos={ganhos}
            aoMudar={mudar}
            presets={presets}
            recomendado={{
              escolhido: ligado,
              aoEscolher: () => ligarRecomendado(true),
              linha: <LinhaDoRecomendado aoEscolherModelo={() => setAEscolherModelo(true)} />,
            }}
            moldura
            sangria={spacing.lg}
          />
        </BottomSheetGestureGuard>
        {efeito ? <Text style={type.caption}>{efeito}</Text> : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  // A procura (27/11): as secções saem enquanto há texto, e o vazio diz-se.
  seccoes: { gap: spacing.xl },
  escondidas: { display: 'none' },
  semResultados: { fontSize: 15, color: colors.textTertiary, textAlign: 'center', paddingVertical: spacing.lg },
  amostra: { width: 16, height: 16, borderRadius: 8 },
  cabecalhoDoEq: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
});

function formatTimeLeft(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}
