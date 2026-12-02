import Ionicons from '@expo/vector-icons/Ionicons';
import { ICONES } from '../lib/icones';
import type { Track } from '../types';
import type { DiscoveryContext } from '../lib/contextoDaDescoberta';
import type { OrigemDaFila } from '../lib/origemDaFila';
import type { AlbumPartilhado } from '../lib/albumPartilhado';

/**
 * Navegação do desktop: as rotas e o contrato que as páginas partilham.
 *
 * Vive à parte porque era isto que obrigava as doze páginas a ficarem todas no
 * mesmo ficheiro — cada uma precisa de `Route` para navegar e de
 * `CommonPageProps` para tocar, avisar e abrir o menu de uma faixa. Com os
 * tipos aqui, cada página passa a ser um módulo seu.
 */

export type PrimaryRoute =
  | 'search' | 'songs' | 'artists' | 'playlists'
  | 'profile' | 'settings' | 'social' | 'now-playing';

export type Route =
  | { name: Exclude<PrimaryRoute,'social'> }
  | { name:'social';friendId?:string;groupId?:string }
  | { name:'friend-profile';userId:string }
  | { name: 'artist'; value: string }
  | { name: 'playlist'; id: string; title: string; pessoas?: boolean }
  /** Uma mistura que a app montou -- estilo, radio, decada ou playlist. Vive na
   *  store das recomendacoes e nao na base de dados, por isso viaja por id. */
  | { name: 'mistura'; id: string; titulo: string }
  | { name: 'import' }
  /** Os álbuns guardados (15/11): a grelha que a pasta das Playlists abre. */
  | { name: 'albuns' }
  /** Um álbum do YouTube Music (1/12, a A da `docs/feedback-musica-maquete.html`):
   *  uma página, como as playlists, em vez da janela pequena. */
  | { name: 'album'; id: string; titulo: string; capa?: string | null; artista?: string | null; ano?: string | null; formato?: string | null }
  /** Uma pasta de playlists (16/11): a página das Playlists, só com as dela. */
  | { name: 'pasta-de-playlists'; nome: string }
  | { name: 'stats';userId?:string }
  | { name: 'spotify-import' }
  /** O Library check, que se abre das Definições. */
  | { name: 'library-check' }
  /** "You two" e o ano em revista (5/10): só existiam no iPhone. */
  | { name: 'voces-os-dois'; userId: string; nome?: string }
  | { name: 'retrospetiva'; ano?: number; userId?: string };

/** O que se pode partilhar com um amigo. */
export type ShareTarget =
  | { itemType: 'track'; item: Track; name: string }
  | { itemType: 'playlist'; item: { id: string; name: string }; name: string }
  /** Um álbum do YouTube Music (16/11, supabase/partilhar-albuns.sql). */
  | { itemType: 'album'; item: AlbumPartilhado; name: string };

/**
 * O que quase todas as páginas precisam: tocar uma faixa (opcionalmente com a
 * fila em que ela vive), mostrar um aviso, e abrir o menu de contexto.
 */
export interface CommonPageProps {
  /** `origem`: de onde vem a lista, para o Now Playing dizer "From ...". Ver lib/origemDaFila.ts. */
  play: (track: Track, queue?: Track[], discoveryContext?: DiscoveryContext, origem?: OrigemDaFila) => void;
  /**
   * Tocar numa MÚSICA (a linha de uma tabela, um cartão): com "Start Radio
   * from a song" é o Radio a partir dela (`tocarMusica` na store). O Play de
   * uma lista usa o `play`.
   */
  tocarMusica: (track: Track, queue?: Track[], discoveryContext?: DiscoveryContext, origem?: OrigemDaFila) => void;
  notify: (message: string) => void;
  /**
   * O menu da faixa (lib/menuDaFaixa.ts). Com `origem.fila`, abriu numa linha
   * da fila -- o índice real -- e ganha o "Remove from queue". Com
   * `origem.playlist`, abriu numa linha da playlist, e diz se a pessoa a pode
   * mudar (o papel real: dono, colaborador ou leitor).
   */
  more: (track: Track, discoveryContext?: DiscoveryContext, origem?: OrigemDoMenu) => void;
  /** O diálogo "Share with a friend…" da casca (16/11: os discos, em qualquer página). */
  share?: (target: ShareTarget) => void;
}

/** De onde abriu o menu de uma faixa (o `more`). */
/** `leitor` (24/10): a música que toca, na barra do leitor ou na capa do Now Playing. */
export type OrigemDoMenu = {
  fila?: number; playlist?: { id: string; podeEditar: boolean }; leitor?: 'barra' | 'capa';
  /** A música do momento do teu perfil: o menu ganha o "Remove from profile" (24/11). */
  momentoDoPerfil?: { aoTirar: () => void };
  /** De onde é a lista onde o menu abriu: o "Play now" leva-a para o topo do leitor (24/11). */
  de?: OrigemDaFila;
};

export type NavegarFn = (route: Route) => void;

/**
 * Os separadores da barra lateral, por ordem.
 *
 * A página inicial chama-se Home (16/10, auditoria 7), como no iPhone desde a
 * barra nova (`docs/barra-home-folhas.html`): tem a retoma, a descoberta e as
 * misturas, com a pesquisa no topo. A rota continua `search` -- é por esse
 * nome que a app navega até lá --, e o atalho de teclado continua "Search",
 * porque é isso que ele faz (põe o cursor na caixa).
 */
export const PRIMARY: {
  id: PrimaryRoute;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'search', label: 'Home', icon: 'home-outline' },
  { id: 'songs', label: 'Liked Songs', icon: `${ICONES.gostadas}-outline` },
  { id: 'artists', label: 'Artists', icon: `${ICONES.artistas}-outline` },
  { id: 'playlists', label: 'Playlists', icon: `${ICONES.playlists}-outline` },
  { id: 'social', label: 'Social', icon: `${ICONES.social}-outline` },
];
