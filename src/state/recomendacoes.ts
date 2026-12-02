import { artistPreferenceKey,feedbackReady,filterSuggestions,useRecommendationFeedback } from './recommendationFeedback';
import { create } from 'zustand';
import { Platform } from 'react-native';
import { getLibrary } from '../api/library';
import { lerFaixas } from '../lib/cacheDaBiblioteca';
import { descobertasDoDia, descobertasPorAncora, flowDoDia, taparBuracosComOYouTube } from '../api/descoberta';
import { nuncaLancadas } from '../api/naoLancado';
import {
  getForgottenFavorites, getHeavyRotation, getProfileRecentlyPlayed,
} from '../api/plays';
import type { Track } from '../types';
import { semRepetidas } from '../lib/prateleirasSemRepetidas';
import { intercalarPorArtista } from '../lib/intercalarPorArtista';
import { CANDIDATOS, MISTURAS, misturasDaBiblioteca, radiosDeArtista, type Mistura } from '../lib/misturas';
import { agruparPorEstilo, CANDIDATOS_A_ESTILO, misturasDeEstilo } from '../lib/estilos';
import { vizinhosPorArtista } from '../api/catalogo';
import { baralhada } from '../lib/jam';
import { chaveDeArtista } from '../lib/artistName';
import { artistasParaRecomendacoes } from '../api/plays';
import { trackKey } from '../lib/shuffle';
import { misturasPorDecada } from '../lib/decadas';
import { misturasPorGenero } from '../lib/generos';
import { anoDaFaixa, encherDoPartilhado, generoDaFaixa } from './catalogoDeFaixas';
import { espacadasPorArtista, misturarPorFamiliaridade } from '../lib/contextoDaDescoberta';

/**
 * As prateleiras de recomendações, fora do ecrã que as mostra.
 *
 * **Porque saíram de dentro da página.** Estavam num `useState` da `SearchPage`,
 * e essa página desmonta quando se muda de separador: bastava ir aos Artists e
 * voltar para o "Preparing recommendations…" começar do zero. E não é uma
 * espera pequena — a descoberta fala com um catálogo e com o YouTube, faixa a
 * faixa. Perder isso por carregar num separador é perder o trabalho todo.
 *
 * Agora carregam **uma vez, quando a app liga**, e ficam. Voltar à Pesquisa
 * mostra o que já lá está. Refazê-las é uma decisão explícita — o botão de
 * refrescar — e não um acidente da navegação.
 *
 * Falham em silêncio, uma a uma: se uma RPC não existir na base de dados, as
 * outras prateleiras aparecem na mesma.
 *
 * E aparecem **à medida que chegam**, não todas no fim: as três que saem da
 * base de dados são quase imediatas, a descoberta é que demora.
 */

export type EstadoDasRecomendacoes = 'vazio' | 'a-carregar' | 'pronto';

type Recomendacoes = {
  descobrir: Track[];
  /** O que os teus artistas nunca lançaram. Ver api/naoLancado.ts. */
  nuncaLancado: Track[];
  ouvirDeNovo: Track[];
  /** O que os teus amigos mais ouvem. Ver `lib/favoritasDosAmigos.ts`. */
  amigos: Track[];
  flow: Track[];
  maisTocadas: Track[];
  esquecidas: Track[];
  /**
   * Quais ja aterraram -- vazia por ter chegado vazia, e nao por ainda vir a
   * caminho. Sao coisas diferentes e o ecra precisa de as distinguir: uma
   * mostra esqueleto, a outra desaparece. Sem isto, uma prateleira lenta era
   * indistinguivel de uma prateleira sem nada.
   */
  prontas: NomeDaPrateleira[];
  /** As playlists que a app montou. Vazio até a biblioteca e os artistas
   *  chegarem -- e vazio para sempre se não houver música que chegue. */
  misturas: Mistura[];
  /** As misturas já foram calculadas (mesmo que tenham dado zero). */
  misturasProntas: boolean;
  estado: EstadoDasRecomendacoes;
  /** Quando ficaram prontas nesta sessão. */
  carregadoEm: number;
  /**
   * Carrega as prateleiras. Sem `forcar`, não faz nada se já estiverem
   * carregadas ou a carregar — é assim que chamar isto de dois sítios (o
   * arranque da app e a própria página) não duplica o trabalho.
   */
  carregar: (forcar?: boolean) => Promise<void>;
  limpar: () => void;
};

/**
 * Quantas faixas por prateleira.
 *
 * Eram catorze, e no telemóvel viam-se muito menos: a primeira secção corta
 * nas que cabem, e o dedupe entre prateleiras tira faixas às de baixo. Quem
 * está à procura de música ficava com meia dúzia por secção, que é o oposto
 * do que uma página de descoberta devia dar.
 *
 * O tecto real pode não estar aqui. As três que saem da base de dados dão o
 * que se lhes pedir, mas a descoberta depende do catálogo e do YouTube e pode
 * devolver menos do que isto -- e nesse caso subir o número não muda nada.
 */
const POR_PRATELEIRA = 30;

/**
 * A prateleira da descoberta pede MAIS do que as outras.
 *
 * As outras leem da base de dados e devolvem o que se lhes pedir; esta procura
 * cada faixa no YouTube e só aceita as que casam com confiança, por isso o que
 * chega ao ecrã é sempre menos do que o pedido -- o João viu dezasseis (20/9).
 * Pedir quarenta é a folga para a prateleira chegar às trinta.
 */
const DESCOBERTAS_POR_DIA = 40;

/**
 * A ordem em que as prateleiras se veem -- e, por consequencia, quem fica com
 * uma faixa que aparece em duas.
 *
 * TEM de bater certo com a ordem do ecra. Se alguem reordenar as seccoes da
 * pesquisa e esquecer esta linha, o dedupe passa a dar a faixa a uma
 * prateleira que aparece mais abaixo, e o utilizador ve um buraco no sitio
 * onde ela devia estar. Por isso o ecra importa esta constante em vez de ter
 * a ordem escrita outra vez.
 */
export const ORDEM_DAS_PRATELEIRAS = [
  // As dos amigos vao a seguir a descoberta e antes do que ja e teu: sao a
  // unica coisa nesta pagina que nao saiu do teu proprio historico, e por isso
  // ganham uma faixa repetida as de baixo -- que a teriam na mesma.
  'descobrir', 'nuncaLancado', 'amigos', 'ouvirDeNovo', 'flow', 'maisTocadas', 'esquecidas',
] as const;

export type NomeDaPrateleira = typeof ORDEM_DAS_PRATELEIRAS[number];

/** Impede que duas chamadas ao mesmo tempo façam o trabalho a dobrar. */
let emCurso: Promise<void> | null = null;
let geracao = 0;
let rawShelves:Partial<Record<'descobrir'|'nuncaLancado'|'amigos'|'ouvirDeNovo'|'flow'|'maisTocadas'|'esquecidas',Track[]>>={};
let rawMixes:Mistura[]=[];

/**
 * Uma espera de rede com PRAZO: passado o tempo, segue com o `recurso`.
 *
 * As playlists da Pesquisa esperavam por quatro idas à rede seguidas
 * (descoberta, YouTube, vizinhos, metadados) sem prazo nenhum, e uma que
 * pendurasse deixava "Playlists", "Your styles" e "Radio" em esqueleto para
 * sempre no iPhone (João, 24/9). O pedido que chegar tarde é ignorado.
 */
function comPrazo<T>(p: Promise<T>, ms: number, recurso: T): Promise<T> {
  return new Promise((resolver) => {
    const t = setTimeout(() => resolver(recurso), ms);
    p.then((v) => { clearTimeout(t); resolver(v); }, () => { clearTimeout(t); resolver(recurso); });
  });
}
let libraryKeys=new Set<string>();

function arrumarPrateleiras(): Pick<Recomendacoes, NomeDaPrateleira | 'prontas'> {
  const filtradas = Object.fromEntries(
    ORDEM_DAS_PRATELEIRAS.map((nome) => [nome, filterSuggestions(rawShelves[nome] ?? [])])
  ) as Record<NomeDaPrateleira, Track[]>;
  const unicas = semRepetidas(filtradas, ORDEM_DAS_PRATELEIRAS, trackKey);
  const arrumadas = Object.fromEntries(ORDEM_DAS_PRATELEIRAS.map((nome) => {
    let faixas=intercalarPorArtista(unicas[nome], artistPreferenceKey);
    // O Flow é a única prateleira que mistura explicitamente música guardada
    // e descoberta. As restantes já têm uma promessa própria (Rare Finds é
    // sempre novo; Heavy Rotation é sempre familiar) que a mistura não deve
    // desfigurar.
    if(nome==='flow'){
      const conhecidas=faixas.filter((t)=>libraryKeys.has(trackKey(t)));
      const novas=faixas.filter((t)=>!libraryKeys.has(trackKey(t)));
      faixas=misturarPorFamiliaridade(conhecidas,novas,faixas.length,'flow');
    }
    return [nome,espacadasPorArtista(faixas,artistPreferenceKey,7)];
  })) as Record<NomeDaPrateleira, Track[]>;
  return {...arrumadas,prontas:ORDEM_DAS_PRATELEIRAS.filter((nome)=>rawShelves[nome]!==undefined)};
}

function arrumarMisturas():Mistura[]{
  return rawMixes.map((mistura)=>{
    const filtradas=filterSuggestions(mistura.faixas);
    const conhecidas=filtradas.filter((t)=>libraryKeys.has(trackKey(t)));
    const novas=filtradas.filter((t)=>!libraryKeys.has(trackKey(t)));
    const tipo=mistura.id.startsWith('radio:')?'radio':'mix';
    const faixas=misturarPorFamiliaridade(conhecidas,novas,filtradas.length,tipo);
    return {...mistura,faixas:espacadasPorArtista(faixas,artistPreferenceKey,7)};
  });
}
/**
 * Quantas vezes se carregou no refrescar nesta sessão.
 *
 * As misturas escolhem os artistas a partir de um deslocamento que vem do DIA
 * -- para a página não se mexer sozinha entre visitas. O efeito colateral é
 * que refrescar dava sempre as mesmas. Somar as voltas ao deslocamento faz o
 * botão rodar para os artistas seguintes, sem perder a estabilidade dentro do
 * mesmo dia para quem não lhe toca.
 */
let voltasDeRefresco=0;

export const useRecomendacoes = create<Recomendacoes>((set, get) => ({
  descobrir: [],
  nuncaLancado: [],
  amigos: [],
  ouvirDeNovo: [],
  flow: [],
  maisTocadas: [],
  esquecidas: [],
  prontas: [],
  misturas: [],
  misturasProntas: false,
  estado: 'vazio',
  carregadoEm: 0,
  limpar: () => {
    geracao++;
    rawShelves={};
    rawMixes=[];
    libraryKeys=new Set();
    emCurso = null;
    // Trocar de conta recomeça também as voltas: são um estado da sessão de
    // quem estava a usar a app, e não da app.
    voltasDeRefresco = 0;
    set({ descobrir: [], nuncaLancado: [], amigos: [], ouvirDeNovo: [], flow: [], maisTocadas: [], esquecidas: [], prontas: [], misturas: [], misturasProntas: false, estado: 'vazio', carregadoEm: 0 });
  },

  carregar: async (forcar = false) => {
    if (emCurso) return emCurso;
    if (!forcar && get().estado === 'pronto') return;
    const atual = geracao;

    /**
     * O que já está no ecrã, para o refrescar não repetir.
     *
     * Só a refrescar: numa primeira carga não há nada a excluir, e excluir o
     * que veio da sessão anterior daria uma página diferente a cada arranque
     * -- que é o oposto do que o resto desta store faz.
     */
    const jaVistas = forcar
      ? new Set(ORDEM_DAS_PRATELEIRAS.flatMap((nome) => (get()[nome] ?? []).map(trackKey)))
      : new Set<string>();
    if (forcar) voltasDeRefresco++;

    set({ estado: 'a-carregar' });

    /**
     * Publica uma prateleira assim que ela chega, em vez de esperar pelas
     * outras.
     *
     * **Porque isto mudou.** Estavam as quatro num `Promise.all` e o ecra so
     * mostrava alguma coisa quando a ULTIMA aterrasse. Tres delas sao
     * consultas diretas a base de dados e chegam quase de imediato; a quarta
     * -- a descoberta -- fala com o catalogo e com o YouTube, faixa a faixa,
     * e demora segundos. O resultado era ficar a olhar para um indicador com
     * tres prateleiras ja prontas em memoria, escondidas atras da lenta.
     *
     * Uma prateleira que falha nao leva as outras atras, como antes.
     */
    /**
     * Refaz as SEIS de cada vez que UMA aterra.
     *
     * Podia parecer desperdicio publicar so a que chegou. Nao e: a mesma faixa
     * pode estar em duas prateleiras, e quem fica com ela decide-se pela ordem
     * em que se veem -- nao pela ordem em que chegam, que muda com a rede.
     * Recalcular a partir dos originais e o que torna o resultado sempre o
     * mesmo. Sao seis listas de catorze; o custo nao se mede.
     */
    const republicar = () => set(arrumarPrateleiras());

    const publicar = <T,>(p: Promise<T[]>, campo: (v: T[]) => Partial<Recomendacoes>) =>
      p.then((v) => {
        if(atual!==geracao)return;
        Object.assign(rawShelves, campo(v));
        republicar();
      }).catch(() => {});

    const trabalho = Promise.resolve().then(()=>feedbackReady()).then(() => atual!==geracao?undefined:Promise.all([
      publicar(getProfileRecentlyPlayed(POR_PRATELEIRA), (recentes) => ({
        // `getProfileRecentlyPlayed` devolve ProfilePlayEntry, sem `album`.
        ouvirDeNovo: recentes.map((r: any) => ({ ...r, album: null } as Track)),
      })),
      publicar(getHeavyRotation(POR_PRATELEIRA), (maisTocadas) => ({ maisTocadas })),
      // Os amigos. Falha por si como as outras: sem amigos aceites, ou com a
      // leitura a correr mal, a prateleira nao aparece e as vizinhas nem dao
      // por isso.
      publicar(Promise.resolve([] as Track[]), (amigos) => ({ amigos })),
      publicar(getForgottenFavorites(POR_PRATELEIRA), (esquecidas) => ({ esquecidas })),
      // A descoberta e o flow precisam ambos da biblioteca: pede-se uma vez.
      // As misturas saem da biblioteca e de quem se ouve mais -- as duas
      // coisas que a descoberta já vai buscar. Falham por si, como as
      // prateleiras: sem elas a secção não aparece e as vizinhas nem dão por
      // isso.
      // Se as descobertas por âncora falharem, as misturas saem só com a
      // biblioteca em vez de não saírem.
      // Da cache partilhada, como a de baixo: eram duas leituras da
      // biblioteca inteira a cada carga desta página (30/9, egress).
      lerFaixas(getLibrary)
        .then(async (lib) => {
          libraryKeys=new Set(lib.map(trackKey));
          set(arrumarPrateleiras());
          // Pelo ponto unico: numa conta nova entram as sementes do
          // primeiro dia, senao estas tres prateleiras nasciam vazias.
          const artistas = await comPrazo(artistasParaRecomendacoes(CANDIDATOS), 15_000, []);
          const deslocamentoCedo = Math.floor(Date.now() / 86_400_000) + voltasDeRefresco;
          // As playlists só da biblioteca, JÁ: a página não fica em esqueleto à
          // espera da rede. Quando as descobertas chegarem, são substituídas.
          if (atual === geracao && !useRecomendacoes.getState().misturasProntas) {
            rawMixes = misturasDaBiblioteca(artistas, lib, artistPreferenceKey,
              chaveDeArtista, baralhada, deslocamentoCedo, new Map());
            set({ misturas: arrumarMisturas(), misturasProntas: true });
          }
          // As descobertas são para os artistas que a página vai MOSTRAR, pela
          // mesma rotação do dia que o `misturasDaBiblioteca` usa. Eram âncoras
          // sorteadas à parte, e metade das misturas ia ao YouTube (auditoria
          // de 16/9). As rádios escolhem entre estas, porque só aceitam quem
          // tem vizinhos.
          const deslocamento = Math.floor(Date.now() / 86_400_000) + voltasDeRefresco;
          const pelaOrdemDoDia = artistas.map((_, n) => artistas[(deslocamento + n) % artistas.length].name);
          const { vizinhas, ancoras } = await comPrazo(descobertasPorAncora(lib, pelaOrdemDoDia, MISTURAS),
            30_000, { vizinhas: new Map<string, Track[]>(), ancoras: [] as string[] });
          // A rede, e só para quem precisa: o catálogo é a fonte, o YouTube é
          // o remendo das âncoras que ficaram curtas. Nunca corre para um nome
          // que não passou o crivo, nem para quem já tem vizinhos que cheguem.
          await comPrazo(taparBuracosComOYouTube(ancoras, vizinhas, chaveDeArtista), 20_000, undefined);
          return [lib, artistas, vizinhas, deslocamento] as const;
        })
        .then(async ([lib, artistas, vizinhas, deslocamento]) => {
          if (atual !== geracao) return;
          /**
           * Os ESTILOS, que é a segunda forma de misturar.
           *
           * Até aqui havia um só eixo -- o artista -- e era daí que vinha a
           * sensação de a página ser curta: seis misturas, todas do mesmo tipo.
           * Um estilo junta artistas teus que partilham vizinhos, e é outra
           * pergunta: não "mais deste", mas "mais disto".
           *
           * Os vizinhos vêm do MESMO sítio que a descoberta já usou, e por isso
           * com a cache quente isto não custa uma ida à rede. Falha por si: sem
           * vizinhanças não há grupos, e a secção simplesmente não aparece.
           */
          const vizinhosPorChave = await comPrazo(vizinhosPorArtista(
            artistas.slice(0, CANDIDATOS_A_ESTILO).map((a) => a.name),
          ), 15_000, new Map<string, string[]>());
          if (atual !== geracao) return;
          const estilos = agruparPorEstilo(
            artistas.map((a) => ({ nome: a.name, escutas: a.plays })),
            (chave) => vizinhosPorChave.get(chave) ?? [],
            chaveDeArtista,
          );
          /**
           * As DÉCADAS, a terceira forma de misturar -- e a única que não
           * pergunta nada a catálogo de semelhanças nenhum.
           *
           * Uma "2010s mix" não é descoberta: é a MÚSICA DELE daquela era. Sai
           * toda da biblioteca que já está aqui, e a única coisa que falta é o
           * ano -- que vive na tabela partilhada de metadados. Enche-se agora,
           * de uma vez, senão num arranque frio o catálogo conhece meia dúzia
           * de faixas e não há década nenhuma com material.
           *
           * O peso é o das ESCUTAS POR ARTISTA, que é o que já está em mão: a
           * década à frente é aquela onde estão os artistas que ele mais ouve,
           * e não a mais recente. Quem não está no topo pesa zero e desempata
           * pela quantidade, que é a resposta honesta -- "a década de que tens
           * mais música".
           */
          await comPrazo(encherDoPartilhado(lib), 15_000, undefined);
          if (atual !== geracao) return;
          const escutasPorArtista = new Map(
            artistas.map((a) => [chaveDeArtista(a.name), a.plays]),
          );

          rawMixes=[
            // O deslocamento vem do DIA. Do acaso mudaria as playlists de
            // sítio a cada regresso à pesquisa, e uma prateleira que se mexe
            // sozinha é pior do que uma que não muda nunca.
            //
            // As de estilo vão à FRENTE: são a novidade da página, e uma
            // prateleira nova atrás de seis iguais não se descobre. Todas na
            // mesma lista para a navegação as encontrar pelo id, e o ecrã
            // separa-as pelo prefixo `estilo:`.
              ...misturasDeEstilo(estilos, lib, artistPreferenceKey, baralhada, vizinhas),
              // As radios usam o MESMO mapa de vizinhos: nao custam rede
              // nenhuma. O que as separa das misturas e a proporcao -- tres
              // faixas novas por cada tua, o inverso do que a mistura faz.
              ...radiosDeArtista(artistas, lib, artistPreferenceKey, chaveDeArtista, vizinhas, baralhada),
              // Os GÉNEROS e as DÉCADAS saem da mesma linha do catálogo, e a
              // pergunta que fazem é a mesma: arruma a minha biblioteca por
              // uma gaveta que não é o artista. Entram DEPOIS das radios de
              // propósito -- a grelha de atalhos do topo leva as sete
              // primeiras, e essas sete são os estilos e as radios.
              //
              // Um género é uma etiqueta larga ("Rap/Hip Hop", não "Trap") e
              // é por isso que ele e os estilos convivem: os estilos agrupam
              // artistas que partilham vizinhos, o género é uma gaveta. Ver o
              // `lib/generos.ts` e o `lib/decadas.ts`.
              ...misturasPorGenero(lib, generoDaFaixa, trackKey,
                (t) => escutasPorArtista.get(artistPreferenceKey(t)) ?? 0, baralhada),
              ...misturasPorDecada(lib, anoDaFaixa, trackKey,
                (t) => escutasPorArtista.get(artistPreferenceKey(t)) ?? 0, baralhada),
              ...misturasDaBiblioteca(artistas, lib, artistPreferenceKey,
                chaveDeArtista, baralhada, deslocamento, vizinhas),
          ];
          set({
            misturas: arrumarMisturas(),
            misturasProntas: true,
          });
        })
        .catch(() => { if (atual === geracao) set({ misturasProntas: true }); }),
      lerFaixas(getLibrary).then((lib) => Promise.all([
        // Uma lista NOVA todos os dias -- ver `descobertasDoDia`. Era
        // refeita a cada arranque, e uma lista que muda todos os dias nunca
        // chega a ser ouvida até ao fim. O `forcar` vem do botão de
        // refrescar: sem ele, refrescar não mexia justamente na prateleira
        // mais visível da página.
        publicar(descobertasDoDia(DESCOBERTAS_POR_DIA, lib, forcar, jaVistas), (descobrir) => ({ descobrir })),
        // O "Daily flow" só se vê na biblioteca do Windows. No telemóvel saiu
        // da pesquisa, e ir buscá-lo na mesma era pagar uma ida à rede -- que
        // fala com o catálogo, não é barata -- por uma prateleira que ninguém
        // chega a ver.
        Platform.OS === 'web'
          ? publicar(flowDoDia(POR_PRATELEIRA, lib), (flow) => ({ flow }))
          : Promise.resolve(),
        // Falha por si, como as outras: sem trackers para estes artistas, ou
        // sem rede, a prateleira não aparece e as vizinhas nem dão por isso.
        // As ocultadas entram também aqui, e não só no `filterSuggestions`:
        // esse tira o upload exato, e aqui sai também outra versão da mesma
        // música -- é o que o "New to you" promete.
        publicar(nuncaLancadas(POR_PRATELEIRA, lib,
          useRecommendationFeedback.getState().items.filter((p) => p.kind === 'track')),
        (nuncaLancado) => ({ nuncaLancado })),
      ])).catch(() => {}),
    ])).then(() => {
      if (atual !== geracao) return;
      set({ estado: 'pronto', carregadoEm: Date.now() });
    }).catch(() => {
      // Nem isto devia acontecer (cada parte já falha sozinha), mas ficar
      // preso em "a-carregar" para sempre seria pior do que dizer que não há.
      if (atual === geracao) set({ estado: 'pronto', carregadoEm: Date.now() });
    }).finally(() => {
      if (atual === geracao) emCurso = null;
    });

    emCurso = trabalho;
    return trabalho;
  },
}));

/** Há alguma coisa para mostrar? */
export const temRecomendacoes = (r: Recomendacoes): boolean =>
  r.descobrir.length > 0 || r.nuncaLancado.length > 0 || r.amigos.length > 0 || r.ouvirDeNovo.length > 0
  || r.flow.length > 0 || r.maisTocadas.length > 0 || r.esquecidas.length > 0;

/** Aplica uma alteração sem refazer os pedidos nem alterar a fila manual. */
export function refreshSuggestionPreferences():void {
  useRecomendacoes.setState({...arrumarPrateleiras(),misturas:arrumarMisturas()});
}

/**
 * As prateleiras da Home NO APARELHO (10/11): abrir a app sem rede mostrava a
 * Home sem secções. A última Home pronta fica guardada por conta e entra ao
 * arrancar se a store ainda estiver vazia, com o estado 'vazio' -- assim o
 * `carregar` corre quando houver rede e substitui-a, como sempre.
 */
const COPIA_DA_HOME = (userId: string) => `duotone:home:${userId}`;

export function iniciarCopiaDaHome(userId: string): () => void {
  let vivo = true;
  void (async () => {
    try {
      const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
      const texto = await AsyncStorage.getItem(COPIA_DA_HOME(userId));
      if (!vivo || !texto || useRecomendacoes.getState().estado !== 'vazio') return;
      const c = JSON.parse(texto);
      if (!c || typeof c !== 'object') return;
      for (const nome of ORDEM_DAS_PRATELEIRAS) if (Array.isArray(c[nome])) rawShelves[nome] = c[nome];
      rawMixes = Array.isArray(c.misturas) ? c.misturas : [];
      useRecomendacoes.setState({
        ...arrumarPrateleiras(), misturas: arrumarMisturas(), misturasProntas: rawMixes.length > 0,
        prontas: ORDEM_DAS_PRATELEIRAS.filter((nome) => Array.isArray(c[nome])),
      });
    } catch { /* uma cópia partida é como não haver cópia */ }
  })();
  let paraGuardar: ReturnType<typeof setTimeout> | undefined;
  const parar = useRecomendacoes.subscribe((s) => {
    if (s.estado !== 'pronto') return;
    clearTimeout(paraGuardar);
    paraGuardar = setTimeout(() => {
      if (!vivo) return;
      const copia: Record<string, unknown> = { misturas: rawMixes };
      for (const nome of ORDEM_DAS_PRATELEIRAS) if (rawShelves[nome]) copia[nome] = rawShelves[nome];
      void import('@react-native-async-storage/async-storage')
        .then((m) => m.default.setItem(COPIA_DA_HOME(userId), JSON.stringify(copia)))
        .catch(() => { /* sem espaço: fica a da memória */ });
    }, 3000);
  });
  return () => { vivo = false; clearTimeout(paraGuardar); parar(); };
}
