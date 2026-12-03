import { useSaida } from './useSaida.web';
import { SAIDA_MS } from './Saida.web';
import Ionicons from '@expo/vector-icons/Ionicons';
import { MenuDeContexto, pontoDoEvento, type LinhaDoMenu, type PontoNoEcra } from './MenuDeContexto.web';
import { MenuDoArtista } from './MenuDoArtista.web';
import { refDoAlvo } from './Arrastar.web';
import { alvoDaPlaylist, alvoDoAmigo } from './alvosDeLargar.web';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { getLibrary } from '../api/library';
import { listPlaylists } from '../api/playlists';
import { FriendAvatar } from '../components/FriendAvatar';
import { displayArtist, eListaDeUploads, tituloDaFaixa } from '../lib/artistName';
import { agruparOsQueContam } from '../state/gruposDaBiblioteca';
import { chaveDoAtalho, estaFixado, MAXIMO_DE_ATALHOS, type Atalho } from '../lib/atalhosDaLateral';
import { lerFaixas } from '../lib/cacheDaBiblioteca';
import { capaComBarras, molduraSemBarras } from '../lib/modoLimpo';
import { useAtalhosDaLateral } from '../state/atalhosDaLateral';
import { useMisturaDoDia } from '../state/misturaDoDia';
import { usePlaylists } from '../state/playlists';
import { usePlayer } from '../state/player';
import { useSocial } from '../state/social';
import { carregarAlbunsGuardados, useAlbunsGuardados } from '../state/albunsGuardados';
import type { Playlist, Track } from '../types';
import type { Route } from './rotas';
import { COR, ESP, ESTADO, FONT, RAIO, TIPO } from './tokens.web';
import { comDica, Dialog, Field, IconButton, marcar } from './ui.web';
import { FRASES_DOS_ESTADOS } from '../lib/frasesDosEstados';

// Sem tipos instalados para o react-dom; só se usa o portal.
const { createPortal } = require('react-dom') as { createPortal: (filho: React.ReactNode, onde: Element) => React.ReactElement };

/**
 * O espaço livre da lateral, por baixo dos amigos, passa a ser do utilizador
 * (26/9, ideia do João): atalhos para o que quiser -- playlists, músicas,
 * artistas, amigos, a Daily mix. As regras vivem em `lib/atalhosDaLateral.ts`.
 *
 * - Acrescenta-se pelo "+" (uma janela com pesquisa sobre as playlists, as
 *   Liked Songs, os artistas e os amigos).
 * - Tira-se pelo × que aparece com o rato na linha; o botão direito abre
 *   "Move up / Move down / Unpin".
 * - O × mostra-se pelo CSS (`atalho`/`atalho-tirar`), e não pelo `hovered` do
 *   RNW: é clicável dentro de uma linha clicável (ver "O movimento do PC").
 */
const MOVER: LinhaDoMenu[] = [
  { id: 'subir', rotulo: 'Move up', icone: 'arrow-up' },
  { id: 'descer', rotulo: 'Move down', icone: 'arrow-down' },
];
function moverOuTirar(a: Atalho, id: string): void {
  const chave = chaveDoAtalho(a);
  if (id === 'subir') useAtalhosDaLateral.getState().mover(chave, -1);
  else if (id === 'descer') useAtalhosDaLateral.getState().mover(chave, 1);
  else useAtalhosDaLateral.getState().tirar(chave);
}

export function AtalhosNaLateral({ navigate, notify, compacta = false }: { navigate: (r: Route) => void; notify: (texto: string) => void;
  /** Na régua de ícones da lateral (31/10): só as miniaturas, com o nome numa legenda. */
  compacta?: boolean }) {
  const lista = useAtalhosDaLateral((s) => s.lista);
  const carregados = useAtalhosDaLateral((s) => s.carregados);
  const amigos = useSocial((s) => s.friends);
  const [escolher, setEscolher] = useState(false);
  const [menu, setMenu] = useState<Atalho | null>(null);
  const [ondeMenu, setOndeMenu] = useState<PontoNoEcra>({ x: 0, y: 0 });
  useEffect(() => { if (!carregados) void useAtalhosDaLateral.getState().carregar(); }, [carregados]);

  const online = useMemo(() => new Set(amigos.filter((a) => a.online).map((a) => a.friendId)), [amigos]);

  const abrir = (a: Atalho) => {
    switch (a.tipo) {
      case 'playlist': navigate({ name: 'playlist', id: a.id, title: a.nome }); break;
      case 'album': navigate({ name: 'album', id: a.id, titulo: a.nome, capa: a.capa ?? null, artista: a.artista ?? null }); break;
      case 'artista': navigate({ name: 'artist', value: a.nome }); break;
      case 'amigo': navigate({ name: 'social', friendId: a.id }); break;
      case 'faixa': void usePlayer.getState().tocarMusica(a.faixa as Track, [a.faixa as Track], false, undefined, { tipo: 'prateleira', nome: 'Pinned' }); break;
      case 'mistura-do-dia': void tocarMisturaDoDia(); break;
    }
  };

  // O menu e o diálogo do "+" são os mesmos na lista e na régua de ícones (31/10).
  const janelas = (
    <>
      {/* O menu de contexto comum do PC, no cursor (5/10): era um diálogo ao centro.
          Um artista fixado abre o menu de um artista (24/10), com o mover no meio. */}
      {menu?.tipo === 'artista' ? <MenuDoArtista
        artista={{ nome: menu.nome, capa: menu.capa ?? null }}
        rato={ondeMenu}
        notify={notify}
        extras={{ linhas: MOVER, aoEscolher: (id) => moverOuTirar(menu, id) }}
        aoFechar={() => setMenu(null)}
      /> : menu ? <MenuDeContexto
        rato={ondeMenu}
        rotulo={`Options for ${nomeDoAtalho(menu)}`}
        linhas={[...MOVER, { id: 'tirar', rotulo: 'Unpin from sidebar', icone: 'close-circle-outline', inicioDeGrupo: true }]}
        aoEscolher={(id) => moverOuTirar(menu, id)}
        aoFechar={() => setMenu(null)}
      /> : null}
      <PorCimaDeTudo aberto={escolher}><EscolherAtalho aberto={escolher} aoFechar={() => setEscolher(false)} /></PorCimaDeTudo>
    </>
  );

  // A régua (31/10): o "+" e uma miniatura por atalho, ao meio; o nome e o tipo ficam na legenda.
  if (compacta) {
    return (
      <View style={{ flex: 1, minHeight: 0, paddingTop: ESP.md }}>
        <View style={{ alignItems: 'center', paddingBottom: ESP.sm }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Pin something" {...comDica('Pin something', undefined)} onPress={() => setEscolher(true)}
            style={({ hovered }: any) => ({ width: 32, height: 32, borderRadius: RAIO.cartao, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? ESTADO.hover : 'transparent' })}>
            <Ionicons name="add" size={18} color={COR.textoMedio} />
          </Pressable>
        </View>
        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', gap: 4, paddingBottom: ESP.md }}>
          {lista.map((a) => (
            <Pressable key={chaveDoAtalho(a)} onPress={() => abrir(a)}
              {...comDica(`${nomeDoAtalho(a)} · ${subtituloDoAtalho(a, online)}`, undefined, 'atalho')}
              ref={refDoAlvo(`atalho:${chaveDoAtalho(a)}`, a.tipo === 'playlist' ? alvoDaPlaylist({ id: a.id, nome: a.nome })
                : a.tipo === 'amigo' ? alvoDoAmigo({ id: a.id, nome: a.nome }) : null) as any}
              onContextMenu={((e: any) => { e.preventDefault(); setOndeMenu(pontoDoEvento(e)); setMenu(a); }) as any}
              accessibilityLabel={`${nomeDoAtalho(a)}, ${subtituloDoAtalho(a, online)}`}
              style={{ width: 44, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }}>
              <Miniatura a={a} online={a.tipo === 'amigo' && online.has(a.id)} />
            </Pressable>
          ))}
        </ScrollView>
        {janelas}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, minHeight: 0, paddingHorizontal: ESP.md, paddingTop: ESP.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: ESP.sm, paddingBottom: ESP.sm }}>
        <Text style={{ ...TIPO.micro, color: COR.textoFraco }}>PINNED</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Pin something" onPress={() => setEscolher(true)}
          style={({ hovered }: any) => ({ width: 22, height: 22, borderRadius: RAIO.cartao, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? ESTADO.hover : 'transparent' })}>
          <Ionicons name="add" size={16} color={COR.textoMedio} />
        </Pressable>
      </View>
      {lista.length === 0 ? (
        carregados ? (
          <Pressable onPress={() => setEscolher(true)} {...marcar('amigo')}
            style={{ marginHorizontal: ESP.xs, borderRadius: RAIO.cartao, borderWidth: 1, borderStyle: 'dashed', borderColor: COR.linha, paddingVertical: 16, paddingHorizontal: 14, alignItems: 'center', gap: 6 }}>
            <Ionicons name="pin-outline" size={17} color={COR.textoFraco} />
            <Text style={{ ...TIPO.legenda, lineHeight: 16, color: COR.textoFraco, textAlign: 'center' }}>
              Pin playlists, songs, artists and friends here
            </Text>
          </Pressable>
        ) : null
      ) : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 2, paddingBottom: ESP.md }}>
          {lista.map((a) => (
            <Pressable key={chaveDoAtalho(a)} {...marcar('atalho')} onPress={() => abrir(a)}
              // Largar uma música numa playlist fixada põe-na lá; num amigo, manda-lha (24/10).
              ref={refDoAlvo(`atalho:${chaveDoAtalho(a)}`, a.tipo === 'playlist' ? alvoDaPlaylist({ id: a.id, nome: a.nome })
                : a.tipo === 'amigo' ? alvoDoAmigo({ id: a.id, nome: a.nome }) : null) as any}
              onContextMenu={((e: any) => { e.preventDefault(); setOndeMenu(pontoDoEvento(e)); setMenu(a); }) as any}
              accessibilityLabel={`${nomeDoAtalho(a)}, ${subtituloDoAtalho(a, online)}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, paddingHorizontal: ESP.sm, borderRadius: 8 }}>
              <Miniatura a={a} online={a.tipo === 'amigo' && online.has(a.id)} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ fontFamily: FONT.body, fontSize: 13, fontWeight: '600', color: COR.texto }}>{nomeDoAtalho(a)}</Text>
                <Text numberOfLines={1} style={{ ...TIPO.legenda, marginTop: 1, color: COR.textoFraco }}>{subtituloDoAtalho(a, online)}</Text>
              </View>
              <Pressable {...marcar('atalho-tirar')} accessibilityRole="button" accessibilityLabel={`Unpin ${nomeDoAtalho(a)}`}
                onPress={(e: any) => { e?.stopPropagation?.(); useAtalhosDaLateral.getState().tirar(chaveDoAtalho(a)); }}
                style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="close" size={14} color={COR.textoMedio} />
              </Pressable>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {janelas}
    </View>
  );
}

/**
 * Os diálogos cobrem o ancestral posicionado mais próximo, e aqui é a lateral:
 * abertos dentro dela ficavam presos nos 232 px, e mesmo fixos ficavam por
 * baixo do conteúdo (a lateral vive num empilhamento abaixo dele). Vão por um
 * portal para o `body`, por cima da janela inteira.
 */
function PorCimaDeTudo({ aberto, children }: { aberto: boolean; children: React.ReactNode }) {
  // Fechado, o diálogo de dentro ainda SAI (22/11): o portal fica esse tempo, senão a
  // saída desenhava-se dentro da lateral.
  const { montado } = useSaida(aberto, SAIDA_MS);
  if (!montado || typeof document === 'undefined') return <>{children}</>;
  return createPortal(
    <View style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 200 } as any}>{children}</View>,
    document.body,
  );
}

async function tocarMisturaDoDia(): Promise<void> {
  const loja = useMisturaDoDia.getState();
  if (!loja.faixas.length) await loja.carregar();
  const faixas = useMisturaDoDia.getState().faixas;
  if (faixas.length) await usePlayer.getState().tocarLista(faixas, false, false, { tipo: 'prateleira', nome: 'Daily mix' });
}

function nomeDoAtalho(a: Atalho): string {
  switch (a.tipo) {
    case 'playlist': case 'artista': case 'amigo': case 'album': return a.nome;
    case 'faixa': return tituloDaFaixa(a.faixa as Track);
    case 'mistura-do-dia': return 'Daily mix';
  }
}

function subtituloDoAtalho(a: Atalho, online: ReadonlySet<string>): string {
  switch (a.tipo) {
    case 'playlist': return 'Playlist';
    case 'album': return eListaDeUploads(a.id) ? 'Channel' : a.artista ? `Album · ${a.artista}` : 'Album';
    case 'artista': return 'Artist';
    case 'amigo': return online.has(a.id) ? 'Friend · Online' : 'Friend';
    case 'faixa': return `Song · ${displayArtist(a.faixa as Track)}`;
    case 'mistura-do-dia': return 'New every day';
  }
}

function capaDoAtalho(a: Atalho): string | null {
  switch (a.tipo) {
    case 'playlist': case 'artista': case 'album': return a.capa ?? null;
    case 'faixa': return a.faixa.artworkUrl ?? (a.faixa.source === 'youtube' ? `https://i.ytimg.com/vi/${a.faixa.sourceId}/mqdefault.jpg` : null);
    default: return null;
  }
}

function Miniatura({ a, online }: { a: Atalho; online: boolean }) {
  // A capa de uma playlist vem da lista atual quando ela lá está (26/11): uma
  // capa escolhida é um link assinado que caduca numa semana, e o atalho guarda
  // a do dia em que se fixou.
  const daLista = usePlaylists((s) => (a.tipo === 'playlist' ? s.items.find((p) => p.id === a.id)?.artworks?.[0] ?? null : null));
  if (a.tipo === 'amigo') {
    return <View style={{ width: 32, height: 32 }}>
      <FriendAvatar avatarUrl={a.avatar ?? null} name={a.nome} size={32} />
      {online ? <View style={{ position: 'absolute', right: -1, bottom: -1, width: 10, height: 10, borderRadius: 5, backgroundColor: COR.ok, borderWidth: 2, borderColor: COR.painel }} /> : null}
    </View>;
  }
  if (a.tipo === 'mistura-do-dia') {
    return <View style={{ width: 32, height: 32, borderRadius: RAIO.ctrl, alignItems: 'center', justifyContent: 'center', backgroundColor: COR.elevado }}>
      <Ionicons name="sparkles" size={15} color={COR.texto} />
    </View>;
  }
  const capa = daLista ?? capaDoAtalho(a);
  const redondo = a.tipo === 'artista';
  const icone = a.tipo === 'playlist' ? 'musical-notes' : a.tipo === 'artista' ? 'person' : a.tipo === 'album' ? 'albums' : 'musical-note';
  return <View style={{ width: 32, height: 32, borderRadius: redondo ? 16 : 6, overflow: 'hidden', backgroundColor: COR.elevado, alignItems: 'center', justifyContent: 'center' }}>
    {/* Sem Referer (1/12): as capas dos álbuns e das playlists do YouTube Music vêm do
        googleusercontent, que recusa (429) o Referer da app, e o `Image` do RNW não
        deixa mudar a política. Ver o `ImagemSemReferer` em paginas/comum.web.tsx. */}
    {capa ? (capaComBarras(capa)
      ? (() => { const m = molduraSemBarras(32); return <img src={capa} alt="" referrerPolicy="no-referrer" decoding="async" draggable={false} style={{ position: 'absolute', width: m.largura, height: m.altura, left: m.esquerda, top: m.topo, objectFit: 'cover' }} />; })()
      : <img src={capa} alt="" referrerPolicy="no-referrer" decoding="async" draggable={false} style={{ width: 32, height: 32, objectFit: 'cover', display: 'block' }} />)
      : <Ionicons name={icone} size={14} color={COR.textoFraco} />}
  </View>;
}

type Filtro = 'tudo' | 'playlist' | 'album' | 'faixa' | 'artista' | 'amigo';
const FILTROS: [Filtro, string][] = [['tudo', 'All'], ['playlist', 'Playlists'], ['album', 'Albums'], ['faixa', 'Songs'], ['artista', 'Artists'], ['amigo', 'Friends']];
/** Por categoria, sem pesquisa: o resto encontra-se escrevendo. */
const POR_CATEGORIA = 40;

/**
 * A janela do "+": o que se pode fixar, com pesquisa. As playlists e as Liked
 * Songs vêm das mesmas leituras (e da mesma cache) que as páginas usam; os
 * artistas saem das Liked Songs, pelos que têm mais músicas.
 */
function EscolherAtalho({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const lista = useAtalhosDaLateral((s) => s.lista);
  const amigos = useSocial((s) => s.friends);
  const [texto, setTexto] = useState('');
  // Os álbuns guardados (1/12): os mesmos da pasta Albums das Playlists.
  const albuns = useAlbunsGuardados((s) => s.albuns);
  const [filtro, setFiltro] = useState<Filtro>('tudo');
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [faixas, setFaixas] = useState<Track[]>([]);
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    if (!aberto) return;
    let vivo = true;
    setTexto(''); setAviso('');
    void listPlaylists().then((p) => { if (vivo) setPlaylists(p); }).catch(() => {});
    void carregarAlbunsGuardados();
    void lerFaixas(getLibrary).then((f) => { if (vivo) setFaixas(f); }).catch(() => {});
    return () => { vivo = false; };
  }, [aberto]);

  // Só os artistas que contam (3/12): o canal de quem pôs o vídeo não é um atalho.
  const artistas = useMemo(() => agruparOsQueContam(faixas)
    .sort((a, b) => b.faixas.length - a.faixas.length), [faixas]);

  const candidatos = useMemo(() => {
    const q = texto.trim().toLocaleLowerCase();
    const casa = (...partes: (string | null | undefined)[]) => !q || partes.some((p) => p?.toLocaleLowerCase().includes(q));
    const saida: Atalho[] = [];
    if ((filtro === 'tudo') && casa('Daily mix')) saida.push({ tipo: 'mistura-do-dia' });
    if (filtro === 'tudo' || filtro === 'playlist') {
      saida.push(...playlists.filter((p) => casa(p.name)).slice(0, POR_CATEGORIA)
        .map((p): Atalho => ({ tipo: 'playlist', id: p.id, nome: p.name, capa: p.artworks?.[0] ?? null })));
    }
    if (filtro === 'tudo' || filtro === 'album') {
      saida.push(...albuns.filter((a) => casa(a.titulo, a.artista)).slice(0, POR_CATEGORIA)
        .map((a): Atalho => ({ tipo: 'album', id: a.id, nome: a.titulo, capa: a.capa ?? null, artista: a.artista ?? null })));
    }
    if (filtro === 'tudo' || filtro === 'artista') {
      saida.push(...artistas.filter((g) => casa(g.nome)).slice(0, POR_CATEGORIA)
        .map((g): Atalho => ({ tipo: 'artista', nome: g.nome, capa: g.faixas[0]?.artworkUrl ?? null })));
    }
    if (filtro === 'tudo' || filtro === 'amigo') {
      saida.push(...amigos.filter((a) => a.status === 'accepted' && casa(a.name, a.username)).slice(0, POR_CATEGORIA)
        .map((a): Atalho => ({ tipo: 'amigo', id: a.friendId, nome: a.name || a.username, avatar: a.avatarUrl ?? null })));
    }
    if (filtro === 'tudo' || filtro === 'faixa') {
      saida.push(...faixas.filter((t) => casa(tituloDaFaixa(t), displayArtist(t))).slice(0, POR_CATEGORIA)
        .map((t): Atalho => ({
          tipo: 'faixa',
          faixa: { source: t.source, sourceId: t.sourceId, title: t.title, artist: t.artist, artworkUrl: t.artworkUrl, durationSeconds: t.durationSeconds, album: t.album ?? null },
        })));
    }
    return saida;
  }, [texto, filtro, playlists, albuns, artistas, amigos, faixas]);

  const alternar = (a: Atalho) => {
    const ok = useAtalhosDaLateral.getState().alternar(a);
    setAviso(ok ? '' : `You can pin up to ${MAXIMO_DE_ATALHOS}. Unpin one first.`);
  };

  return (
    <Dialog open={aberto} title="Pin to sidebar" width={520} onClose={aoFechar}>
      <View style={{ paddingHorizontal: ESP.lg, gap: ESP.md }}>
        <Field icon="search" placeholder="Playlists, albums, songs, artists, friends" value={texto} onChangeText={setTexto} autoFocus />
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {FILTROS.map(([id, nome]) => (
            <Pressable key={id} onPress={() => setFiltro(id)}
              style={({ hovered }: any) => ({ height: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: 'center', borderWidth: 1,
                borderColor: filtro === id ? ESTADO.aresta : COR.linha, backgroundColor: filtro === id ? ESTADO.escolhido.backgroundColor : hovered ? ESTADO.hover : 'transparent' })}>
              <Text style={{ fontFamily: FONT.body, fontSize: 12, fontWeight: '600', color: filtro === id ? COR.texto : COR.textoMedio }}>{nome}</Text>
            </Pressable>
          ))}
        </View>
        {aviso ? <Text style={{ fontFamily: FONT.body, fontSize: 12, color: COR.aviso }}>{aviso}</Text> : null}
      </View>
      <ScrollView style={{ height: 420, marginTop: ESP.sm }} contentContainerStyle={{ paddingHorizontal: ESP.sm, paddingBottom: ESP.md }}>
        {candidatos.length === 0 ? (
          <Text style={{ fontFamily: FONT.body, fontSize: 13, color: COR.textoFraco, textAlign: 'center', marginTop: 40 }}>{texto.trim() ? FRASES_DOS_ESTADOS.semCorrespondencias.corpo(texto) : 'Nothing to pin yet.'}</Text>
        ) : candidatos.map((a) => {
          const fixado = estaFixado(lista, chaveDoAtalho(a));
          return (
            <Pressable key={chaveDoAtalho(a)} onPress={() => alternar(a)} accessibilityRole="button"
              accessibilityState={{ selected: fixado }}
              style={({ hovered }: any) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7, paddingHorizontal: ESP.sm, borderRadius: 8, backgroundColor: hovered ? COR.hover : 'transparent' })}>
              <Miniatura a={a} online={false} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ ...TIPO.corpo, fontWeight: '600', color: COR.texto }}>{nomeDoAtalho(a)}</Text>
                <Text numberOfLines={1} style={{ ...TIPO.legenda, marginTop: 1, color: COR.textoFraco }}>{subtituloDoAtalho(a, new Set())}</Text>
              </View>
              <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: fixado ? COR.texto : 'transparent', borderWidth: fixado ? 0 : 1, borderColor: COR.linha }}>
                <Ionicons name={fixado ? 'checkmark' : 'pin-outline'} size={14} color={fixado ? COR.fundo : COR.textoMedio} />
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </Dialog>
  );
}

/**
 * O alfinete nas páginas de uma playlist e de um artista: fixa (ou tira) sem
 * passar pelo "+". Aceso quando já está na lateral.
 */
export function BotaoDeFixar({ atalho }: { atalho: Atalho }) {
  const fixado = useAtalhosDaLateral((s) => estaFixado(s.lista, chaveDoAtalho(atalho)));
  const carregados = useAtalhosDaLateral((s) => s.carregados);
  useEffect(() => { if (!carregados) void useAtalhosDaLateral.getState().carregar(); }, [carregados]);
  return <IconButton name={fixado ? 'pin' : 'pin-outline'} active={fixado}
    label={fixado ? 'Unpin from sidebar' : 'Pin to sidebar'}
    onPress={() => { useAtalhosDaLateral.getState().alternar(atalho); }} />;
}
