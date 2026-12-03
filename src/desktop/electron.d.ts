export {};

declare module 'react-native' {
  interface PressableStateCallbackType {
    hovered: boolean;
    focused: boolean;
  }
  interface ViewProps {
    onDoubleClick?: () => void;
    onContextMenu?: (event: unknown) => void;
  }
}

declare global {
  /** O que o `diagnostico:recursos` do processo principal devolve. */
  interface RecursosDaApp {
    processos: { tipo: string; nome: string; cpu: number; memoriaMB: number; privadaMB: number }[];
    youtube: ({ altura: number; largura: number; aTocar: boolean } | null)[];
    janela: 'visivel' | 'minimizada' | 'escondida';
    /** A última amostra de um minuto com a janela escondida ou minimizada. */
    escondida: {
      em: string;
      janela: 'minimizada' | 'escondida';
      processos: { tipo: string; nome: string; cpu: number; memoriaMB: number; privadaMB: number }[];
      youtube: ({ altura: number; largura: number; aTocar: boolean } | null)[];
    } | null;
  }
  /** O que a janela principal manda ao mini leitor (validado no electron/miniLeitor.cjs). */
  interface ResumoDoMiniLeitor {
    titulo: string | null;
    artista: string | null;
    capa: string | null;
    aTocar: boolean;
    guardada: boolean;
    posicaoMs: number;
    duracaoMs: number;
    /** As próximas (até 50), para a lista do mini (12/10). */
    fila: { titulo: string | null; artista: string | null; capa: string | null; chave: string }[];
    /** A seguir um amigo: a lista vê-se mas não se toca. */
    filaSoDeVer: boolean;
    /** Para que lado passa a Ocultação na próxima troca de capa (+1 seguinte, -1 anterior). */
    sentido?: 1 | -1;
  }
  /** Um comando do mini (validado no electron/miniLeitor.cjs). */
  interface ComandoDoMiniLeitor { tipo: string; ms?: number; chave?: string; posicao?: number }
  interface Window {
    /** Só na janela do mini leitor (electron/preloadMini.cjs). */
    duotoneMini?: {
      onEstado: (listener: (resumo: ResumoDoMiniLeitor) => void) => () => void;
      onTamanho: (listener: (expandido: boolean) => void) => () => void;
      onJanela?: (listener: (visivel: boolean) => void) => () => void;
      onAncora?: (listener: (vertical: 'cima' | 'baixo', horizontal: 'esquerda' | 'direita') => void) => () => void;
      onEscala?: (listener: (escala: number) => void) => () => void;
      pega?: (fase: 'inicio' | 'mover' | 'fim') => void;
      ignorarRato?: (sim: boolean) => void;
      onRato?: (listener: (dentro: boolean) => void) => () => void;
      lista?: (abrir: boolean) => void;
      onListaFechada?: (listener: () => void) => () => void;
      comando: (comando: ComandoDoMiniLeitor) => void;
    };
    duotoneDesktop?: {
      platform: string;
      /** Id público da aplicação oficial Duotone no Discord. */
      discordApplicationId?: string;
      getStartup?: () => Promise<{ enabled: boolean; mode: 'window' | 'tray'; available: boolean }>;
      setStartup?: (enabled: boolean, mode: 'window' | 'tray') => Promise<{ enabled: boolean; mode: 'window' | 'tray'; available: boolean }>;
      notifyMessage?: (message: { id: string; title: string; body: string;friendId?:string;groupId?:string }) => void;
      setUnreadMessages?: (count: number, attention: boolean) => void;
      onNotificationClick?: (listener: (conversation?:{friendId?:string;groupId?:string}) => void) => () => void;
      pesquisarNoYouTube?: (pedido: { query?: string; clientVersion: string; params?: string; continuation?: string }) => Promise<any>;
      /** As canções do YouTube Music, com a marca de explícita (lib/cancoesDoYtMusic.ts). */
      pesquisarCancoes?: (pedido: { query: string; clientVersion: string; tipo?: 'cancoes' | 'artistas' | 'albuns' | 'playlists' | 'playlistsEditoriais' }) => Promise<any>;
      /** O `next` do InnerTube para um Mix (`RD...`), pelo processo principal (28/9). */
      lerMixDoYouTube?: (pedido: { playlistId: string; clientVersion: string; videoId?: string }) => Promise<any>;
      lerRefraoDoYouTube?: (pedido: { videoId: string; clientVersion: string }) => Promise<any>;
      /** A página de um artista no YouTube Music, para os álbuns (lib/albunsDoArtista.ts, 28/9). */
      lerArtistaDoYtMusic?: (pedido: { browseId?: string; continuation?: string; clientVersion: string }) => Promise<any>;
      /** O Mix de um artista (`RDEM...`), pelo `next` do YouTube Music (29/9). */
      lerRadioDoYtMusic?: (pedido: { playlistId: string; videoId: string; params: string | null; clientVersion: string }) => Promise<any>;
      /** A letra de um vídeo no YouTube Music (10/10, lib/letrasDoYtMusic.ts). */
      lerLetraDoYtMusic?: (pedido: { tipo: 'next' | 'letra'; id: string; cliente: 'web' | 'android'; clientVersion: string; versaoDoAndroid: string }) => Promise<any>;
      /** Um GET ao catálogo pelo processo principal, que não tem CORS. Leva só
       * o caminho (`/artist/123/related?limit=25`); o endereço e as formas que
       * passam vivem no `electron/main.cjs`. Devolve `null` num HTTP mau, que é
       * o que o `api/catalogo.ts` já sabe ler. */
      pedirAoCatalogo?: (caminho: string) => Promise<any>;
      /** Um pedido à API do Supabase (REST e autenticação) pelo processo
       * principal, sem o OPTIONS do CORS (17/10, `lib/fetchDoSupabase.ts`). */
      pedirAoSupabase?: (pedido: import('../lib/fetchDoSupabase').PedidoPelaPonte) => Promise<import('../lib/fetchDoSupabase').RespostaPelaPonte>;
      lerEmbedDoSpotify?: (id: string) => Promise<string | null>;
      /** A conta do Spotify pelo leitor web (10/11, `lib/leitorWebDoSpotify.ts`). */
      spotifyLigado?: () => Promise<boolean>;
      /** Abre o login do Spotify; `true` quando entrou, `false` se a janela fechou antes. */
      entrarNoSpotify?: () => Promise<boolean>;
      sairDoSpotify?: () => Promise<void>;
      consultarOSpotify?: (nome: import('../lib/leitorWebDoSpotify').ConsultaDoLeitor, variaveis: Record<string, unknown>) =>
        Promise<import('../lib/leitorWebDoSpotify').RespostaDoLeitor>;
      /** A página pública de uma playlist do Apple Music (5/11), pelo processo principal. */
      lerPlaylistDaApple?: (url: string) => Promise<string | null>;
      /** O link curto da partilha do Deezer, seguido até ao fim: o endereço final e o princípio da página. */
      resolverLinkDoDeezer?: (url: string) => Promise<string | null>;
      /**
       * A API de partilha da Lyra (3/12), só no Tauri: o código da partilha, ou
       * uma página do conteúdo. O JSON da resposta, ou `null`.
       */
      lerPartilhaDaLyra?: (pedido: { codigo: string } | { itemId: string; offset: number; ownerId?: string | null }) => Promise<unknown>;
      /** Larga as caches de memória do Blink que já não se usam. */
      aliviarMemoria?: () => void;
      /** Recursos por processo e o vídeo do YouTube, para o relatório. */
      lerRecursos?: () => Promise<RecursosDaApp | null>;
      /** A presença do Discord, pelo socket local dele. `null` na actividade
       * limpa; `null` no id desliga. Devolve se o Discord respondeu. */
      definirPresencaNoDiscord?: (
        clientId: string | null,
        actividade: Record<string, unknown> | null,
      ) => Promise<boolean>;
      /** Entrega o segredo de um clique no botão nativo "Juntar-se". */
      onDiscordJoin?: (listener: (secret: string) => void) => () => void;
      /** A saúde do processo principal (electron/saude.cjs): os incidentes
       *  guardados desde a última leitura (e apagados ao ler) e quando o
       *  processo começou, para medir o arranque a frio. */
      lerSaude?: () => Promise<{ incidentes: unknown[]; processoComecouEm: number | null }>;
      /** Segundos desde o último toque no rato ou no teclado do sistema
       *  inteiro (`powerMonitor.getSystemIdleTime`). Ver lib/presencaAtiva.ts. */
      segundosSemInteracao?: () => Promise<number>;
      /** O ecrã ambiente (25/11, só no Tauri: `desktop/src/ambiente.rs`). Como está a
       *  janela, para a página decidir se entra (`lib/ecraAmbiente.ts`). */
      estadoDoAmbiente?: () => Promise<import('../lib/ecraAmbiente').EstadoDaJanela>;
      /** Põe ou tira o ecrã inteiro do ecrã ambiente: sem gesto, por cima da barra
       *  de tarefas desse monitor, e sem roubar o foco. */
      ecraAmbiente?: (ligado: boolean) => Promise<void>;
      /** O vidro do Windows (1/12, só no Tauri: `desktop/src/vidro.rs`): o que este
       *  Windows tem, o efeito guardado, e se a janela nasceu transparente. */
      estadoDoVidro?: () => Promise<{ suportados: string[]; ativo: string; transparente: boolean }>;
      /** Guarda o efeito e aplica-o; `aplicado: false` quer dizer "depois de reiniciar". */
      definirVidro?: (efeito: string) => Promise<{ aplicado: boolean }>;
      /** Reabre a app, para a janela nascer transparente. */
      reiniciarParaOVidro?: () => Promise<void>;
      minimize(): void;
      toggleMaximize(): void;
      close(): void;
      getCloseToTray?: () => Promise<boolean>;
      setCloseToTray?: (enabled: boolean) => Promise<boolean>;
      isMaximized(): Promise<boolean>;
      onMaximizedChange(listener: (maximized: boolean) => void): () => void;
      /** Aplica os ganhos do equalizador dentro do frame do YouTube.
       * Falhar aqui nao estraga o som: sem grafo, o video toca na mesma.
       * A `compensacao` e o multiplicador de amplitude que impede a curva de
       * cortar a onda — calculada no `lib/equalizer.ts`. */
      aplicarEqualizador?: (
        ajuste: { ganhos: number[]; compensacao: number },
      ) => Promise<{ ok: boolean; porque?: string }>;
      /** Faz o tom acompanhar a velocidade em vez de o browser esticar o
       * tempo — e o time-stretch que estraga a camara lenta. */
      naoEsticarOTempo?: () => Promise<{ ok: boolean; antes?: boolean; agora?: boolean }>;
      /** Durante o crossfade com a janela escondida: sem estrangular os temporizadores. */
      naoEstrangular?: (sim: boolean) => void;
      /** "Update now": descarrega e instala a versão nova (electron/atualizacao.cjs).
       *  Com `ok`, a app fecha-se e o instalador volta a abri-la. */
      instalarAtualizacao?: () => Promise<{ ok: boolean; versao?: string; erro?: string }>;
      /** A atualização do Windows é automática: sem aviso, instala ao abrir. */
      atualizacaoAutomatica?: boolean;
      /** Só na casca em Tauri: a entrada do versions.json desta identidade
       *  (`windows`, ou `windowsPreview` na Preview). Sem ela, `windows`. */
      canalDasAtualizacoes?: string;
      procurarAtualizacao?: () => Promise<{ estado: 'atual' | 'pronta' | 'desistiu' | 'erro'; versao?: string } | null>;
      /** O progresso do download, de 0 a 1. Devolve o cancelamento. */
      onProgressoDaAtualizacao?: (listener: (progresso: number) => void) => () => void;
      /** O download da procura automática (20/10): onde vai, ou null quando acaba. */
      descargaDaAtualizacao?: () => Promise<{ versao: string; fracao: number } | null>;
      onDescargaDaAtualizacao?: (listener: (descarga: { versao: string; fracao: number } | null) => void) => () => void;
      /** F11 e Esc, apanhados pelo processo principal (o iframe do YouTube
       *  engole as teclas quando tem o foco). Devolve o cancelamento. */
      onTeclaDoModoLimpo?(listener: (tecla: string) => void): () => void;
      /** Atalhos globais (electron/atalhos.cjs). `presos`: gravados mas recusados pelo Windows. */
      lerAtalhos?: () => Promise<{ atalhos: Record<string, string>; presos: string[] }>;
      definirAtalho?: (
        acao: string,
        tecla: { code: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean } | null,
      ) => Promise<{ ok: boolean; erro?: string; outra?: string; accelerator?: string; atalhos?: Record<string, string>; presos?: string[]; aviso?: string | null }>;
      aGravarAtalho?: (sim: boolean) => Promise<boolean>;
      onAtalho?: (listener: (acao: string) => void) => () => void;
      /** A barra de tarefas do Windows (electron/barraDeTarefas.cjs, 10/10). */
      estadoDaBarra?: (estado: { aTocar: boolean; temFaixa: boolean }) => void;
      tirarAcaoDaBarra?: () => Promise<string | null>;
      onAcaoDaBarra?: (listener: () => void) => () => void;
      /** Mini leitor (electron/miniLeitor.cjs). */
      alternarMiniLeitor?: () => void;
      miniLeitorAberto?: () => Promise<boolean>;
      onMiniLeitorAberto?: (listener: (aberto: boolean) => void) => () => void;
      publicarNoMiniLeitor?: (resumo: ResumoDoMiniLeitor) => void;
      onComandoDoMiniLeitor?: (listener: (comando: ComandoDoMiniLeitor) => void) => () => void;
      miniLeitorNoModoLimpo?: (ligado: boolean) => void;
      /** A sessão de média para os controlos do Windows (issue #10, `lib/sessaoDeMedia.ts`). */
      definirSessaoDeMedia?: (sessao: import('../lib/sessaoDeMedia').PedidoDaSessao) => Promise<boolean>;
      showContextMenu(items: { id: string; label: string; enabled?: boolean }[]): void;
      onContextMenuSelection(listener: (id: string) => void): () => void;
    };
  }
}
