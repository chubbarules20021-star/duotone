import * as Updates from 'expo-updates';
import { PainelDeSaude } from '../components/PainelDeSaude';
import { souAdministrador } from '../api/painelDeSaude';
import { loadCapaIOS, useCapaIOS } from '../state/capaIOS';
import { ESTILOS_DA_CAPA } from '../lib/aparencia';
import { ROTULOS } from '../lib/rotulosDasDefinicoes';
import { getCarroMantemEcra, setCarroMantemEcra } from '../lib/prefs';
import { useNotifications } from '../state/notifications';
import { RecommendationPreferences } from '../components/RecommendationPreferences';
import { useOfflineMode } from '../hooks/useOfflineMode';
import { removeOwnProfileMedia } from '../lib/profileMedia';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, {useEffect, useMemo, useState, useRef } from 'react';
import { lerMarcaDoRefrao, ligarMarcaDoRefrao, useMarcaDoRefrao } from '../state/refrao';
import { Alert, Animated, StyleSheet, Text, View, Platform } from 'react-native';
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
  efeitoDoAutomix, efeitoDoRecomendado, efeitoDoTemporizador, efeitoDaMarcaDoRefrao,
} from '../lib/efeitoDasDefinicoes';
import { temAutomixNativo } from '../../modules/duotone-audio';
import { estadoDeEnergia } from '../../modules/duotone-diagnostico';
import { quantoPoupar } from '../lib/adiantarFaixas';
import { ErroDoSpotify, importarGostoDoSpotify, spotifyDisponivel } from '../api/spotifyConta';
import { mensagemDoSpotify, type GostoDoSpotify } from '../lib/gostoDoSpotify';
import { getGostoDoSpotify } from '../lib/prefs';
import { useRecomendacoes } from '../state/recomendacoes';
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
} from '../lib/prefs';
import { formatCacheSize, getAudioCacheBytes, isAudioCached } from '../lib/youtubeCache';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { useAuth } from '../state/auth';
import { BarraVelocidade } from '../components/BarraVelocidade';
import { Equalizador, ReporEqualizador } from '../components/Equalizador';
import { EscolhaDoModelo, LinhaDoRecomendado } from '../components/RecomendadoDoEq';
import { ligarRecomendado, useRecomendado } from '../state/recomendado';
import { BottomSheet, BottomSheetGestureGuard } from '../components/BottomSheet';
import { Grupo, Linha, LinhaAlta, LinhaInterruptor } from '../components/ListaAgrupada';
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
import { spacing, type } from '../theme';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { useTemaDaAparencia } from '../state/aparencia';
import { TEMAS } from '../lib/aparencia';


type Props = NativeStackScreenProps<RootStackParamList, 'Settings'>;

export function SettingsScreen({ navigation }: Props) {
  // O painel de saúde (7/10): a entrada só aparece na conta de quem gere a app.
  const contaDoPainel = useAuth((s) => s.session?.user.id ?? null);
  const [administrador, setAdministrador] = useState(false);
  const [painelAberto, setPainelAberto] = useState(false);
  useEffect(() => { let vivo = true; void souAdministrador(contaDoPainel).then((v) => { if (vivo) setAdministrador(v); }); return () => { vivo = false; }; }, [contaDoPainel]);
  const offline=useOfflineMode();
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const updateState = Updates.useUpdates();
  const checkForAppUpdate = async () => {
    if (checkingUpdate) return;
    if (!Updates.isEnabled) {
      Alert.alert('Updates unavailable', 'This build does not support over-the-air updates.');
      return;
    }
    setCheckingUpdate(true);
    try {
      if (updateState.isUpdatePending) {
        Alert.alert('Update ready', 'Close and reopen Duotone when you have finished listening.');
        return;
      }
      const result = await Updates.checkForUpdateAsync();
      if (!result.isAvailable) {
        Alert.alert('Up to date', 'No compatible update is available.');
        return;
      }
      const downloaded = await Updates.fetchUpdateAsync();
      Alert.alert(downloaded.isNew ? 'Update ready' : 'Update checked',
        'Close and reopen Duotone when you have finished listening to apply any downloaded update.');
    } catch (error) {
      Alert.alert('Unable to check for updates', error instanceof Error ? error.message : 'Please try again later.');
    } finally {
      setCheckingUpdate(false);
    }
  };
  // O título encolhe ao rolar (3/10, lib/tituloQueEncolhe.ts).
  const cab = useCabecalhoQueEncolhe();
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
  // O gosto lido do Spotify (api/spotifyConta.ts). Só no iPhone, e só com o
  // Client ID na build -- sem ele a linha nem aparece.
  const [gostoDoSpotify, setGostoDoSpotifyNoEcra] = useState<GostoDoSpotify | null>(null);
  const [aLerSpotify, setALerSpotify] = useState(false);
  useEffect(() => {
    let vivo = true;
    void getGostoDoSpotify().then((g) => { if (vivo) setGostoDoSpotifyNoEcra(g); }).catch(() => {});
    return () => { vivo = false; };
  }, []);
  const importarDoSpotify = async () => {
    setALerSpotify(true);
    try {
      const lido = await importarGostoDoSpotify();
      setGostoDoSpotifyNoEcra(lido);
      hapticNotification();
      // Refaz as prateleiras JÁ: a descoberta da semana estava calculada sem
      // este gosto, e sem forçar ficava assim até à semana seguinte.
      void useRecomendacoes.getState().carregar(true);
    } catch (e) {
      const texto = mensagemDoSpotify(e instanceof ErroDoSpotify ? e.tipo : 'rede');
      if (texto) avisarErro(texto);
    } finally {
      setALerSpotify(false);
    }
  };
  const insets = useSafeAreaInsets();
  const session = useAuth((s) => s.session);
  const signOut = useAuth((s) => s.signOut);
  const resetPassword = useAuth((s) => s.resetPassword);
  const [resettingPw, setResettingPw] = useState(false);

  const doResetPassword = async () => {
    setResettingPw(true);
    try {
      const err = await resetPassword();
      hapticNotification();
      if (err) avisarErro(mensagemDeErro(err, "Couldn't send the reset email."));
      else avisarFeito('Check your email', 'We sent you a link to reset your password.');
    } finally {
      setResettingPw(false);
    }
  };

  const showRewindButton = usePlayer((s) => s.showRewindButton);
  const autoplayRadio = usePlayer((s) => s.autoplayRadio);
  const setAutoplayRadio = usePlayer((s) => s.setAutoplayRadio);
  const volumeNormalization = usePlayer((s) => s.volumeNormalization);
  const setVolumeNormalization = usePlayer((s) => s.setVolumeNormalization);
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
  const [hapticsOn, setHapticsOn] = useState(false);
  const [keepAwakeOn, setKeepAwakeOn] = useState(false);
  const [notificationsOn, setNotificationsOn] = useState(true);
  const [cacheBytes, setCacheBytes] = useState(0);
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
    getHapticsEnabled().then(setHapticsOn);

    // Só reflete o estado — quem o aplica no arranque é o App.tsx.
    getKeepAwake().then(setKeepAwakeOn);
    getNotificationsEnabled().then(setNotificationsOn);
    // Quanto espaco o "Clear YouTube cache" vai libertar. Le o filesystem;
    // uma vez ao abrir o ecra e outra depois de limpar.
    setCacheBytes(getAudioCacheBytes());
  }, []);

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
    ecra: efeitoDeManterOEcra(keepAwakeOn),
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
        {/* Arrumadas a 26/9 (pedido do João): o que se usa, e mais nada.
            A 4/10 passaram à lista agrupada dos Ajustes do iPhone (auditoria
            1.6, variante B): o que cada opção está a fazer agora é o rodapé
            do grupo, com as frases de sempre (lib/efeitoDasDefinicoes.ts). */}
        <Grupo titulo="Playback" rodape={efeitos.smart}>
          <Linha icone="sparkles" rotulo={ROTULOS.smartShuffle} valor={valorDe('smart')} chevron aoTocar={abrirMenu('smart')} />
        </Grupo>
        {/* Desligado de origem. A passagem só entra em mudanças automáticas
            de faixa: num salto manual faria o botão parecer lento. */}
        <Grupo rodape={[efeitos.crossfade, efeitos.automix]}>
          <Linha icone="swap-horizontal" rotulo={ROTULOS.crossfade} valor={valorDe('crossfade')} chevron aoTocar={abrirMenu('crossfade')} />
          {/* O AutoMix (25/10): só com o binário que sabe agendar a entrada.
              Sem ele seria uma opção que não faz nada. */}
          {temAutomixNativo ? (
            <LinhaInterruptor icone="pulse" rotulo={ROTULOS.automix} valor={automix} aoMudar={toggleAutomix} />
          ) : null}
        </Grupo>
        <Grupo rodape={efeitos.refrao}>
          <LinhaInterruptor icone="flag-outline" rotulo={ROTULOS.refraoNaBarra} valor={marcaDoRefrao}
            aoMudar={(v) => { hapticSelection(); ligarMarcaDoRefrao(v); }} />
        </Grupo>
        <Grupo rodape={efeitos.velocidade}>
          <LinhaAlta icone="speedometer-outline" rotulo={ROTULOS.velocidade}>
            <BarraVelocidade valor={padraoRate} aoMudar={(v) => setPlaybackRate(v, true)} />
          </LinhaAlta>
        </Grupo>
        <Grupo rodape={[efeitos.temporizador, efeitos.radio]}>
          <Linha
            icone="moon"
            rotulo={ROTULOS.temporizador}
            valor={sleepTimerTimeLeft > 0 ? formatTimeLeft(sleepTimerTimeLeft) : 'Off'}
            chevron
            aoTocar={abrirMenu('temporizador')}
          />
          <LinhaInterruptor icone="radio-outline" rotulo={ROTULOS.autoplay} valor={autoplayRadio} aoMudar={toggleAutoplayRadio} />
        </Grupo>

        <Grupo titulo="Sound" rodape={efeitos.qualidade}>
          <Linha icone="pulse" rotulo="Audio quality" valor={valorDe('qualidade')} chevron aoTocar={abrirMenu('qualidade')} />
        </Grupo>
        <Grupo rodape={efeitos.normalizacao}>
          <LinhaInterruptor icone="volume-medium" rotulo="Even out volume" valor={volumeNormalization} aoMudar={toggleVolumeNormalization} />
        </Grupo>
        {/* O equalizador base: vale para as faixas que não tenham o seu, e não
            mexe na que está a tocar. Os presets: quais aparecem, os teus, e
            o do carro. */}
        <Grupo rodape={[efeitos.equalizador, resumoDosPresets(memoriaDosPresets)]}>
          <Linha icone="options" rotulo={ROTULOS.equalizador} valor={valorDoEq} chevron aoTocar={() => setEqAberto(true)} />
          <Linha icone="list" rotulo="Presets" valor={String(presetsNaFila.length)} chevron aoTocar={() => setPresetsOpen(true)} />
        </Grupo>

        <Grupo titulo="Appearance" rodape="Cover follows the artwork of whatever is playing, and the sheets show it blurred.">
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
          {Platform.OS === 'ios' && (
            <Linha icone="cube-outline" rotulo="Artwork style" valor={valorDe('capa')} chevron aoTocar={abrirMenu('capa')} />
          )}
          {/* A personalização (10/10): temas, o fundo, as listas e o leitor. */}
          {Platform.OS === 'ios' && (
            <Linha icone="color-wand-outline" rotulo="Customise" valor={nomeDoTema} chevron aoTocar={() => navigation.navigate('Personalizar')} />
          )}
        </Grupo>
        <Grupo>
          <LinhaInterruptor icone="time-outline" rotulo={ROTULOS.duracao} valor={showDuration} aoMudar={toggleShowDuration} />
          <LinhaInterruptor icone="play-back" rotulo={ROTULOS.recuo} valor={showRewindButton} aoMudar={toggleShowRewind} />
        </Grupo>

        <Grupo titulo="General" rodape={efeitos.ecra}>
          <LinhaInterruptor icone="notifications" rotulo={ROTULOS.mensagens} valor={notificationsOn} aoMudar={toggleNotifications} />
          <LinhaInterruptor icone="phone-portrait-outline" rotulo="Haptic feedback" valor={hapticsOn} aoMudar={toggleHaptics} />
          <LinhaInterruptor icone="sunny" rotulo="Keep screen awake" valor={keepAwakeOn} aoMudar={toggleKeepAwake} />
          <LinhaInterruptor
            icone="car"
            rotulo="Keep screen on in car mode"
            valor={carroMantemEcra}
            aoMudar={(v) => { setCarroMantemEcraState(v); void setCarroMantemEcra(v).catch(() => {}); }}
          />
        </Grupo>

        <Grupo
          titulo="Library"
          rodape={offline
            ? 'Connect to the internet to change your recommendations.'
            : spotifyDisponivel() ? efeitos.spotify : 'Songs you hid and artists you want to hear less often.'}
        >
          <Linha icone="heart" rotulo={ROTULOS.recomendacoes} chevron desativada={offline} aoTocar={() => setRecommendationsOpen(true)} />
          {spotifyDisponivel() && (
            <Linha
              icone="musical-notes"
              rotulo={aLerSpotify ? 'Reading Spotify…' : gostoDoSpotify ? 'Update from Spotify' : 'Import from Spotify'}
              acao
              aCarregar={aLerSpotify}
              desativada={offline || aLerSpotify}
              aoTocar={() => void importarDoSpotify()}
            />
          )}
        </Grupo>
        <Grupo rodape={resumoDoCatalogo ?? 'Fix artist names, titles and covers with a music catalogue, or find duplicates and songs that no longer play.'}>
          <Linha
            icone="pricetag"
            rotulo={aIdentificar ? 'Stop identifying' : ROTULOS.identificar}
            acao
            valor={progresso ? `${progresso.feitas} of ${progresso.total}` : null}
            aCarregar={aIdentificar && !progresso}
            desativada={offline && !aIdentificar}
            aoTocar={aIdentificar ? () => { pararIdentificacao.current = true; } : () => void identificarBiblioteca()}
          />
          <Linha icone="checkmark-done" rotulo={ROTULOS.libraryCheck} chevron aoTocar={() => navigation.navigate('LibraryCheck')} />
        </Grupo>

        {/* O "Clear cache" apaga TODO o áudio guardado, os downloads feitos de
            propósito incluídos -- e o rodapé di-lo antes de se carregar. */}
        <Grupo titulo="Storage" rodape={[efeitos.cache, 'Songs are kept on the phone so they play with the screen locked.']}>
          <Linha icone="arrow-down-circle" rotulo="Downloads" valor={formatCacheSize(cacheBytes)} chevron aoTocar={() => navigation.navigate('Downloads')} />
          <Linha icone="trash" rotulo="Clear cache" acao aoTocar={() => void doClearCache()} />
        </Grupo>

        <Grupo titulo="Account" rodape={offline ? 'Offline · connect to manage your account.' : null}>
          <Linha icone="mail" rotulo={ROTULOS.email} valor={session?.user?.email ?? '—'} />
          <Linha icone="key" rotulo={ROTULOS.reporPassword} acao aCarregar={resettingPw} desativada={offline || resettingPw} aoTocar={() => void doResetPassword()} />
          <Linha icone="log-out-outline" rotulo={ROTULOS.sair} acao aoTocar={() => setSignOutOpen(true)} />
        </Grupo>
        <Grupo>
          <Linha icone="heart-dislike" rotulo="Clear Liked Songs" perigo desativada={offline} aoTocar={() => setClearLibraryOpen(true)} />
          <Linha icone="trash" rotulo={ROTULOS.apagarConta} perigo desativada={offline} aoTocar={() => setDeleteAccountOpen(true)} />
        </Grupo>

        {/* O relatório vai pela folha de partilha: quem precisa dele é quem o
            vai mandar a alguém. */}
        {Platform.OS === 'ios' && <Grupo titulo="Software Update" rodape="Compatible updates download automatically on launch and apply the next time you open Duotone.">
          <Linha icone="refresh-outline" rotulo="Check for Updates" valor={checkingUpdate ? 'Checking…' : updateState.isUpdatePending ? 'Ready to install' : null} chevron aoTocar={() => { void checkForAppUpdate(); }} />
          <Linha icone="information-circle-outline" rotulo="Update channel" valor={Updates.channel || 'Not enabled'} />
          <Linha icone="checkmark-circle-outline" rotulo="OTA revision" valor={Updates.isEmbeddedLaunch ? 'CarPlay V12 – Midnight Deluxe' : 'CarPlay V12 OTA'} />
        </Grupo>}
        <Grupo titulo="Listening" rodape="Your private listening history and top songs.">
          <Linha icone="stats-chart-outline" rotulo="Listening statistics" chevron aoTocar={() => navigation.navigate('ListeningStats')} />
        </Grupo>
        <Grupo titulo="About" rodape="If a song won't play, send this so it can be fixed.">
          <Linha icone="information-circle" rotulo={ROTULOS.versao} valor={APP_VERSION} />
          <Linha
            icone="paper-plane"
            rotulo="Send playback report"
            acao
            aoTocar={() => { void partilharRelatorioDeReproducao().catch(() => {}); }}
          />
          {/* Só na conta do João (7/10, supabase/painel-de-saude.sql). */}
          {administrador ? <Linha icone="pulse" rotulo="App health" chevron aoTocar={() => setPainelAberto(true)} /> : null}
        </Grupo>
        <PainelDeSaude visivel={painelAberto} aoFechar={() => setPainelAberto(false)} />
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
  amostra: { width: 16, height: 16, borderRadius: 8 },
  cabecalhoDoEq: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
});

function formatTimeLeft(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}
