import { PainelDoLeitor } from '../desktop/PainelDoLeitor.web';
import { BarraDaSelecao } from '../desktop/BarraDaSelecao.web';
import { SeparadorDaLateral } from '../desktop/SeparadorDeLargura.web';
import { usePainelDoLeitor } from '../desktop/estadoDoPainel.web';
import { CompassoNoCss } from '../desktop/CompassoNoCss.web';
import { TransicaoDePagina } from '../desktop/TransicaoDePagina.web';
import { viagemChegou, voltarViajando } from '../desktop/viagem.web';
import { retratosDaVolta } from '../lib/retratosQueViajam';
import { MenuDeContexto, ultimoClique, type PontoNoEcra } from '../desktop/MenuDeContexto.web';
import { RetrospetivaPage } from '../desktop/paginas/RetrospetivaPage.web';
import { VocesOsDoisPage } from '../desktop/paginas/VocesOsDoisPage.web';
import { nomeDaRota } from '../lib/voltarPara';
import { alternarDownload, downloadNoMenuDe, podeDescarregar, tocaSemRede } from '../lib/descarregarFaixa';
import { ShareFriendSheet } from '../components/ShareFriendSheet';
import { RecommendationPreferences } from '../components/RecommendationPreferences';
import { FolhaDoCorte } from '../components/FolhaDoCorte';
import React, { ReactNode, useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { ENDERECO_DA_PRIVACIDADE, ROTULOS } from '../lib/rotulosDasDefinicoes';
import { artistasDoNome, canalParaMostrar, displayArtist, listaDeUploads, tituloDaFaixa } from '../lib/artistName';
import { acaoDaMensagem, foiUmSalto, pedidoDaSessao, type AcaoDeMedia } from '../lib/sessaoDeMedia';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { removeTrackFromPlaylist } from '../api/playlists';
import { EscolherPlaylist } from '../desktop/EscolherPlaylist.web';
import { criarEPor, porNaPlaylist } from '../desktop/porNaPlaylist.web';
import { avisarErro, avisarInfo, avisos, type AvisoDeRemocao, type TipoDeAviso } from '../lib/avisoDeRemocao';
import { CamadaDoArrasto } from '../desktop/Arrastar.web';
import { PreEscutaDoRefrao } from '../desktop/PreEscutaDoRefrao.web';
import { AvisoComDesfazer } from '../desktop/AvisoComDesfazer.web';
import { removeFromLibrary, saveToLibrary, checkIsSaved } from '../api/library';
import type { OrigemDaFila } from '../lib/origemDaFila';
import { savedKey, useSaved } from '../state/saved';
import { garantirGuardadas } from '../lib/guardarFaixa';
import { useRecomendacoes } from '../state/recomendacoes';
import { useDesktopNotifications } from '../hooks/useDesktopNotifications';
import { useSocial } from '../state/social';
import { NotificationBanner } from '../components/NotificationBanner';
import { HandoffBanner } from '../components/HandoffBanner';
import { endSession, publishSession, publishSessionNow } from '../lib/sessionSync';
import { useAutoplayRadio } from '../lib/radioSync';
import { RotuloDoVoltar, Artwork, Button, Field, Loading, marcar, Toast } from '../desktop/ui.web';
import { COR } from '../desktop/tokens.web';
import { styles } from '../desktop/estilos.web';
import { SpotifyImportPage } from '../desktop/SpotifyImportPage.web';
import { useAuth } from '../state/auth';
import { contextoDaRecomendacaoAtual, usePlayer } from '../state/player';
import { usePresencaDoDiscord } from '../hooks/usePresencaDoDiscord';
import { useSincroniaDaSessao } from '../hooks/useSincroniaDaSessao';
import { getCapaMetal3D, getCorNaJanela, getDiscordRichPresence, getDisposicaoDoLeitor, getDoisTons, getFundoDoLeitor, type CorDoLeitor } from '../lib/prefs';
import { definirDoisTons } from '../desktop/doisTons.web';
import { definirCapaMetal } from '../desktop/CapaMetal3D.web';
import { definirDisposicaoDoLeitor, definirFundoDoLeitor, useDisposicaoDoLeitor, useFotoDoFundo } from '../desktop/aparenciaDoLeitor.web';
import { FundoDaCapa } from '../desktop/FundoDaCapa.web';
import { estiloDoEsqueci, RecuperarPassword } from '../desktop/RecuperarPassword.web';
import { sessaoDoSegredoDiscord } from '../lib/presencaDoDiscord';
import { registar } from '../lib/eventos';
import { BarreiraDeErros } from '../components/BarreiraDeErros';
import { anotarEcra } from '../state/saudeDaApp';
import { contextoParaAnalytics, type DiscoveryContext } from '../lib/contextoDaDescoberta';
import { menuDaFaixa, type IdDaAcao } from '../lib/menuDaFaixa';
import { useConnectivity } from '../state/connectivity';
import { useOuvirJuntos } from '../state/ouvirJuntos';
import { comecarRadioDaMusica } from '../state/radioDaFaixa';
import { usePrivacidade } from '../state/privacidade';
import { useTheme } from '../state/theme';
import type { Track } from '../types';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { SocialPage } from '../desktop/paginas/SocialPage.web';

import { SettingsPage } from '../desktop/paginas/SettingsPage.web';
import { LibraryCheckPage } from '../desktop/paginas/LibraryCheckPage.web';
import { JanelaDoJam } from '../desktop/JanelaDoJam.web';

import { ProfilePage, StatsPage } from '../desktop/paginas/ProfilePage.web';

import { AlbunsGuardadosPage, ArtistPage, ArtistsPage, MisturaPage, SearchPage, SongsPage } from '../desktop/paginas/BibliotecaPages.web';
import { AlbumPage } from '../desktop/paginas/AlbumPage.web';
import { CHAVE_DA_FORCA, CHAVE_DO_VIDRO_NA_PAGINA, FORCA_DE_ORIGEM, camadas, lerEfeito, lerForca, type EfeitoDaJanela } from '../lib/vidroDaJanela';

import { PlaylistPage, PlaylistsPage } from '../desktop/paginas/PlaylistPages.web';

import { ImportPage } from '../desktop/paginas/ImportPage.web';

import { NowPlayingPage } from '../desktop/paginas/NowPlayingPage.web';

import { injectDesktopDocumentStyles, PlayerBar, Sidebar, TitleBar } from '../desktop/casca.web';
import { useDicas } from '../desktop/useDicas.web';
import { Saida } from '../desktop/Saida.web';
import { SAIDA_DO_LEITOR_MS, useSaida } from '../desktop/useSaida.web';
import { voarParaABarra, voarParaOLeitor } from '../desktop/vooDaCapa.web';
import { useFotoDoArtista } from '../hooks/useVizinhancaDoArtista';
import { useCorDaConversa } from '../desktop/corDaConversa.web';
import { fotoNoTamanho } from '../lib/catalogo';
import { usePonteDoLeitor } from '../desktop/usePonteDoLeitor.web';
import { useAtalhosDaJanela } from '../desktop/useAtalhosDaJanela.web';
import { useBarraDeTarefas } from '../desktop/useBarraDeTarefas.web';
import { ModoLimpo } from '../desktop/ModoLimpo.web';
import { BoasVindasPc } from '../desktop/BoasVindasPc.web';
import { PaletaDoPc } from '../desktop/PaletaDoPc.web';
import { type OrigemDoMenu, type Route, type ShareTarget } from '../desktop/rotas';
import { rotaNoPc, type Destino } from '../lib/destinos';
import { DestinosProvider } from './destinos';
import { AVISO_DO_NAO_INTERESSA, eSugestao, naoInteressa } from '../state/naoInteressa';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { orbitar, ouvirOrigemDaOrbita } from '../desktop/Orbita.web';
import { fraseDaOrbita } from '../lib/orbita';
const V = View as any;

function AuthDesktop() {
  const signIn = useAuth((s) => s.signIn); const signUp = useAuth((s) => s.signUp);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin'); const [identifier, setIdentifier] = useState(''); const [email, setEmail] = useState(''); const [username, setUsername] = useState(''); const [password, setPassword] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  // O "Forgot password?" (22/11): a recuperação por código no próprio cartão.
  const [recuperar, setRecuperar] = useState(false);
  // `finally`: um pedido que atire (rede a cair a meio) deixava o botão preso em "Please wait…".
  const submit = async () => { setBusy(true); setError(null); try { const message = mode === 'signin' ? await signIn(identifier, password) : await signUp(email, password, username); setError(message); } catch { setError("Couldn't reach Duotone. Check your connection and try again."); } finally { setBusy(false); } };
  return <View style={styles.auth}><View style={styles.authGlow} /><View style={styles.authCard}><View style={[styles.authLogo, { alignItems: 'center', gap: 12, flexDirection: 'row' }]}><Image source={require('../../assets/auth-logo.png')} style={{ width: 44, height: 44 }} resizeMode="contain" /></View>{recuperar ? <><Text style={styles.authTitle}>Reset your password</Text><RecuperarPassword emailInicial={identifier} aoVoltar={() => setRecuperar(false)} /></> : <><Text style={styles.authTitle}>Your music, in one place.</Text><Text style={styles.authBody}>Sign in to your Duotone library and continue listening across devices.</Text><View style={styles.segment}><Pressable onPress={() => setMode('signin')} style={[styles.segmentItem, mode === 'signin' && styles.segmentActive]}><Text style={styles.segmentText}>Sign in</Text></Pressable><Pressable onPress={() => setMode('signup')} style={[styles.segmentItem, mode === 'signup' && styles.segmentActive]}><Text style={styles.segmentText}>Create account</Text></Pressable></View>
    <View style={{ gap: 12 }}>{mode === 'signin' ? <Field icon="mail-outline" placeholder="Email or username" value={identifier} onChangeText={setIdentifier} onSubmitEditing={submit} keyboardType="email-address" /> : <><Field icon="person-outline" placeholder="Username" value={username} onChangeText={setUsername} /><Field icon="mail-outline" placeholder="Email" value={email} onChangeText={setEmail} keyboardType="email-address" /></>}<Field icon="lock-closed-outline" placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry onSubmitEditing={submit} />{mode === 'signin' ? <Text accessibilityRole="button" onPress={() => { setError(null); setRecuperar(true); }} style={estiloDoEsqueci}>Forgot password?</Text> : null}{error && <Text style={styles.error}>{error}</Text>}<Button onPress={submit} ocupado={busy}>{busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}</Button><Text style={styles.authLegal}>By continuing, you agree to the <Text accessibilityRole="link" style={styles.authLink} onPress={() => { window.open(ENDERECO_DA_PRIVACIDADE, '_blank', 'noopener,noreferrer'); }}>{ROTULOS.privacidade}</Text>.</Text></View></>}</View><Text style={styles.authFoot}>Duotone for Windows</Text></View>;
}

/** Atualiza as variáveis CSS sem voltar a renderizar a casca e a página. */
function ThemeCssSync({panelOpacity}:{panelOpacity:number}) {
  const color=useTheme(s=>s.theme.color);
  useEffect(()=>{
    document.documentElement.style.setProperty('--accent-color',color);
    document.documentElement.style.setProperty('--panel-opacity',String(panelOpacity));
  },[color,panelOpacity]);
  return null;
}

function DesktopShell() {
  // No iPhone este seguidor vive no PlayerRoot. O Windows tem uma barra e um
  // player próprios, portanto tem de o montar aqui: sem ele a pessoa entrava
  // na sala e aparecia na lista, mas a faixa da sessão nunca chegava ao player
  // local — ficava eternamente em "Loading · 0%" e todos os toques passavam a
  // ser interpretados como sugestões para o Jam.
  useSincroniaDaSessao();
  const [route, setRoute] = useState<Route>({ name: 'search' }); const history = useRef<Route[]>([]); const [toast, setToastComTipo] = useState<{ texto: string; tipo: TipoDeAviso } | null>(null);
  const setToast = useCallback((texto: string, tipo: TipoDeAviso = 'feito') => setToastComTipo(texto ? { texto, tipo } : null), []);
  // Só o nome da página: os parâmetros (ids, nomes de artistas) são conteúdo.
  useEffect(() => { anotarEcra(route.name); }, [route.name]);
  // Uma rota nova acabou de entrar: se havia uma viagem a meio (o mosaico de uma playlist), cumpre-se (30/10).
  useEffect(() => { viagemChegou(); }, [route]);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [jamOpen, setJamOpen] = useState(false);
  // O Now Playing também SAI (20/10): fica montado a apagar-se enquanto a
  // página de baixo (ou a nova) aparece, e a cor da capa apaga-se na janela.
  const saidaDoLeitor = useSaida(nowPlayingOpen, SAIDA_DO_LEITOR_MS);
  // A capa voa da barra para o Now Playing, e de volta (23/11, desktop/vooDaCapa.web.ts).
  // O leitor é desenhado por cima da página E do painel (o `sobre` do PainelDoLeitor): o
  // painel não fecha o lugar, apaga-se por baixo, e o leitor tem a largura toda sem nada
  // mudar de tamanho a meio do voo. Entra sem fundo: a página de baixo recua e esconde-se
  // (`pagina-sob-o-leitor`, continua montada com o scroll onde estava), e o topo, os
  // ícones e a fila sobem em escada (`np-sobe`).
  const leitorAntes = useRef(nowPlayingOpen);
  useEffect(() => {
    if (leitorAntes.current === nowPlayingOpen) return;
    leitorAntes.current = nowPlayingOpen;
    if (nowPlayingOpen) voarParaOLeitor(); else voarParaABarra();
  }, [nowPlayingOpen]);
  // O painel da direita recolhe-se com o Now Playing aberto (31/10): a página já tem a fila, a
  // letra e o About, e o painel repetia-os. Volta como estava quando o Now Playing fecha.
  useEffect(() => { usePainelDoLeitor.setState({ escondido: nowPlayingOpen }); }, [nowPlayingOpen]);
  // A app tem de parecer instantânea (27/9). A rota muda em duas velocidades:
  // a da LATERAL no próprio clique (o realce anda logo), e a da PÁGINA numa
  // transição do React -- a nova monta-se sem congelar a janela, e a antiga
  // fica até ela estar pronta. `rotaRef` é a verdade entre as duas: o histórico
  // escreve-se aqui, e não dentro de um `setRoute(fn)`, que numa transição o
  // React pode chamar mais de uma vez.
  const rotaRef = useRef<Route>(route);
  const [rotaDaLateral, setRotaDaLateral] = useState<Route>(route);
  // Enquanto a página nova se prepara, a de agora esbate-se (30/9, a passagem
  // entre páginas do `TransicaoDePagina`): o "pendente" da transição diz quando.
  const [aMudarDePagina, startTransition] = useTransition();
  // `fecharLeitor`: o Now Playing fecha DENTRO da mesma transição (30/9). Fechado
  // à parte, fechava logo e a página nova só chegava depois: durante um ou dois
  // fotogramas via-se a de ANTES por baixo dele (Artists -> Now Playing -> Liked
  // Songs mostrava os Artists antes das Liked Songs).
  // `volta`: a página chega calada (30/10, o "refresh" ao voltar): sem repetir a entrada. Vai na
  // mesma transição que a rota, para a página nova nascer já com a marca.
  const [chegouDeVolta, setChegouDeVolta] = useState(false);
  const mudarRota = useCallback((next: Route, { fecharLeitor = false, volta = false } = {}) => {
    rotaRef.current = next;
    setRotaDaLateral(next);
    startTransition(() => {
      setRoute(next);
      setChegouDeVolta(volta);
      if (fecharLeitor) setNowPlayingOpen(false);
    });
  }, []);
  const abrirSocial = useCallback((conversation?:{friendId?:string;groupId?:string}) => {
    // Also select directly: the route can already have this friendId while
    // SocialHub is displaying a different conversation opened from its list.
    if (conversation?.groupId) useSocial.setState({conversation:{kind:'group',id:conversation.groupId}});
    else if (conversation?.friendId) useSocial.setState({conversation:{kind:'friend',id:conversation.friendId}});
    setJamOpen(false);
    const next: Route = { name: 'social', ...conversation };
    // Já na conversa: não há página nova à espera, o leitor fecha já.
    if (JSON.stringify(rotaRef.current) === JSON.stringify(next)) { setNowPlayingOpen(false); return; }
    mudarRota(next, { fecharLeitor: true });
  }, [mudarRota]);
  useDesktopNotifications(abrirSocial, () => {
    if (route.name !== 'social' || nowPlayingOpen || jamOpen) return null;
    const conversation = useSocial.getState().conversation;
    return conversation ? (conversation.kind === 'group' ? `group:${conversation.id}` : conversation.id) : null;
  });
  /**
   * A presenca do Discord vive na casca, e nao numa pagina.
   *
   * Publicar o que esta a tocar nao pode depender de se estar no Now Playing:
   * a musica continua com a app em qualquer seccao, e a presenca tem de a
   * acompanhar. As preferencias sao lidas uma vez e depois vem por evento,
   * como o modo do glitch -- as Definicoes sao outra pagina e esta fica montada.
  */
  const [discordOn,setDiscordOn]=useState(false);
  const discordApp=window.duotoneDesktop?.discordApplicationId??'';
  const discordUserId=useAuth((s)=>s.session?.user.id??null);
  useEffect(()=>{
    void getDiscordRichPresence().then(setDiscordOn);
    const ouvir=(e:any)=>{setDiscordOn(!!e.detail?.on);};
    window.addEventListener('duotone:discord',ouvir);
    return ()=>window.removeEventListener('duotone:discord',ouvir);
  },[]);
  // A escuta privada cala o Discord também. Espera-se pela preferência: ligar
  // o Discord no arranque e só depois saber que a pessoa é privada publicava
  // a faixa no perfil dela durante esse instante.
  const privada=usePrivacidade((s)=>s.privada||!s.carregada);
  usePresencaDoDiscord(discordOn&&!privada,discordApp);
  // O que o indicador do leitor diz: se o Discord está mesmo a publicar.
  const discordLigado=discordOn&&!!discordApp&&!!window.duotoneDesktop?.definirPresencaNoDiscord;
  useEffect(()=>{
    const ouvir=window.duotoneDesktop?.onDiscordJoin;
    if(!ouvir)return;
    let aEntrar=false;
    return ouvir((segredo)=>{
      const sessao=sessaoDoSegredoDiscord(segredo);
      registar('discord_join_recebido', { valido: !!sessao });
      if(!sessao){setToast('This Discord invite is not valid.', 'erro');return;}
      const actual=useOuvirJuntos.getState();
      if(actual.sessao?.id===sessao){setToast('You are already in this Jam.', 'info');return;}
      if(aEntrar)return;
      aEntrar=true;
      void (async()=>{
        try{
          // Um convite pode ter aberto a aplicação no ecrã de login. Quando o
          // utilizador entra, a fila do preload entrega-o antes do efeito raiz
          // ter tempo de ligar a store; garantimos aqui que ela já tem dono.
          if(!useOuvirJuntos.getState().euId&&discordUserId)await useOuvirJuntos.getState().ligar(discordUserId);
          await useOuvirJuntos.getState().juntarSe(sessao, 'discord');
          setToast('Joined the Jam from Discord.');
        }catch{
          setToast("Couldn't join this Jam. You must be Duotone friends and the Jam must still be open.", 'erro');
        }finally{aEntrar=false;}
      })();
    });
  },[discordUserId]);
  const [trackMenu, setTrackMenu] = useState<Track | null>(null);
  /** O "Add to playlist" do Now Playing: o painel das playlists sozinho, no botão. */
  const [escolhaSolta, setEscolhaSolta] = useState<{ faixa: Track; rato: PontoNoEcra } | null>(null);
  const [trackMenuOpen, setTrackMenuOpen] = useState(false);
  const [recommendationTrack,setRecommendationTrack]=useState<Track|null>(null);
  const [recommendationContext,setRecommendationContext]=useState<DiscoveryContext|null>(null);
  /** O "Start and end" de uma música (1/12, lib/corteDaFaixa.ts), pelo menu dela. */
  const [corteDe,setCorteDe]=useState<Track|null>(null);
  const [trackMenuContext,setTrackMenuContext]=useState<DiscoveryContext|null>(null);
  const [pontoDoMenu, setPontoDoMenu] = useState<PontoNoEcra>({ x: 0, y: 0 });
  // Partilhar é a MESMA janela em toda a app (5/10, auditoria M2): a
  // `ShareFriendSheet`, que no PC é um diálogo. Havia uma segunda aqui, com
  // outro título e sem o "Listen together".
  const [shareTarget, setShareTarget] = useState<ShareTarget | null>(null);
  // O estado "guardada" do menu vem do conjunto em memória (16/10, auditoria
  // 9), como no iPhone: perguntava ao servidor a cada menu (dois pedidos), e o
  // menu abria com "Checking your library…" numa música que já se tinha -- e
  // uma falha dava-a como por guardar. `null` só antes da primeira leitura.
  const guardadasLidas = useSaved((s) => s.loaded);
  const isSaved = useSaved((s) => (trackMenu ? s.keys.has(savedKey(trackMenu)) : false));
  /** O índice real na fila, quando o menu abriu numa linha da fila. */
  const [trackMenuFila, setTrackMenuFila] = useState<number | null>(null);
  /** A playlist, quando o menu abriu numa linha dela, e o papel real da pessoa
   *  (16/10, auditoria 6): era a rota de fundo a decidir, com `podeEditar:
   *  true` sempre -- um leitor via "Remove from this playlist", que a RLS
   *  recusava, e o menu do leitor ou do painel herdava-o da página de baixo. */
  const [trackMenuPlaylist, setTrackMenuPlaylist] = useState<OrigemDoMenu['playlist'] | null>(null);
  const [trackMenuLeitor, setTrackMenuLeitor] = useState<OrigemDoMenu['leitor'] | null>(null);
  // A música do momento do teu perfil (24/11): o "Remove from profile" e quem o faz.
  const [trackMenuMomento, setTrackMenuMomento] = useState(false);
  const tirarDoPerfilNoMenu = useRef<(() => void) | null>(null);
  /** De onde é a lista onde o menu abriu, para o "Play now" (24/11). */
  const deDoMenu = useRef<OrigemDaFila | null>(null);
  const semRede = useConnectivity((s) => s.offline);
  const emJam = useOuvirJuntos((s) => !!s.sessao);
  const filaDoLeitor = usePlayer((s) => s.queue);
  const indiceDoLeitor = usePlayer((s) => s.queueIndex);

  // Não subscrever a casca inteira ao store: `positionMs` muda durante toda
  // a reprodução e fazia voltar a renderizar navegação, página, diálogos e
  // sidebar só para a barra avançar. Cada consumidor de progresso subscreve-o
  // diretamente (PlayerBar/HandoffBanner).
  const currentTrack = usePlayer((s) => s.current);
  const isPlayingState = usePlayer((s) => s.isPlaying);
  const queueIndex = usePlayer((s) => s.queueIndex);

  // O coração da música que toca também (16/10): eram dois pedidos por
  // música, e um "não" a cada falha de rede. As mudanças deste aparelho chegam
  // pelo `markSaved`; as do outro, relendo o conjunto (um pedido) quando a
  // janela volta à frente, no máximo de 10 em 10 min.
  const currentIsSaved = useSaved((s) => (currentTrack ? s.keys.has(savedKey(currentTrack)) : false));
  useEffect(() => {
    garantirGuardadas();
    let lidaEm = Date.now();
    const aFrente = () => {
      if (Date.now() - lidaEm < 10 * 60_000) return;
      lidaEm = Date.now();
      void useSaved.getState().refresh();
    };
    window.addEventListener('focus', aFrente);
    return () => window.removeEventListener('focus', aFrente);
  }, []);

  // Otimista (24/9): o coração muda no clique, e só volta atrás se o servidor
  // recusar. Esperava por três idas à rede -- perguntar, gravar e reler --
  // antes de mexer. É o que o coração do iPhone já fazia.
  const aGuardarAtual = useRef(false);
  const toggleSaveCurrent = async () => {
    if (!currentTrack || aGuardarAtual.current) return;
    aGuardarAtual.current = true;
    const faixa = currentTrack;
    const tirar = currentIsSaved;
    useSaved.getState().markSaved(faixa, !tirar);
    try {
      if (tirar) {
        const { trackId } = await checkIsSaved(faixa.source, faixa.sourceId);
        const idToRemove = trackId || faixa.id;
        if (idToRemove) await removeFromLibrary(idToRemove);
        notify('Removed from Liked Songs.');
      } else {
        await saveToLibrary(faixa);
        const contexto=contextoDaRecomendacaoAtual();
        if(contexto)registar('recomendacao_guardada',contextoParaAnalytics(contexto));
        notify('Added to Liked Songs.');
      }
      window.dispatchEvent(new Event('duotone:refresh-library'));
    } catch (e: any) {
      useSaved.getState().markSaved(faixa, tirar);
      avisarErro(mensagemDeErro(e, "Couldn't update library."));
    } finally {
      aGuardarAtual.current = false;
    }
  };

  // O vidro do Windows (1/12, lib/vidroDaJanela.ts): o efeito vem da casca do Tauri
  // (é ela que o guarda e o pede ao Windows), a força é do aparelho. Sem vidro, a
  // superfície de sempre (72%), que era o "Window" antigo e não se notava.
  const [vidro, setVidro] = useState<{ efeito: EfeitoDaJanela; forca: number; transparente: boolean }>(
    { efeito: 'off', forca: FORCA_DE_ORIGEM, transparente: false });
  const camada = camadas(vidro.efeito, vidro.forca, vidro.transparente);
  // Até a casca responder, fica o que a página pôs antes do primeiro desenho.
  const [vidroLido, setVidroLido] = useState(false);
  // Diálogos usam o destino estável. A animação CSS vive no componente
  // minúsculo abaixo e deixa de redesenhar toda a aplicação dez vezes.

  // O caminho para a FRENTE, como num browser (27/9: os botões laterais do rato
  // andam para trás e para a frente). `voltar` enche-o; navegar para um sítio
  // novo esvazia-o. `'leitor'` é o Now Playing, que é uma camada e não uma rota.
  const futuro = useRef<(Route | 'leitor')[]>([]);
  const navigate = useCallback((next: Route) => {
    futuro.current = [];
    if (next.name === 'now-playing') {
      // O leitor é uma camada: a página de origem continua montada por baixo,
      // com scroll, pesquisa e ordenação exatamente onde estavam.
      setNowPlayingOpen(true);
      return;
    }
    // Carregar duas vezes no mesmo sítio não é navegar. Sem isto o histórico
    // enchia-se de repetições e o voltar ficava a pedir cliques para não sair
    // do mesmo ecrã. Com o leitor aberto, fecha-o e mostra a página de baixo.
    const atual = rotaRef.current;
    if (JSON.stringify(atual) === JSON.stringify(next)) { setNowPlayingOpen(false); return; }
    history.current.push(atual);
    mudarRota(next, { fecharLeitor: true });
  }, [mudarRota]);
  const back = useCallback(() => {
    if (nowPlayingOpen) { setNowPlayingOpen(false); futuro.current.push('leitor'); return; }
    const de = rotaRef.current;
    futuro.current.push(de);
    const para: Route = history.current.pop() || { name: 'playlists' };
    // Da página de uma playlist ou de um artista de volta à grelha dele (30/10): o cabeçalho
    // voa para o cartão. Qualquer outro caminho volta como sempre.
    voltarViajando(retratosDaVolta(de, para), () => mudarRota(para, { volta: true }));
  }, [nowPlayingOpen, mudarRota]);
  /** O botão de trás do rato: como o `back`, mas sem histórico não faz nada
   * (o `back` das páginas cai nas Playlists, que é o que o botão delas diz). */
  const voltarPeloRato = useCallback(() => {
    if (!nowPlayingOpen && history.current.length === 0) return;
    back();
  }, [back, nowPlayingOpen]);
  const avancar = useCallback(() => {
    const seguinte = futuro.current.pop();
    if (!seguinte) return;
    if (seguinte === 'leitor') { setNowPlayingOpen(true); return; }
    history.current.push(rotaRef.current);
    mudarRota(seguinte, { fecharLeitor: true });
  }, [mudarRota]);
  // Os botões laterais do rato (3 = trás, 4 = frente). No `mouseup` e com
  // `preventDefault`: é aí que o Chromium faria a navegação dele, e a janela
  // não tem histórico de browser para onde voltar.
  useEffect(() => {
    const aoLargar = (e: MouseEvent) => {
      if (e.button !== 3 && e.button !== 4) return;
      e.preventDefault();
      if (e.button === 3) voltarPeloRato(); else avancar();
    };
    const engolir = (e: MouseEvent) => { if (e.button === 3 || e.button === 4) e.preventDefault(); };
    window.addEventListener('mouseup', aoLargar);
    window.addEventListener('mousedown', engolir);
    return () => { window.removeEventListener('mouseup', aoLargar); window.removeEventListener('mousedown', engolir); };
  }, [voltarPeloRato, avancar]);
  const notify = useCallback((s: string) => setToast(s), [setToast]);
  // De onde parte a Órbita: a capa da linha onde se carregou (desktop/Orbita.web.ts).
  useEffect(() => ouvirOrigemDaOrbita(), []);
  // Os avisos dos componentes partilhados (avisarFeito/avisarErro/avisarInfo,
  // lib/avisoDeRemocao.ts) só tinham quem os mostrasse no iPhone: no PC
  // calavam-se (o "Invited … to listen" do Social, 24/10). Vão para o toast.
  // Um aviso com "Undo" (24/10: o que se larga ao arrastar) mostra o botão, e
  // dura o que o aviso diz; os outros vão para o toast de sempre.
  const [avisoComDesfazer, setAvisoComDesfazer] = useState<AvisoDeRemocao | null>(null);
  useEffect(() => avisos.ouvir(() => {
    const a = avisos.atual();
    if (a?.desfazer) { setToast(''); setAvisoComDesfazer(a); return; }
    setAvisoComDesfazer(null);
    if (a) setToast(a.detalhe ? `${a.texto} · ${a.detalhe}` : a.texto, a.tipo ?? 'feito');
  }), []);
  // Os avisos da Jam (29/9): no iPhone aparecem na barra da sessão; o PC não
  // tinha onde os mostrar -- "You are now the Jam host", "Added · ...", a Jam
  // que acabou. Vão para o mesmo toast do resto da app.
  useEffect(() => useOuvirJuntos.subscribe((agora, antes) => {
    if (agora.aviso && agora.aviso !== antes.aviso) setToast(agora.aviso, 'info');
    if (agora.acabouSemAviso && !antes.acabouSemAviso) {
      setToast('The Jam ended.', 'info');
      useOuvirJuntos.getState().limparAviso();
    }
  }), []);
  const fecharJam = useCallback(() => setJamOpen(false), []);
  const abrirJam = useCallback(async () => {
    const juntos = useOuvirJuntos.getState();
    if (!juntos.sessao) {
      const track = usePlayer.getState().current;
      if (!track) { avisarInfo('Play a song before starting a Jam.'); return; }
      try {
        await juntos.abrir(track, []);
      } catch {
        avisarErro("Couldn't start the Jam. Check your connection and try again.");
        return;
      }
    }
    setJamOpen(true);
  }, [notify]);
  const play = useCallback((track: Track, queue?: Track[], discoveryContext?:DiscoveryContext, origem?: OrigemDaFila) => {
    usePlayer.getState().playTrack(track, queue, false, false, discoveryContext, origem);
  }, []);
  const tocarMusica = useCallback((track: Track, queue?: Track[], discoveryContext?:DiscoveryContext, origem?: OrigemDaFila) => {
    void usePlayer.getState().tocarMusica(track, queue, false, discoveryContext, origem);
  }, []);

  useEffect(() => {
    const onPlaybackNotice = (event: any) => {
      const d = event.detail;
      if (typeof d === 'string') setToast(d || 'Playback changed.', 'info');
      else setToast(String(d?.texto || 'Playback changed.'), d?.tipo ?? 'erro');
    };
    window.addEventListener('duotone:playback-notice', onPlaybackNotice);
    return () => window.removeEventListener('duotone:playback-notice', onPlaybackNotice);
  }, [notify]);

  // Evita mandar um delete ao arrancar sem nada a tocar.
  const hadTrackRef = useRef(false);

  // Rádio: abastece a fila antes de ela acabar (ver useAutoplayRadio).
  useAutoplayRadio();

  // Com a janela escondida (tabuleiro ou minimizada) há 30 s, larga-se a cache
  // de memória do Blink -- imagens descodificadas de páginas que já não se
  // veem. Uma vez por cada vez que se esconde (27/9: 700 MB minimizada).
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const mudou = () => {
      clearTimeout(t);
      if (document.hidden) t = setTimeout(() => { if (document.hidden) window.duotoneDesktop?.aliviarMemoria?.(); }, 30_000);
    };
    document.addEventListener('visibilitychange', mudou);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', mudou); };
  }, []);

  // A cor da capa na janela toda enquanto o Now Playing está aberto (26/9).
  // As Definições avisam por evento, como a opacidade.
  const [corDoLeitor, setCorDoLeitor] = useState<CorDoLeitor>('janela');
  // As capas a dois tons: desligadas de origem, e as Definições ligam-nas (30/10).
  useEffect(() => { void getDoisTons().then(definirDoisTons); }, []);
  // A capa de metal em 3D do Now Playing: desligada de origem (5/11).
  useEffect(() => { void getCapaMetal3D().then(definirCapaMetal); }, []);
  // O layout e o fundo do Now Playing: o Classic e a capa desfocada de origem (5/11).
  useEffect(() => { void getDisposicaoDoLeitor().then(definirDisposicaoDoLeitor); void getFundoDoLeitor().then(definirFundoDoLeitor); }, []);
  useEffect(() => {
    void getCorNaJanela().then(setCorDoLeitor);
    const mudou = (e: any) => { if (e.detail === 'janela' || e.detail === 'pagina') setCorDoLeitor(e.detail); };
    window.addEventListener('duotone:cor-na-janela', mudou);
    return () => window.removeEventListener('duotone:cor-na-janela', mudou);
  }, []);

  // As preferências que chegam da conta depois do arranque (22/11, App.tsx): num aparelho
  // novo (a Preview, uma reinstalação) a leitura de cima já correu sem elas. Lê-se tudo outra vez.
  useEffect(() => {
    const voltarALer = () => {
      void getDoisTons().then(definirDoisTons);
      void getCapaMetal3D().then(definirCapaMetal);
      void getDisposicaoDoLeitor().then(definirDisposicaoDoLeitor); void getFundoDoLeitor().then(definirFundoDoLeitor);
      void getCorNaJanela().then(setCorDoLeitor);
      void getDiscordRichPresence().then(setDiscordOn);
    };
    window.addEventListener('duotone:prefs-restauradas', voltarALer);
    return () => window.removeEventListener('duotone:prefs-restauradas', voltarALer);
  }, []);

  // O vidro: lê-se ao abrir e cada vez que as Definições o mudam.
  useEffect(() => {
    let vivo = true;
    const ler = async () => {
      const estado = await window.duotoneDesktop?.estadoDoVidro?.().catch(() => null);
      const forca = lerForca(await AsyncStorage.getItem(CHAVE_DA_FORCA).catch(() => null));
      if (!vivo) return;
      setVidro({ efeito: lerEfeito(estado?.ativo), forca, transparente: !!estado?.transparente });
      setVidroLido(true);
    };
    void ler();
    const aoMudar = () => { void ler(); };
    window.addEventListener('duotone:vidro-da-janela', aoMudar);
    return () => { vivo = false; window.removeEventListener('duotone:vidro-da-janela', aoMudar); };
  }, []);
  // A página larga o fundo com o vidro à vista (a regra `html[data-vidro]` da casca), e
  // lembra-o para o próximo arranque não abrir opaco (`injectDesktopDocumentStyles`).
  useEffect(() => {
    if (!vidroLido) return;
    if (camada.vidro) document.documentElement.dataset.vidro = '1';
    else delete document.documentElement.dataset.vidro;
    try { localStorage.setItem(CHAVE_DO_VIDRO_NA_PAGINA, camada.vidro ? '1' : '0'); } catch { /* fica opaco no arranque */ }
  }, [camada.vidro, vidroLido]);

  // O `irPara` de toda a casca (5/10, lib/destinos.ts): os componentes
  // partilhados e os que vivem fundo na árvore (a barra do leitor, a coluna do
  // artista) navegam por ele. Substituiu o evento global `duotone:navigate`,
  // que era um segundo caminho, sem tipos, para o mesmo `navigate`.
  const irPara = useCallback((destino: Destino) => {
    const rota = rotaNoPc(destino);
    if (rota) navigate(rota as Route);
  }, [navigate]);

  // Guardar a sessão privada ao fechar; a presença tem validade no servidor.
  useEffect(() => {
    const bye = () => { if (usePlayer.getState().current) publishSessionNow(); };
    window.addEventListener('pagehide', bye);
    return () => window.removeEventListener('pagehide', bye);
  }, []);

  // Sessão deste PC, para o telemóvel poder continuar. Mesma assimetria do
  // telemóvel: a fila é independente do estado social.
  useEffect(() => {
    if (currentTrack) publishSession();
    else if (hadTrackRef.current) void endSession();
    hadTrackRef.current = !!currentTrack;
  }, [currentTrack, isPlayingState, queueIndex]);

  // Atalhos globais e mini leitor (desktop/usePonteDoLeitor.web.ts).
  usePonteDoLeitor({ guardarAtual: () => void toggleSaveCurrent(), abrirPesquisa: () => navigate({ name: 'search' }) });
  // A barra de tarefas do Windows: botões na miniatura e lista de saltos (10/10).
  useBarraDeTarefas(notify);
  // Os atalhos DENTRO da janela (Espaço, Ctrl+F, Ctrl+L, setas), que não são
  // os globais: ver lib/atalhosDaJanela.ts. A pesquisa ganha o foco depois de
  // montar -- é ela que ouve o `duotone:focus-search`.
  // O Ctrl+F abre a paleta (26/11, item 27 do plano, `desktop/PaletaDoPc.web.tsx`):
  // por cima de tudo, procura local, e a página da pesquisa só no "See all".
  const [paletaAberta, setPaletaAberta] = useState(false);
  const fecharPaleta = useCallback(() => setPaletaAberta(false), []);
  useAtalhosDaJanela({
    gostar: () => void toggleSaveCurrent(),
    pesquisar: () => setPaletaAberta(true),
  });

  // A sessão de média (issue #10): o Windows (Win+A, ecrã bloqueado,
  // auscultadores, teclas de média) lê a sessão do frame do YouTube, que é quem
  // toca. O processo principal põe lá a da Duotone (electron/sessaoDeMedia.cjs)
  // e as ações voltam por postMessage. A da página fica para quando o som é
  // dela. As teclas de média já não vêm pelo globalShortcut: tiravam a Duotone
  // dos controlos do Windows.
  useEffect(() => {
    const fazer = (acao: AcaoDeMedia, segundos: number | null) => {
      const p = usePlayer.getState();
      if (acao === 'play') { if (!p.isPlaying) void p.togglePlay(); }
      else if (acao === 'pause' || acao === 'stop') { if (p.isPlaying) void p.togglePlay(); }
      else if (acao === 'nexttrack') void p.next();
      else if (acao === 'previoustrack') void p.prev();
      else if (acao === 'seekto' && segundos !== null) void p.seekTo(segundos * 1000);
    };
    if ('mediaSession' in navigator) {
      for (const acao of ['play', 'pause', 'previoustrack', 'nexttrack', 'stop'] as const) {
        try { navigator.mediaSession.setActionHandler(acao, () => fazer(acao, null)); } catch {}
      }
      try { navigator.mediaSession.setActionHandler('seekto', (d) => fazer('seekto', typeof d.seekTime === 'number' ? d.seekTime : null)); } catch {}
    }
    const aoReceber = (e: MessageEvent) => {
      const m = acaoDaMensagem(e.origin, e.data);
      if (m) fazer(m.acao, m.segundos);
    };
    window.addEventListener('message', aoReceber);
    return () => window.removeEventListener('message', aoReceber);
  }, []);

  useEffect(() => {
    const ponte = window.duotoneDesktop?.definirSessaoDeMedia;
    const enviar = () => {
      const p = usePlayer.getState();
      const t = p.current;
      const pedido = pedidoDaSessao({
        titulo: t ? tituloDaFaixa(t) : null, artista: t ? displayArtist(t) : null, album: t?.album ?? null,
        capa: t ? capaParaLista(t.artworkUrl) : null, aTocar: p.isPlaying, posicaoMs: p.positionMs, duracaoMs: p.durationMs,
      });
      if ('mediaSession' in navigator) {
        try {
          navigator.mediaSession.metadata = pedido.titulo
            ? new MediaMetadata({ title: pedido.titulo, artist: pedido.artista, album: pedido.album, artwork: pedido.capa ? [{ src: pedido.capa }] : [] })
            : null;
          navigator.mediaSession.playbackState = pedido.estado;
          if (pedido.duracao) navigator.mediaSession.setPositionState({ duration: pedido.duracao, position: pedido.posicao ?? 0, playbackRate: 1 });
        } catch {}
      }
      void ponte?.(pedido).catch(() => {});
    };
    enviar();
    // A cada música, pausa e salto; o andar normal da barra o Windows conta sozinho.
    let antes = usePlayer.getState();
    let quando = Date.now();
    return usePlayer.subscribe((p) => {
      const agora = Date.now();
      const mudou = p.current !== antes.current || p.isPlaying !== antes.isPlaying || p.durationMs !== antes.durationMs
        || foiUmSalto(antes.positionMs, p.positionMs, agora - quando, antes.isPlaying);
      antes = p;
      quando = agora;
      if (mudou) enviar();
    });
  }, []);

  // **As recomendacoes comecam com a app, e nao com a pagina.** Preparar a
  // descoberta demora -- fala com um catalogo e com o YouTube faixa a faixa --
  // e faze-lo so quando ele abre a Pesquisa e faze-lo a horas de ele estar a
  // olhar. Aqui ja ha sessao (esta casca so existe com ela).
  useEffect(() => { void useRecomendacoes.getState().carregar(); }, []);

  const more = useCallback(async (track: Track, discoveryContext?:DiscoveryContext, origem?: OrigemDoMenu) => {
    setTrackMenu(track);
    setTrackMenuContext(discoveryContext??null);
    setTrackMenuFila(typeof origem?.fila === 'number' ? origem.fila : null);
    setTrackMenuPlaylist(origem?.playlist ?? null);
    setTrackMenuLeitor(origem?.leitor ?? null);
    tirarDoPerfilNoMenu.current = origem?.momentoDoPerfil?.aoTirar ?? null;
    setTrackMenuMomento(!!origem?.momentoDoPerfil);
    deDoMenu.current = origem?.de ?? null;
    // Abre onde se clicou (5/10, MenuDeContexto.web.tsx): clique direito ou "…".
    setPontoDoMenu(ultimoClique());
    setTrackMenuOpen(true);
    garantirGuardadas();
  }, []);

  const toggleSave = async () => {
    if (!trackMenu) return;
    setTrackMenuOpen(false);
    const tirar = isSaved;
    // Otimista: os corações das listas mudam já; voltam atrás se falhar.
    useSaved.getState().markSaved(trackMenu, !tirar);
    try {
      if (tirar) {
        // O id da BD só se pergunta aqui, ao tirar (era a cada menu aberto).
        const { trackId } = await checkIsSaved(trackMenu.source, trackMenu.sourceId);
        const idToRemove = trackId || trackMenu.id;
        if (idToRemove) await removeFromLibrary(idToRemove);
        notify('Removed from Liked Songs.');
      } else {
        await saveToLibrary(trackMenu);
        if(trackMenuContext)registar('recomendacao_guardada',contextoParaAnalytics(trackMenuContext));
        // A Órbita (31/10): a capa voa para as Liked Songs da lateral; sem voo, a frase.
        if (!orbitar('guardar', trackMenu.artworkUrl)) notify(fraseDaOrbita('guardar', tituloDaFaixa(trackMenu)));
      }
      window.dispatchEvent(new Event('duotone:refresh-library'));
    } catch (e: any) {
      useSaved.getState().markSaved(trackMenu, tirar);
      avisarErro(mensagemDeErro(e, "Couldn't update library."));
    }
  };

  const removeFromCurrentPlaylist = async () => {
    if (!trackMenu || !trackMenuPlaylist?.podeEditar || !trackMenu.id) return;
    setTrackMenuOpen(false);
    try {
      await removeTrackFromPlaylist(trackMenuPlaylist.id, trackMenu.id);
      notify('Removed from playlist.');
      window.dispatchEvent(new CustomEvent('duotone:refresh-playlist'));
    } catch (e: any) {
      avisarErro(mensagemDeErro(e, "Couldn't remove track."));
    }
  };

  /**
   * O menu da faixa no PC (clique direito e "…"): as ações, a ordem e os
   * nomes de todos os menus, os do iPhone incluídos (lib/menuDaFaixa.ts).
   * Ganhou o "Play next", que só não existia aqui, e o "Remove from queue" na
   * fila do Now Playing. O Download (25/11) só com a casca em Tauri, que guarda o áudio.
   */
  const nomeDoArtistaDoMenu = trackMenu ? displayArtist(trackMenu) : '';
  const canalDoMenu = trackMenu ? canalParaMostrar(trackMenu) : null;
  const filaMudou = trackMenuFila === null || !trackMenu || trackMenuFila === indiceDoLeitor
    || filaDoLeitor[trackMenuFila]?.source !== trackMenu.source
    || filaDoLeitor[trackMenuFila]?.sourceId !== trackMenu.sourceId;
  const menuDoPc = trackMenu ? menuDaFaixa({
    plataforma: 'pc',
    // A barra do leitor tem o "Open Now Playing"; a capa do Now Playing, o menu curto do leitor (24/10).
    onde: trackMenuFila !== null ? 'fila' : trackMenuLeitor === 'barra' ? 'barra' : trackMenuLeitor === 'capa' ? 'leitor' : 'lista',
    semRede,
    tocaSemRede: tocaSemRede(trackMenu),
    guardada: guardadasLidas ? isSaved : null,
    podeDescarregar: podeDescarregar(trackMenu),
    download: downloadNoMenuDe(trackMenu),
    temArtista: !!nomeDoArtistaDoMenu && nomeDoArtistaDoMenu !== 'Unknown artist',
    canal: canalDoMenu?.nome ?? null,
    playlist: trackMenuPlaylist && trackMenuFila === null ? { podeEditar: trackMenuPlaylist.podeEditar } : null,
    fila: trackMenuFila !== null ? { emJam, mudou: filaMudou } : null,
    sugestao: !!trackMenuContext || eSugestao(trackMenu),
    emJam,
    momentoDoPerfil: trackMenuMomento && trackMenuFila === null,
  }) : [];
  const fazerNoMenu = (id: IdDaAcao) => {
    const t = trackMenu;
    if (!t) return;
    switch (id) {
      case 'abrir-leitor': setTrackMenuOpen(false); irPara({ tipo: 'a-tocar' }); return;
      case 'tocar-agora':
        setTrackMenuOpen(false);
        // Na fila, o mesmo que clicar na linha; nas listas, o que já fazia.
        if (trackMenuFila !== null) void usePlayer.getState().playTrack(t, usePlayer.getState().queue);
        else tocarMusica(t, undefined, trackMenuContext ?? undefined, deDoMenu.current ?? undefined);
        return;
      // A Órbita (C4, 31/10): a capa voa para onde a música foi; sem voo (menos
      // movimento, nada à vista), a frase -- a mesma nas duas plataformas.
      case 'tocar-a-seguir': setTrackMenuOpen(false); usePlayer.getState().playNext(t); if (!orbitar('seguinte', t.artworkUrl)) notify(fraseDaOrbita('seguinte', tituloDaFaixa(t))); return;
      case 'por-na-fila': setTrackMenuOpen(false); usePlayer.getState().addToQueue(t); if (!orbitar('fila', t.artworkUrl)) notify(fraseDaOrbita('fila', tituloDaFaixa(t))); return;
      case 'radio': setTrackMenuOpen(false); void comecarRadioDaMusica(t); return;
      case 'guardar': void toggleSave(); return;
      case 'descarregar': setTrackMenuOpen(false); void alternarDownload(t); return;
      // 'por-em-playlist' não chega aqui: a linha abre o painel das playlists ao lado.
      // O artista sai do `displayArtist` e nao do campo `artist`, que no
      // YouTube e o CANAL: com o campo cru abria-se a pagina de um canal de
      // uploads em vez da do artista.
      case 'ver-artista': setTrackMenuOpen(false); navigate({ name: 'artist', value: artistasDoNome(nomeDoArtistaDoMenu)[0] ?? nomeDoArtistaDoMenu }); return;
      // Quem pôs o vídeo (1/12, o B2): a página dele, com os uploads que parecem música.
      case 'ver-canal': {
        setTrackMenuOpen(false);
        const uploads = canalDoMenu ? listaDeUploads(canalDoMenu.id) : null;
        if (canalDoMenu && uploads) irPara({ tipo: 'disco', id: uploads, titulo: canalDoMenu.nome, formato: 'Channel' });
        return;
      }
      case 'partilhar': setTrackMenuOpen(false); void openShareDialog({ itemType: 'track', item: t, name: t.title }); return;
      case 'recomendacoes': setTrackMenuOpen(false); setRecommendationTrack(t); setRecommendationContext(trackMenuContext); return;
      case 'inicio-e-fim': setTrackMenuOpen(false); setCorteDe(t); return;
      case 'nao-interessa':
        setTrackMenuOpen(false);
        void naoInteressa(t).then(() => notify(AVISO_DO_NAO_INTERESSA)).catch((e: any) => avisarErro(mensagemDeErro(e, "Couldn't save this preference.")));
        return;
      case 'tirar-da-playlist': void removeFromCurrentPlaylist(); return;
      case 'tirar-do-perfil': setTrackMenuOpen(false); tirarDoPerfilNoMenu.current?.(); return;
      case 'tirar-da-fila': {
        setTrackMenuOpen(false);
        // Relê na hora: um índice antigo nunca pode tirar outra música.
        const p = usePlayer.getState();
        const alvo = trackMenuFila === null ? undefined : p.queue[trackMenuFila];
        if (trackMenuFila === null || useOuvirJuntos.getState().sessao || trackMenuFila === p.queueIndex
          || !alvo || alvo.source !== t.source || alvo.sourceId !== t.sourceId) return;
        p.removeFromQueue(trackMenuFila);
        notify('Removed from queue.');
        return;
      }
      default: return;
    }
  };

  /**
   * O "Add to playlist" (24/10): um painel ao lado do menu, e não um diálogo
   * (desktop/EscolherPlaylist.web.tsx, desktop/porNaPlaylist.web.ts).
   */
  const painelDasPlaylists = (t: Track, fechar: () => void, voltar?: () => void) => (
    <EscolherPlaylist faixa={t} aoFechar={fechar} aoVoltar={voltar}
      aoEscolher={(p, jaLaEsta) => void porNaPlaylist(t, p, jaLaEsta, notify)}
      aoCriar={(nome) => void criarEPor(t, nome, notify)} />
  );
  const cabecalhoDaFaixa = (t: Track) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Artwork track={t} size={40} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ color: COR.texto, fontSize: 14, fontWeight: '700' }}>{tituloDaFaixa(t)}</Text>
        <Text numberOfLines={1} style={{ color: COR.textoMedio, fontSize: 12, marginTop: 1 }}>{displayArtist(t)}</Text>
      </View>
    </View>
  );
  const abrirPlaylistsSozinhas = (t: Track) => setEscolhaSolta({ faixa: t, rato: ultimoClique() });

  const openShareDialog = (target: ShareTarget) => { setShareTarget(target); };

  // Com a cor na janela, o painel fica transparente para ela passar por baixo
  // da lateral e da barra de título; a página deixa de pintar a sua.
  const leitorAberto = nowPlayingOpen || route.name === 'now-playing';
  // A lateral apaga-se com o leitor à frente (8/11). Só enquanto ela mostra a página
  // de baixo: ao carregar noutra entrada, a rota da lateral muda logo e a da página
  // só no fim da transição (que é quando o leitor fecha), e o realce não espera.
  const leitorNaLateral = leitorAberto && JSON.stringify(rotaDaLateral) === JSON.stringify(route);
  // A sair, a cor fica na janela a apagar-se (`a-apagar`), e a superfície
  // volta ao fundo dela ao mesmo passo (`main-a-voltar`): sem salto no fim.
  const corNaJanela = corDoLeitor === 'janela' && (leitorAberto || saidaDoLeitor.aSair) && !!currentTrack;
  const aApagarACor = corNaJanela && saidaDoLeitor.aSair;
  // A cor da foto do artista na janela (30/10): a MESMA camada do Now Playing
  // (`FundoDaCapa onde="janela"`, o mesmo véu e a mesma intensidade), com a foto
  // do catálogo dele. Só com a preferência "Now Playing colour" em "Whole
  // window", e só se a foto se souber: sem ela não há camada, e a superfície
  // fica como sempre. Ao sair da página a cor apaga-se, como a do Now Playing.
  const [artistaDaCor, setArtistaDaCor] = useState('');
  if (route.name === 'artist' && artistaDaCor !== route.value) setArtistaDaCor(route.value);
  const fotoDaCor = useFotoDoArtista(artistaDaCor);
  const corDoArtista = useSaida(corDoLeitor === 'janela' && route.name === 'artist' && !leitorAberto && !!fotoDaCor, SAIDA_DO_LEITOR_MS);
  const corDoArtistaApaga = corDoArtista.aSair && !corNaJanela;
  const corDoArtistaMontada = corDoArtista.montado && !corNaJanela;
  // A cor da conversa no Social (22/11, a B4): com a conversa aberta de um amigo que
  // está a ouvir, a capa dele na MESMA camada (`FundoDaCapa onde="janela"`), com as
  // mesmas regras da do artista: só com "Whole window", e o Now Playing manda.
  const capaDaConversa = useCorDaConversa();
  const corDaConversa = useSaida(corDoLeitor === 'janela' && route.name === 'social' && !leitorAberto && !!capaDaConversa, SAIDA_DO_LEITOR_MS);
  const ultimaCapaDaConversa = useRef<string | null>(null);
  if (capaDaConversa) ultimaCapaDaConversa.current = capaDaConversa;
  const corDaConversaApaga = corDaConversa.aSair && !corNaJanela;
  const corDaConversaMontada = corDaConversa.montado && !corNaJanela && !corDoArtistaMontada && !!ultimaCapaDaConversa.current;
  // A cor do Now Playing na janela leva o layout e o fundo escolhidos (5/11): a
  // foto do artista, nítida, em vez da capa, e o véu do Cinema. Só se procura a
  // foto com o leitor aberto e "Artist photo" escolhido.
  const cinemaNoLeitor = useDisposicaoDoLeitor() === 'cinema';
  const fotoDoFundo = useFotoDoFundo(leitorAberto ? currentTrack : null);
  const common = { play, tocarMusica, notify, more, share: openShareDialog };
  let page: ReactNode;
  switch (route.name) {
    case 'search': page = <SearchPage navigate={navigate} {...common} />; break; case 'songs': page = <SongsPage {...common} />; break; case 'artists': page = <ArtistsPage navigate={navigate} notify={notify} />; break;
    case 'artist': page = <ArtistPage name={route.value} back={back} corNaJanela={corDoArtistaMontada && !corDoArtistaApaga} {...common} />; break; case 'playlists': page = <PlaylistsPage navigate={navigate} notify={notify} share={openShareDialog} />; break; case 'pasta-de-playlists': page = <PlaylistsPage key={route.nome} navigate={navigate} notify={notify} share={openShareDialog} pasta={route.nome} back={back} />; break; case 'albuns': page = <AlbunsGuardadosPage back={back} {...common} />; break; case 'playlist': // `key`: uma playlist nova NÃO herda as faixas da anterior (duas fixadas na lateral: a segunda abria com a lista da primeira e só o título mudava).
    page = <PlaylistPage key={route.id} id={route.id} title={route.title} abrirPessoas={!!route.pessoas} back={back} navigate={navigate} {...common} />; break;
    case 'mistura': page = <MisturaPage key={route.id} id={route.id} titulo={route.titulo} back={back} {...common} />; break;
    // Um álbum do YouTube Music numa página (1/12): `key` para um álbum novo não herdar as músicas do anterior.
    case 'album': page = <AlbumPage key={route.id} album={route} back={back} navigate={navigate} {...common} />; break;
    case 'stats': page = <StatsPage key={route.userId} back={back} play={play} userId={route.userId} />; break;
    case 'retrospetiva': page = <RetrospetivaPage key={`${route.userId}:${route.ano}`} back={back} play={play} userId={route.userId} ano={route.ano} />; break;
    case 'voces-os-dois': page = <VocesOsDoisPage key={route.userId} userId={route.userId} nome={route.nome} back={back} play={play} />; break;
    case 'import': page = <ImportPage back={back} notify={notify} navigate={navigate} />; break; case 'spotify-import': page = <SpotifyImportPage back={back} notify={notify} />; break; case 'profile': page = <ProfilePage aoMenuDaFaixa={(t, origem) => void more(t, undefined, origem)} />; break; case 'settings': page = <SettingsPage notify={notify} navigate={navigate} />; break;
    case 'library-check': page = <LibraryCheckPage back={back} play={play} />; break;
    case 'social': page = <SocialPage friendId={route.friendId} groupId={route.groupId} visible={!nowPlayingOpen && !jamOpen} aoMenuDaFaixa={(t, origem) => void more(t, undefined, origem)} {...common} />; break;
    case 'friend-profile': page = <ProfilePage userId={route.userId} back={back} aoMenuDaFaixa={(t, origem) => void more(t, undefined, origem)} />; break;
    case 'now-playing': page = <NowPlayingPage fundoNaJanela={corNaJanela} share={openShareDialog} play={play} tocarMusica={tocarMusica} notify={notify} more={more} currentIsSaved={currentIsSaved} toggleSaveCurrent={toggleSaveCurrent} navigate={navigate} back={back} aoAdicionarAPlaylist={abrirPlaylistsSozinhas} />; break;
  }

  // Painel dos tokens, com a opacidade que o utilizador escolher nas
  // Definicoes. Era `rgba(18,18,24)` a martelo, fora de qualquer paleta.
  // Vai na `superficie` inteira (9/11): a lateral, a página E o leitor, sem
  // moldura nem fios entre eles.
  const bgStyle = { backgroundColor: `rgba(12, 12, 16, ${camada.superficie})` };

  // O nome da página que está atrás (5/10, lib/voltarPara.ts). Com o Now
  // Playing por cima, o voltar fecha-o e mostra a página de baixo.
  const rotuloDoVoltar = nomeDaRota(nowPlayingOpen ? route : history.current[history.current.length - 1]);
  return <DestinosProvider value={irPara}><RotuloDoVoltar.Provider value={rotuloDoVoltar}><View style={[styles.root, { backgroundColor: 'transparent' }]}><View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: camada.capa }]}>{corNaJanela && <FundoDaCapa onde="janela" aApagar={aApagarACor} uri={currentTrack?.artworkUrl ?? null} foto={fotoDoFundo} cinema={cinemaNoLeitor} />}{corDoArtistaMontada && fotoDaCor && <FundoDaCapa onde="janela" aApagar={corDoArtistaApaga} uri={fotoNoTamanho(fotoDaCor, 250)} />}{corDaConversaMontada && <FundoDaCapa onde="janela" aApagar={corDaConversaApaga} uri={ultimaCapaDaConversa.current} />}</View><ThemeCssSync panelOpacity={camada.superficie}/><CompassoNoCss/><V style={[styles.superficie, (corNaJanela && !aApagarACor) || (corDoArtistaMontada && !corDoArtistaApaga) || (corDaConversaMontada && !corDaConversaApaga) ? { backgroundColor: 'transparent' } : bgStyle]} {...(aApagarACor || corDoArtistaApaga || corDaConversaApaga ? marcar('main-a-voltar') : {})}><View style={styles.main}><View style={styles.sidebar}><Sidebar route={rotaDaLateral} navigate={navigate} notify={notify} voltar={back} leitorAberto={leitorNaLateral} /><SeparadorDaLateral /></View><View style={styles.colunaDaPagina}><TitleBar comPainel semMarca /><PainelDoLeitor more={more} notify={notify} sobre={saidaDoLeitor.montado?<View pointerEvents={saidaDoLeitor.aSair?'none':'auto'} {...marcar('np-camada', saidaDoLeitor.aSair?'np-a-sair':'')} style={[StyleSheet.absoluteFill,{zIndex:35,backgroundColor:'transparent'}]}><BarreiraDeErros onde="pagina:now-playing-painel"><NowPlayingPage fundoNaJanela={corNaJanela} share={openShareDialog} play={play} tocarMusica={tocarMusica} notify={notify} more={more} currentIsSaved={currentIsSaved} toggleSaveCurrent={toggleSaveCurrent} navigate={navigate} back={back} aoAdicionarAPlaylist={abrirPlaylistsSozinhas} /></BarreiraDeErros></View>:null}><View style={styles.content} {...marcar('conteudo-da-pagina')}><View style={{ flex: 1, minHeight: 0 }} {...marcar('pagina-sob-o-leitor', nowPlayingOpen?'escondida':'')}><TransicaoDePagina chave={JSON.stringify(route)} aSair={aMudarDePagina} volta={chegouDeVolta}><BarreiraDeErros onde={`pagina:${route.name}`} chave={JSON.stringify(route)}>{page}</BarreiraDeErros></TransicaoDePagina></View><BarraDaSelecao notify={notify} /></View></PainelDoLeitor></View></View><PlayerBar currentIsSaved={currentIsSaved} toggleSaveCurrent={toggleSaveCurrent} onJam={() => void abrirJam()} discordLigado={discordLigado} onAviso={notify} aoMenuDaFaixa={() => { if (currentTrack) void more(currentTrack, undefined, { leitor: 'barra' }); }} /></V><HandoffBanner /><NotificationBanner onOpen={abrirSocial} /><ModoLimpo /><BoasVindasPc /><PaletaDoPc aberta={paletaAberta} aoFechar={fecharPaleta} navigate={navigate} tocarMusica={tocarMusica} abrirJam={() => void abrirJam()} />{toast && <Toast message={toast.texto} tipo={toast.tipo} onDone={() => setToast('')} />}<Saida aberto={!!avisoComDesfazer}>{() => <AvisoComDesfazer aviso={avisoComDesfazer!} />}</Saida><CamadaDoArrasto /><PreEscutaDoRefrao />
    <JanelaDoJam open={jamOpen} onClose={fecharJam} notify={notify} />
    
    {/* O menu de uma faixa abre no cursor (5/10, auditoria M1): era um
        diálogo ao centro do ecrã. As linhas saem de lib/menuDaFaixa.ts; uma
        indisponível fica à vista, apagada, a dizer porquê. */}
    {trackMenuOpen && trackMenu ? <MenuDeContexto
      rato={pontoDoMenu}
      rotulo={`Options for ${tituloDaFaixa(trackMenu)}`}
      cabecalho={cabecalhoDaFaixa(trackMenu)}
      linhas={menuDoPc.map((a) => ({ id: a.id, rotulo: a.rotulo, icone: a.icone, perigo: a.destrutiva, motivo: a.indisponivel, submenu: a.id === 'por-em-playlist' }))}
      submenu={({ fechar, voltar }) => painelDasPlaylists(trackMenu, fechar, voltar)}
      aoEscolher={(id) => fazerNoMenu(id as IdDaAcao)}
      aoFechar={() => setTrackMenuOpen(false)}
    /> : null}
    {escolhaSolta ? <MenuDeContexto
      rato={escolhaSolta.rato}
      rotulo="Add to playlist"
      cabecalho={cabecalhoDaFaixa(escolhaSolta.faixa)}
      linhas={[]}
      corpo={painelDasPlaylists(escolhaSolta.faixa, () => setEscolhaSolta(null))}
      aoEscolher={() => {}}
      aoFechar={() => setEscolhaSolta(null)}
    /> : null}

    <RecommendationPreferences visible={!!recommendationTrack} track={recommendationTrack} reason={recommendationContext?.reason} onClose={()=>{setRecommendationTrack(null);setRecommendationContext(null);}}/>
    <FolhaDoCorte visible={!!corteDe} track={corteDe} onClose={()=>setCorteDe(null)}/>

    <ShareFriendSheet visible={!!shareTarget} itemType={shareTarget?.itemType ?? 'track'} item={shareTarget?.item ?? null} onClose={() => setShareTarget(null)} />
  </View></RotuloDoVoltar.Provider></DestinosProvider>;
}

export function RootNavigator() {
  const initialized = useAuth((s) => s.initialized); const session = useAuth((s) => s.session);
  useEffect(injectDesktopDocumentStyles, []);
  // As legendas dos botões de ícone (20/10): uma só, para a janela toda.
  useDicas();
  if (!initialized) return <View style={[styles.root, { alignItems: 'center', justifyContent: 'center' }]}><Loading /></View>;
  return <View style={styles.root}><Image source={require('../../assets/wallpaper.png')} style={styles.backgroundImage} />{session ? <DesktopShell /> : <View style={{ flex: 1, backgroundColor: 'transparent' }}><TitleBar /><AuthDesktop /></View>}</View>;
}
