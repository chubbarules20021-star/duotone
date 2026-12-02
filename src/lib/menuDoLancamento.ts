/**
 * O menu de um lançamento novo (um álbum, EP ou single da prateleira "New
 * releases"), no clique direito do PC (20/10).
 *
 * Os cartões desta prateleira não tinham menu nenhum: o clique direito não
 * fazia nada, ao lado de prateleiras de faixas em que ele abre o menu de uma
 * faixa. Um lançamento é uma LISTA, por isso o menu fala como o de uma playlist
 * (`lib/menuDaPlaylist.ts`): tocar, baralhar e pôr na fila sem abrir, com as
 * mesmas palavras e pela mesma ordem; depois o que é só dele.
 *
 * Tudo precisa da rede (as faixas vêm do YouTube Music quando se pede) menos ir
 * ao artista: sem rede, as linhas ficam à vista e dizem porquê, como no menu de
 * uma faixa (`MOTIVOS.semRede`).
 *
 * Puro: `scripts/test-menu-do-lancamento.ts`.
 */
import { MOTIVOS } from './menuDaFaixa';

export type AcaoDoLancamento = 'abrir' | 'tocar' | 'baralhar' | 'fila' | 'guardar-album' | 'guardar' | 'partilhar' | 'artista';

export type LinhaDoLancamento = {
  id: AcaoDoLancamento;
  rotulo: string;
  icone: string;
  inicioDeGrupo?: boolean;
  /** Indisponível agora, e porquê. */
  motivo?: string | null;
};

/** "Album", "EP" ou "Single" como se diz a meio de uma frase. */
function nomeDoTipo(tipo: string): string {
  const t = tipo.trim();
  if (!t) return 'release';
  return t.toUpperCase() === t ? t : t.toLowerCase();
}

/**
 * Desde 24/10 serve também os discos da página do artista e os álbuns e
 * playlists da pesquisa. `temArtista: false` tira o "View artist" onde não há
 * para onde ir: na página do próprio artista, ou numa playlist da pesquisa.
 */
export function menuDoLancamento(
  l: { tipo: string },
  s: {
    semRede: boolean;
    temArtista?: boolean;
    /**
     * Os álbuns na biblioteca (15/11, lib/albunsGuardados.ts): se está guardado.
     * Sem isto (uma playlist da pesquisa, que não é um álbum), não há a linha.
     */
    guardado?: boolean;
    /**
     * Mandar a um amigo (16/11: "não dá para partilhar álbuns com amigos").
     * Só onde quem abre o menu sabe abrir a folha de partilha.
     */
    partilhar?: boolean;
  },
): LinhaDoLancamento[] {
  const rede = s.semRede ? MOTIVOS.semRede : null;
  const linhas: LinhaDoLancamento[] = [
    { id: 'abrir', rotulo: `Open ${nomeDoTipo(l.tipo)}`, icone: 'albums-outline', motivo: rede },
    { id: 'tocar', rotulo: 'Play', icone: 'play-outline', inicioDeGrupo: true, motivo: rede },
    { id: 'baralhar', rotulo: 'Shuffle', icone: 'shuffle', motivo: rede },
    { id: 'fila', rotulo: 'Add to queue', icone: 'list-outline', motivo: rede },
  ];
  if (s.guardado !== undefined) {
    linhas.push(s.guardado
      ? { id: 'guardar-album', rotulo: 'Remove from library', icone: 'heart', inicioDeGrupo: true, motivo: rede }
      : { id: 'guardar-album', rotulo: 'Save album', icone: 'heart-outline', inicioDeGrupo: true, motivo: rede });
  }
  linhas.push({ id: 'guardar', rotulo: 'Save as playlist', icone: 'add-circle-outline', inicioDeGrupo: s.guardado === undefined, motivo: rede });
  // As mesmas palavras e o mesmo ícone do menu de uma playlist (lib/menuDaPlaylist.ts).
  if (s.partilhar) linhas.push({ id: 'partilhar', rotulo: 'Share with friends or groups…', icone: 'people-outline', inicioDeGrupo: true, motivo: rede });
  if (s.temArtista !== false) linhas.push({ id: 'artista', rotulo: 'View artist', icone: 'mic-outline' });
  return linhas;
}
