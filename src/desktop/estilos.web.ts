/**
 * Estilos partilhados do desktop.
 *
 * Vieram do `RootNavigator.web.tsx`, que tinha 2118 linhas com as doze paginas,
 * a casca e esta folha toda dentro. Era esta folha que prendia tudo junto: cada
 * pagina lia `styles`, por isso nenhuma podia sair do ficheiro sem ela sair
 * primeiro.
 *
 * Os valores saem de `tokens.web.ts`. Estilos NOVOS de uma pagina so devem
 * vir para aqui se forem MESMO partilhados; caso contrario ficam junto da
 * pagina que os usa, senao isto volta a crescer ate ao que era.
 */
import { StyleSheet } from 'react-native';
import { COR, ESP, ESTADO, FONT, RAIO, TIPO } from './tokens.web';

/**
 * A faixa de cima da janela, onde se arrasta e vivem os botões da janela. A
 * página do artista sobe para debaixo dela (15/11): a foto vai até ao limite.
 */
export const ALTURA_DA_BARRA_DA_JANELA = 38;

export const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COR.fundo, color: COR.texto } as any,
  // Fundo fotografico original da app, restaurado a pedido. Sangra alguns
  // pixels para o blur nao criar uma moldura nas extremidades da janela.
  backgroundImage: {
    position: 'absolute', top: -20, left: -20, right: -20, bottom: -20,
    width: 'calc(100% + 40px)' as any, height: 'calc(100% + 40px)' as any,
    resizeMode: 'cover', zIndex: 0, pointerEvents: 'none',
    filter: 'blur(16px) brightness(45%)',
  } as any,
  // Barra de título sem cor nem linha (9/11, o João: "detestamos estas barras"):
  // na app é só a faixa por cima da página onde se arrasta a janela, com a fila
  // e os botões da janela. A marca passou para o topo da lateral.
  titleBar: { height: ALTURA_DA_BARRA_DA_JANELA, backgroundColor: 'transparent', flexDirection: 'row', alignItems: 'stretch', zIndex: 20, WebkitAppRegion: 'drag' } as any,
  titleBrand: { width: 224, flexDirection: 'row', alignItems: 'center', paddingLeft: 15, gap: 9 }, brandDots: { flexDirection: 'row', gap: 3 }, brandDot: { width: 8, height: 8, borderRadius: 4 }, titleText: { fontFamily: FONT.body, color: COR.textoMedio, fontSize: 12, fontWeight: '600' }, dragRegion: { flex: 1 }, windowButtons: { flexDirection: 'row', WebkitAppRegion: 'no-drag' } as any, windowButton: { width: 46, height: 37, alignItems: 'center', justifyContent: 'center' }, windowButtonHover: { backgroundColor: COR.hover }, closeHover: { backgroundColor: '#C42B3B' },
  // UMA superfície sem moldura (9/11, maquete `docs/barras-da-janela-maquete.html`,
  // opção A): a lateral, a página e o leitor encostam às bordas da janela e não há
  // fio entre eles. Era uma caixa de cantos redondos com contorno, recuada 8 px da
  // janela, e cada zona separada por um fio. O fundo (`panelOpacity`) vai na
  // `superficie`, que leva também o leitor: com ele de fora, a junção era um degrau.
  superficie: { flex: 1, minHeight: 0 },
  main: { flex: 1, flexDirection: 'row', minHeight: 0, backgroundColor: 'transparent', overflow: 'hidden' } as any,
  // A coluna da página: a faixa onde se arrasta a janela e, por baixo, a página e a fila.
  colunaDaPagina: { flex: 1, minWidth: 0, minHeight: 0 },
  // A marca da janela, no topo da lateral: arrasta a janela como a barra de título.
  marcaDaJanela: { height: 38, flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: 22, WebkitAppRegion: 'drag' } as any,
  // A barra lateral vive na mesma superfície, sem fio: separa-a o espaço. A pega
  // de largura (`SeparadorDaLateral`) só se acende com o rato na junção.
  // A largura vem da variável `--dt-lateral` (31/10, `estadoDasBarras.web.ts`): a lateral é ajustável.
  sidebar: { width: 'var(--dt-lateral, 232px)' } as any, sidebarContent: { padding: ESP.md, paddingTop: ESP.xl }, navLabel: { ...TIPO.micro, color: COR.textoFraco, marginHorizontal: ESP.md, marginBottom: ESP.sm, marginTop: ESP.md }, navItem: { height: 38, paddingHorizontal: ESP.md, borderRadius: RAIO.cartao, flexDirection: 'row', alignItems: 'center', gap: ESP.md, marginBottom: 1 },
  // Realces de baixo contraste: com o `hover` e o `accentSoft` cheios, cada
  // linha lia-se como um cartãozinho independente.
  navHover: { backgroundColor: 'rgba(233,234,238,0.04)' }, navActive: { backgroundColor: 'rgba(233,234,238,0.07)' },
  /** O realce que atravessa entre os separadores da barra lateral. Absoluto,
   * para o texto não se mexer enquanto ele anda. */
  navRealce: { position: 'absolute', left: ESP.md, right: ESP.md, top: 0, borderRadius: RAIO.cartao } as any, navText: { ...TIPO.corpo, color: COR.textoMedio, fontWeight: '500' as any, flex: 1 }, navTextActive: { color: COR.texto, fontWeight: '650' as any },
  account: { minHeight: 67, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 10 },
  accountPerfil: { flex: 1, minWidth: 0, borderTopWidth: 0, borderRadius: 8, marginLeft: 4, paddingHorizontal: 10 },
  accountDefinicoes: { width: 34, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, avatar: { width: 31, height: 31, borderRadius: RAIO.cartao, backgroundColor: COR.metalEscuro, alignItems: 'center', justifyContent: 'center' }, avatarText: { fontFamily: FONT.body, color: COR.texto, fontSize: 12, fontWeight: '800' }, accountName: { fontFamily: FONT.body, color: COR.texto, fontSize: 12, fontWeight: '650' as any }, accountEmail: { fontFamily: FONT.mono, color: COR.textoFraco, fontSize: 10, marginTop: 2 }, content: { flex: 1, minWidth: 0, minHeight: 0 } as any,
  auth: { flex: 1, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, authGlow: { position: 'absolute', width: 900, height: 900, borderRadius: 450, backgroundColor: 'rgba(233,234,238,.045)', top: -480 }, authCard: { width: 440, maxWidth: 'calc(100vw - 48px)' as any, padding: ESP.xxl, borderRadius: RAIO.superficie, backgroundColor: COR.painel, borderWidth: 1, borderColor: COR.linha, boxShadow: '0 30px 100px rgba(0,0,0,.55)' } as any, authLogo: { flexDirection: 'row', gap: 5, marginBottom: 25 }, authTitle: { ...TIPO.titulo, color: COR.texto, fontSize: 28, fontWeight: '700' as any }, authBody: { ...TIPO.corpo, color: COR.textoMedio, lineHeight: 21, marginTop: ESP.sm, marginBottom: ESP.xl }, segment: { height: 38, padding: 3, borderRadius: 8, backgroundColor: COR.fundo, flexDirection: 'row', marginBottom: 18 }, segmentItem: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO.ctrl }, segmentActive: ESTADO.escolhido, segmentText: { fontFamily: FONT.body, color: COR.texto, fontSize: 12, fontWeight: '600' }, error: { fontFamily: FONT.body, color: '#FF858A', fontSize: 12, lineHeight: 17 }, authFoot: { fontFamily: FONT.mono, color: COR.textoFraco, fontSize: 10, marginTop: 20 }, authLegal: { fontFamily: FONT.body, color: COR.textoFraco, fontSize: 12, lineHeight: 17, textAlign: 'center' }, authLink: { color: COR.textoMedio, textDecorationLine: 'underline' },
  // A 48 como o título e as prateleiras. Estavam a 38 a martelo, e os
  // separadores da pesquisa, que ficam entre os dois, não tinham margem
  // nenhuma: três alinhamentos diferentes na mesma coluna.
  searchBar: { paddingHorizontal: ESP.xxxl, flexDirection: 'row', gap: 10, marginBottom: 22 },
  maisPrateleiras: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 44, borderRadius: 22, borderWidth: 1, borderColor: COR.linha, marginBottom: ESP.xxl, paddingHorizontal: ESP.lg },
  maisPrateleirasTexto: { ...TIPO.corpo, fontSize: 13, color: COR.textoMedio, flexShrink: 1 }, history: { paddingHorizontal: ESP.xxxl, marginBottom: 20 },
  vistasDaPesquisa: { paddingHorizontal: ESP.xxxl }, sectionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 }, sectionTitle: { fontFamily: FONT.display, color: COR.texto, fontSize: 14, fontWeight: '700', flex: 1 }, textAction: { fontFamily: FONT.body, color: COR.metalClaro, fontSize: 12 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { height: 31, borderRadius: 16, paddingHorizontal: 11, borderWidth: 1, borderColor: COR.linha, flexDirection: 'row', alignItems: 'center', gap: 6 }, chipHover: { backgroundColor: COR.hover }, chipText: { fontFamily: FONT.body, color: COR.textoMedio, fontSize: 11 },
  songsToolbar: { paddingHorizontal: ESP.xxxl, paddingBottom: ESP.lg, flexDirection: 'row', alignItems: 'center', gap: ESP.md }, songsSearch: { width: 390, maxWidth: '55%' as any }, songsResultCount: { ...TIPO.numero, color: COR.textoFraco, marginLeft: 'auto' as any },
  cardGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: ESP.xl }, mediaCard: { width: 190, padding: ESP.md, borderRadius: RAIO.cartao, borderWidth: 1, borderColor: 'transparent' }, cardHover: { backgroundColor: COR.elevado, borderColor: COR.linha, transform: [{ translateY: -2 }] }, cardTitle: { fontFamily: FONT.display, color: COR.texto, fontSize: 13, fontWeight: '650' as any, marginTop: 11 }, cardMeta: { fontFamily: FONT.body, color: COR.textoFraco, fontSize: 11, marginTop: 4 },
  playlistGrid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: ESP.xxl, rowGap: ESP.xxl },
  // `isolation`: a aura da cor (zIndex -1) fica atrás do mosaico mas dentro do cartão (8/11).
  playlistCard: { width: 200, isolation: 'isolate' } as any,
  // O mosaico do cartão leva o brilho de metal que segue o rato (o raio é o do mosaico).
  retratoDoCartao: { borderRadius: 14 },
  playlistArt: { width: 200, height: 200, borderRadius: 14, backgroundColor: COR.elevado, borderWidth: 1, borderColor: COR.linhaSuave, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', boxShadow: '0 15px 36px rgba(0,0,0,.22)' } as any,
  // A estrela dos favoritos, no canto da capa do artista. Fundo escuro porque
  // ela pousa em cima da capa, que pode ser clara.
  coracaoDoArtista: { position: 'absolute', top: 8, right: 8, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(6,6,8,0.66)' } as any,
  coracaoDoArtistaHover: { backgroundColor: 'rgba(6,6,8,0.88)' },
  // Um lançamento novo que ainda não se foi ver (10/10, state/novosLancamentos.ts).
  pontoNovo: { position: 'absolute', top: 10, left: 10, width: 12, height: 12, borderRadius: 6, backgroundColor: COR.metalClaro, borderWidth: 2, borderColor: 'rgba(6,6,8,0.8)' },
  playlistArtRow: { flex: 1, width: '100%', flexDirection: 'row' },
  playlistArtCell: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: COR.elevado, overflow: 'hidden' },
  // O mosaico (8/11, a maquete de 30/10): os quadros com uma linha escura de 2 px entre eles.
  playlistArtMosaico: { gap: 2, backgroundColor: COR.fundo },
  playlistArtRowMosaico: { flex: 1, width: '100%', flexDirection: 'row', gap: 2 },
  playlistTitle: { fontFamily: FONT.display, color: COR.texto, fontSize: 14, fontWeight: '650' as any, marginTop: ESP.md },
  playlistMeta: { ...TIPO.numero, color: COR.textoFraco, marginTop: ESP.xs },
  // A página de uma playlist sem o cabeçalho da `Page` (8/11): o voltar à esquerda,
  // à altura do título das outras páginas, e o cabeçalho com o mosaico logo a seguir.
  paginaDaPlaylist: { flex: 1, minWidth: 0 },
  voltarDaPlaylist: { flexDirection: 'row', paddingTop: ESP.xxl, marginBottom: ESP.lg },
  // A cor da capa no topo da playlist (8/11, `LavagemDaPlaylist`): por trás de tudo, sem rolar.
  lavagemDaPlaylist: { position: 'absolute', top: 0, left: 0, right: 0, height: 520 },
  detailHero: { minHeight: 210, flexDirection: 'row', alignItems: 'center', gap: ESP.xxl, paddingBottom: ESP.xxl, marginBottom: ESP.xl, borderBottomWidth: 1, borderBottomColor: COR.linhaSuave },
  detailHeroArt: { width: 176, height: 176, borderRadius: 14, overflow: 'hidden', backgroundColor: COR.elevado, borderWidth: 1, borderColor: COR.linhaSuave, boxShadow: '0 18px 44px rgba(0,0,0,.28)' } as any,
  detailHeroBody: { flex: 1, minWidth: 0 },
  detailHeroEyebrow: { ...TIPO.micro, color: COR.textoFraco, marginBottom: ESP.sm },
  detailHeroTitle: { fontFamily: FONT.display, color: COR.texto, fontSize: 34, lineHeight: 40, fontWeight: '720' as any, letterSpacing: -.55 },
  detailHeroMeta: { ...TIPO.corpo, color: COR.textoMedio, marginTop: ESP.sm },
  detailHeroActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: ESP.sm, marginTop: ESP.xl },
  detailSearch: { width: 390, maxWidth: '60%' as any, marginBottom: ESP.xl },
  /** A barra da tabela: pesquisa à esquerda, ordenação à direita. A ordenação
   * esteve no cabeçalho, ao lado do Play, e não é uma acção sobre a playlist —
   * é o controlo da lista que está aqui por baixo. */
  detailToolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: ESP.lg, marginBottom: ESP.xl },
  /** Separa o que apaga do resto, dentro de um menu. */
  menuDivisor: { height: 1, backgroundColor: COR.linhaSuave, marginVertical: ESP.xs },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 9, marginTop: 20 }, dialogBody: { fontFamily: FONT.body, color: COR.textoMedio, fontSize: 13, lineHeight: 20 }, formLabel: { fontFamily: FONT.mono, color: COR.textoFraco, fontSize: 9, fontWeight: '800', letterSpacing: 1.1, marginBottom: 8 }, importPanel: { maxWidth: 760, padding: 24, borderWidth: 1, borderColor: COR.linha, borderRadius: RAIO.cartao, backgroundColor: COR.painel }, importSummary: { minHeight: 80, marginVertical: 22, borderTopWidth: 1, borderBottomWidth: 1, borderColor: COR.linha, justifyContent: 'center' }, destinationGrid: { gap: 6 }, destination: { minHeight: 43, paddingHorizontal: 12, borderRadius: RAIO.cartao, borderWidth: 1, borderColor: COR.linha, flexDirection: 'row', alignItems: 'center', gap: 10 }, destinationActive: { backgroundColor: COR.metalSuave, borderColor: ESTADO.aresta }, destinationText: { fontFamily: FONT.body, color: COR.texto, fontSize: 12, flex: 1 },
  profileHero: { minHeight: 148, paddingHorizontal: ESP.sm, paddingBottom: ESP.xxl, borderBottomWidth: 1, borderBottomColor: COR.linhaSuave, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: ESP.xl },
  profileAvatarWrap: { width: 96, height: 96 }, profileAvatarHover: { transform: [{ scale: 1.025 }] }, profileAvatar: { width: 96, height: 96, borderRadius: 30, alignItems: 'center', justifyContent: 'center', boxShadow: '0 14px 35px rgba(0,0,0,.3)' } as any, profileEmoji: { fontFamily: FONT.body, fontSize: 43 }, profileAvatarEdit: { position: 'absolute', right: -3, bottom: -3, width: 29, height: 29, borderRadius: RAIO.cartao, backgroundColor: COR.hover, borderWidth: 2, borderColor: COR.painel, alignItems: 'center', justifyContent: 'center' },
  profileNameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 }, profileName: { fontFamily: FONT.display, color: COR.texto, fontSize: 24, fontWeight: '750' as any }, profileEmail: { fontFamily: FONT.body, color: COR.textoMedio, fontSize: 13, marginTop: 5 }, profileSince: { fontFamily: FONT.body, color: COR.textoFraco, fontSize: 10, fontWeight: '650' as any, letterSpacing: .45, textTransform: 'uppercase', marginTop: 10 }, profileActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  profileStats: { minHeight: 104, flexDirection: 'row', flexWrap: 'wrap', borderBottomWidth: 1, borderBottomColor: COR.linhaSuave, marginBottom: ESP.xxl }, profileStat: { flex: 1, minWidth: 180, paddingHorizontal: ESP.sm, paddingVertical: ESP.xl, flexDirection: 'row', alignItems: 'center', gap: ESP.md }, profileStatIcon: { width: 36, height: 36, borderRadius: RAIO.cartao, backgroundColor: COR.metalSuave, alignItems: 'center', justifyContent: 'center' }, profileStatValue: { fontFamily: FONT.display, color: COR.texto, fontSize: 24, fontWeight: '700' as any }, profileStatLabel: { ...TIPO.micro, color: COR.textoFraco, marginTop: ESP.xs },
  profileColumns: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: ESP.xxxl }, profileSection: { flex: 1, minWidth: 330, overflow: 'hidden' }, profileSectionHead: { minHeight: 58, paddingHorizontal: ESP.sm, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: COR.linha }, profileSectionEyebrow: { ...TIPO.micro, color: COR.textoFraco, marginBottom: ESP.xs }, profileSectionTitle: { ...TIPO.seccao, color: COR.texto }, profileSectionMeta: { ...TIPO.legenda, color: COR.textoFraco, marginLeft: 'auto' as any }, profileHistory: { backgroundColor: 'transparent' }, profileHistoryRow: { minHeight: 64, paddingHorizontal: ESP.sm, flexDirection: 'row', alignItems: 'center', gap: ESP.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COR.linhaSuave }, profileHistoryHover: { backgroundColor: COR.hover }, profileRank: { ...TIPO.numero, width: 20, textAlign: 'center', color: COR.textoFraco }, profileTrackTitle: { ...TIPO.corpo, color: COR.texto, fontWeight: '500' as any }, profileTrackArtist: { ...TIPO.legenda, color: COR.textoMedio, marginTop: 2 }, profileCount: { minWidth: 38, height: 24, paddingHorizontal: ESP.sm, borderRadius: RAIO.pilula, backgroundColor: COR.elevado, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: ESP.xs }, profileCountText: { ...TIPO.numero, color: COR.textoMedio, fontSize: 10 }, profileRecentTime: { ...TIPO.numero, color: COR.textoFraco, fontSize: 10, width: 34, textAlign: 'right' }, profileHistoryEmpty: { minHeight: 190, padding: ESP.xxl, alignItems: 'center', justifyContent: 'center', gap: ESP.sm, borderBottomWidth: 1, borderBottomColor: COR.linhaSuave }, profileHistoryEmptyText: { ...TIPO.legenda, color: COR.textoFraco, textAlign: 'center', lineHeight: 18, maxWidth: 260 },
  avatarPreview: { width: 88, height: 88, borderRadius: 28, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginBottom: 22 }, avatarPreviewEmoji: { fontFamily: FONT.body, fontSize: 40 }, avatarSwatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 }, avatarSwatchOuter: { width: 43, height: 43, borderRadius: 14, padding: 3, borderWidth: 2, borderColor: 'transparent' }, avatarSwatchSelected: { borderColor: COR.texto }, avatarSwatch: { flex: 1, borderRadius: RAIO.cartao }, avatarEmojiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, avatarEmojiCell: { width: 46, height: 46, borderRadius: RAIO.cartao, backgroundColor: COR.elevado, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' }, avatarEmojiSelected: { backgroundColor: COR.metalSuave, borderColor: ESTADO.aresta }, avatarEmojiText: { fontFamily: FONT.body, fontSize: 23 },
  statsHero: { borderRadius: 12, padding: 22, marginBottom: 18 }, statsHeroLabel: { fontFamily: FONT.mono, color: '#FFF', fontSize: 10, fontWeight: '800', letterSpacing: 1.5, opacity: .85 }, statsHeroValue: { fontFamily: FONT.display, color: '#FFF', fontSize: 38, fontWeight: '800', marginTop: 6, letterSpacing: -.5 }, statsHeroNote: { fontFamily: FONT.body, color: '#FFF', fontSize: 11, marginTop: 4, opacity: .8 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 26 }, statsCell: { flexGrow: 1, flexBasis: 150, borderRadius: RAIO.cartao, borderWidth: 1, borderColor: COR.linha, backgroundColor: COR.painel, padding: 16 }, statsCellValue: { fontFamily: FONT.display, color: COR.texto, fontSize: 24, fontWeight: '800' },
  statsChart: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 140, marginTop: 10 }, statsRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 7, paddingHorizontal: 8, borderRadius: RAIO.cartao, cursor: 'pointer' } as any, statsRank: { fontFamily: FONT.mono, width: 18, textAlign: 'center', fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  // As Definições (26/9): uma coluna ao centro, o índice das secções à
  // esquerda dela e a secção aberta à direita.
  definicoes: { width: '100%' as any, maxWidth: 980, alignSelf: 'center', paddingHorizontal: ESP.xxxl, paddingTop: ESP.xl, paddingBottom: ESP.xxxl },
  definicoesTitulo: { ...TIPO.display, color: COR.texto, lineHeight: 40, marginBottom: ESP.xl },
  definicoesCorpo: { flexDirection: 'row', alignItems: 'flex-start', gap: ESP.xxl },
  definicoesIndice: { width: 196, gap: 2, position: 'sticky' as any, top: 0 },
  definicoesIndiceEmLinha: { width: 'auto' as any, position: 'relative' as any, flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  definicoesItem: { height: 40, borderRadius: 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 11 },
  definicoesItemHover: { backgroundColor: 'rgba(233,234,238,0.04)' },
  definicoesItemAtivo: { backgroundColor: 'rgba(233,234,238,0.08)' },
  definicoesItemTexto: { ...TIPO.corpo, color: COR.textoMedio, fontWeight: '600' as any },
  definicoesPainel: { flex: 1, minWidth: 0 },
  settingsGrid: { flexDirection: 'column', alignItems: 'stretch', gap: ESP.lg, maxWidth: 720 }, settingsCard: { width: '100%' as any, maxWidth: 720, borderRadius: RAIO.cartao, borderWidth: 1, borderColor: COR.linha, backgroundColor: COR.painel, overflow: 'hidden' }, settingsCardTitle: { height: 53, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: 1, borderBottomColor: COR.linha }, settingLine: { minHeight: 52, paddingHorizontal: 17, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COR.linha, flexDirection: 'row', alignItems: 'center', gap: 12 }, settingHover: { backgroundColor: COR.hover }, settingAcesa: { backgroundColor: COR.metalSuave }, settingLabel: { ...TIPO.corpo, color: COR.texto, fontWeight: '600' as any }, settingValue: { fontFamily: FONT.body, color: COR.textoMedio, fontSize: 12, textAlign: 'right', maxWidth: 230 }, settingDescription: { fontFamily: FONT.body, color: COR.textoMedio, fontSize: 12, lineHeight: 17, marginTop: 3 }, smallSegment: { padding: 3, backgroundColor: COR.fundo, borderRadius: RAIO.cartao, flexDirection: 'row' }, smallSegmentItem: { minHeight: 30, paddingHorizontal: 10, borderRadius: RAIO.ctrl, alignItems: 'center', justifyContent: 'center' }, smallSegmentActive: ESTADO.escolhido, smallSegmentText: { fontFamily: FONT.mono, color: COR.textoFraco, fontSize: 11 },
  player: {
    // Sem linha por cima (9/11): a lista da página desvanece antes de lhe chegar
    // (`rolo-da-pagina`). Os 24 px de lado são os 8 de margem e os 16 de antes.
    height: 72, backgroundColor: 'transparent',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: ESP.xl, zIndex: 25,
  }, playerTrack: { width: '30%', minWidth: 210, maxWidth: 390, flexDirection: 'row', alignItems: 'center', gap: ESP.xs }, playerTrackLink: { maxWidth: '100%', minWidth: 0, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: ESP.md }, playerSave: { flexShrink: 0 }, playerTitle: { ...TIPO.corpo, color: COR.texto, fontWeight: '600' as any, minWidth: 0, flexShrink: 1 }, playerArtista: { ...TIPO.corpo, fontSize: 12, color: COR.textoMedio, marginTop: 1 }, playerCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', maxWidth: 760 }, playerControls: { flexDirection: 'row', alignItems: 'center', gap: 6 }, playButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginHorizontal: 5 }, progressRow: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 3 }, timeText: { ...TIPO.numero, width: 42, color: COR.textoFraco, fontSize: 11, textAlign: 'center' }, progressHit: { flex: 1, height: 14, justifyContent: 'center', cursor: 'pointer' } as any, progressTrack: { height: 3, backgroundColor: '#353540', borderRadius: 2, overflow: 'hidden' }, progressFill: { height: 3, backgroundColor: COR.texto, borderRadius: 2 }, marcaDoRefraoRotulo: { fontFamily: FONT.body, fontSize: 11, color: COR.textoMedio }, playerRight: { width: '30%', minWidth: 120, maxWidth: 390, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' }, playerError: { fontFamily: FONT.body, color: COR.erro, fontSize: 10, maxWidth: 220 },
  volumeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginRight: 16 }, volumeHit: { width: 90, height: 14, justifyContent: 'center', cursor: 'pointer' } as any, volumeTrack: { height: 3, backgroundColor: '#353540', borderRadius: 2, overflow: 'hidden' }, volumeFill: { height: 3, backgroundColor: COR.texto, borderRadius: 2 },

  // ---------------------------------------------------------------- social --
  // Estava fora do sistema: raios de 7, 8, 9 e 10 (a escala e 4/8/14/999),
  // letras de 10 a 13 px com peso 600, `marginHorizontal: 38` a martelo
  // enquanto o resto da app respira a 48, e o roxo do tema como destaque.
  // Pior, caixas dentro de caixas: um cartao com uma superficie elevada la
  // dentro e uma terceira para a mensagem.
  //
  // Passa a ser o que as outras paginas ja sao: listas abertas separadas por
  // fios, alinhadas a mesma margem, com a luz como destaque em vez de cor.
  socialTabBar: { flexDirection: 'row', gap: ESP.xl, paddingHorizontal: ESP.xxxl, borderBottomWidth: 1, borderBottomColor: COR.linhaSuave },
  socialTab: { paddingVertical: ESP.md, borderBottomWidth: 2, borderBottomColor: 'transparent', flexDirection: 'row', alignItems: 'center', gap: ESP.sm },
  socialTabAtivo: { borderBottomColor: COR.texto },
  socialTabText: { ...TIPO.corpo, color: COR.textoFraco, fontWeight: '550' as any },
  socialTabTextAtivo: { color: COR.texto },
  /** As contagens em mono, como todos os numeros da app. */
  socialTabConta: { ...TIPO.numero, color: COR.textoFraco },
  // O que esta por ler e a unica coisa nesta pagina que pede accao,
  // por isso e a unica que leva a cor de destaque.
  socialPorLer: { minWidth: 18, height: 18, borderRadius: 999, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: COR.texto },
  socialPorLerTexto: { ...TIPO.numero, fontSize: 10, lineHeight: 18, color: COR.fundo },

  /** Uma so densidade para amigos, pedidos, perfis e itens da caixa. */
  socialLinha: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: ESP.md, paddingVertical: ESP.md, borderBottomWidth: 1, borderBottomColor: COR.linhaSuave },
  socialLinhaHover: { backgroundColor: COR.hover },
  /** Presenca como FORMA, nao so como palavra: um ponto cheio le-se de
   * relance numa lista, "Online" escrito obriga a ler. */
  socialPonto: { width: 7, height: 7, borderRadius: RAIO.pilula },
  socialPontoOn: { backgroundColor: COR.texto },
  socialPontoOff: { borderWidth: 1, borderColor: COR.textoFraco },
  socialLinhaEstado: { flexDirection: 'row', alignItems: 'center', gap: ESP.sm, marginTop: 3 },
  socialNome: { ...TIPO.corpo, color: COR.texto, fontWeight: '550' as any },
  socialUtilizador: { ...TIPO.legenda, color: COR.textoFraco, marginTop: 1 },
  socialEstado: { ...TIPO.legenda, color: COR.textoMedio, marginTop: 3 },
  socialAcoes: { flexDirection: 'row', alignItems: 'center', gap: ESP.xs },
  /** Etiqueta discreta para estados sem accao ("Friend", "Requested"). */
  socialEtiqueta: { ...TIPO.micro, color: COR.textoFraco },

  // --- caixa de entrada ---
  socialRemetente: { ...TIPO.micro, color: COR.textoFraco },
  socialItem: { paddingVertical: ESP.lg, borderBottomWidth: 1, borderBottomColor: COR.linhaSuave },
  socialItemCabeca: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: ESP.md },
  socialPartilha: { flexDirection: 'row', alignItems: 'center', gap: ESP.md },
  socialPartilhaTitulo: { ...TIPO.corpo, color: COR.texto, fontWeight: '550' as any },
  socialPartilhaNota: { ...TIPO.legenda, color: COR.textoMedio, marginTop: 2 },
  /** A mensagem e uma citacao, nao mais uma caixa: um fio a esquerda chega. */
  socialMensagem: { ...TIPO.legenda, color: COR.textoMedio, lineHeight: 19, borderLeftWidth: 2, borderLeftColor: COR.linha, paddingLeft: ESP.md, marginTop: ESP.md },
  // --- conversa ---
  // As bolhas eram roxas (o `theme.color`) e obrigavam a calcular se o texto
  // por cima devia ser preto ou branco. Passam a falar a mesma lingua do botao
  // primario: a minha e LUZ com texto escuro, a dele e uma superficie elevada.
  // Some o calculo de contraste e some o roxo.
  socialBolha: { padding: ESP.md, borderRadius: RAIO.cartao },
  socialBolhaMinha: { backgroundColor: COR.metalClaro, borderBottomRightRadius: RAIO.ctrl },
  socialBolhaDele: { backgroundColor: COR.elevado, borderBottomLeftRadius: RAIO.ctrl },
  socialBolhaTexto: { ...TIPO.legenda, lineHeight: 18 },
  socialBolhaMeta: { ...TIPO.micro, color: COR.textoFraco },
  socialFaixaNaBolha: { flexDirection: 'row', alignItems: 'center', gap: ESP.sm, padding: ESP.xs, borderRadius: RAIO.ctrl },
  socialSemMensagens: { ...TIPO.legenda, color: COR.textoFraco, textAlign: 'center', marginVertical: 60 },
  socialIconeCaixa: { width: 44, height: 44, borderRadius: RAIO.ctrl, backgroundColor: COR.elevado, alignItems: 'center', justifyContent: 'center' },

  // ------------------------------------------------------------ now playing --
  // Tudo sai dos tokens. O que substitui: raios de 12, 18 e 20, superficies
  // marteladas fora da paleta (#101016, #14141d, rgba(255,255,255,.02)),
  // fontes de 9, 10, 12, 16 e 22 px e pesos 500/600/700/800.
  // O Now Playing ("A+", 25/9): a página inteira é dele, sem cabeçalho de
  // página. Ver lib/leitorDoPc.ts para as medidas.
  npPagina: { flex: 1, minWidth: 0, position: 'relative', overflow: 'hidden' },
  npTopo: { height: 68, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 32 },
  npVoltar: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(233,234,238,0.06)', transition: 'background-color 160ms var(--dt-curva)' } as any,
  npVoltarHover: { backgroundColor: 'rgba(233,234,238,0.12)' },
  npOrigem: { minWidth: 0, flexShrink: 1, gap: 1 },
  npOrigemAntes: { ...TIPO.legenda, color: COR.textoFraco, letterSpacing: 0.2 },
  npOrigemLinha: { flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 0 },
  npOrigemNome: { ...TIPO.corpo, color: COR.texto, fontWeight: '600' as any, flexShrink: 1 },
  npOrigemNomeHover: { textDecorationLine: 'underline' },
  npGrelha: { flex: 1, minHeight: 0, flexDirection: 'row', alignItems: 'stretch', gap: 64, paddingHorizontal: 40, paddingTop: ESP.xs },
  npEstreito: { paddingHorizontal: 40, paddingTop: ESP.xs, paddingBottom: ESP.xxl },
  npLado: { flexShrink: 0 },
  // O fundo: a capa desfocada e um véu. `inset` negativo e escala para o
  // desfoque não mostrar as bordas claras da imagem.
  npFundo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  npFundoCapa: {
    position: 'absolute', top: -80, left: -80, right: -80, bottom: -80,
    backgroundSize: 'cover', backgroundPosition: 'center',
    filter: 'blur(70px) saturate(1.2) brightness(.62)', transform: [{ scale: 1.1 }],
  } as any,
  // A cor da capa na janela inteira (26/9): por baixo da barra de título, da
  // lateral e do leitor. O véu escurece a lateral (os primeiros ~240 px) para
  // o texto se ler, e o lado da fila e o fundo como no Now Playing.
  janelaCor: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' } as any,
  janelaCorVeu: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundImage: 'linear-gradient(90deg,rgba(6,6,8,.46) 0px,rgba(6,6,8,.40) 240px,rgba(6,6,8,.30) 34%,rgba(6,6,8,.46) 55%,rgba(6,6,8,.72) 72%,rgba(6,6,8,.82) 100%),'
      + 'linear-gradient(180deg,rgba(6,6,8,.18) 0px,rgba(6,6,8,0) 90px,rgba(6,6,8,0) 58%,rgba(6,6,8,.86) 100%)',
  } as any,
  npFundoVeu: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundImage: 'linear-gradient(90deg,rgba(6,6,8,.30) 0%,rgba(6,6,8,.42) 45%,rgba(6,6,8,.72) 68%,rgba(6,6,8,.82) 100%),'
      + 'linear-gradient(180deg,rgba(6,6,8,0) 55%,rgba(6,6,8,.85) 100%)',
  } as any,
  // A foto do artista no fundo (5/11, "Now Playing background: Artist photo"):
  // nítida e um pouco escurecida, porque uma foto clara não é uma capa desfocada.
  npFundoFoto: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundSize: 'cover',
    filter: 'saturate(1.05) brightness(.78)',
  } as any,
  // O véu do layout Cinema (5/11, a maquete `docs/now-playing-cinema-maquete.html`):
  // escuro à esquerda, onde vive o título enorme, mais leve no meio para o fundo
  // se ver, e escuro em cima e em baixo para a barra de título e o leitor.
  cinemaVeu: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundImage: 'linear-gradient(180deg,rgba(6,6,8,.72) 0px,rgba(6,6,8,0) 150px),'
      + 'linear-gradient(0deg,rgba(6,6,8,.96) 0px,rgba(6,6,8,.6) 110px,rgba(6,6,8,0) 300px),'
      + 'linear-gradient(90deg,rgba(6,6,8,.95) 0px,rgba(6,6,8,.86) 230px,rgba(6,6,8,.58) 44%,rgba(6,6,8,.2) 64%,rgba(6,6,8,.42) 82%,rgba(6,6,8,.7) 100%)',
  } as any,
  // Os dois pontos por baixo da capa (capa / letras), como no iPhone.
  npPontos: { flexDirection: 'row', justifyContent: 'center', gap: 2, marginTop: ESP.sm },
  npPontoAlvo: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center', cursor: 'pointer' } as any,
  npPonto: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(233,234,238,.28)' },
  npPontoAtivo: { backgroundColor: COR.texto },
  npIcones: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: ESP.md, marginLeft: -8 },
  npIconesFio: { width: 1, height: 18, backgroundColor: COR.linha, marginHorizontal: 10 },
  npArtworkFrame: { borderRadius: RAIO.superficie, borderWidth: 1, borderColor: 'rgba(233,234,238,.14)', boxShadow: '0 26px 70px rgba(0,0,0,.46), 0 1px 0 rgba(255,255,255,.06)' } as any,
  npVisualControls: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: ESP.sm, marginTop: ESP.md },
  npVisualGroup: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  npVisualDivider: { width: 1, height: 18, backgroundColor: COR.linha, marginHorizontal: ESP.xs },
  npVisualOption: { minHeight: 28, paddingHorizontal: ESP.sm, borderRadius: RAIO.pilula, alignItems: 'center', justifyContent: 'center' },
  npVisualOptionActive: { backgroundColor: COR.metalSuave },
  npVisualOptionText: { ...TIPO.micro, color: COR.textoFraco, textTransform: 'capitalize' },
  npVisualOptionTextActive: { color: COR.texto },
  /** Nome e artista, um por linha. Estiveram na mesma linha dos ícones, onde o
   * título competia por largura com quatro botões e era cortado a meio -- e o
   * artista não aparecia como texto em lado nenhum. */
  npIdentidade: { marginTop: ESP.sm, gap: 2 },
  npArtista: { ...TIPO.corpo, fontSize: 16, color: COR.textoMedio },
  npArtistaHover: { color: COR.texto, textDecorationLine: 'underline' as const },
  /**
   * O ALVO do toque, que é outra coisa que o texto.
   *
   * As duas linhas acima são estilo de TEXTO -- `color` e sublinhado -- e
   * estavam a ser postas no `Pressable`, que aqui é uma View. A `color` do
   * `<Text>` lá dentro ganhava sempre à que vinha do pai, por isso passar o
   * rato por cima não mudava nada, e o nome lia-se como texto morto. Agora o
   * realce vive no `<Text>` e a View trata só do alvo.
   *
   * O cursor é explícito porque nesta app é sempre explícito -- ver o
   * `statsRow`, o `progressHit` e o `volumeHit`. Sem ele o ponteiro fica em
   * seta, que é a primeira coisa a dizer "isto não se clica".
   */
  npArtistaAlvo: { alignSelf: 'flex-start' as const, cursor: 'pointer' } as any,
  /** Sem artista a que ir, o alvo continua lá mas não se anuncia. */
  npArtistaAlvoInerte: { cursor: 'default' } as any,
  npAccoes: { flexDirection: 'row', alignItems: 'center', gap: ESP.xs, marginTop: ESP.lg, paddingHorizontal: 2 },
  /** Separa o que é definição de reprodução do que é acção sobre a faixa. */
  npAccoesDivisor: { width: 1, height: 20, backgroundColor: COR.linha, marginHorizontal: ESP.sm },
  npTitleRow: { flexDirection: 'row', alignItems: 'center', gap: ESP.lg, marginTop: ESP.xl, paddingHorizontal: ESP.xs },
  npTitulo: { fontFamily: FONT.display, color: COR.texto, fontSize: 30, fontWeight: '700' as any, letterSpacing: -.5, lineHeight: 36 },
  // A fila e uma coluna editorial aberta, nao outra caixa dentro da pagina.
  // As linhas e o destaque da proxima faixa chegam para lhe dar estrutura.
  // A fila é um cartão (30/10, da maquete): redondo, com uma borda fina e um fundo de vidro, em vez de uma lista solta.
  npFila: { flex: 1, minWidth: 300, minHeight: 0, borderRadius: 22, borderWidth: 1, borderColor: COR.linhaSuave,
    backgroundColor: 'rgba(8,8,12,.5)', paddingHorizontal: ESP.lg, paddingTop: ESP.md, overflow: 'hidden' } as any,
  // A que toca, à cabeça da fila (25/11, a proposta A da maquete do cartão): o rótulo em letra
  // técnica, a capa, o nome, o tempo e um fio de progresso por baixo. Era uma barra cinzenta acesa.
  npAgora: { paddingHorizontal: ESP.sm, paddingTop: ESP.md },
  npAgoraLinha: { flexDirection: 'row', alignItems: 'center', gap: ESP.md, marginTop: ESP.md },
  npAgoraTitulo: { ...TIPO.seccao, color: COR.texto },
  npAgoraArtista: { ...TIPO.legenda, color: COR.textoMedio, marginTop: 3 },
  npAgoraTempo: { ...TIPO.numero, color: COR.textoFraco },
  npFio: { height: 2, borderRadius: 1, backgroundColor: 'rgba(233,234,238,.08)', marginTop: ESP.md, overflow: 'hidden' },
  // Cresce por `scaleX` (no compositor), como o fio de quem ouve na lateral.
  npFioFeito: { height: 2, backgroundColor: COR.texto, transformOrigin: '0 50%' } as any,
  // A letra técnica dos rótulos ("NOW PLAYING", "NEXT · 12 SONGS"): a mesma do About.
  npMicro: { ...TIPO.micro, color: COR.textoFraco },
  // "Next · 12 songs" e quanto falta, por cima das próximas.
  npProximas: { flexDirection: 'row', alignItems: 'center', gap: ESP.sm, minHeight: 36, paddingHorizontal: ESP.sm, paddingTop: ESP.lg, paddingBottom: ESP.xs },
  // A cabeça do cartão: as abas e os botões da fila, com um fio por baixo.
  npFilaCabeca: { flexDirection: 'row', alignItems: 'stretch', gap: ESP.md, height: 46, paddingHorizontal: ESP.sm,
    boxShadow: 'inset 0 -1px 0 rgba(233,234,238,.07)' } as any,
  npAbas: { flexDirection: 'row', alignItems: 'stretch', gap: 26 },
  // "Playing from Liked Songs" no painel da direita, à esquerda da linha do Radio.
  npOrigemNoPainel: { flexDirection: 'row', alignItems: 'center', gap: ESP.sm, minWidth: 0, flexShrink: 1 },
  npOrigemNoPainelNome: { ...TIPO.corpo, fontSize: 13, fontWeight: '600' as any, color: COR.texto, flexShrink: 1 },
  // Uma aba: texto, e na escolhida a linha de aço (`ESTADO.linhaEscolhida`), assente no fio.
  npAba: { flexDirection: 'row', alignItems: 'flex-end', gap: 7, paddingBottom: 13 },
  npAbaTexto: { fontFamily: FONT.display, fontSize: 15, fontWeight: '650' as any, color: COR.textoMedio },
  // Os botões da fila (baralhar, guardar, limpar), ou o que se faz com as escolhidas.
  npFilaAcoes: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  npFilaHeading: { ...TIPO.seccao, fontSize: 18, color: COR.texto },
  npFilaContagem: { ...TIPO.numero, color: COR.textoFraco },
  npFilaLimpar: { paddingHorizontal: ESP.sm, paddingVertical: 4, borderRadius: RAIO.cartao },
  npFilaLimparTexto: { ...TIPO.corpo, fontSize: 13, color: COR.textoMedio, fontWeight: '600' as any },
  // "Back to Liked Songs · 43 left" (9/11): uma linha inteira, com o hover do Save e do Clear.
  npFilaVoltar: { flexDirection: 'row', alignItems: 'center', gap: ESP.sm, minHeight: 32, paddingHorizontal: ESP.sm, marginBottom: ESP.sm, borderRadius: RAIO.cartao },
  npFilaVoltarDetalhe: { ...TIPO.legenda, color: COR.textoFraco },
  // O X da linha (28/11): à direita do "43 left", do tamanho de um botão pequeno.
  npFilaVoltarFechar: { width: 22, height: 22, marginRight: -4, borderRadius: RAIO.ctrl, alignItems: 'center', justifyContent: 'center' },
  // A pastilha do Radio (5/10): transparente, sobre o fundo da capa como o resto.
  npRadio: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 28, paddingLeft: 9, paddingRight: 11, borderRadius: 14,
    borderWidth: 1, borderColor: 'rgba(233,234,238,0.16)', backgroundColor: 'transparent', alignSelf: 'center' },
  npRadioLigado: { backgroundColor: COR.metalSuave, borderColor: 'rgba(233,234,238,0.24)' },
  npRadioTexto: { ...TIPO.legenda, color: COR.textoMedio, fontWeight: '600' as any },
  npRadioErro: { ...TIPO.legenda, color: COR.textoMedio, paddingHorizontal: ESP.sm, paddingBottom: ESP.sm },
  npFilaTitulo: { ...TIPO.corpo, color: COR.texto, fontWeight: '550' as any },
  npFilaDuracao: { ...TIPO.numero, color: COR.textoFraco, marginLeft: ESP.sm },
  // O número da linha da fila (25/11): na coluna da esquerda, alinhado à direita.
  npFilaNumero: { ...TIPO.numero, color: COR.textoFraco, textAlign: 'right' },
  npFilaFim: { flexDirection: 'row', alignItems: 'center', gap: ESP.sm, marginTop: ESP.sm, marginHorizontal: ESP.sm, paddingTop: ESP.md, borderTopWidth: 1, borderTopColor: COR.linhaSuave },
  npFilaFimTexto: { ...TIPO.legenda, color: COR.textoFraco },
  npFilaVazia: { ...TIPO.legenda, color: COR.textoFraco, textAlign: 'center', paddingVertical: ESP.xl, borderTopWidth: 1, borderTopColor: COR.linhaSuave },
});
