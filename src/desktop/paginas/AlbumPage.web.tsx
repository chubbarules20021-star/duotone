import React, { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { addTracksToPlaylist, createPlaylist } from '../../api/playlists';
import { guardarMuitasNasGostadas } from '../../api/library';
import { linhaDeMeta } from '../../components/CabecalhoDaPlaylist';
import { displayArtist, eListaDeUploads } from '../../lib/artistName';
import { avisarErro, avisarFeito } from '../../lib/avisoDeRemocao';
import { eAlbumDoYouTubeMusic, FRASES_DOS_ALBUNS } from '../../lib/albunsGuardados';
import { estaFixado } from '../../lib/atalhosDaLateral';
import { mensagemDeErro } from '../../lib/mensagemDeErro';
import { alternarAlbumGuardado, carregarAlbunsGuardados, useAlbumGuardado } from '../../state/albunsGuardados';
import { useAtalhosDaLateral } from '../../state/atalhosDaLateral';
import { usePlayer } from '../../state/player';
import { useSaved } from '../../state/saved';
import type { Track } from '../../types';
import { BotaoDeFixar } from '../AtalhosNaLateral.web';
import { Carregando } from '../Carregando.web';
import { styles } from '../estilos.web';
import { MenuDeContexto, ultimoClique, type PontoNoEcra } from '../MenuDeContexto.web';
import type { CommonPageProps, Route } from '../rotas';
import { BotaoVoltar, Button, ContentScroll, Empty, IconButton, TrackTable } from '../ui.web';
import { faixasDoDisco } from './BibliotecaPages.web';
import { PlaylistArtwork } from './comum.web';
import { LavagemDaPlaylist } from './PlaylistPages.web';

type RotaDoAlbum = Extract<Route, { name: 'album' }>;

/** As frases do menu do álbum (1/12, a 2-A da `docs/feedback-musica-maquete.html`). */
export const FRASES_DO_ALBUM = {
  gostarTodas: 'Add all to Liked Songs',
  feitoGostar: (n: number) => `Added ${n} ${n === 1 ? 'song' : 'songs'} to Liked Songs.`,
  jaGostadas: 'All of these are already in your Liked Songs.',
} as const;

/**
 * Um álbum do YouTube Music numa página (1/12, a A da maquete): abria numa janela
 * pequena por cima da página, sem durações. O cabeçalho é o das playlists (a capa,
 * o tipo e o ano, o título, o artista e a duração), e por baixo a tabela das
 * músicas. O ♥ guarda o ÁLBUM (em Playlists › Albums), como sempre; as músicas
 * vão para as Liked Songs pelo menu, de uma vez ("Add all to Liked Songs", a 2-A).
 * Fixa-se na lateral como uma playlist (o 3).
 */
export function AlbumPage({ album, back, navigate, ...props }: {
  album: RotaDoAlbum; back: () => void; navigate: (route: Route) => void;
} & CommonPageProps) {
  const [faixas, setFaixas] = useState<Track[]>([]);
  const [titulo, setTitulo] = useState(album.titulo);
  const [aCarregar, setACarregar] = useState(true);
  const [falhou, setFalhou] = useState('');
  const [tentativa, setTentativa] = useState(0);
  const [menu, setMenu] = useState<PontoNoEcra | null>(null);
  const [aGuardar, setAGuardar] = useState(false);
  const [aAlternar, setAAlternar] = useState(false);
  const guardado = useAlbumGuardado(album.id);
  const fixado = useAtalhosDaLateral((s) => estaFixado(s.lista, `album:${album.id}`));
  const eDisco = eAlbumDoYouTubeMusic(album.id);
  // A página de um canal (1/12, o B2): os uploads dele que parecem música. Cada
  // música é de quem é, por isso não há "o artista" do cabeçalho.
  const eCanal = eListaDeUploads(album.id);

  useEffect(() => { void carregarAlbunsGuardados(); }, []);
  useEffect(() => {
    let vivo = true;
    setACarregar(true);
    setFalhou('');
    faixasDoDisco(album.id).then((r) => {
      if (!vivo) return;
      setFaixas(r.faixas);
      if (r.titulo && r.titulo !== 'Playlist') setTitulo(r.titulo);
    }).catch((e) => {
      if (vivo) setFalhou(mensagemDeErro(e, "Couldn't load this album."));
    }).finally(() => { if (vivo) setACarregar(false); });
    return () => { vivo = false; };
  }, [album.id, tentativa]);

  // O artista: o das músicas (os do YouTube Music, desde 1/12) e, sem elas, o que
  // veio com o disco. O guardado de antes podia ser o título da primeira música.
  const artista = eCanal ? null : (faixas[0] ? displayArtist(faixas[0]) : null) ?? album.artista ?? null;
  const temArtista = !!artista && artista !== 'Unknown artist';
  const duracao = useMemo(() => {
    if (!faixas.length) return null;
    let total = 0;
    for (const t of faixas) {
      if (!t.durationSeconds || t.durationSeconds <= 0) return null;
      total += t.durationSeconds;
    }
    return total;
  }, [faixas]);
  const origem = { tipo: 'album' as const, nome: titulo };
  // A capa do disco, e a da primeira música quando essa falha (1/12, o feedback de
  // um amigo: pelos fixados a capa "aparece um segundo e desaparece", e mesmo pelas
  // Playlists só carregava 50-60% das vezes). As do disco vêm do servidor de imagens
  // do Google; as das músicas, do das miniaturas, e essas carregam. A causa ainda
  // não está provada: isto é a rede de segurança, não a correção.
  const [capasQueFalharam, setCapasQueFalharam] = useState<ReadonlySet<string>>(() => new Set());
  const capaDoDisco = album.capa ?? faixas[0]?.artworkUrl ?? null;
  const capa = [album.capa, faixas[0]?.artworkUrl].find((u): u is string => !!u && !capasQueFalharam.has(u)) ?? null;
  const capaFalhou = (uri: string) => setCapasQueFalharam((s) => (s.has(uri) ? s : new Set([...s, uri])));
  const atalho = { tipo: 'album' as const, id: album.id, nome: titulo, capa: capaDoDisco, artista: temArtista ? artista : null };

  const tocar = () => { if (faixas.length) props.play(faixas[0], faixas, undefined, origem); };
  const baralhar = () => {
    if (!faixas.length) return;
    const leitor = usePlayer.getState();
    void leitor.playShuffled(faixas, leitor.shuffleInteligente, origem);
  };
  const alternarGuardado = async () => {
    if (aAlternar) return;
    setAAlternar(true);
    try {
      const feito = await alternarAlbumGuardado(
        { id: album.id, title: titulo, artworkUrl: capa, tipo: album.formato ?? 'Album', ano: album.ano ?? null },
        temArtista ? artista : null,
      );
      props.notify(feito === 'guardado' ? FRASES_DOS_ALBUNS.feitoGuardar : FRASES_DOS_ALBUNS.feitoTirar);
    } catch (e) {
      avisarErro(mensagemDeErro(e, "Couldn't update your library."));
    } finally {
      setAAlternar(false);
    }
  };
  // As músicas TODAS nas Liked Songs (a 2-A): as que já lá estão ficam com a data delas.
  const gostarTodas = async () => {
    const saved = useSaved.getState();
    const novas = faixas.filter((t) => !saved.isSaved(t));
    if (!novas.length) { avisarFeito(FRASES_DO_ALBUM.jaGostadas); return; }
    try {
      await guardarMuitasNasGostadas(novas);
      for (const t of novas) saved.markSaved(t, true);
      avisarFeito(FRASES_DO_ALBUM.feitoGostar(novas.length));
    } catch (e) {
      avisarErro(mensagemDeErro(e, "Couldn't add these to Liked Songs."));
    }
  };
  const guardarComoPlaylist = async () => {
    if (aGuardar || !faixas.length) return;
    setAGuardar(true);
    try {
      const playlist = await createPlaylist(titulo);
      await addTracksToPlaylist(playlist.id, faixas);
      props.notify(`Saved “${titulo}” with ${faixas.length} tracks.`);
      window.dispatchEvent(new CustomEvent('duotone:refresh-playlists'));
    } catch (e) {
      avisarErro(mensagemDeErro(e, "Couldn't save this album."));
    } finally {
      setAGuardar(false);
    }
  };
  const partilhar = () => props.share?.({
    itemType: 'album', name: titulo,
    item: { id: album.id, titulo, artista: temArtista ? artista : null, capa, tipo: album.formato ?? 'Album', ano: album.ano ?? null },
  });

  const linhasDoMenu = [
    { id: 'gostar', rotulo: FRASES_DO_ALBUM.gostarTodas, icone: 'heart-outline' as const },
    { id: 'fila', rotulo: 'Add to queue', icone: 'list-outline' as const },
    { id: 'playlist', rotulo: 'Save as playlist', icone: 'download-outline' as const },
    { id: 'fixar', rotulo: fixado ? 'Unpin from sidebar' : 'Pin to sidebar', icone: (fixado ? 'pin' : 'pin-outline') as 'pin', inicioDeGrupo: true },
    ...(props.share && eDisco ? [{ id: 'partilhar', rotulo: 'Share', icone: 'share-social-outline' as const }] : []),
  ];
  const escolher = (id: string) => {
    if (id === 'gostar') void gostarTodas();
    else if (id === 'fila') {
      usePlayer.getState().addManyToQueue(faixas);
      props.notify(`Added ${faixas.length} ${faixas.length === 1 ? 'song' : 'songs'} to the queue.`);
    } else if (id === 'playlist') void guardarComoPlaylist();
    else if (id === 'fixar') useAtalhosDaLateral.getState().alternar(atalho);
    else if (id === 'partilhar') partilhar();
  };

  const olho = [album.formato || (eCanal ? 'Channel' : 'Album'), album.ano].filter(Boolean).join(' · ').toUpperCase();
  const meta = aCarregar ? ' ' : linhaDeMeta(faixas.length, duracao);

  return <><View style={styles.paginaDaPlaylist}>
    <LavagemDaPlaylist capa={capa} />
    <ContentScroll scrollKey={`album:${album.id}`}>
      <View style={styles.voltarDaPlaylist}><BotaoVoltar onPress={back} /></View>
      {falhou && !aCarregar ? <Empty icon="alert-circle-outline" title={eCanal ? 'Channel unavailable' : 'Album unavailable'} body={falhou}
        action={<Button onPress={() => setTentativa((n) => n + 1)}>Try again</Button>} /> : <>
        <View style={styles.detailHero}>
          <PlaylistArtwork artworks={capa ? [capa] : []} lado={220} aoFalhar={capaFalhou} />
          <View style={styles.detailHeroBody}>
            <Text style={styles.detailHeroEyebrow}>{olho}</Text>
            <Text numberOfLines={2} style={styles.detailHeroTitle}>{titulo}</Text>
            <Text style={styles.detailHeroMeta}>
              {temArtista ? <><Text accessibilityRole="link" accessibilityLabel={`View ${artista}`}
                onPress={() => navigate({ name: 'artist', value: artista! })}
                style={{ fontWeight: '700', textDecorationLine: 'underline' }}>{artista}</Text>{' · '}</> : null}
              {meta}
            </Text>
            <View style={[styles.detailHeroActions, aCarregar && { opacity: 0 }]} pointerEvents={aCarregar ? 'none' : 'auto'}>
              <Button icon="play" onPress={tocar} disabled={!faixas.length}>Play</Button>
              <Button secondary icon="shuffle" onPress={baralhar} disabled={!faixas.length}>Shuffle</Button>
              {eDisco ? <Button secondary marcado={guardado} icon={guardado ? 'heart' : 'heart-outline'} ocupado={aAlternar}
                onPress={() => void alternarGuardado()}>{guardado ? FRASES_DOS_ALBUNS.guardado : FRASES_DOS_ALBUNS.guardar}</Button> : null}
              <BotaoDeFixar atalho={atalho} />
              <IconButton name="ellipsis-horizontal" label="More album actions" onPress={() => setMenu(ultimoClique())} />
            </View>
          </View>
        </View>
        {aCarregar ? <Carregando forma="linhas" quantas={10} /> : <TrackTable plain listKey={`album:${album.id}`} tracks={faixas}
          onPlay={(t) => props.tocarMusica(t, faixas, undefined, origem)}
          onMore={(t, c) => props.more(t, c, { de: origem })}
          empty={<Empty icon="albums-outline" title="No songs here"
            body={eCanal ? 'Nothing from this channel looks like music.' : 'This album came back empty. Try again in a moment.'} />} />}
      </>}
    </ContentScroll>
  </View>
  {menu ? <MenuDeContexto rato={menu} rotulo={`Options for ${titulo}`} linhas={linhasDoMenu}
    aoEscolher={escolher} aoFechar={() => setMenu(null)} /> : null}
  </>;
}

