// A app é só YouTube. 'spotify' permanece no union apenas por compatibilidade
// com o constraint da BD e dados antigos — já não é usado em lado nenhum.
export type Source = 'youtube' | 'spotify';

export interface Track {
  /** id na base de dados (presente quando a faixa já foi guardada) */
  id?: string;
  source: Source;
  sourceId: string;
  title: string;
  artist: string | null;
  /** nome do álbum (quando disponível); geralmente null no YouTube */
  album: string | null;
  artworkUrl: string | null;
  durationSeconds: number | null;
}

export interface Playlist {
  id: string;
  name: string;
  createdAt: string;
  trackCount: number;
  /** até 4 artworks para a colagem */
  artworks: string[];
  /** Aparece no perfil para os amigos? Falso por omissão. */
  visibleOnProfile?: boolean;
  /** De que playlist é cópia, quando foi guardada de outra pessoa. */
  copiedFrom?: string | null;
  /** Quem é o dono (7/10): nas Playlists também aparecem as de quem me convidou. */
  ownerId?: string;
  /** Colaboro nela, mas é de outra pessoa. */
  souColaborador?: boolean;
  /** Tem colaboradores (minha ou não). */
  colaborativa?: boolean;
  /** A pasta onde está (16/11, lib/pastasDePlaylists.ts): o nome, ou nada. Só nas minhas. */
  pasta?: string | null;
  /**
   * A capa escolhida (26/11, lib/capasDasPlaylists.ts): o caminho no Storage.
   * Com ela à vista, `artworks` é só ela e as das músicas ficam em `capasDasFaixas`.
   */
  capa?: string | null;
  capasDasFaixas?: string[];
}

export interface PlaylistTrack extends Track {
  id: string;
  position: number;
}

export interface Profile {
  id: string;
  email: string | null;
  name: string | null;
}

export interface YtPlaylistItem {
  videoId: string;
  title: string;
  channel: string;
  thumbnail: string | null;
  /** A duração que o YouTube Music dá (1/12: era deitada fora, e um álbum mostrava "—"). */
  durationSeconds?: number | null;
}
