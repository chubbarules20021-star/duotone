/**
 * A personalização do iPhone (10/10, docs/PLANO-PERSONALIZACAO-IOS.md, fases 1 e 2).
 *
 * Uma preferência só (`pref:aparencia`, no aparelho), com os temas prontos e
 * cada opção à mão. Aqui vivem as decisões: os valores, os temas, a passagem a
 * "Custom" quando se muda uma opção à mão, o máximo de botões e a leitura do
 * que está guardado. Quem desenha lê a store (`state/aparencia.ts`).
 *
 * A paleta de cores fixas do plano NÃO entra: as oito cores saíram a 4/9
 * ("uma paleta de arco-íris não é identidade nenhuma") e ficou o steel e a cor
 * da capa, que continuam nas Definições. O vinil e a barra em onda também
 * saíram (10/10).
 *
 * Puro, sem imports: `scripts/test-aparencia.ts`.
 */

// O "Devices" saiu a 1/11 com o Play on another device; guardado de antes, lê-se como desconhecido e cai.
// 15/11 (pedido do João): o temporizador, o Radio desta música, pôr numa playlist, o
// download e o modo carro também podem ir para baixo.
export type BotaoDoLeitor =
  | 'fila' | 'eq' | 'visibilidade' | 'partilhar' | 'letras'
  | 'temporizador' | 'radio' | 'playlist' | 'descarregar' | 'carro';
export const BOTOES_DO_LEITOR: readonly BotaoDoLeitor[] = [
  'fila', 'eq', 'partilhar', 'letras',
];
export const MAXIMO_DE_BOTOES = 4;

/** As secções da Home do iPhone, pela ordem de sempre (`SearchScreen`). */
export type SecaoDaHome =
  | 'voltar' | 'misturaDoDia' | 'lancamentos' | 'descobrir' | 'raros' | 'estilos' | 'radios'
  | 'generos' | 'decadas' | 'playlists' | 'amigos' | 'ouvirDeNovo' | 'maisTocadas' | 'esquecidas';
export const SECOES_DA_HOME: readonly SecaoDaHome[] = [
  'voltar', 'misturaDoDia', 'ouvirDeNovo', 'maisTocadas', 'lancamentos', 'descobrir', 'raros', 'estilos', 'radios',
  'generos', 'decadas', 'playlists', 'esquecidas',
];
export const NOMES_DAS_SECOES: Record<SecaoDaHome, string> = {
  voltar: 'Jump back in', misturaDoDia: 'Daily mix', lancamentos: 'New releases', descobrir: 'Discover daily',
  raros: 'Rare finds', estilos: 'Your styles', radios: 'Radio', generos: 'Your genres', decadas: 'Decades',
  playlists: 'Playlists', amigos: "Your friends' favourites", ouvirDeNovo: 'Listen again',
  maisTocadas: 'Heavy rotation', esquecidas: 'Forgotten favourites',
};

/** O estilo da capa do leitor (`state/capaIOS.ts`, nas Definições). Repetido aqui para isto ficar sem imports. */
export type EstiloDaCapa = 'floating' | 'simple' | 'full' | 'poster';
/** Os estilos da capa, pela ordem dos menus (nas Definições e no Customise). */
export const ESTILOS_DA_CAPA: readonly { valor: EstiloDaCapa; nome: string }[] = [
  { valor: 'floating', nome: 'Floating 3D' }, { valor: 'simple', nome: 'Simple' }, { valor: 'full', nome: 'Full' },
  { valor: 'poster', nome: 'Poster' },
];

export type Aparencia = {
  /** O fundo da app: o de sempre (a imagem escurecida) ou preto puro. */
  fundoApp: 'dark' | 'oled';
  /** As linhas das listas: 68 pt (as de sempre) ou 56. */
  listas: 'comfortable' | 'compact';
  /** Os nomes por baixo dos ícones da barra de baixo. */
  rotulos: boolean;
  /** O topo do leitor: a marca, ou de onde vem a música ("Playing from"). */
  topo: 'marca' | 'origem';
  /** O título do leitor ao centro ou à esquerda (como no Apple Music). */
  titulo: 'centro' | 'esquerda';
  barra: 'fina' | 'grossa';
  /**
   * O botão de play do leitor. `metal` (23/11, o de origem) é o disco de metal
   * escovado do PC, com o laço de luz a rodar (`components/DiscoDeMetal.tsx`).
   */
  play: 'metal' | 'cheio' | 'anel' | 'icone';
  /**
   * Já leu a aparência com o play de metal (23/11). Antes, o de origem era o
   * `cheio`, e a aparência guarda-se inteira: um `cheio` guardado antes disto
   * passa uma vez a `metal`. Escolher o `cheio` depois fica.
   */
  metalNoPlay: boolean;
  /**
   * Os símbolos do leitor (o coração, o anel do play, os pontos, o shuffle e o
   * repeat ligados): na cor do destaque, ou brancos. 16/11, pedido do João: com
   * o destaque pela capa, a cor dela só no fundo.
   */
  controlos: 'destaque' | 'branco';
  /**
   * A imagem do Poster: fotos do artista (uma por música, `lib/fotosDoPoster.ts`;
   * sem fotos, a capa) ou sempre a capa. 16/11: "uma imagem top do cantor".
   */
  posterImagem: 'artista' | 'capa';
  /** O Poster a preto e branco, com grão (a maquete do João, 16/11). */
  posterMono: boolean;
  /** Os botões de baixo do leitor, por ordem. */
  botoes: BotaoDoLeitor[];
  /** A capa 3D a flutuar. */
  flutuar: boolean;
  /** O fundo do leitor: a capa desfocada, a cor dela, duas cores dela a mexer devagar, ou preto. */
  fundoLeitor: 'capa' | 'cor' | 'gradiente' | 'preto';
  /** Com a capa desfocada: 0 mais escuro, 100 mais claro. */
  brilho: number;
  /** A letra dos títulos grandes das páginas e do título do leitor. */
  titulos: 'padrao' | 'serif' | 'mono';
  /** O tamanho das letras das músicas. */
  tamanhoDasLetras: 'p' | 'm' | 'g';
  /** Abrir o leitor já nas letras, quando a música as tem. */
  abrirNasLetras: boolean;
  /**
   * A letra com mola, linha a linha (25/11, item 4 do plano de melhorias): cada
   * linha segue a de cima com um atraso, e a que se canta cresce. Só no iPhone,
   * DESLIGADA de origem (26/11: o João não gostou; fica a quem a quiser ligar).
   * Chamava-se `letraComMola` e vinha ligada na 7.1.0: o nome novo faz toda a
   * gente começar sem ela, mesmo quem já tinha a de origem guardada.
   */
  molaNaLetra: boolean;
  /**
   * O Liquid Glass do iOS 26 (27/11, pedido do João): a barra de baixo, o mini
   * leitor e os botões do leitor em vidro nativo (`expo-glass-effect`). LIGADO de
   * origem desde 1/12 (pedido do João), a 15 % de opacidade e 5 % de desfocado
   * (`VIDRO_DE_ORIGEM`); até aí vinha desligado. Sem iOS 26 não faz nada (a opção
   * nem aparece).
   */
  vidro: boolean;
  /**
   * Já passou pelo vidro de origem (1/12, `comVidroDeOrigem`). Quem tinha o vidro
   * desligado passa UMA vez a tê-lo ligado; desligá-lo depois fica. Quem já o
   * usava não muda nada: já o afinou como queria. O mesmo jeito do `metalNoPlay`.
   */
  vidroDeOrigem: boolean;
  /**
   * A opacidade do Liquid Glass, de 0 a 100 (28/11, pedido do João: "uma barra de
   * ajuste de opacidade"): um fundo escuro por baixo de cada peça de vidro, que o
   * vidro mostra. 0 é o vidro limpo, transparente (o da 7.3.1); 100, uma cápsula
   * escura com o rebordo do vidro. 15 de origem desde 1/12 (era 0).
   */
  opacidadeDoVidro: number;
  /**
   * O desfocado por baixo do vidro, de 0 a 100 (28/11, o João: "podes deixar essa
   * setting como toggleable", e a seguir "faz uma draggable bar para ajustar o
   * blur"): o material mais fino e escuro do sistema, o da 7.3.4, com esta
   * intensidade. 5 de origem desde 1/12 (era 0, o vidro limpo).
   */
  desfocadoDoVidro: number;
  /**
   * O fundo da app a seguir a música (27/11): a cor da capa que toca a lavar o
   * topo das páginas, e a mudar devagar com a música. Desligado de origem.
   */
  fundoDaMusica: boolean;
  /** As secções da Home, pela ordem escolhida (todas, também as escondidas). */
  secoesDaHome: SecaoDaHome[];
  escondidasDaHome: SecaoDaHome[];
};

/** O vidro de origem (1/12, pedido do João): ligado, a 15 % de opacidade e 5 % de desfocado. */
export const VIDRO_DE_ORIGEM = { vidro: true, opacidadeDoVidro: 15, desfocadoDoVidro: 5 } as const;

export const PADRAO: Aparencia = {
  fundoApp: 'oled', listas: 'comfortable', rotulos: true,
  topo: 'origem', titulo: 'esquerda', barra: 'grossa', play: 'cheio', metalNoPlay: true, controlos: 'branco', posterImagem: 'artista', posterMono: false,
  botoes: ['fila', 'letras', 'eq'], flutuar: false, fundoLeitor: 'cor', brilho: 45,
  titulos: 'padrao', tamanhoDasLetras: 'm', abrirNasLetras: false, molaNaLetra: false,
  ...VIDRO_DE_ORIGEM, vidro: false, vidroDeOrigem: true, fundoDaMusica: false,
  secoesDaHome: [...SECOES_DA_HOME], escondidasDaHome: [],
};

/**
 * O vidro de origem para quem já tinha a app (1/12). Corre só ao carregar o que
 * está no aparelho (`state/aparencia.ts`), nunca ao pôr um preset: um preset
 * guardado com o vidro desligado continua desligado.
 *
 * - Já passou por aqui (`vidroDeOrigem` guardado): fica o que está, ligado ou não.
 * - Já usa o vidro: fica tudo como está, opacidade e desfocado incluídos.
 * - Com o vidro desligado: liga-o, a 15 % e 5 %.
 *
 * Devolve a mesma aparência quando não há nada a mudar.
 */
export function comVidroDeOrigem(guardado: unknown, lida: Aparencia): Aparencia {
  const g = (guardado && typeof guardado === 'object' ? guardado : {}) as Record<string, unknown>;
  if (g.vidroDeOrigem === true || lida.vidro) return lida;
  return { ...lida, ...VIDRO_DE_ORIGEM, vidroDeOrigem: true };
}

/**
 * O que um tema muda: o ASPETO. Os botões de baixo, as letras e a Home são
 * escolhas de uso, e escolher um tema não as desfaz (na fase 1 os botões
 * voltavam aos de omissão).
 */
export const CHAVES_DO_TEMA = [
  'fundoApp', 'listas', 'rotulos', 'topo', 'titulo', 'barra', 'play', 'controlos', 'posterImagem', 'posterMono',
  'flutuar', 'fundoLeitor', 'brilho', 'titulos',
] as const;
type ChaveDoTema = typeof CHAVES_DO_TEMA[number];

export type IdDoTema = 'duotone' | 'minimal' | 'glow' | 'poster' | 'oled';
export type Tema = { id: IdDoTema; nome: string; campos: Pick<Aparencia, ChaveDoTema>; capa: EstiloDaCapa };

const ASPETO_PADRAO = Object.fromEntries(CHAVES_DO_TEMA.map((k) => [k, PADRAO[k]])) as Pick<Aparencia, ChaveDoTema>;

export const TEMAS: readonly Tema[] = [
  { id: 'duotone', nome: 'Duotone', capa: 'simple', campos: ASPETO_PADRAO },
  { id: 'minimal', nome: 'Minimal', capa: 'simple', campos: {
    ...ASPETO_PADRAO, listas: 'compact', topo: 'origem', titulo: 'esquerda', play: 'icone', flutuar: false, fundoLeitor: 'preto',
  } },
  // A capa a toda a largura e o fundo desfocado mais claro (a maquete).
  { id: 'glow', nome: 'Glow', capa: 'full', campos: {
    ...ASPETO_PADRAO, topo: 'origem', titulo: 'esquerda', barra: 'grossa', brilho: 75,
  } },
  // Fotos do artista por trás de tudo, a preto e branco com grão, e os símbolos
  // brancos (16/11, a maquete que o João trouxe).
  { id: 'poster', nome: 'Poster', capa: 'poster', campos: {
    ...ASPETO_PADRAO, topo: 'origem', play: 'anel', controlos: 'branco', posterImagem: 'artista', posterMono: true,
  } },
  { id: 'oled', nome: 'OLED', capa: 'simple', campos: { ...ASPETO_PADRAO, fundoApp: 'oled', fundoLeitor: 'preto', flutuar: false } },
];

/**
 * O tema cujas opções são estas, ou "custom". Com o estilo da capa, ele também
 * tem de ser o do tema; sem ele, conta só a aparência.
 */
export function temaDe(a: Aparencia, capa?: EstiloDaCapa): IdDoTema | 'custom' {
  return TEMAS.find((t) => CHAVES_DO_TEMA.every((k) => t.campos[k] === a[k]) && (capa === undefined || capa === t.capa))?.id ?? 'custom';
}

/** As opções de agora com o aspeto do tema; o resto fica como estava. */
export function aplicarTema(id: IdDoTema, atual: Aparencia = PADRAO): Aparencia {
  const t = TEMAS.find((x) => x.id === id) ?? TEMAS[0];
  return {
    ...atual, ...t.campos,
    botoes: [...atual.botoes], secoesDaHome: [...atual.secoesDaHome], escondidasDaHome: [...atual.escondidasDaHome],
  };
}

export function capaDoTema(id: IdDoTema): EstiloDaCapa {
  return (TEMAS.find((x) => x.id === id) ?? TEMAS[0]).capa;
}

/** Liga ou tira um botão de baixo: no máximo quatro, e pela ordem em que se escolheram. */
export function alternarBotao(botoes: readonly BotaoDoLeitor[], b: BotaoDoLeitor): BotaoDoLeitor[] {
  if (botoes.includes(b)) return botoes.filter((x) => x !== b);
  return botoes.length >= MAXIMO_DE_BOTOES ? [...botoes] : [...botoes, b];
}

type ChaveComValores = Exclude<keyof Aparencia, 'botoes' | 'brilho' | 'rotulos' | 'flutuar' | 'posterMono' | 'abrirNasLetras' | 'molaNaLetra' | 'vidro' | 'vidroDeOrigem' | 'opacidadeDoVidro' | 'desfocadoDoVidro' | 'fundoDaMusica' | 'secoesDaHome' | 'escondidasDaHome' | 'metalNoPlay'>;
const VALORES: { [K in ChaveComValores]: readonly Aparencia[K][] } = {
  fundoApp: ['dark', 'oled'],
  listas: ['comfortable', 'compact'],
  topo: ['marca', 'origem'],
  titulo: ['centro', 'esquerda'],
  barra: ['fina', 'grossa'],
  play: ['metal', 'cheio', 'anel', 'icone'],
  controlos: ['destaque', 'branco'],
  posterImagem: ['artista', 'capa'],
  fundoLeitor: ['capa', 'cor', 'gradiente', 'preto'],
  titulos: ['padrao', 'serif', 'mono'],
  tamanhoDasLetras: ['p', 'm', 'g'],
};

/**
 * O que está guardado, opção a opção: uma opção que não se reconhece (de outra
 * versão, ou estragada) fica a de omissão, e as outras ficam como estavam.
 */
export function lerAparencia(guardado: unknown): Aparencia {
  const g = (guardado && typeof guardado === 'object' ? guardado : {}) as Record<string, unknown>;
  const fora: Aparencia = { ...PADRAO, botoes: [...PADRAO.botoes], secoesDaHome: [...SECOES_DA_HOME], escondidasDaHome: [] };
  for (const [k, valores] of Object.entries(VALORES) as [keyof typeof VALORES, readonly string[]][]) {
    if (typeof g[k] === 'string' && valores.includes(g[k] as string)) (fora as any)[k] = g[k];
  }
  if (typeof g.rotulos === 'boolean') fora.rotulos = g.rotulos;
  if (typeof g.flutuar === 'boolean') fora.flutuar = g.flutuar;
  if (typeof g.posterMono === 'boolean') fora.posterMono = g.posterMono;
  if (typeof g.abrirNasLetras === 'boolean') fora.abrirNasLetras = g.abrirNasLetras;
  if (typeof g.molaNaLetra === 'boolean') fora.molaNaLetra = g.molaNaLetra;
  if (typeof g.vidro === 'boolean') {
    fora.vidro = g.vidro;
    // Guardada por uma versão que já tinha o vidro: a opacidade e o desfocado que
    // lhe faltem são os dessa versão (0), não os de origem de agora. Quem usava o
    // vidro de 27/11, antes das barras, fica a vê-lo como o via.
    fora.opacidadeDoVidro = 0;
    fora.desfocadoDoVidro = 0;
  }
  if (typeof g.desfocadoDoVidro === 'number' && Number.isFinite(g.desfocadoDoVidro)) fora.desfocadoDoVidro = Math.min(100, Math.max(0, Math.round(g.desfocadoDoVidro)));
  if (typeof g.fundoDaMusica === 'boolean') fora.fundoDaMusica = g.fundoDaMusica;
  // O play de metal passou a ser o de origem (23/11): o `cheio` de antes dele vira metal, uma vez.
  if (g.play === 'cheio' && g.metalNoPlay !== true) fora.play = 'metal';
  if (typeof g.metalNoPlay === 'boolean') fora.metalNoPlay = g.metalNoPlay;
  if (typeof g.vidroDeOrigem === 'boolean') fora.vidroDeOrigem = g.vidroDeOrigem;
  if (typeof g.brilho === 'number' && Number.isFinite(g.brilho)) fora.brilho = Math.min(100, Math.max(0, Math.round(g.brilho)));
  if (typeof g.opacidadeDoVidro === 'number' && Number.isFinite(g.opacidadeDoVidro)) fora.opacidadeDoVidro = Math.min(100, Math.max(0, Math.round(g.opacidadeDoVidro)));
  if (Array.isArray(g.botoes)) {
    const vistos = new Set<BotaoDoLeitor>();
    fora.botoes = (g.botoes as unknown[]).map(b => b === 'visibilidade' ? 'letras' : b).filter((b): b is BotaoDoLeitor =>
      typeof b === 'string' && (BOTOES_DO_LEITOR as readonly string[]).includes(b) && !vistos.has(b as BotaoDoLeitor) && !!vistos.add(b as BotaoDoLeitor))
      .slice(0, MAXIMO_DE_BOTOES);
  }
  fora.secoesDaHome = ordemDasSecoes(g.secoesDaHome);
  fora.escondidasDaHome = secoesConhecidas(g.escondidasDaHome);
  return fora;
}

function secoesConhecidas(v: unknown): SecaoDaHome[] {
  if (!Array.isArray(v)) return [];
  const vistas = new Set<SecaoDaHome>();
  for (const s of v) if (typeof s === 'string' && (SECOES_DA_HOME as readonly string[]).includes(s)) vistas.add(s as SecaoDaHome);
  return [...vistas];
}

/**
 * A ordem guardada, sem repetidas nem desconhecidas, e com as secções que ela
 * não tem (uma secção nova numa versão seguinte) no sítio de sempre: logo a
 * seguir à que as antecede na ordem de omissão.
 */
export function ordemDasSecoes(guardada: unknown): SecaoDaHome[] {
  const ordem = secoesConhecidas(guardada);
  SECOES_DA_HOME.forEach((s, i) => {
    if (ordem.includes(s)) return;
    const antes = SECOES_DA_HOME.slice(0, i).reverse().find((x) => ordem.includes(x));
    ordem.splice(antes ? ordem.indexOf(antes) + 1 : 0, 0, s);
  });
  return ordem;
}

/** As secções que a Home mostra, pela ordem escolhida. */
export function secoesVisiveis(a: Pick<Aparencia, 'secoesDaHome' | 'escondidasDaHome'>): SecaoDaHome[] {
  return a.secoesDaHome.filter((s) => s !== 'amigos' && !a.escondidasDaHome.includes(s));
}

export function alternarSecao(escondidas: readonly SecaoDaHome[], s: SecaoDaHome): SecaoDaHome[] {
  return escondidas.includes(s) ? escondidas.filter((x) => x !== s) : [...escondidas, s];
}

/** Sobe, desce ou leva ao topo uma secção. Nas pontas não mexe. */
export function moverSecao(ordem: readonly SecaoDaHome[], s: SecaoDaHome, para: 'cima' | 'baixo' | 'topo'): SecaoDaHome[] {
  const i = ordem.indexOf(s);
  const fora = [...ordem];
  if (i < 0) return fora;
  const j = para === 'topo' ? 0 : para === 'cima' ? i - 1 : i + 1;
  if (j < 0 || j >= fora.length || j === i) return fora;
  fora.splice(i, 1);
  fora.splice(j, 0, s);
  return fora;
}

/**
 * A letra dos títulos. As do sistema do iPhone, sem fontes novas na app: a
 * Georgia (serifada) e a Menlo (monoespaçada). `null` é a de sempre.
 */
export function fonteDosTitulos(titulos: Aparencia['titulos']): { fontFamily: string } | null {
  return titulos === 'serif' ? { fontFamily: 'Georgia' } : titulos === 'mono' ? { fontFamily: 'Menlo' } : null;
}

/** O tamanho das letras das músicas: as sincronizadas e as de texto corrido. O M é o de sempre. */
export function tamanhoDasLetras(t: Aparencia['tamanhoDasLetras']): {
  linha: { fontSize: number; lineHeight: number }; texto: { fontSize: number; lineHeight: number };
} {
  if (t === 'p') return { linha: { fontSize: 19, lineHeight: 26 }, texto: { fontSize: 17, lineHeight: 25 } };
  if (t === 'g') return { linha: { fontSize: 28, lineHeight: 37 }, texto: { fontSize: 24, lineHeight: 34 } };
  return { linha: { fontSize: 23, lineHeight: 31 }, texto: { fontSize: 20, lineHeight: 30 } };
}

/**
 * Com "abrir nas letras": o leitor vira-se para elas quando abre, ou quando as
 * letras da música chegam com ele aberto. Só com letra a sério: sem nada, um
 * instrumental ou um erro ficam na capa.
 */
export function abrirJaNasLetras(
  abrirNasLetras: boolean, aberto: boolean,
  entrada: { status: string; data?: { instrumental?: boolean } | null } | undefined,
): boolean {
  return abrirNasLetras && aberto && entrada?.status === 'ready' && !!entrada.data && !entrada.data.instrumental;
}

/** As linhas das listas, para o `getItemLayout` (52 ou 40 de capa, mais 8 ou 8 de margem). */
export function alturaDaLinha(listas: Aparencia['listas']): number {
  return listas === 'compact' ? 56 : 68;
}
export function ladoDaCapaDaLinha(listas: Aparencia['listas']): number {
  return listas === 'compact' ? 40 : 52;
}

/**
 * O brilho do fundo do leitor (com a capa desfocada). 50 é o de sempre. Acima,
 * o véu escuro de sempre fica mais transparente (até metade); abaixo, entra um
 * preto por cima (até 0,5). Assim os véus de cada estilo de capa ficam como
 * estão e só se lhes mexe na força.
 */
export function veuDoLeitor(brilho: number): { opacidadeDoVeu: number; escurecer: number } {
  const b = Math.min(100, Math.max(0, Number.isFinite(brilho) ? brilho : 50));
  return {
    opacidadeDoVeu: b > 50 ? Number((1 - (b - 50) / 100).toFixed(2)) : 1,
    escurecer: b < 50 ? Number(((50 - b) / 100).toFixed(2)) : 0,
  };
}

export const NOMES_DOS_BOTOES: Record<BotaoDoLeitor, string> = {
  fila: 'Queue', eq: 'EQ', visibilidade: 'Who sees it', partilhar: 'Share', letras: 'Lyrics',
  temporizador: 'Sleep timer', radio: 'Start Radio', playlist: 'Add to playlist', descarregar: 'Download', carro: 'Car mode',
};

/** O que vai por baixo do ícone, quando é mais curto do que o nome (o botão tem 48 pt). */
export const ROTULOS_DOS_BOTOES: Partial<Record<BotaoDoLeitor, string>> = {
  temporizador: 'Sleep', radio: 'Radio', playlist: 'Playlist', carro: 'Car',
};

/**
 * Por baixo da lua (15/11): o que falta, quando o temporizador está a contar
 * ("12:04", "1:05:00"), "End" quando pára no fim da música, e "Sleep" sem ele.
 */
export function rotuloDoTemporizador(restanteS: number, noFimDaFaixa: boolean): string {
  if (noFimDaFaixa) return 'End';
  if (!(restanteS > 0)) return 'Sleep';
  const s = Math.ceil(restanteS);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), seg = s % 60;
  const dois = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${dois(m)}:${dois(seg)}` : `${m}:${dois(seg)}`;
}

/**
 * A linha de cima do "Playing from" (o G1): "From" passa a "Playing from"; o
 * resto do `rotuloDaOrigem` (lib/origemDaFila.ts) fica como está ("Smart
 * shuffle pick for").
 */
export function olhoDaOrigem(antes: string): string {
  return antes.startsWith('From') ? `Playing from${antes.slice(4)}` : antes;
}

/** Para onde leva tocar no nome da origem no iPhone (um `Destino`), ou `null`. */
export function destinoDaOrigem(alvo: { tipo: string; id?: string | null; nome: string } | null):
  | { tipo: 'playlist'; id: string; nome: string } | { tipo: 'mistura'; id: string; nome: string }
  | { tipo: 'artista'; nome: string } | { tipo: 'gostadas' } | { tipo: 'perfil'; userId?: string } | null {
  if (!alvo) return null;
  if (alvo.tipo === 'perfil') return alvo.id ? { tipo: 'perfil', userId: alvo.id } : { tipo: 'perfil' };
  if (alvo.tipo === 'playlist' && alvo.id) return { tipo: 'playlist', id: alvo.id, nome: alvo.nome };
  if (alvo.tipo === 'mistura' && alvo.id) return { tipo: 'mistura', id: alvo.id, nome: alvo.nome };
  if (alvo.tipo === 'artista') return { tipo: 'artista', nome: alvo.nome };
  if (alvo.tipo === 'guardadas') return { tipo: 'gostadas' };
  return null;
}

/**
 * O "Poster" (16/11, a maquete que o João trouxe): a capa por trás do topo, do
 * título e dos controlos. A imagem desce até um pouco abaixo do título (o fim do
 * quadrado onde as letras rodam, mais o título), nunca menos de metade do ecrã
 * nem mais de 82%: o resto é a cor da capa, por trás dos controlos.
 */
export function alturaDoPoster(fimDoQuadrado: number, alturaDoEcra: number): number {
  return Math.round(Math.min(alturaDoEcra * 0.82, Math.max(alturaDoEcra * 0.5, fimDoQuadrado + 150)));
}

type Degrade = { cores: [string, string, ...string[]]; paragens: [number, number, ...number[]] };

/**
 * Os degradês do Poster, na cor da própria capa (`corDoAmbiente`, "#RRGGBB"):
 * em cima, por trás das horas e do "Playing from"; em baixo, a imagem a
 * dissolver-se na cor que fica por trás do título e dos controlos. Era preto
 * nas duas bordas (a maquete), e o João quis o tom da capa.
 */
export function degradesDoPoster(corHex: string): { topo: Degrade; baixo: Degrade } {
  const m = /^#?([0-9a-f]{6})$/i.exec(corHex.trim());
  const v = m ? parseInt(m[1]!, 16) : 0x060608;
  const cor = (a: number) => `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
  return {
    topo: { cores: [cor(0.9), cor(0.55), cor(0)], paragens: [0, 0.08, 0.24] },
    baixo: { cores: [cor(0), cor(0.45), cor(0.85), cor(1)], paragens: [0.5, 0.7, 0.88, 1] },
  };
}

/** Quanto a luz da cor desce a preto e branco: a maquete tinha as bordas quase pretas. */
export const LUZ_DO_CINZENTO = 0.3;

/**
 * A cor das bordas do Poster a preto e branco: um cinzento com a luminância da
 * cor (a relativa, em espaço linear, como o contraste a mede), mais escuro
 * (\`LUZ_DO_CINZENTO\`). Com a luma em sRGB um castanho dava #717171, e o branco
 * por cima ficava lavado (harness, 16/11).
 */
export function emCinzento(corHex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(corHex.trim());
  if (!m) return corHex;
  const v = parseInt(m[1]!, 16);
  const lin = (c: number) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
  const l = (0.2126 * lin((v >> 16) & 255) + 0.7152 * lin((v >> 8) & 255) + 0.0722 * lin(v & 255)) * LUZ_DO_CINZENTO;
  const s = l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055;
  const h = Math.max(0, Math.min(255, Math.round(s * 255))).toString(16).padStart(2, '0').toUpperCase();
  return `#${h}${h}${h}`;
}

/** O grafite das folhas com o fundo Dark: neutro, sem o azul do `surfaceHigh` (11/10). */
export const GRAFITE_DAS_FOLHAS = '#1C1C1F';

/**
 * O fundo das folhas do iPhone (EQ, Queue, Share, ...), 11/10, maquete
 * `docs/cor-das-folhas.html`. Eram todas do mesmo cinzento-azulado fixo.
 *
 * - Com o destaque pela capa ("Cover"), a capa desfocada e escurecida (a 5):
 *   quem quer a app com a cor da música tem-na também aqui.
 * - Senão, seguem o fundo da app: Dark dá o grafite (a 2), OLED dá preto com
 *   uma linha fina em cima, para a folha se separar do que está por trás (a 3).
 *
 * `cor` é também a base por baixo da capa (enquanto ela não chega, ou sem música).
 */
export function fundoDasFolhas(fundoApp: Aparencia['fundoApp'], destaque: string): {
  cor: string; linhaEmCima: boolean; capa: boolean;
} {
  const capa = destaque === 'cover';
  return { cor: fundoApp === 'oled' ? '#000' : GRAFITE_DAS_FOLHAS, linhaEmCima: fundoApp === 'oled' && !capa, capa };
}
