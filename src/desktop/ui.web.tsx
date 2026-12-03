import { SAIDA_MS, useASair } from './Saida.web';
import { useSaida } from './useSaida.web';
import {StateIcon} from '../components/StateIcon';
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { ReactNode, createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { colors } from '../theme';
import type { Track } from '../types';
import { artistasDaFaixa, artistasDoNome, canalParaMostrar, displayArtist, listaDeUploads, tituloDaFaixa, type CanalDoVideo } from '../lib/artistName';
import { LIMIAR_ARRASTO_PX } from '../lib/reorder';
import { BrilhoInteligente, EstrelaInteligente } from '../components/BrilhoInteligente';
import { usePlayer } from '../state/player';
import { useDescarregadaDeProposito } from '../lib/descarregarFaixa';
import { useCorDoAmbiente } from '../hooks/useCorDoAmbiente';
import { useSaved } from '../state/saved';
import { ouvirRefrao, temRefrao, useRefrao } from '../state/refrao';
import { comecarArrasto, refDoAlvo, type Alvo, type ArrastoAtivo } from './Arrastar.web';
import { useSelecao, type RemoverVarias } from './selecao.web';
import { acaoDoClique, alternar, escolhidasPorOrdem, intervalo, todas, type EstadoDaSelecao } from '../lib/selecaoDeFaixas';
import { destinoDaOrdem, posicaoDeInsercao, ROTULOS_DO_ARRASTO, topoDaInsercao } from '../lib/arrastar';
import type { DiscoveryContext } from '../lib/contextoDaDescoberta';
import type { OrigemDaFila } from '../lib/origemDaFila';
import { flutuante, RAIO_FLUTUANTE, COR, ESP, ESTADO, FONT, LINHA_LISTA, RAIO, TIPO } from './tokens.web';
import { isShowTrackDurationSync } from '../lib/prefs';
import { capaComBarras, molduraSemBarras } from '../lib/modoLimpo';
import { pertoDoFim } from '../lib/grelhaQueCresce';
import { numeroDaDecada } from '../lib/decadas';
import {
  ALTURA_VISIVEL_ESTIMADA, alturaDasLinhas, janelaComALinha, janelaDaTabela, mesmaJanela, scrollParaVer, topoDaLinha, type Janela,
} from '../lib/janelaDaTabela';
import { criarRoda, PROCURAR_DEPOIS_MS, proporcaoComARoda } from '../lib/rodaDoRato';
import { criarPilhaDeCamadas, dentesDaTecla, focoAoTab, teclaNaLista } from '../lib/acessibilidadeDoPc';
import { useDestinos } from '../navigation/destinos';
import { duracaoDoAviso, type TipoDeAviso } from '../lib/avisoDeRemocao';
import { direcaoDoAviso, poseDoVazio } from '../lib/luz';
import { DiscosDoVazio } from '../components/DiscosDoVazio';
import { varrerLuz } from './Luz.web';
// Sem tipos instalados para o react-dom (como no Arrastar.web.tsx).
const { flushSync } = require('react-dom') as { flushSync: <R>(fn: () => R) => R };

/**
 * Largura da coluna de duracao, no cabecalho E na celula.
 *
 * Estava escrita duas vezes com o mesmo numero magico, e tinha de bater certo
 * nas duas. Eram 64, e "DURATION" nao cabia: o `colHead` e mono de 10px com
 * `letterSpacing` 1.5 (uns 60px de texto) mais 8+8 de padding, por isso o
 * cabecalho partia-se em "DURATI / ON".
 */
const LARGURA_DURACAO = 84;

const P = Pressable as any;

/** Referência estável: um Set novo a cada render fazia a tabela redesenhar. */
const EMPTY_KEYS: ReadonlySet<string> = new Set();
/** Nenhuma escolhida nesta lista: o mesmo array, para a tabela não redesenhar à toa. */
const SEM_CHAVES: string[] = [];

/**
 * A paleta antiga, agora derivada dos tokens (tokens.web.ts).
 *
 * As chaves ficam iguais para nao partir os ecras todos de uma vez — o que
 * muda sao os VALORES. Havia tres roxos diferentes a fazer de cor de marca e
 * o simbolo da app nao tem roxo nenhum: e prata fria sobre quase-preto. O
 * destaque passa a ser a luz.
 *
 * Ecras novos devem importar de `tokens.web.ts` diretamente; isto e a ponte.
 */
/**
 * Marca um elemento para o CSS global do PC (ver `casca.web.tsx`).
 *
 * **NUNCA `className`.** O react-native-web desta versão deita fora o
 * `className` de qualquer componente RN -- medido a 20/9 num ecrã de ensaio:
 * o atributo não chega ao DOM, e com ele morreram em silêncio o vidro da
 * janela, o ponto da barra de progresso e as animações todas que eu tinha
 * acabado de escrever. O `dataSet` passa (`data-dt="..."`), e é por isso que
 * os seletores do CSS são `[data-dt~="..."]`.
 *
 * Há um teste que falha se voltar a aparecer um `className` num componente RN,
 * e se uma marca existir só de um dos lados (`scripts/test-animacoes-do-pc.ts`).
 */
export const marcar = (...nomes: string[]) => ({ dataSet: { dt: nomes.filter(Boolean).join(' ') } } as any);
/**
 * O id da música no DOM (`data-yt`), nas linhas e nos cartões: o motor só de
 * áudio do Tauri resolve a que tem o rato parado em cima, antes do clique
 * (`resolverComORato` no motorDeAudio.web.tsx). No Electron ninguém o lê.
 */
export const faixaDoRato = (t: Track): Record<string, string> => (t.source === 'youtube' ? { yt: t.sourceId } : {});

/**
 * A legenda de um botão de ícone (20/10, `desktop/useDicas.web.ts`): o nome que
 * o leitor de ecrã já lia passa a aparecer ao passar o rato ou com o foco do
 * teclado, com o atalho quando há. Vai pelo `dataSet` pela mesma razão do
 * `marcar`, e leva as marcas dele.
 */
export const comDica = (rotulo: string, atalho: string | undefined, ...nomes: string[]) =>
  ({ dataSet: { dt: nomes.join(' '), dica: rotulo, ...(atalho ? { atalho } : {}) } } as any);

export function IconButton({ name, label, onPress, onPressIn, onPressOut, desenho, active = false, danger = false, estrela = false, marca, atalho, foraDoTab = false }: {
  name: keyof typeof Ionicons.glyphMap; label: string; onPress?: () => void; active?: boolean; danger?: boolean;
  /** O atalho do teclado que faz o mesmo, para a legenda ("Space", "Ctrl+→"). */
  atalho?: string;
  /** Para quem reage ao carregar (o coração, `useCoracaoAoCarregar`). */
  onPressIn?: () => void; onPressOut?: () => void;
  /** Um desenho em vez do ícone (o coração animado), com a cor do estado. */
  desenho?: (cor: string) => ReactNode;
  /** Estrelinha ao canto. Só o shuffle a usa, para se distinguir o modo
   * inteligente do normal — sem ela os dois estados ligados eram iguais. */
  estrela?: boolean;
  /**
   * Um caracter no canto, para distinguir dois modos do MESMO botao.
   *
   * Existe pelo repeat: "repetir tudo" e "repetir esta" eram `repeat` e
   * `repeat-outline`, dois icones do Ionicons que a 18px sao praticamente
   * iguais -- o botao tinha dois estados e mostrava um. Um "1" no canto e o
   * que toda a gente ja percebe.
   */
  marca?: string;
  /**
   * Fora do Tab (A5, 31/10): o "…" de uma linha de uma lista, onde a linha é o
   * ponto de Tab e o menu abre com a tecla de menu (ou Shift+F10).
   */
  foraDoTab?: boolean;
}) {
  // Sem quadrado (8/11, o João: "só o png"): nem o fundo do hover nem o do
  // ligado. O rato por cima (ou o foco) acende o ícone; ligado, ele já fica
  // claro e com o desenho do estado (o ponto do shuffle e do repeat, as ondas
  // do Jam, o coração cheio). O foco do teclado continua com o anel por fora.
  const corDoIcone = (aceso: boolean) => danger ? COR.erro : active || aceso ? COR.metalClaro : COR.textoMedio;
  return <P {...comDica(label, atalho, 'premir')} tabIndex={foraDoTab ? -1 : undefined} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onPressIn={onPressIn} onPressOut={onPressOut} style={({ pressed }: any) => [
    ui.iconButton, pressed && ui.pressed,
  ]}>
    {({ hovered, focused }: any) => {
      const cor = corDoIcone(hovered || focused);
      return <>
        {desenho ? desenho(cor) : <StateIcon name={name} size={19} color={cor} />}
        {marca ? <View style={ui.marcaDeModo}><Text style={ui.marcaDeModoTexto}>{marca}</Text></View> : null}
        {estrela ? <View style={{ position: 'absolute', top: 5, right: 5 }}>
          <EstrelaInteligente tamanho={6} />
        </View> : null}
      </>;
    }}
  </P>;
}

/**
 * O interruptor do PC (24/11, a lista "Refinar o PC"): o de metal das Definições, em todo o
 * lado. O `Switch` do RN sem cores vinha no verde-azulado do react-native-web (os do Jam).
 */
export function Interruptor({ value, onValueChange, disabled = false, accessibilityLabel }: {
  value: boolean; onValueChange: (v: boolean) => void; disabled?: boolean; accessibilityLabel?: string;
}) {
  return <Switch value={value} onValueChange={onValueChange} disabled={disabled} accessibilityLabel={accessibilityLabel}
    trackColor={{ false: COR.elevado, true: COR.metalClaro }} thumbColor={COR.fundo} />;
}

/**
 * O nome da página que está atrás no histórico (5/10, `lib/voltarPara.ts`).
 * A casca (`RootNavigator.web.tsx`) dá-o; as páginas só põem o `BotaoVoltar`.
 */
export const RotuloDoVoltar = createContext('Back');

/** "← Search": o voltar de todas as páginas, com o nome do sítio para onde vai. */
export function BotaoVoltar({ onPress }: { onPress: () => void }) {
  const rotulo = useContext(RotuloDoVoltar);
  return <Button secondary icon="arrow-back" onPress={onPress}>{rotulo}</Button>;
}

export function Button({ children, onPress, icon, iconNode, secondary = false, danger = false, disabled = false, ocupado = false, brilho = false, marcado = false }: {
  children: ReactNode; onPress?: () => void; icon?: keyof typeof Ionicons.glyphMap;
  /** Ícone à medida, para marcas que o Ionicons não tem — como o Spotify. */
  iconNode?: ReactNode;
  secondary?: boolean; danger?: boolean; disabled?: boolean;
  /**
   * A operação já começou (guardar, enviar, abrir o Mix): fica a 100 %, com a
   * roda no lugar do ícone e sem segundo clique. Não é o `disabled`, que diz
   * "agora não" -- a 42 % um "Saving…" parecia um clique recusado (20/10, B3).
   */
  ocupado?: boolean;
  /** O gradiente com pontos a cintilar por trás do texto. Só o shuffle
   * inteligente o usa: é o que o distingue do shuffle normal ao lado. */
  brilho?: boolean;
  /** Ligado, mas sem ser a acção principal da página. É o que separa um
   * interruptor aceso de um botão primário — sem isto, um toggle activo tinha
   * de se pintar de primário e passava a competir com o `Play`. */
  marcado?: boolean;
}) {
  const corDoTexto = danger ? COR.erro : secondary ? COR.texto : COR.fundo;
  const noDialogo = useContext(NoDialogo);
  return <P {...marcar('premir')} accessibilityRole="button" accessibilityState={{ disabled: disabled || ocupado, busy: ocupado }}
    disabled={disabled || ocupado} onPress={onPress} style={({ hovered, pressed, focused }: any) => [
    ui.button, secondary && ui.buttonSecondary, marcado && ui.buttonMarcado, danger && ui.buttonDanger,
    noDialogo && ui.buttonNoDialogo, noDialogo && secondary && !marcado && !danger && ui.buttonSecNoDialogo, noDialogo && danger && ui.buttonDangerNoDialogo,
    (hovered || focused) && !ocupado && ui.buttonHover,
    pressed && ui.pressed, disabled && !ocupado && ui.disabled, ocupado && ui.ocupado,
    brilho && { overflow: 'hidden' as const },
  ]}>{brilho ? <BrilhoInteligente /> : null}{ocupado ? <ActivityIndicator size={16} color={corDoTexto} /> : iconNode ?? (icon && <Ionicons name={icon} size={16} color={corDoTexto} />)}<Text style={[ui.buttonText, secondary && ui.buttonTextSec, danger && ui.buttonTextDanger]}>{children}</Text></P>;
}

export const Field = React.forwardRef<any, React.ComponentProps<typeof TextInput> & {
  icon?: keyof typeof Ionicons.glyphMap;
  /** A barra de comando (30/10): em pílula, com o atalho que a abre escrito à direita enquanto está vazia. */
  pilula?: boolean; atalho?: string;
}>(function Field(props, ref) {
  const { icon, style, onSubmitEditing, pilula, atalho, ...rest } = props;
  // Pelo `onKeyPress`: o RNW põe o seu próprio `onKeyDown` por cima e este
  // nunca corria (o Esc não limpava). O Enter não passa por aqui: o RNW já
  // chama o `onSubmitEditing` num campo de uma linha, e chamá-lo também aqui
  // submetia duas vezes.
  const handleKeyDown = (e: any) => {
    // Limpar com Escape, que e o que se carrega sem pensar num campo destes.
    if (e.key === 'Escape' && rest.value) {
      e.preventDefault?.();
      (rest as any).onChangeText?.('');
    }
  };
  // So nas lupas: um X num campo de mensagem nao quer dizer nada, e este
  // componente serve os dois. Aparece so quando ha o que limpar.
  const limpavel = icon === 'search' && !!rest.value && !!(rest as any).onChangeText;
  const noDialogo = useContext(NoDialogo);
  return <View style={[ui.fieldWrap, pilula && ui.fieldPilula, noDialogo && !pilula && ui.fieldNoDialogo]} {...marcar('campo')}>{icon && <Ionicons name={icon} size={18} color={COR.textoFraco} />}<TextInput
    ref={ref} placeholderTextColor={COR.textoFraco} selectionColor={COR.metalClaro} onSubmitEditing={onSubmitEditing} {...(rest as any)} onKeyPress={handleKeyDown} style={[ui.field, style]} />
    {atalho && !rest.value ? <Text style={ui.fieldAtalho} accessibilityElementsHidden importantForAccessibility="no">{atalho}</Text> : null}
    {limpavel && <P accessibilityRole="button" accessibilityLabel="Clear search"
      onPress={() => { (rest as any).onChangeText?.(''); (ref as any)?.current?.focus?.(); }}
      style={({ hovered }: any) => [ui.fieldLimpar, hovered && { backgroundColor: COR.hover }]}>
      <Ionicons name="close" size={14} color={COR.textoFraco} />
    </P>}</View>;
});

/**
 * Quem rolou a página, dito pelo `ContentScroll` ao `Page` que o contém.
 *
 * Por contexto e não por prop: os dois são irmãos na árvore (o `Page` desenha
 * o cabeçalho e recebe o scroll como filho), e passar isto à mão obrigava as
 * doze páginas a reencaminhar um estado que não é delas.
 */
const ContextoDoRolo = React.createContext<((rolado: boolean) => void) | null>(null);

/**
 * O cabeçalho de uma página do PC: título, e por baixo um subtítulo SÓ quando
 * traz um dado ("64 songs", "From Chill") ou explica uma ferramenta.
 *
 * Levava por cima de todos os títulos a sobrancelha "DUOTONE", que a barra de
 * título da janela já diz, e subtítulos que explicavam o óbvio ("Only the
 * tracks you saved with the heart button."). Saíram a 25/9: o título ganha a
 * hierarquia sozinho. `eyebrow` fica para quando disser alguma coisa.
 */
export function Page({ title, subtitle, eyebrow, action, lavagem, children }: {
  title: string; subtitle?: ReactNode; eyebrow?: string; action?: ReactNode; children: ReactNode;
  /**
   * Uma cor que lava o topo da página, a esbater-se para baixo (30/10, a das Liked
   * Songs na maquete: um violeta). Fica atrás do cabeçalho; só cor, sem pedidos.
   */
  lavagem?: string;
}) {
  // Ao rolar, o cabeçalho encolhe e o subtítulo sai, em vez de o título
  // desaparecer pelo topo (preview de 20/9). O conteúdo ganha o espaço.
  const [rolado, setRolado] = useState(false);
  return <View style={ui.page}>
    {lavagem ? <View {...marcar('lavagem', 'fundo-da-pagina')} pointerEvents="none" aria-hidden style={[ui.lavagem, { backgroundImage: `linear-gradient(180deg, ${lavagem}, rgba(6,6,8,0))` } as any]} /> : null}
    {/* O cabeçalho entra por blocos, como as prateleiras (30/10). */}
    <View {...marcar('bloco')} style={[ui.pageHeader, rolado && ui.pageHeaderCurto]}>
      <View style={{ flex: 1 }}>
        {eyebrow ? <Text style={ui.eyebrow}>{eyebrow}</Text> : null}
        <Text style={[ui.title, rolado && ui.tituloCurto]}>{title}</Text>
        {subtitle && <Text style={[ui.subtitle, rolado && ui.subtituloEscondido]}>{subtitle}</Text>}
      </View>
      {action}
    </View>
    <ContextoDoRolo.Provider value={setRolado}>{children}</ContextoDoRolo.Provider>
  </View>;
}

const posicoesDeScroll = new Map<string, number>();

/** Mantém a posição quando uma rota desktop desmonta para abrir o leitor. */
export function ContentScroll({ children, scrollKey, aoChegarAoFim }: {
  children: ReactNode; scrollKey?: string;
  /**
   * Chamado quando falta menos de uma margem para o fim -- é por aqui que uma
   * grelha longa vai montando o resto (ver `lib/grelhaQueCresce.ts`). Dispara
   * também quando o conteúdo muda de tamanho: uma grelha mais curta do que a
   * janela está sempre no fim e nunca receberia um evento de scroll.
   */
  aoChegarAoFim?: () => void;
}) {
  const ref = useRef<any>(null);
  const dizerQueRolou = React.useContext(ContextoDoRolo);
  const rolado = useRef(false);
  const alturaVisivel = useRef(0);
  const ultimoY = useRef(0);
  const restaurado = useRef(!scrollKey);
  useEffect(() => { restaurado.current = !scrollKey; }, [scrollKey]);
  const tentarRestaurar = (alturaConteudo: number) => {
    if (!scrollKey || restaurado.current) return;
    const y = posicoesDeScroll.get(scrollKey) ?? 0;
    // Espera pelo conteúdo real; restaurar enquanto só existe o spinner faz o
    // browser limitar a posição a zero e perder o sítio guardado.
    if (y > 0 && alturaConteudo < y + alturaVisivel.current) return;
    restaurado.current = true;
    // Já, antes do primeiro fotograma (30/10): só no seguinte, a grelha pintava-se no topo e
    // saltava para o sítio -- ao voltar de uma playlist parecia um refresh. O fotograma seguinte
    // repete-o, para o caso de o layout ainda não estar assente.
    ref.current?.scrollTo?.({ y, animated: false });
    requestAnimationFrame(() => ref.current?.scrollTo?.({ y, animated: false }));
  };
  return <ScrollView
    ref={ref}
    {...marcar('rolo-da-pagina')}
    style={{ flex: 1 }}
    contentContainerStyle={ui.scrollContent}
    scrollEventThrottle={100}
    onLayout={(e) => { alturaVisivel.current = e.nativeEvent.layout.height; }}
    onContentSizeChange={(_w, h) => {
      tentarRestaurar(h);
      if (pertoDoFim(ultimoY.current, alturaVisivel.current, h)) aoChegarAoFim?.();
    }}
    onScroll={(e) => {
      const y = e.nativeEvent.contentOffset.y;
      ultimoY.current = y;
      if (scrollKey) posicoesDeScroll.set(scrollKey, y);
      if (pertoDoFim(y, e.nativeEvent.layoutMeasurement.height, e.nativeEvent.contentSize.height)) {
        aoChegarAoFim?.();
      }
      // Só quando MUDA: um `setState` por evento de scroll redesenhava a
      // página inteira a cada pixel.
      const agora = y > 8;
      if (agora !== rolado.current) { rolado.current = agora; dizerQueRolou?.(agora); }
    }}>
    {children}
  </ScrollView>;
}

/**
 * Um vazio (ou uma falha no sítio do conteúdo): os dois discos do símbolo numa
 * pose que sai do ícone (C10, 1/11: `poseDoVazio`), o título e a frase.
 */
export function Empty({ icon, title, body, action }: { icon: keyof typeof Ionicons.glyphMap; title: string; body: string; action?: ReactNode }) {
  return <View style={ui.empty}><DiscosDoVazio pose={poseDoVazio(icon)} /><Text style={ui.emptyTitle}>{title}</Text><Text style={ui.emptyBody}>{body}</Text>{action}</View>;
}

/**
 * Só para o arranque da app, antes de haver sessão: aí não há forma nenhuma do
 * que vem. Uma página que carrega mostra as formas dela (`Carregando.web.tsx`,
 * C10): a roda com "Loading…" numa caixa de altura fixa fazia a página saltar.
 */
export function Loading() { return <View style={ui.loading}><ActivityIndicator color={COR.metalClaro} /><Text style={ui.loadingText}>Loading…</Text></View>; }

export function formatTime(seconds: number | null) {
  if (!seconds) return '—';
  const m = Math.floor(seconds / 60); const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * A capa de uma faixa. Sem `artworkUrl` há quase sempre capa na mesma: uma faixa
 * do YouTube tem a miniatura no próprio id. O quadrado vazio fica para quem não
 * tem nenhuma. Quem a desenha de outra maneira (a dois tons) usa esta.
 */
export function capaDaFaixa(track: Track): string | null {
  return track.artworkUrl
    ?? (track.source === 'youtube' && track.sourceId ? `https://i.ytimg.com/vi/${track.sourceId}/mqdefault.jpg` : null);
}

export function Artwork({ track, size = 44 }: { track: Track; size?: number }) {
  const capa = capaDaFaixa(track);
  if (!capa) return <View style={[ui.artFallback, { width: size, height: size }]}><Ionicons name="musical-note" size={Math.max(16, size * .35)} color={COR.textoFraco} /></View>;
  const quadro = { width: size, height: size, borderRadius: RAIO.ctrl, backgroundColor: COR.elevado };
  // As miniaturas 4:3 do YouTube (`hqdefault` e companhia) trazem o vídeo 16:9
  // lá dentro com duas faixas pretas, que num quadrado se viam por cima e por
  // baixo de cada capa. Amplia-se até o conteúdo encher o quadrado -- a mesma
  // conta do modo limpo. Num canal "- Topic" o que fica é a capa do álbum.
  if (capaComBarras(capa)) {
    const m = molduraSemBarras(size);
    return <View style={[quadro, { overflow: 'hidden' }]}>
      <Image source={{ uri: capa }} style={{ position: 'absolute', width: m.largura, height: m.altura, left: m.esquerda, top: m.topo }} />
    </View>;
  }
  return <Image source={{ uri: capa }} style={quadro} />;
}

/**
 * Prateleira horizontal de capas — a peca que faltava para o desktop ter as
 * recomendacoes que o telemovel ja tinha.
 *
 * A capa e o elemento; o texto e legenda. Numa lista de descoberta ninguem le
 * titulos em coluna, olha para as capas.
 */
/**
 * O carrossel de uma prateleira: setas, arrasto, e saber onde estamos.
 *
 * **A `ScrollView horizontal` sozinha nao chega num computador.** Ela rola,
 * mas o indicador esta escondido, a roda do rato rola a PAGINA (que e
 * vertical) e nao ha nada para agarrar — as faixas que nao cabem no ecra
 * ficavam simplesmente inalcancaveis com um rato. Daqui saem as duas maneiras
 * de la chegar: as setas, que se veem, e o arrasto, que se tenta.
 */
/**
 * Onde uma prateleira pode parar: no começo de cada cartão (24/11, a lista "Refinar o PC").
 * As setas andavam "quase um ecrã" e o arrasto largava em qualquer ponto, e a ponta
 * esquerda ficava com um bocado de capa e de título. O fim da lista também é paragem.
 */
function paragensDaPrateleira(el: HTMLElement): number[] {
  const conteudo = el.firstElementChild as HTMLElement | null;
  const cartoes = conteudo ? (Array.from(conteudo.children) as HTMLElement[]) : [];
  const fim = Math.max(0, el.scrollWidth - el.clientWidth);
  if (!cartoes.length) return [0];
  const base = cartoes[0].offsetLeft;
  return [...cartoes.map((c) => Math.min(fim, c.offsetLeft - base)), fim];
}
const pertoDe = (lista: number[], x: number) => lista.reduce((a, p) => (Math.abs(p - x) < Math.abs(a - x) ? p : a), lista[0]);
const rolarSuave = () => typeof window !== 'undefined' && !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

function useCarrossel() {
  const ref = useRef<any>(null);
  // A lista entra pelo `ref` de chamada, e nao por um `useRef` lido no
  // arranque (1/10). As prateleiras que dependem da rede (Daily mix, Rare finds,
  // as dos amigos, Listen again) montam VAZIAS -- a `Shelf` devolve `null` -- e
  // o carrossel so aparece quando as musicas chegam. Lido no arranque, o
  // elemento ainda nao existia, e nem as setas nem o arrasto ficavam ligados:
  // nao havia maneira de andar para a direita.
  const [no, setNo] = useState<any>(null);
  const ligar = useCallback((n: any) => { ref.current = n; setNo(n); }, []);
  const [podeEsquerda, setPodeEsquerda] = useState(false);
  const [podeDireita, setPodeDireita] = useState(false);
  // Distingue um clique de um arrasto. Sem isto, arrastar a prateleira punha
  // uma musica a tocar quando se largasse em cima de um cartao.
  const arrastou = useRef(false);

  useEffect(() => {
    const el: HTMLElement | null = no?.getScrollableNode?.() ?? no ?? null;
    if (!el || typeof el.addEventListener !== 'function') return;

    const medir = () => {
      setPodeEsquerda(el.scrollLeft > 1);
      setPodeDireita(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    };
    medir();
    // O rolar do trackpad e da roda também pára num cartão (`carrossel` na casca).
    el.setAttribute('data-carrossel', '');

    let aArrastar = false;
    let xInicial = 0;
    let scrollInicial = 0;

    const carregou = (e: PointerEvent) => {
      if (e.button !== 0) return;
      aArrastar = true;
      // Limpar AQUI e nao ao largar: se o arrasto for interrompido (a janela
      // perde o foco, Escape), a flag ficava presa e comia o clique seguinte.
      arrastou.current = false;
      xInicial = e.clientX;
      scrollInicial = el.scrollLeft;
    };
    const moveu = (e: PointerEvent) => {
      if (!aArrastar) return;
      const dx = e.clientX - xInicial;
      if (!arrastou.current && Math.abs(dx) < LIMIAR_ARRASTO_PX) return;
      // A arrastar, a prateleira segue o rato sem saltar de cartão em cartão.
      if (!arrastou.current) el.style.scrollSnapType = 'none';
      arrastou.current = true;
      el.scrollLeft = scrollInicial - dx;
    };
    // Ao largar, vai até ao começo do cartão mais perto, e volta a parar nos cartões.
    let assentar: ReturnType<typeof setTimeout> | null = null;
    const largou = () => {
      const vinhaAArrastar = aArrastar && arrastou.current;
      aArrastar = false;
      if (!vinhaAArrastar) return;
      el.scroll({ left: pertoDe(paragensDaPrateleira(el), el.scrollLeft), behavior: rolarSuave() ? 'smooth' : 'auto' });
      if (assentar) clearTimeout(assentar);
      assentar = setTimeout(() => { el.style.scrollSnapType = ''; }, 450);
    };
    // Na fase de CAPTURA, para chegar antes do React: um arrasto que acaba em
    // cima de um cartao nao pode contar como carregar nele.
    const clicou = (e: MouseEvent) => {
      if (!arrastou.current) return;
      e.preventDefault();
      e.stopPropagation();
    };

    el.addEventListener('scroll', medir, { passive: true });
    el.addEventListener('pointerdown', carregou);
    window.addEventListener('pointermove', moveu);
    window.addEventListener('pointerup', largou);
    el.addEventListener('click', clicou, true);
    const observador = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(medir) : null;
    observador?.observe(el);
    // E o conteudo: chegarem mais cartoes alarga-o sem mudar a janela, e sem
    // isto a seta da direita so acendia ao redimensionar.
    const conteudo = el.firstElementChild;
    if (conteudo) observador?.observe(conteudo);

    return () => {
      if (assentar) clearTimeout(assentar);
      el.removeEventListener('scroll', medir);
      el.removeEventListener('pointerdown', carregou);
      window.removeEventListener('pointermove', moveu);
      window.removeEventListener('pointerup', largou);
      el.removeEventListener('click', clicou, true);
      observador?.disconnect();
    };
  }, [no]);

  const deslizar = (sentido: 1 | -1) => {
    const bruto = ref.current;
    const el: HTMLElement | null = bruto?.getScrollableNode?.() ?? bruto ?? null;
    if (!el) return;
    // Quase um ecra de cada vez, deixando um cartao a espreitar — e assim que
    // se percebe que a lista continua. Desde 24/11 pára no começo de um cartão: o
    // último que cabe nesse salto (a andar para trás, o primeiro), e sempre pelo
    // menos um cartão de cada vez.
    const salto = Math.max(200, el.clientWidth - 168);
    const destino = el.scrollLeft + sentido * salto;
    const paragens = paragensDaPrateleira(el).filter((p) => (sentido === 1 ? p > el.scrollLeft + 1 : p < el.scrollLeft - 1));
    if (!paragens.length) return;
    const alvo = sentido === 1
      ? Math.max(...paragens.filter((p) => p <= destino), Math.min(...paragens))
      : Math.min(...paragens.filter((p) => p >= destino), Math.max(...paragens));
    // `scroll`, e nao `scrollTo` (3/12): o react-native-web troca o `scrollTo` do
    // elemento pelo dele, que le `{ x, y }` e ignora o `left` -- as setas mandavam a
    // prateleira sempre para o comeco (o Joao: "as setas nao funcionam, so arrastar").
    el.scroll({ left: alvo, behavior: rolarSuave() ? 'smooth' : 'auto' });
  };

  return { ref: ligar, podeEsquerda, podeDireita, deslizar, arrastou };
}

function SetaDaPrateleira({ sentido, activa, aoCarregar }: {
  sentido: 1 | -1; activa: boolean; aoCarregar: () => void;
}) {
  return <P
    accessibilityLabel={sentido === 1 ? 'Show more' : 'Show previous'}
    disabled={!activa}
    onPress={aoCarregar}
    style={({ hovered }: any) => [ui.shelfSeta, !activa && ui.shelfSetaInactiva, hovered && activa && ui.shelfSetaHover]}>
    <Ionicons name={sentido === 1 ? 'chevron-forward' : 'chevron-back'} size={15}
      color={activa ? COR.texto : COR.textoFraco} />
  </P>;
}

/**
 * Duas ou três vistas da mesma página, lado a lado ("Discover | Songs of the
 * day"). É o mesmo comprimido do telemóvel, com os tokens do PC.
 */
export function Separadores<T extends string>({ opcoes, valor, aoMudar }: {
  opcoes: readonly (readonly [T, string])[]; valor: T; aoMudar: (v: T) => void;
}) {
  // A pílula DESLIZA de um separador para o outro em vez de acender no novo e
  // apagar no velho. Para isso é preciso saber onde eles estão: cada um diz a
  // sua posição no `onLayout`, e a pílula é uma vista à parte por baixo deles.
  // Sem medidas ainda (primeira renderização), não se desenha nada -- uma
  // pílula em 0,0 a saltar para o sítio certo era pior do que não a ter.
  const [medidas, setMedidas] = useState<Record<string, { x: number; largura: number }>>({});
  const aqui = medidas[valor];
  return <View accessibilityRole={'tablist' as any} style={ui.separadores}>
    {aqui ? <View pointerEvents="none" {...marcar('desliza')}
      style={[ui.separadorPilula, { width: aqui.largura, transform: [{ translateX: aqui.x }] }]} /> : null}
    {opcoes.map(([v, rotulo]) => {
      const activo = v === valor;
      return <P key={v} accessibilityRole="tab" accessibilityState={{ selected: activo }} onPress={() => aoMudar(v)}
        onLayout={(e: any) => {
          const { x, width } = e.nativeEvent.layout;
          setMedidas((m) => (m[v]?.x === x && m[v]?.largura === width ? m : { ...m, [v]: { x, largura: width } }));
        }}
        style={({ hovered }: any) => [ui.separador, !activo && hovered && ui.separadorHover]}>
        <Text style={[ui.separadorTexto, activo && ui.separadorTextoActivo]}>{rotulo}</Text>
      </P>;
    })}
  </View>;
}

/** O anel dos 15 s à volta do auscultador: 2πr com r = 11. */
export const ANEL_DO_REFRAO = 69.1;

/**
 * O auscultador do refrão primeiro (25/10, João: "ao dar hover aparece lá o
 * simbolozinho, pequeninho, subtil"; `state/refrao.ts`). No canto da capa, e
 * quem o mostra é o CSS (`refrao` na casca): só com o rato no cartão, e
 * sempre enquanto é a pré-escuta dele -- a preparar, ou a soar com o anel a
 * contar os 15 s. Carregar nele ouve o refrão por cima do que estiver a
 * tocar; carregar no resto do cartão toca a música normal.
 */
function BotaoDoRefrao({ track }: { track: Track }) {
  const meu = useRefrao((s) => s.faixa?.sourceId === track.sourceId);
  const aSoar = useRefrao((s) => s.faixa?.sourceId === track.sourceId && s.ate != null);
  if (!temRefrao(track)) return null;
  const marcas = aSoar ? marcar('refrao', 'refrao-meu', 'refrao-a-soar') : meu ? marcar('refrao', 'refrao-meu') : marcar('refrao');
  return <P
    accessibilityRole="button"
    accessibilityLabel={meu ? 'Stop chorus preview' : 'Play chorus preview'}
    // As marcas e a dica do PC ("Preview chorus") no mesmo `dataSet`.
    dataSet={{ ...marcas.dataSet, dica: meu ? 'Stop preview' : 'Preview chorus' }}
    // Não começa a arrastar a música, nem é o clique do cartão.
    onPointerDown={((e: any) => e.stopPropagation()) as any}
    onPress={(e: any) => { e?.stopPropagation?.(); ouvirRefrao(track); }}
    style={ui.refrao}>
    {aSoar ? <svg width={26} height={26} viewBox="0 0 26 26" data-dt="refrao-anel"
      style={{ position: 'absolute', left: 0, top: 0, transform: 'rotate(-90deg)', pointerEvents: 'none' }}>
      <circle cx={13} cy={13} r={11} fill="none" stroke={COR.texto} strokeWidth={1.5} strokeLinecap="round"
        strokeDasharray={ANEL_DO_REFRAO} />
    </svg> : null}
    <Ionicons name={meu ? 'stop' : 'headset-outline'} size={meu ? 9 : 13} color={COR.texto} />
  </P>;
}

/**
 * O play que sobe no canto de um cartão (30/10, da maquete `docs/pc-elevar-maquete.html`):
 * invisível e um pouco abaixo, e com o rato no cartão (ou o foco lá dentro) sobe e acende
 * (CSS, `play-cartao`). Sem `aoTocar` é só o convite: o cartão inteiro já toca (uma
 * prateleira de músicas). Com `aoTocar` é um botão a sério, para um cartão que ABRE
 * (um artista, uma mistura): não começa a arrastar nem abre o cartão.
 */
export function PlayDoCartao({ aoTocar, rotulo, lado = 'direita', tamanho = 36 }: {
  aoTocar?: () => void; rotulo?: string; lado?: 'direita' | 'esquerda'; tamanho?: number;
}) {
  const estilo = { position: 'absolute', bottom: 8, [lado === 'direita' ? 'right' : 'left']: 8, width: tamanho, height: tamanho, borderRadius: tamanho / 2,
    backgroundColor: COR.texto, alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 20px rgba(0,0,0,.45)', zIndex: 6 } as any;
  const icone = <Ionicons name="play" size={Math.round(tamanho * 0.44)} color={COR.fundo} style={{ marginLeft: 2 }} />;
  if (!aoTocar) return <View {...marcar('play-cartao')} pointerEvents="none" aria-hidden style={estilo}>{icone}</View>;
  return <P {...marcar('play-cartao')} accessibilityRole="button" accessibilityLabel={rotulo ?? 'Play'} style={estilo}
    onPointerDown={((e: any) => e.stopPropagation()) as any}
    onPress={(e: any) => { e?.stopPropagation?.(); aoTocar(); }}>{icone}</P>;
}

/**
 * O cartão de uma mistura (30/10, "Your styles" e as outras da maquete): um cartão de
 * cor, com o nome grande, três capas em círculos que se sobrepõem e o play que sobe. A cor é
 * a da primeira capa dele (`useCorDoAmbiente`, a mesma do iPhone: lê-se uma vez e fica
 * em memória). Abrir é o clique no cartão; tocar é o play.
 */
function CartaoDeMistura({ m, escolhido, arrastou, aoAbrir, aoMenu, aoTocar, decada = false }: {
  /** Uma década (30/10): o nome é um número grande só em contorno, que se enche com o rato. */
  decada?: boolean;
  m: { id: string; nome: string; faixas: Track[] }; escolhido: boolean; arrastou: { current: boolean };
  aoAbrir: (m: { id: string; nome: string }) => void; aoMenu?: (m: { id: string; nome: string }, e: any) => void; aoTocar?: (m: { id: string; nome: string; faixas: Track[] }) => void;
}) {
  const cor = useCorDoAmbiente(m.faixas[0]?.artworkUrl ?? null) ?? '#3a3a46';
  const capas = m.faixas.map((t) => t.artworkUrl).filter((u, i, l): u is string => !!u && l.indexOf(u) === i).slice(0, 3);
  return <P {...marcar('cartao', ...(escolhido ? ['com-menu'] : []))}
    onPress={() => { if (arrastou.current) return; aoAbrir(m); }}
    onContextMenu={((e: any) => { if (!aoMenu) return; e.preventDefault(); aoMenu(m, e); }) as any}
    style={({ hovered, pressed }: any) => [ui.cartaoDeMistura,
      { backgroundImage: `linear-gradient(135deg, color-mix(in oklab, ${cor} 58%, #060608), color-mix(in oklab, ${cor} 14%, #060608))` } as any,
      hovered && ui.shelfCardHover, pressed && ui.pressed]}>
    <Text style={ui.misturaEtiqueta}>MIX · {m.faixas.length} {m.faixas.length === 1 ? 'SONG' : 'SONGS'}</Text>
    <Text numberOfLines={decada ? 1 : 2} {...(decada ? marcar('decada-nome') : {})} style={decada ? ui.misturaDecada : ui.misturaNome}>{decada ? numeroDaDecada(m.nome) : m.nome}</Text>
    <View style={{ flex: 1 }} />
    <View style={ui.misturaPilha}>
      {capas.map((u, i) => <Image key={u} source={{ uri: u }} style={[ui.misturaCirculo, i > 0 && { marginLeft: -14 }]} resizeMode="cover" />)}
    </View>
    {aoTocar ? <PlayDoCartao aoTocar={() => aoTocar(m)} rotulo={`Play ${m.nome}`} /> : null}
  </P>;
}

/** O lado mínimo de uma capa na grelha; o real estica para a linha acabar na borda. */
const CAPA_MINIMA_DA_GRELHA = 150;

export function Shelf({ titulo, nota, tracks, onPlay, onMore, selo, contexto, grelha, capa, lado: ladoDoCarrossel = 148 }: {
  titulo: string; nota?: string; tracks: Track[];
  onPlay: (track: Track, fila: Track[], discoveryContext?: DiscoveryContext, origem?: OrigemDaFila) => void; onMore?: (track: Track, discoveryContext?: DiscoveryContext, origem?: { de?: OrigemDaFila }) => void;
  /** Uma etiqueta por cima de cada capa ("New to you"). Só onde é uma promessa cumprida. */
  selo?: string;
  contexto?: (track:Track)=>DiscoveryContext;
  /**
   * A prateleira principal em GRELHA, e não em carrossel: todas as faixas à
   * vista, em linhas de capas que enchem a largura.
   *
   * Uma página de descoberta vive de haver muito por onde escolher (o João, a
   * 18/9: "quero que os users tenham muita seleção disponível"), e num
   * carrossel quase tudo fica escondido atrás de uma seta. A 1920x1080 são nove
   * capas por linha. Mudar a forma da primeira prateleira é também o que diz
   * "isto aqui é outra coisa" -- a decisão que o telemóvel já tinha tomado com
   * a lista do `renderRecommendationSection`.
   */
  grelha?: boolean;
  /**
   * Como se desenha a capa de cada faixa da grelha (30/10): a Home põe-na a dois
   * tons nas descobertas (`CapaDuotone`), e quem vem do ficheiro do componente
   * é que sabe isso -- daqui não se importa, porque o `duotone.web` importa isto.
   */
  capa?: (track: Track, lado: number) => ReactNode;
  /** O lado das capas do CARROSSEL (30/10): a Home põe a descoberta num carrossel de capas grandes, em vez de uma parede de quadrados iguais. */
  lado?: number;
}) {
  const { ref, podeEsquerda, podeDireita, deslizar, arrastou } = useCarrossel();
  const [larguraDaGrelha, setLarguraDaGrelha] = useState(0);
  if (!tracks.length) return null;
  const rola = podeEsquerda || podeDireita;
  if (grelha) {
    // Quantas cabem com o lado mínimo, e depois o lado estica para a linha
    // acabar na borda -- sem sobra à direita a qualquer largura.
    const colunas = larguraDaGrelha > 0
      ? Math.max(2, Math.floor((larguraDaGrelha + ESP.lg) / (CAPA_MINIMA_DA_GRELHA + ESP.lg)))
      : 8;
    const lado = larguraDaGrelha > 0
      ? Math.floor((larguraDaGrelha - ESP.lg * (colunas - 1)) / colunas)
      : CAPA_MINIMA_DA_GRELHA;
    return <View {...marcar('bloco')} style={{ marginBottom: ESP.xxl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESP.md, marginBottom: ESP.md }}>
        <Text style={ui.shelfTitle}>{titulo}</Text>
        {nota ? <Text style={ui.shelfNota}>{nota}</Text> : null}
      </View>
      <View style={ui.grelhaDeCapas} onLayout={(e) => setLarguraDaGrelha(e.nativeEvent.layout.width)}>
        {tracks.map((t) => (
          <P key={`${t.source}:${t.sourceId}`}
            dataSet={{ ...marcar('cartao').dataSet, ...faixaDoRato(t) }}
            onPointerDown={((e: any) => comecarArrasto(e, t)) as any}
            onPress={() => onPlay(t, tracks, contexto?.(t), { tipo: 'prateleira', nome: titulo })}
            onContextMenu={((e: any) => { e.preventDefault(); onMore?.(t, contexto?.(t), { de: { tipo: 'prateleira', nome: titulo } }); }) as any}
            style={({ hovered, pressed }: any) => [ui.shelfCard, { width: lado }, hovered && ui.shelfCardHover, pressed && ui.pressed]}>
            <View>
              {capa ? capa(t, lado) : <Artwork track={t} size={lado} />}
              {selo ? <View style={ui.shelfSelo} pointerEvents="none"><Text style={ui.shelfSeloTexto}>{selo}</Text></View> : null}
              <BotaoDoRefrao track={t} />
              <PlayDoCartao lado="esquerda" />
            </View>
            <Text numberOfLines={1} style={ui.shelfCardTitle}>{tituloDaFaixa(t)}</Text>
            <Text numberOfLines={1} style={ui.shelfCardArtista}>{displayArtist(t)}</Text>
          </P>
        ))}
      </View>
    </View>;
  }
  return <View {...marcar('bloco')} style={{ marginBottom: ESP.xxl }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESP.md, marginBottom: ESP.md }}>
      <Text style={ui.shelfTitle}>{titulo}</Text>
      {nota ? <Text style={ui.shelfNota}>{nota}</Text> : null}
      {/* As setas ficam ao pe do titulo e nao sobrepostas aos cartoes: por cima
          tapavam capas, e so aparecerem a passagem do rato e precisamente o que
          torna um carrossel dificil de descobrir. Ficam SEMPRE visiveis quando
          ha mais para ver, e apagadas na ponta onde ja nao da para andar. */}
      <View style={{ flex: 1 }} />
      {rola ? (
        <View style={{ flexDirection: 'row', gap: ESP.sm }}>
          <SetaDaPrateleira sentido={-1} activa={podeEsquerda} aoCarregar={() => deslizar(-1)} />
          <SetaDaPrateleira sentido={1} activa={podeDireita} aoCarregar={() => deslizar(1)} />
        </View>
      ) : null}
    </View>
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: ESP.lg, paddingRight: ESP.xxxl }}>
      {tracks.map((t) => (
        <P key={`${t.source}:${t.sourceId}`}
          dataSet={{ ...marcar('cartao').dataSet, ...faixaDoRato(t) }}
          // Num carrossel, puxar para o lado desliza-o: a música só se pega puxando para cima ou para baixo.
          onPointerDown={((e: any) => comecarArrasto(e, t, {}, { soVertical: true })) as any}
          onPress={() => { if (arrastou.current) return; onPlay(t, tracks, contexto?.(t), { tipo: 'prateleira', nome: titulo }); }}
          onContextMenu={((e: any) => { e.preventDefault(); onMore?.(t, contexto?.(t), { de: { tipo: 'prateleira', nome: titulo } }); }) as any}
          style={({ hovered, pressed }: any) => [ui.shelfCard, { width: ladoDoCarrossel }, hovered && ui.shelfCardHover, pressed && ui.pressed]}>
          <View>
            {capa ? capa(t, ladoDoCarrossel) : <Artwork track={t} size={ladoDoCarrossel} />}
            {selo ? <View style={ui.shelfSelo} pointerEvents="none"><Text style={ui.shelfSeloTexto}>{selo}</Text></View> : null}
            <BotaoDoRefrao track={t} />
            <PlayDoCartao lado="esquerda" />
          </View>
          <Text numberOfLines={1} style={ui.shelfCardTitle}>{tituloDaFaixa(t)}</Text>
          <Text numberOfLines={1} style={ui.shelfCardArtista}>{displayArtist(t)}</Text>
        </P>
      ))}
    </ScrollView>
  </View>;
}

/**
 * "New releases" (10/10, `state/novosLancamentos.ts`): o mesmo carrossel da
 * `Shelf`, com capas de álbuns. O clique abre a pré-visualização do álbum (a
 * mesma da página do artista); os novos levam "New". O clique direito abre
 * o menu de um lançamento (20/10, `lib/menuDoLancamento.ts`): não fazia nada.
 */
export function ShelfDeLancamentos({ titulo, nota, itens, onOpen, onMenu }: {
  titulo: string; nota?: string;
  itens: { id: string; titulo: string; legenda: string; capa: string | null; novo: boolean }[];
  onOpen: (id: string) => void;
  onMenu?: (id: string, evento: any) => void;
}) {
  const { ref, podeEsquerda, podeDireita, deslizar, arrastou } = useCarrossel();
  if (!itens.length) return null;
  const rola = podeEsquerda || podeDireita;
  return <View {...marcar('bloco')} style={{ marginBottom: ESP.xxl }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESP.md, marginBottom: ESP.md }}>
      <Text style={ui.shelfTitle}>{titulo}</Text>
      {nota ? <Text style={ui.shelfNota}>{nota}</Text> : null}
      <View style={{ flex: 1 }} />
      {rola ? (
        <View style={{ flexDirection: 'row', gap: ESP.sm }}>
          <SetaDaPrateleira sentido={-1} activa={podeEsquerda} aoCarregar={() => deslizar(-1)} />
          <SetaDaPrateleira sentido={1} activa={podeDireita} aoCarregar={() => deslizar(1)} />
        </View>
      ) : null}
    </View>
    <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: ESP.lg, paddingRight: ESP.xxxl }}>
      {itens.map((it) => (
        <P key={it.id}
          {...marcar('cartao')}
          accessibilityRole="button"
          accessibilityLabel={`${it.novo ? 'New. ' : ''}${it.titulo}, ${it.legenda}`}
          onPress={() => { if (!arrastou.current) onOpen(it.id); }}
          onContextMenu={((e: any) => { if (!onMenu) return; e.preventDefault(); onMenu(it.id, e); }) as any}
          style={({ hovered, pressed }: any) => [ui.shelfCard, hovered && ui.shelfCardHover, pressed && ui.pressed]}>
          <View>
            {it.capa
              ? <Image source={{ uri: it.capa }} style={{ width: 148, height: 148, borderRadius: RAIO.cartao, backgroundColor: COR.metalSuave }} />
              : <View style={{ width: 148, height: 148, borderRadius: RAIO.cartao, backgroundColor: COR.metalSuave, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="disc-outline" size={34} color={COR.textoFraco} /></View>}
            {it.novo ? <View style={ui.shelfSelo} pointerEvents="none"><Text style={ui.shelfSeloTexto}>New</Text></View> : null}
          </View>
          <Text numberOfLines={1} style={ui.shelfCardTitle}>{it.titulo}</Text>
          <Text numberOfLines={1} style={ui.shelfCardArtista}>{it.legenda}</Text>
        </P>
      ))}
    </ScrollView>
  </View>;
}

/**
 * Uma prateleira de MISTURAS -- estilos, radios, decadas, playlists.
 *
 * O mesmo carrossel da `Shelf` aqui em cima, com as mesmas setas e o mesmo
 * arrasto: o que muda e o cartao. Uma mistura nao tem capa propria, por isso
 * leva o mosaico de quatro que o telemovel ja usa (ver o `renderPrateleiraDeMisturas`
 * no `SearchScreen`) -- uma capa so seria a de uma musica a fingir que
 * representa vinte e cinco.
 *
 * O clique ABRE, nao toca. Uma mistura e uma lista, e uma lista abre-se; o
 * `onPlay` fica para quem quiser tocar a coisa inteira a partir de dentro.
 */
export function PrateleiraDeMisturas({ titulo, nota, misturas, aoAbrir, aoMenu, aoTocar, escolhido, variante }: {
  titulo: string; nota?: string;
  misturas: readonly { id: string; nome: string; faixas: Track[] }[];
  aoAbrir: (mistura: { id: string; nome: string }) => void;
  /** O botão direito num cartão (24/10): o menu de uma mistura. */
  aoMenu?: (mistura: { id: string; nome: string }, e: any) => void;
  /** `decada`: os nomes são números grandes em contorno (30/10). */
  variante?: 'decada';
  /** O play do cartão (30/10): toca a mistura. Sem ele, o cartão só abre. */
  aoTocar?: (mistura: { id: string; nome: string; faixas: Track[] }) => void;
  /** O id com o menu aberto: o cartão fica levantado. */
  escolhido?: string | null;
}) {
  const { ref, podeEsquerda, podeDireita, deslizar, arrastou } = useCarrossel();
  if (!misturas.length) return null;
  const rola = podeEsquerda || podeDireita;
  return <View {...marcar('bloco')} style={{ marginBottom: ESP.xxl }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESP.md, marginBottom: ESP.md }}>
      <Text style={ui.shelfTitle}>{titulo}</Text>
      {nota ? <Text style={ui.shelfNota}>{nota}</Text> : null}
      <View style={{ flex: 1 }} />
      {rola ? (
        <View style={{ flexDirection: 'row', gap: ESP.sm }}>
          <SetaDaPrateleira sentido={-1} activa={podeEsquerda} aoCarregar={() => deslizar(-1)} />
          <SetaDaPrateleira sentido={1} activa={podeDireita} aoCarregar={() => deslizar(1)} />
        </View>
      ) : null}
    </View>
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: ESP.lg, paddingRight: ESP.xxxl }}>
      {misturas.map((m) => (
        <CartaoDeMistura key={m.id} decada={variante === 'decada'} m={m} escolhido={escolhido === m.id} arrastou={arrastou} aoAbrir={aoAbrir} aoMenu={aoMenu} aoTocar={aoTocar} />
      ))}
    </ScrollView>
  </View>;
}

/**
 * Arrastar uma barra de progresso, e procurar SÓ ao largar.
 *
 * Procurava a cada `mousemove`: no IFrame do YouTube era um seek por cada
 * pixel, e dentro de um Jam cada um era um `procurar` ao servidor -- a sala
 * inteira saltava enquanto alguém arrastava. Enquanto se arrasta, `arrasto`
 * diz a proporção debaixo do rato, para a barra e o tempo mostrarem onde vai
 * ficar; ao largar há um seek e um só. Serve a barra do leitor e o modo limpo.
 */
export function useProcurarAoLargar(): { arrasto: number | null; comecar: (evento: any) => void; rodar: (evento: any) => void; teclar: (evento: any) => void } {
  const [arrasto, setArrasto] = useState<number | null>(null);
  // A roda do rato (10/10, lib/rodaDoRato.ts): 5 s por dente. Mostra onde vai
  // ficar enquanto roda e procura UMA vez, quando a roda pára -- num Jam cada
  // seek é um pedido ao servidor, como no arrasto.
  const roda = useRef(criarRoda()).current;
  const daRoda = useRef<{ proporcao: number; relogio: ReturnType<typeof setTimeout> | null }>({ proporcao: 0, relogio: null });
  useEffect(() => () => { if (daRoda.current.relogio) clearTimeout(daRoda.current.relogio); }, []);
  /** Mostra onde vai ficar e procura UMA vez, quando se para de mexer. */
  const procurarDepois = (proporcao: number) => {
    const r = daRoda.current;
    r.proporcao = proporcao;
    setArrasto(proporcao);
    if (r.relogio) clearTimeout(r.relogio);
    r.relogio = setTimeout(() => {
      r.relogio = null;
      const { durationMs: d, seekTo } = usePlayer.getState();
      void seekTo(r.proporcao * d);
      setArrasto(null);
    }, PROCURAR_DEPOIS_MS);
  };
  const andar = (dentes: number) => {
    const { durationMs, positionMs } = usePlayer.getState();
    if (!dentes || !(durationMs > 0)) return;
    const r = daRoda.current;
    const partida = r.relogio ? r.proporcao : Math.min(1, positionMs / durationMs);
    procurarDepois(proporcaoComARoda(partida, dentes, durationMs));
  };
  const rodar = (evento: any) => {
    andar(roda(evento.deltaY ?? evento.nativeEvent?.deltaY, evento.deltaMode ?? evento.nativeEvent?.deltaMode));
  };
  // As setas na barra com o foco (20/10, lib/acessibilidadeDoPc.ts): os mesmos
  // dentes da roda, e o mesmo seek único no fim -- carregar dez vezes na seta
  // dentro de um Jam não podem ser dez pedidos ao servidor. O End não salta
  // para o fim: isso acabava a música por engano.
  const teclar = (evento: any) => {
    const t = dentesDaTecla(evento.key, !!evento.shiftKey);
    if (t === null || t === 'fim') return;
    evento.preventDefault?.();
    if (t === 'inicio') { if (usePlayer.getState().durationMs > 0) procurarDepois(0); return; }
    andar(t);
  };
  const comecar = (evento: any) => {
    evento.preventDefault?.();
    const alvo = evento.currentTarget;
    let ultimo = 0;
    const proporcao = (e: any) => {
      const r = alvo.getBoundingClientRect();
      const x = e.clientX ?? e.touches?.[0]?.clientX ?? e.changedTouches?.[0]?.clientX;
      if (x === undefined || !r.width) return null;
      return Math.min(1, Math.max(0, (x - r.left) / r.width));
    };
    const mover = (e: any) => {
      const r = proporcao(e);
      if (r === null) return;
      ultimo = r;
      setArrasto(r);
    };
    const largar = (e: any) => {
      window.removeEventListener('mousemove', mover);
      window.removeEventListener('mouseup', largar);
      window.removeEventListener('touchmove', mover);
      window.removeEventListener('touchend', largar);
      const r = proporcao(e) ?? ultimo;
      const { durationMs, seekTo } = usePlayer.getState();
      void seekTo(r * durationMs);
      setArrasto(null);
    };
    mover(evento);
    window.addEventListener('mousemove', mover);
    window.addEventListener('mouseup', largar);
    window.addEventListener('touchmove', mover);
    window.addEventListener('touchend', largar);
  };
  return { arrasto, comecar, rodar, teclar };
}

/**
 * O artista numa coluna, e o nome leva à página dele -- como o nome no leitor.
 * Sem artista ("Unknown artist") não é link nenhum, como no Now Playing.
 * O realce do hover é CSS (`artista`): um `hovered` do RNW aqui dentro fazia a
 * linha perder o dela (ver o CLAUDE.md, "O movimento do PC").
 */
function ArtistaDaLinha({ track }: { track: Track }) {
  return <View style={ui.colunaDoArtista}>
    <ArtistasLigados nome={displayArtist(track)} nomes={artistasDaFaixa(track)} canal={canalParaMostrar(track)} style={ui.trackSource} />
  </View>;
}

/**
 * Os artistas no sítio do artista, cada um a levar à página dele (30/11, o
 * João): "DaBoii, OHGEESY, Fenix Flexin" era um link só, para uma página dos
 * três com a única música que têm juntos. Os nomes vêm do `artistasDoNome`
 * (que não parte o "Tyler, The Creator"); cada um é um `Text` com `onPress`
 * dentro de uma linha só, e o RNW para o clique nele (a linha não toca). Sem
 * artista ("Unknown artist") não é link nenhum. O realce de cada nome é CSS:
 * `artista` dentro de uma linha, `artista-ligado` fora delas (`foraDaLinha`).
 */
export function ArtistasLigados({ nome, nomes: daFaixa, canal = null, style, foraDaLinha = false, numberOfLines = 1, aoAbrir, aoEntrar, aoSair }: {
  nome: string;
  /** Todos os artistas da faixa (`artistasDaFaixa`, 1/12); sem eles, os do `nome`. */
  nomes?: readonly string[];
  /**
   * Quem pôs o vídeo, quando não é o artista (1/12, o B2; `canalParaMostrar`):
   * "· via <canal>", e o nome abre a página do canal (os uploads dele, só música).
   */
  canal?: CanalDoVideo | null;
  style?: any;
  foraDaLinha?: boolean;
  numberOfLines?: number;
  /** Por omissão vai à página pelo `useDestinos`. */
  aoAbrir?: (nome: string) => void;
  aoEntrar?: () => void;
  aoSair?: () => void;
}) {
  const { irPara } = useDestinos();
  const temArtista = !!nome && nome !== 'Unknown artist';
  if (!temArtista) return <Text numberOfLines={numberOfLines} style={style}>{nome}</Text>;
  const abrir = aoAbrir ?? ((n: string) => irPara({ tipo: 'artista', nome: n }));
  const nomes = daFaixa?.length ? daFaixa : artistasDoNome(nome);
  const uploads = canal ? listaDeUploads(canal.id) : null;
  return <Text numberOfLines={numberOfLines} style={style}>
    {nomes.map((n, i) => <React.Fragment key={`${i}:${n}`}>
      {i > 0 ? ', ' : null}
      <Text accessibilityRole="link" accessibilityLabel={`View ${n}`} onPress={() => abrir(n)}
        {...({ onMouseEnter: aoEntrar, onMouseLeave: aoSair } as any)} {...marcar(foraDaLinha ? 'artista-ligado' : 'artista')}>{n}</Text>
    </React.Fragment>)}
    {canal && uploads ? <>
      <Text style={{ opacity: 0.75 }}>{' · via '}</Text>
      <Text accessibilityRole="link" accessibilityLabel={`Go to channel, ${canal.nome}`}
        onPress={() => irPara({ tipo: 'disco', id: uploads, titulo: canal.nome, formato: 'Channel' })}
        {...marcar(foraDaLinha ? 'artista-ligado' : 'artista')}>{canal.nome}</Text>
    </> : null}
  </Text>;
}

/** As colunas por que uma tabela se pode ordenar carregando no cabeçalho. */
export type ColunaOrdenavel = 'title' | 'artist' | 'duration';

/** A partir desta largura o artista ganha coluna própria (e deixa de ir por baixo do título). */
const LARGURA_PARA_COLUNA_DO_ARTISTA = 760;

/**
 * O título de uma coluna. Com `aoOrdenar`, carrega-se nele para ordenar; outra
 * vez, e volta à ordem da lista. A coluna ativa diz-se pela cor e por uma seta.
 */
function CabecaDeColuna({ rotulo, estilo, ativa, aoOrdenar, alinhar }: {
  rotulo: string; estilo: any; ativa?: boolean; aoOrdenar?: () => void; alinhar?: 'right';
}) {
  if (!aoOrdenar) return <Text numberOfLines={1} style={[ui.colHead, estilo, alinhar && { textAlign: alinhar }]}>{rotulo}</Text>;
  return <P onPress={aoOrdenar} accessibilityRole="button"
    accessibilityLabel={ativa ? `Sorted by ${rotulo.toLowerCase()}. Restore the list order` : `Sort by ${rotulo.toLowerCase()}`}
    style={[estilo, { flexDirection: 'row', alignItems: 'center', justifyContent: alinhar === 'right' ? 'flex-end' : 'flex-start', gap: 4, cursor: 'pointer' } as any]}
    {...marcar('premir')}>
    <Text numberOfLines={1} style={[ui.colHead, ativa && { color: COR.texto }, { paddingHorizontal: 0 }]}>{rotulo}</Text>
    {ativa ? <Ionicons name="chevron-down" size={11} color={COR.texto} /> : null}
  </P>;
}

/**
 * As barrinhas da faixa que toca, no lugar do número. Param com a música em
 * pausa (27/9: continuavam a mexer-se). Componente à parte para só ELAS
 * redesenharem ao tocar/pausar, e não a tabela inteira.
 */
function BarrasATocar() {
  const aTocar = usePlayer((st) => st.isPlaying);
  return <View style={ui.barrasATocar} {...(aTocar ? marcar('barras') : marcar('barras', 'parado'))}>
    <View style={ui.barraATocar} {...marcar('barra')} />
    <View style={ui.barraATocar} {...marcar('barra')} />
    <View style={ui.barraATocar} {...marcar('barra')} />
  </View>;
}

/** As linhas da tabela (`marcar('fila')`) dentro do destino. */
function linhasDaTabela(no: HTMLElement): DOMRect[] {
  return Array.from(no.querySelectorAll('[data-dt~="fila"]')).map((l) => (l as HTMLElement).getBoundingClientRect());
}

/**
 * Reordenar na própria lista: só aceita uma música que veio desta lista (`lista`).
 * As linhas montadas são só as da janela (7/11): `primeira` diz quantas ficaram
 * de fora em cima, para o lugar ser o da lista inteira.
 */
function alvoDaOrdem(lista: string, aoMover: (de: number, para: number) => void, primeira: () => number): Alvo {
  const destino = (a: ArrastoAtivo, y: number, no: HTMLElement) => {
    const linhas = linhasDaTabela(no);
    const antesDe = posicaoDeInsercao(linhas, y);
    return { linhas, antesDe, para: destinoDaOrdem(a.origem.indice!, primeira() + antesDe) };
  };
  return {
    aceita: (a) => a.origem.lista === lista && typeof a.origem.indice === 'number',
    insercao: true,
    porCima: (a, _x, y, no) => {
      const { linhas, antesDe, para } = destino(a, y, no);
      if (para === null) return null;
      const caixa = no.getBoundingClientRect();
      return { texto: ROTULOS_DO_ARRASTO.mover, faz: true,
        linha: { esquerda: caixa.left + 6, direita: caixa.right - 6, topo: topoDaInsercao(linhas, antesDe) ?? caixa.top } };
    },
    aoLargar: (a, _x, y, no) => {
      const { para } = destino(a, y, no);
      if (para !== null) aoMover(a.origem.indice!, para);
    },
  };
}

/**
 * Opções lado a lado, uma escolhida (30/10): a ordem de uma lista (Recent / Title /
 * Artist). O escolhido leva o estado da app (`ESTADO.escolhido`); o hover não se
 * confunde com ele. É um grupo de opções para o leitor de ecrã.
 */
export function Chips<T extends string>({ opcoes, valor, aoMudar, rotulo }: {
  opcoes: readonly { id: T; rotulo: string }[]; valor: T; aoMudar: (id: T) => void; rotulo: string;
}) {
  return <View accessibilityRole={'radiogroup' as any} accessibilityLabel={rotulo} style={ui.chips}>
    {opcoes.map((o) => {
      const aceso = o.id === valor;
      return <Pressable key={o.id} {...marcar('premir')} accessibilityRole={'radio' as any} accessibilityState={{ checked: aceso }}
        onPress={() => aoMudar(o.id)}
        style={({ hovered }: any) => [ui.chip, aceso ? ESTADO.escolhido : hovered && { backgroundColor: ESTADO.hover }]}>
        <Text style={[ui.chipTexto, aceso && { color: COR.texto }]}>{o.rotulo}</Text>
      </Pressable>;
    })}
  </View>;
}

/**
 * Que linhas da tabela existem agora (7/11, `lib/janelaDaTabela.ts`): as que se
 * veem e uma margem de cada lado. Mede o que precisa ao montar e a cada render
 * (a altura de uma linha, onde começam as linhas dentro do scroll, a divisória),
 * e outra vez ao rolar e quando a janela muda de tamanho -- uma leitura por
 * fotograma. A janela só muda aos degraus, por isso quase nenhum scroll redesenha.
 */
function useJanelaDaTabela(tabela: React.MutableRefObject<HTMLElement | null>, total: number, plain: boolean, divisoria?: { antesDe: number }) {
  const [alturaDaLinha, setAlturaDaLinha] = useState<number>(plain ? 52 : LINHA_LISTA + 1);
  const [alturaDaDivisoria, setAlturaDaDivisoria] = useState<number>(ESP.lg + ESP.sm + 16);
  const div = divisoria ? { antesDe: divisoria.antesDe, altura: alturaDaDivisoria } : null;
  const [janela, setJanela] = useState<Janela>(() => janelaDaTabela({
    topoVisivel: 0, alturaVisivel: ALTURA_VISIVEL_ESTIMADA, alturaDaLinha, total, divisoria: div,
  }));
  const [rolo, setRolo] = useState<HTMLElement | null>(null);
  const ultimo = useRef({ janela, alturaDaLinha, div, total, origem: 0, rolo: null as HTMLElement | null });
  ultimo.current = { ...ultimo.current, janela, alturaDaLinha, div, total };

  const medir = useCallback(() => {
    const no = tabela.current;
    const u = ultimo.current;
    if (!no) return;
    const r = u.rolo ?? roloDe(no);
    if (r !== u.rolo) { u.rolo = r; setRolo(r); }
    const linhas = no.querySelectorAll<HTMLElement>(':scope > [data-dt~="fila"]');
    let h = u.alturaDaLinha;
    if (linhas.length) {
      const a = linhas[0].getBoundingClientRect();
      const i0 = Number(linhas[0].dataset.i);
      // A altura de uma linha é a distância entre duas seguidas (inclui o fio de baixo).
      if (linhas.length >= 2 && Number(linhas[1].dataset.i) === i0 + 1 && !(u.div && i0 + 1 === u.div.antesDe)) {
        h = linhas[1].getBoundingClientRect().top - a.top;
      } else if (linhas.length === 1) h = a.height;
      if (u.div) {
        const antes = no.querySelector<HTMLElement>(`:scope > [data-i="${u.div.antesDe - 1}"]`);
        const depois = no.querySelector<HTMLElement>(`:scope > [data-i="${u.div.antesDe}"]`);
        if (antes && depois) {
          const alt = depois.getBoundingClientRect().top - antes.getBoundingClientRect().top - h;
          if (alt > 0 && Math.abs(alt - u.div.altura) > 0.5) setAlturaDaDivisoria(alt);
        }
      }
      if (h > 0 && Math.abs(h - u.alturaDaLinha) > 0.25) setAlturaDaLinha(h);
      const caixa = r ? r.getBoundingClientRect() : { top: 0 };
      const scrollTop = r ? r.scrollTop : window.scrollY;
      u.origem = a.top - caixa.top + scrollTop - topoDaLinha(i0, h, u.total, u.div);
    }
    const nova = janelaDaTabela({
      topoVisivel: (r ? r.scrollTop : window.scrollY) - u.origem,
      alturaVisivel: r ? r.clientHeight : window.innerHeight,
      alturaDaLinha: h, total: u.total, divisoria: u.div,
    });
    if (!mesmaJanela(nova, u.janela)) setJanela(nova);
  }, [tabela]);

  // Antes de pintar: uma lista que mudou (outra pesquisa, outra ordem) não se
  // pinta com a janela da anterior.
  useLayoutEffect(() => { medir(); });

  useEffect(() => {
    let quadro = 0;
    // Síncrono, dentro do fotograma do scroll: com o React 18 a janela nova só se
    // desenhava no fotograma seguinte, e um salto grande (o scroll restaurado ao
    // voltar a uma lista, a barra arrastada) mostrava um fotograma em branco.
    const agendar = () => { if (!quadro) quadro = requestAnimationFrame(() => { quadro = 0; flushSync(medir); }); };
    const alvo: HTMLElement | Window = rolo ?? window;
    alvo.addEventListener('scroll', agendar, { passive: true });
    window.addEventListener('resize', agendar);
    const tamanho = rolo && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(agendar) : null;
    if (rolo) tamanho?.observe(rolo);
    return () => {
      cancelAnimationFrame(quadro);
      alvo.removeEventListener('scroll', agendar);
      window.removeEventListener('resize', agendar);
      tamanho?.disconnect();
    };
  }, [rolo, medir]);

  const geometria = {
    topo: (i: number) => topoDaLinha(i, alturaDaLinha, total, div),
    alturaTotal: () => alturaDasLinhas(total, alturaDaLinha, div),
    alturaDaLinha,
    rolo: () => ultimo.current.rolo,
    /** Onde fica a linha `i` dentro do scroll, em píxeis. */
    posicao: (i: number) => {
      const topo = ultimo.current.origem + topoDaLinha(i, alturaDaLinha, total, div);
      return { topo, fundo: topo + alturaDaLinha };
    },
    /** Monta a linha `i` e rola o mínimo para ela se ver (o teclado). */
    mostrar: (i: number) => {
      const u = ultimo.current;
      const com = janelaComALinha(u.janela, i, total);
      if (!mesmaJanela(com, u.janela)) setJanela(com);
      const r = u.rolo;
      if (!r) return;
      const y = scrollParaVer({ scrollTop: r.scrollTop, alturaVisivel: r.clientHeight, origem: u.origem, topo: topoDaLinha(i, alturaDaLinha, total, div), altura: alturaDaLinha });
      if (y !== null) r.scrollTop = y;
    },
  };
  return { janela, geometria };
}

type Geometria = ReturnType<typeof useJanelaDaTabela>['geometria'];

/** O scroll mais próximo (mesmo que ainda não tenha nada para rolar). */
function roloDe(no: HTMLElement): HTMLElement | null {
  for (let el = no.parentElement; el; el = el.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(el).overflowY)) return el;
  }
  return null;
}

/** O que as linhas partilham: muda quando muda a tabela, não quando ela rola. */
type ContextoDaLinha = {
  onPlay: (track: Track, discoveryContext?: DiscoveryContext) => void;
  onMore?: (track: Track, discoveryContext?: DiscoveryContext) => void;
  contexto?: (track: Track) => DiscoveryContext;
  caraDaLinha?: (track: Track) => ReactNode;
  larguraDaCara: number;
  plain: boolean;
  comArtista: boolean;
  showTime: boolean;
  savedKeys: ReadonlySet<string>;
  nasPlaylists: ReadonlySet<string>;
  listKey?: string;
  aoTeclar: (e: any, index: number) => void;
  aoFocar: (index: number) => void;
  /** O clique: tocar, ou escolher com Ctrl/Shift (9/11, `lib/selecaoDeFaixas.ts`). */
  aoCarregar: (e: any, track: Track, index: number) => void;
  /** O botão direito: numa escolhida, o menu para todas; senão o da música. */
  aoMenu: (e: any, track: Track, escolhida: boolean) => void;
};

export function TrackTable({ tracks, onPlay, onMore, empty, showSavedBadge = false, nasPlaylists = EMPTY_KEYS, plain = false, listKey, contexto, ordenacao, colunaDoArtista = true, caraDaLinha, larguraDaCara = 34, divisoria, reordenar, saltoParaAtual = false, removerVarias = null, saoGostadas = false }: {
  tracks: Track[]; onPlay: (track: Track, discoveryContext?: DiscoveryContext) => void; onMore?: (track: Track, discoveryContext?: DiscoveryContext) => void; empty?: ReactNode;
  /** Marcar as que já estão na biblioteca. Só em listas que misturam
   * guardadas e não guardadas (pesquisa) — na tabela de Songs seria um
   * coração em todas as linhas. */
  showSavedBadge?: boolean;
  /** As que só estão numa playlist tua (1/12, a página do artista): uma marca de lista ao lado de onde iria o coração. */
  nasPlaylists?: ReadonlySet<string>;
  /** Lista aberta, sem o aspeto de uma caixa dentro da página. */
  plain?: boolean;
  /** Identidade da lista (o destino de reordenar e o arrastar dizem de onde vem a música). */
  listKey?: string;
  contexto?: (track:Track)=>DiscoveryContext;
  /**
   * Ordenar pelo cabeçalho. `modo` é a coluna ativa (ou nenhuma: a ordem da
   * lista). Substitui o botão "Sort" das Liked Songs, que abria um diálogo
   * para uma escolha que numa tabela se faz no próprio título da coluna.
   */
  ordenacao?: { modo: ColunaOrdenavel | null; aoMudar: (modo: ColunaOrdenavel | null) => void };
  /** Na página de um artista a coluna diria o mesmo nome em todas as linhas. */
  colunaDoArtista?: boolean;
  /** Numa playlist colaborativa (7/10): a cara de quem pôs cada música, antes da duração. */
  caraDaLinha?: (track: Track) => ReactNode;
  /** A largura da coluna do `caraDaLinha`: 34 para as caras das colaborativas; mais para um texto (as reproduções, 11/10). */
  larguraDaCara?: number;
  /**
   * Uma linha a separar dois grupos (23/10): antes da faixa `antesDe` (as tuas
   * e as outras de um artista). A numeração continua.
   */
  divisoria?: { antesDe: number; rotulo: string };
  /**
   * Arrastar uma música para outro sítio da MESMA lista (24/10): a playlist
   * tua (ou colaborativa) na ordem dela. `para` é o índice novo.
   */
  reordenar?: { aoMover: (de: number, para: number) => void } | null;
  /**
   * Um atalho "↑ Patek · now playing" quando a que toca está nesta lista e fora
   * do ecrã (30/10): leva-te até ela. Só nas listas onde faz sentido (as Liked Songs).
   */
  saltoParaAtual?: boolean;
  /**
   * Escolhidas várias (9/11): tirá-las de onde estão, se esta lista deixa (as
   * Liked Songs, uma playlist tua). Sem isto a barra não mostra "Remove".
   */
  removerVarias?: RemoverVarias | null;
  /** As Liked Songs: a barra das escolhidas não oferece "Like". */
  saoGostadas?: boolean;
}) {
  // A coluna do artista só existe com largura para ela; numa janela estreita
  // o artista volta a ir por baixo do título.
  const [largura, setLargura] = useState(0);
  const comArtista = colunaDoArtista && largura >= LARGURA_PARA_COLUNA_DO_ARTISTA;
  const ordenarPor = (coluna: ColunaOrdenavel) => ordenacao
    ? () => ordenacao.aoMudar(ordenacao.modo === coluna ? null : coluna)
    : undefined;
  // Subscrito sempre (regras dos hooks); sem a badge o seletor devolve um
  // Set vazio estável, por isso a tabela não redesenha à toa.
  const savedKeys = useSaved((s) => (showSavedBadge ? s.keys : EMPTY_KEYS));
  // Só existem as linhas à vista e uma margem (7/11, `useJanelaDaTabela`): a
  // tabela montava por lotes e nunca desmontava, e na faixa 1500 de uma playlist
  // grande havia 1500 linhas vivas -- cada lote e cada troca de música
  // redesenhavam-nas todas.
  const tabelaRef = useRef<HTMLElement | null>(null);
  const { janela, geometria } = useJanelaDaTabela(tabelaRef, tracks.length, plain, divisoria);
  // A preferencia "Show track duration" das Definicoes so era respeitada no
  // telemovel (TrackRow); aqui a coluna aparecia sempre. Cache sincrono, como
  // no mobile: aplica-se na proxima renderizacao da tabela.
  const showTime = isShowTrackDurationSync();
  // A faixa que toca ganha a cor de destaque e as barrinhas no lugar do
  // número. Só o `current` interessa: ler a posição aqui redesenhava a lista
  // inteira a cada segundo. As linhas são memorizadas: mudar de música só
  // redesenha a que deixou de tocar e a que começou.
  const atual = usePlayer((st) => st.current);
  // As primeiras linhas entram em cascata ao abrir a lista (o CSS `dt-linha`);
  // as que se montam depois, a rolar, não (`entra`). Ao voltar a uma lista a
  // meio (o scroll restaurado) também não: não é abrir.
  const [aAbrir, setAAbrir] = useState(true);
  useEffect(() => {
    setAAbrir(true);
    const t = setTimeout(() => setAAbrir(false), 700);
    return () => clearTimeout(t);
  }, [listKey]);
  // O teclado (A5, 31/10, `teclaNaLista`): a tabela é UM ponto de Tab. A linha
  // `foco` tem tabIndex 0 e as outras -1; as setas mudam-no e levam o foco.
  // Mudar de sítio continua a ser a arrastar (o João preferiu-o às setas).
  // Uma linha que ainda não está montada (fora da janela) monta-se primeiro: o
  // foco segue depois do render (`focarDepois`).
  const [foco, setFoco] = useState(0);
  const focarDepois = useRef<number | null>(null);
  useEffect(() => {
    const i = focarDepois.current;
    const tabela = tabelaRef.current;
    if (i === null || !tabela) return;
    const linha = tabela.querySelector<HTMLElement>(`:scope > [data-dt~="fila"][data-i="${i}"]`);
    if (!linha) return;
    focarDepois.current = null;
    linha.focus();
    linha.scrollIntoView?.({ block: 'nearest' });
  });
  const teclar = useRef<(e: any, index: number) => void>(() => {});
  teclar.current = (e: any, index: number) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'a' || e.key === 'A')) {
      e.preventDefault();
      escolher(todas(chaveDaLista, tracks));
      return;
    }
    const acao = teclaNaLista(e.key, e.altKey, index, tracks.length);
    // O Enter já toca pelo Pressable (o PressResponder do RNW), como o clique.
    if (!acao || acao.tipo === 'tocar') return;
    e.preventDefault();
    if (acao.para < janela.inicio || acao.para >= janela.fim) geometria.mostrar(acao.para);
    setFoco(acao.para);
    focarDepois.current = acao.para;
  };
  const aoTeclar = useCallback((e: any, index: number) => teclar.current(e, index), []);
  const aoFocar = useCallback((index: number) => setFoco(index), []);
  // As escolhidas (9/11): só as desta lista; as de outra não acendem aqui.
  const idProprio = useRef(`tabela:${Math.random().toString(36).slice(2)}`).current;
  const chaveDaLista = listKey ?? idProprio;
  const chavesEscolhidas = useSelecao((s) => (s.lista === chaveDaLista ? s.chaves : SEM_CHAVES));
  const escolhidas = useMemo(() => new Set(chavesEscolhidas), [chavesEscolhidas]);
  const extras = useRef({ remover: removerVarias, saoGostadas });
  extras.current = { remover: removerVarias, saoGostadas };
  const faixasAgora = useRef(tracks);
  faixasAgora.current = tracks;
  const escolher = (s: EstadoDaSelecao) =>
    useSelecao.getState().definir(s, escolhidasPorOrdem(s, chaveDaLista, faixasAgora.current), extras.current);
  // A lista mudou (filtrada, reordenada): as escolhidas que saíram deixam de contar.
  useEffect(() => {
    const s = useSelecao.getState();
    if (s.lista === chaveDaLista) s.definir(s, escolhidasPorOrdem(s, chaveDaLista, tracks), extras.current);
  }, [tracks, chaveDaLista]);
  // Sair da página (ou a lista desmontar) larga as escolhidas.
  useEffect(() => () => { if (useSelecao.getState().lista === chaveDaLista) useSelecao.getState().limpar(); }, [chaveDaLista]);
  const carregar = useRef<(e: any, track: Track, index: number) => void>(() => {});
  carregar.current = (e: any, track: Track, index: number) => {
    const n = e?.nativeEvent ?? e;
    const s = useSelecao.getState();
    const acao = acaoDoClique({ ctrl: !!n?.ctrlKey, meta: !!n?.metaKey, shift: !!n?.shiftKey }, s.lista === chaveDaLista && s.chaves.length > 0);
    if (acao === 'tocar') { onPlay(track, contexto?.(track)); return; }
    if (acao === 'limpar') { s.limpar(); return; }
    escolher(acao === 'alternar' ? alternar(s, chaveDaLista, tracks, index) : intervalo(s, chaveDaLista, tracks, index));
  };
  const aoCarregar = useCallback((e: any, track: Track, index: number) => carregar.current(e, track, index), []);
  const menu = useRef<(e: any, track: Track, escolhida: boolean) => void>(() => {});
  menu.current = (e: any, track: Track, escolhida: boolean) => {
    e?.preventDefault?.();
    const s = useSelecao.getState();
    if (escolhida && s.faixas.length > 1) {
      // Onde está o rato; do teclado (Shift+F10) vem em 0,0, e abre junto da linha.
      const n = e?.nativeEvent ?? e;
      const r = n?.target?.getBoundingClientRect?.();
      s.abrirMenu(n?.clientX || n?.clientY ? { x: n.clientX, y: n.clientY } : { x: (r?.left ?? 0) + 24, y: (r?.top ?? 0) + 32 });
      return;
    }
    // O botão direito numa que não está escolhida é sobre ela: as outras largam-se.
    if (s.lista === chaveDaLista && s.chaves.length) s.limpar();
    onMore?.(track, contexto?.(track));
  };
  const aoMenu = useCallback((e: any, track: Track, escolhida: boolean) => menu.current(e, track, escolhida), []);
  const ctx = useMemo<ContextoDaLinha>(() => ({
    onPlay, onMore, contexto, caraDaLinha, larguraDaCara, plain, comArtista, showTime, savedKeys, nasPlaylists, listKey, aoTeclar, aoFocar, aoCarregar, aoMenu,
  }), [onPlay, onMore, contexto, caraDaLinha, larguraDaCara, plain, comArtista, showTime, savedKeys, nasPlaylists, listKey, aoTeclar, aoFocar, aoCarregar, aoMenu]);
  // Para o reordenar: quantas linhas ficaram de fora, em cima.
  const inicioDaJanela = useRef(0);
  inicioDaJanela.current = janela.inicio;
  if (!tracks.length) return <>{empty}</>;
  const visiveis = tracks.slice(janela.inicio, janela.fim);
  // O foco itinerante numa linha que existe: se a do foco saiu da janela, o Tab
  // entra pela primeira montada.
  const focoNaLista = Math.min(foco, tracks.length - 1);
  const focavel = focoNaLista >= janela.inicio && focoNaLista < janela.fim ? focoNaLista : janela.inicio;
  const entrar = aAbrir && janela.inicio === 0;
  const alvo = reordenar && listKey ? alvoDaOrdem(listKey, reordenar.aoMover, () => inicioDaJanela.current) : null;
  const refAlvo = refDoAlvo(`ordem:${listKey ?? 'sem-chave'}`, alvo);
  return <View style={[ui.table, plain && ui.tablePlain]} {...marcar('lista', 'janela')}
    ref={((no: any) => { tabelaRef.current = no; refAlvo(no); }) as any}
    onLayout={(e) => { const w = e.nativeEvent.layout.width; setLargura((antes) => (Math.abs(antes - w) > 1 ? w : antes)); }}>
    <View style={[ui.tableHeader, plain && ui.tableHeaderPlain]}>
      <Text numberOfLines={1} style={[ui.colHead, { width: 40, textAlign: 'center' }]}>#</Text>
      <CabecaDeColuna rotulo="Title" estilo={[ui.colunaDoTitulo, { paddingLeft: ESP.sm }]} ativa={ordenacao?.modo === 'title'} aoOrdenar={ordenarPor('title')} />
      {comArtista && <CabecaDeColuna rotulo="Artist" estilo={ui.colunaDoArtista} ativa={ordenacao?.modo === 'artist'} aoOrdenar={ordenarPor('artist')} />}
      {caraDaLinha && <View style={{ width: larguraDaCara }} />}
      {showTime && <CabecaDeColuna rotulo="Duration" estilo={{ width: LARGURA_DURACAO, paddingHorizontal: ESP.sm }} alinhar="right" ativa={ordenacao?.modo === 'duration'} aoOrdenar={ordenarPor('duration')} />}
      <View style={{ width: 42 }} />
    </View>
    {janela.inicio > 0 ? <View style={{ height: geometria.topo(janela.inicio) }} /> : null}
    {visiveis.map((track, k) => {
      const index = janela.inicio + k;
      const aTocar = !!atual && atual.source === track.source && atual.sourceId === track.sourceId;
      const separar = !!divisoria && index > 0 && index === divisoria.antesDe;
      return <React.Fragment key={`${track.source}:${track.sourceId}`}>
        {separar ? <View style={ui.divisoriaDaTabela} accessibilityRole="header">
          <Text style={ui.divisoriaTexto}>{divisoria!.rotulo.toUpperCase()}</Text><View style={ui.divisoriaLinha} />
        </View> : null}
        <LinhaDaTabela track={track} index={index} aTocar={aTocar} escolhida={escolhidas.has(`${track.source}:${track.sourceId}`)}
          focavel={index === focavel} entrar={entrar} ctx={ctx} />
      </React.Fragment>;
    })}
    {janela.fim < tracks.length ? <View style={{ height: geometria.alturaTotal() - geometria.topo(janela.fim) }} /> : null}
    {saltoParaAtual && atual ? <SaltoParaAAtual faixa={atual} geometria={geometria}
      indice={tracks.findIndex((t) => t.source === atual.source && t.sourceId === atual.sourceId)} /> : null}
  </View>;
}

/**
 * Uma linha da `TrackTable`. Memorizada (7/11): a tabela redesenha-se quando a
 * janela anda ou a música muda, e as linhas que não mudaram ficam como estão.
 */
const LinhaDaTabela = React.memo(function LinhaDaTabela({ track, index, aTocar, escolhida, focavel, entrar, ctx }: {
  track: Track; index: number; aTocar: boolean; escolhida: boolean; focavel: boolean; entrar: boolean; ctx: ContextoDaLinha;
}) {
  const { onMore, contexto, caraDaLinha, larguraDaCara, plain, comArtista, showTime, savedKeys, nasPlaylists, listKey, aoTeclar, aoFocar, aoCarregar, aoMenu } = ctx;
  // 40 e não 48: as linhas passaram de 56 para 52 (25/9), e uma biblioteca de
  // milhares de faixas lê-se melhor com mais linhas à vista.
  const artworkSize = 40;
  // Só redesenha esta linha quando muda o download DELA (o seletor dá um booleano).
  const descarregada = useDescarregadaDeProposito(track);
  // A marca da linha, e o índice na lista inteira (o teclado e as medidas da janela procuram-no).
  const marca = entrar ? marcar('fila', 'entra') : marcar('fila');
  return <P onPress={(e: any) => aoCarregar(e, track, index)}
      tabIndex={focavel ? 0 : -1} onFocus={() => aoFocar(index)}
      onKeyDown={(e: any) => aoTeclar(e, index)}
      onContextMenu={((event: any) => aoMenu(event, track, escolhida)) as any}
      onPointerDown={((event: any) => {
        // Com Ctrl ou Shift o clique escolhe: não começa um arrasto.
        if (event?.ctrlKey || event?.metaKey || event?.shiftKey) return;
        comecarArrasto(event, track, { lista: listKey, indice: index });
      }) as any}
      dataSet={{ ...marca.dataSet, i: String(index), ...faixaDoRato(track) }}
      {...({ 'aria-selected': escolhida } as any)}
      style={({ hovered, pressed, focused }: any) => [ui.trackRow, plain && ui.trackRowPlain, (hovered || focused) && ui.trackHover, escolhida && ui.trackEscolhida, pressed && ui.pressed]}>
      {/* O número, o ▶ e as barrinhas ocupam o MESMO lugar: quem troca entre
          eles é o CSS (`dt-fila`), porque uma troca feita em JS obrigava a um
          estado de hover por linha -- duzentas linhas, duzentos estados. */}
      <View style={ui.celaDoNumero}>
        {aTocar ? (
          <BarrasATocar />
        ) : escolhida ? (
          <Ionicons name="checkmark" size={16} color={COR.texto} />
        ) : <>
          <Text style={ui.trackIndex} {...marcar('numero')}>{index + 1}</Text>
          <View style={ui.setaDeTocar} pointerEvents="none" {...marcar('toca')}>
            <Ionicons name="play" size={13} color={COR.texto} />
          </View>
        </>}
      </View>
      <View style={[ui.trackTitleCell, ui.colunaDoTitulo]}>
        <Artwork track={track} size={artworkSize} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[ui.trackTitle, aTocar && ui.trackTitleATocar]}>{tituloDaFaixa(track)}</Text>
          {(!comArtista || contexto || descarregada || savedKeys.has(`${track.source}:${track.sourceId}`) || nasPlaylists.has(`${track.source}:${track.sourceId}`)) && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
            {!comArtista && <Text numberOfLines={1} style={ui.trackSource}>{displayArtist(track)}</Text>}
            {savedKeys.has(`${track.source}:${track.sourceId}`) && <Ionicons name="heart" size={10} color={COR.texto} />}
            {nasPlaylists.has(`${track.source}:${track.sourceId}`) && <Ionicons name="list" size={11} color={COR.texto} accessibilityLabel="In your playlists" />}
            {/* Descarregada (25/11, ouvir sem rede): o ↓ do iPhone, ao lado do coração. */}
            {descarregada && <Ionicons name="arrow-down-circle" size={11} color={COR.texto} accessibilityLabel="Downloaded" />}
            {contexto?<>{!comArtista && <Text style={ui.discoveryDot}>·</Text>}<Text numberOfLines={1} style={ui.discoveryReason}>{contexto(track).reason}</Text></>:null}
          </View>}
        </View>
      </View>
      {comArtista && <ArtistaDaLinha track={track} />}
      {caraDaLinha && <View style={{ width: larguraDaCara, alignItems: larguraDaCara > 34 ? 'flex-end' : 'center' }}>{caraDaLinha(track)}</View>}
      {showTime && <Text numberOfLines={1} style={[ui.trackMeta, { width: LARGURA_DURACAO, textAlign: 'right' }]}>{formatTime(track.durationSeconds)}</Text>}
      <View {...marcar('mais')}>
        <IconButton name="ellipsis-horizontal" label={`Actions for ${track.title}`} foraDoTab onPress={() => onMore?.(track,contexto?.(track))} />
      </View></P>;
});

/** A altura do cabeçalho da tabela (`ui.tableHeader`): as linhas que passam por baixo dele não se veem. */
const ALTURA_DO_CABECALHO = 38;

/**
 * O atalho para a faixa que toca (30/10): aparece, preso por cima do fundo da
 * janela, quando ela está nesta lista e fora do ecrã -- por cima ou por baixo --
 * e diz para que lado fica. Desde a janela da tabela (7/11) a linha pode nem
 * estar montada: o sítio dela sai das contas da tabela (`geometria.posicao`), e
 * não de medir o nó. Uma leitura por fotograma enquanto se rola.
 * Um elemento de altura zero e preso: não mexe no tamanho da lista nem no scroll.
 */
function SaltoParaAAtual({ faixa, indice, geometria }: { faixa: Track; indice: number; geometria: Geometria }) {
  const [lado, setLado] = useState<'cima' | 'baixo' | null>(null);
  const geo = useRef(geometria);
  geo.current = geometria;
  // Mede-se ao rolar, e não com um IntersectionObserver: esse só avisa quando a
  // linha ENTRA ou SAI do ecrã, e quem passa de "por baixo" a "por cima" a arrastar
  // a barra nunca a vê entrar -- o atalho ficava a apontar para o lado errado.
  useEffect(() => {
    if (indice < 0) { setLado(null); return; }
    const raiz = geo.current.rolo();
    let quadro = 0;
    const medir = () => {
      quadro = 0;
      const { topo, fundo } = geo.current.posicao(indice);
      const cima = raiz ? raiz.scrollTop : window.scrollY;
      const baixo = cima + (raiz ? raiz.clientHeight : window.innerHeight);
      // A linha por baixo do cabeçalho também conta como fora.
      setLado(fundo <= cima + ALTURA_DO_CABECALHO ? 'cima' : topo >= baixo ? 'baixo' : null);
    };
    const agendar = () => { if (!quadro) quadro = requestAnimationFrame(medir); };
    medir();
    const alvo: HTMLElement | Window = raiz ?? window;
    alvo.addEventListener('scroll', agendar, { passive: true });
    window.addEventListener('resize', agendar);
    return () => {
      cancelAnimationFrame(quadro);
      alvo.removeEventListener('scroll', agendar);
      window.removeEventListener('resize', agendar);
    };
  }, [indice, geometria.alturaDaLinha]);
  if (indice < 0 || !lado) return null;
  // Ao centro do ecrã; a tabela monta as linhas de lá enquanto rola.
  const rolar = () => {
    const raiz = geo.current.rolo();
    if (!raiz) return;
    const { topo, fundo } = geo.current.posicao(indice);
    // O nó do ScrollView do RNW troca o `scrollTo` do DOM pelo do React Native
    // ({ x, y, animated }): com `{ top }` ia sempre para o topo. Chama-se o do DOM.
    const nativo = Element.prototype.scrollTo as (this: Element, opcoes: ScrollToOptions) => void;
    nativo.call(raiz, {
      top: Math.max(0, (topo + fundo) / 2 - raiz.clientHeight / 2),
      behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  };
  return <View pointerEvents="box-none" style={estiloDoSalto.preso}>
    <Pressable {...marcar('premir', 'salto-atual')} accessibilityRole="button"
      accessibilityLabel={`Go to ${tituloDaFaixa(faixa)}, now playing`}
      onPress={rolar}
      style={({ hovered }: any) => [estiloDoSalto.pilula, hovered && { backgroundColor: COR.hover }]}>
      <Ionicons name={lado === 'cima' ? 'arrow-up' : 'arrow-down'} size={14} color={COR.texto} />
      <Text numberOfLines={1} style={estiloDoSalto.texto}>{tituloDaFaixa(faixa)} · now playing</Text>
    </Pressable>
  </View>;
}

const estiloDoSalto = StyleSheet.create({
  // Altura zero e presa 56 px acima do fundo da janela: a pílula sobe a partir daí.
  preso: { height: 0, alignItems: 'center', position: 'sticky', bottom: 56, zIndex: 5 } as any,
  pilula: { position: 'absolute', bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 8, height: 34, paddingHorizontal: 14,
    maxWidth: 420, ...flutuante(17) } as any,
  texto: { ...TIPO.legenda, color: COR.texto, fontWeight: '600', flexShrink: 1 },
});

/**
 * `semVeu`: o que está por trás continua à vista, sem escurecer (16/10, o EQ:
 * ajusta-se a ouvir e a ver o leitor). Tocar fora continua a fechar.
 */
/** Os diálogos abertos, por ordem: só o de cima ouve o Escape e o Tab. */
const camadas = criarPilhaDeCamadas();

/** O que o Tab visita dentro de um diálogo (o mesmo que o browser visitaria). */
const FOCAVEIS = 'a[href], button, input, textarea, select, [tabindex]:not([tabindex="-1"])';
function focaveisDentro(caixa: HTMLElement): HTMLElement[] {
  return Array.from(caixa.querySelectorAll<HTMLElement>(FOCAVEIS))
    .filter((el) => !el.hasAttribute('disabled') && el.getAttribute('aria-disabled') !== 'true' && el.getClientRects().length > 0);
}

/**
 * `semVeu`: o que está por trás continua à vista, sem escurecer (16/10, o EQ:
 * ajusta-se a ouvir e a ver o leitor). Tocar fora continua a fechar.
 *
 * O teclado (20/10, Q4 da revisão de qualidade, `lib/acessibilidadeDoPc.ts`):
 * anuncia-se como diálogo pelo título, leva o foco para dentro ao abrir (para o
 * primeiro campo, se houver), prende o Tab, e devolve o foco a quem o abriu ao
 * fechar. O Escape fecha SÓ o de cima -- e nem esse, se um menu está aberto por
 * cima dele (o `MenuDeContexto` fecha-se com a mesma tecla).
 */
/** Dentro de um diálogo? O `Button` e o `Field` desenham-se de outra maneira lá dentro (10/11). */
const NoDialogo = createContext(false);

export function Dialog({ open, title, children, onClose, width = 460, semVeu = false, lavagem = null }: {
  open: boolean; title: string; children: ReactNode; onClose: () => void; width?: number; semVeu?: boolean;
  /** Uma cor (a da capa) a lavar o topo da caixa. */
  lavagem?: string | null;
}) {
  // A saída (22/11): fechado, o diálogo fica o tempo de sair com o que mostrava
  // (o título e o conteúdo do último render aberto: quem o usa costuma limpar o
  // estado ao fechar, e a caixa esvaziava-se a meio). Também sai quando quem o
  // usa o desmonta dentro de uma `Saida` (os que vivem num portal).
  const { montado, aSair: aSairDeDentro } = useSaida(open, SAIDA_MS);
  const aSairDeFora = useASair();
  const aSair = aSairDeDentro || aSairDeFora;
  const visto = useRef({ title, children, width, semVeu, lavagem });
  if (open) visto.current = { title, children, width, semVeu, lavagem };
  const caixa = useRef<any>(null);
  // As páginas passam o `onClose` em linha; o ouvinte fica o mesmo enquanto
  // o diálogo está aberto, e a camada não sai da pilha a cada render.
  const fechar = useRef(onClose);
  fechar.current = onClose;
  useEffect(() => {
    if (!open) return;
    const camada = camadas.abrir();
    const antes = document.activeElement as HTMLElement | null;
    const focar = requestAnimationFrame(() => {
      const el = caixa.current as HTMLElement | null;
      if (!el || el.contains(document.activeElement)) return; // um autoFocus já tratou disto
      (el.querySelector<HTMLElement>('input, textarea, select') ?? el).focus();
    });
    const tecla = (e: KeyboardEvent) => {
      if (!camadas.noTopo(camada)) return;
      if (e.key === 'Escape') {
        // Um menu aberto por cima é a camada de cima: o Escape é dele.
        if (e.defaultPrevented || document.querySelector('[role="menu"]')) return;
        e.preventDefault();
        fechar.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const el = caixa.current as HTMLElement | null;
      if (!el) return;
      const lista = focaveisDentro(el);
      const destino = focoAoTab(lista.indexOf(document.activeElement as HTMLElement), lista.length, e.shiftKey);
      if (lista.length === 0) { e.preventDefault(); return; }
      if (destino === null) return;
      e.preventDefault();
      lista[destino].focus();
    };
    // Na CAPTURA: o TextInput do react-native-web pára a propagação de todas
    // as teclas, e na bolha o Escape e o Tab de um campo nunca chegavam aqui
    // (medido a 20/10: com o foco no nome de uma playlist, o Escape não fechava).
    window.addEventListener('keydown', tecla, true);
    return () => {
      cancelAnimationFrame(focar);
      window.removeEventListener('keydown', tecla, true);
      camadas.fechar(camada);
      if (antes?.isConnected && typeof antes.focus === 'function') antes.focus();
    };
  }, [open]);
  if (!montado) return null;
  const v = open ? { title, children, width, semVeu, lavagem } : visto.current;
  return <View pointerEvents={aSair ? 'none' : 'auto'} style={[ui.dialogLayer, v.semVeu && { backgroundColor: 'transparent' }]} {...marcar('veu', aSair ? 'a-sair' : '')}>
    <P style={StyleSheet.absoluteFill} onPress={onClose} focusable={false} aria-hidden />
    <View ref={caixa} role="dialog" aria-modal aria-label={v.title} tabIndex={-1}
      style={[ui.dialog, { width: v.width, maxWidth: 'calc(100vw - 48px)' as any }]} {...marcar('dialogo', aSair ? 'a-sair' : '')}>
      {v.lavagem ? <View aria-hidden style={[ui.dialogLavagem, { backgroundImage: `radial-gradient(520px 240px at 30% -40px, ${v.lavagem}, transparent 70%)`, opacity: 0.6 } as any]} /> : null}
      <View style={ui.dialogHeader}><Text style={ui.dialogTitle}>{v.title}</Text><View style={ui.dialogFechar}><IconButton name="close" label="Close dialog" atalho="Esc" onPress={onClose} /></View></View>
      <NoDialogo.Provider value>{v.children}</NoDialogo.Provider>
    </View>
  </View>;
}

/** A luz espera que o aviso suba (o `dt-subir`, 220 ms) para passar por ele já no sítio. */
export const ATRASO_DA_LUZ_MS = 160;

export function Toast({ message, tipo = 'feito', onDone }: { message: string; tipo?: TipoDeAviso; onDone: () => void }) {
  // O DesktopShell redesenha varias vezes por segundo enquanto a musica toca.
  // `onDone` chega como funcao inline, portanto inclui-lo nas dependencias
  // reiniciava o temporizador para sempre e o aviso nunca desaparecia.
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  // No fim do tempo, SAI (22/11): desce e apaga-se com a curva de sair, e só
  // depois avisa quem o mostrou. Um aviso novo a meio volta a contar do zero.
  const [aSair, setASair] = useState(false);
  useEffect(() => {
    setASair(false);
    const id = setTimeout(() => setASair(true), duracaoDoAviso({ tipo }));
    return () => clearTimeout(id);
  }, [message, tipo]);
  useEffect(() => {
    if (!aSair) return;
    const id = setTimeout(() => onDoneRef.current(), SAIDA_MS);
    return () => clearTimeout(id);
  }, [aSair]);
  // A luz passa depois de o aviso subir (S2, 1/11): → num sucesso, ↓ numa
  // informação, nada num erro.
  const caixa = useRef<any>(null);
  useEffect(() => { varrerLuz(caixa.current, direcaoDoAviso({ tipo }), ATRASO_DA_LUZ_MS); }, [message, tipo]);
  // O tipo vem com o aviso (A1, 31/10). Adivinhava-se pelo texto, e "No
  // connection…" ou "Couldn't…" saíam com o visto verde de sucesso.
  const icon = tipo === 'erro' ? 'alert-circle' : tipo === 'info' ? 'information-circle' : 'checkmark-circle';
  const colour = tipo === 'erro' ? COR.aviso : tipo === 'info' ? COR.metalClaro : COR.ok;
  return <View ref={caixa} style={ui.toast} {...marcar('aviso', aSair ? 'a-sair' : '')}><Ionicons name={icon} size={18} color={colour} /><Text style={ui.toastText}>{message}</Text></View>;
}

/**
 * Estilos dos componentes partilhados — fase 3 do redesenho.
 *
 * Todos os valores saem de tokens.web.ts. O que isto substitui, contado no
 * codigo antes de existir: seis raios diferentes so aqui, sete tamanhos de
 * letra, quatro pesos, e tres superficies marteladas fora da paleta
 * (#181820, #202029, rgba(16,16,22,.72)) mais um terceiro roxo (#7C5CE5).
 *
 * A familia da letra vai EXPLICITA em cada estilo de texto. Nao e por gosto:
 * o react-native-web impoe a stack dele a cada <Text> e ganha a declaracao do
 * body — foi por isso que a app passou a vida a renderizar em Segoe UI
 * enquanto o CSS pedia outra coisa.
 */
export const ui = StyleSheet.create({
  page: { flex: 1, minWidth: 0 },
  pageHeader: {
    minHeight: 108, paddingHorizontal: ESP.xxxl, paddingTop: ESP.xxl, paddingBottom: ESP.xl,
    flexDirection: 'row', alignItems: 'flex-end', gap: ESP.xl,
    // O react-native-web deixa passar as propriedades de transição do CSS; a
    // curva é a mesma do resto do PC (ver a `casca.web.tsx`).
    transitionProperty: 'min-height, padding-top, padding-bottom',
    transitionDuration: '180ms', transitionTimingFunction: 'var(--dt-curva)',
  } as any,
  pageHeaderCurto: { minHeight: 74, paddingTop: ESP.lg, paddingBottom: ESP.md },
  tituloCurto: { fontSize: 20 },
  subtituloEscondido: { opacity: 0, maxHeight: 0, marginTop: 0, overflow: 'hidden' } as any,
  // A sobrancelha usa a mono: e uma etiqueta, nao prosa.
  eyebrow: { ...TIPO.micro, color: COR.textoFraco, marginBottom: ESP.sm },
  title: { ...TIPO.display, color: COR.texto, lineHeight: 40 },
  subtitle: { ...TIPO.corpo, color: COR.textoMedio, marginTop: ESP.sm, lineHeight: 21 },
  scrollContent: { paddingHorizontal: ESP.xxxl, paddingBottom: ESP.xxxl },
  // A linha entre dois grupos de uma tabela (as tuas e as outras de um artista).
  divisoriaDaTabela: { flexDirection: 'row', alignItems: 'center', gap: ESP.md, paddingHorizontal: ESP.sm, marginTop: ESP.lg, marginBottom: ESP.sm },
  divisoriaTexto: { ...TIPO.micro, color: COR.textoFraco },
  divisoriaLinha: { flex: 1, height: 1, backgroundColor: COR.linhaSuave },

  iconButton: { width: 34, height: 34, borderRadius: RAIO.cartao, alignItems: 'center', justifyContent: 'center' },
  // Sem fundo no hover nem no ligado (8/11): quem muda é a cor do ícone.
  pressed: { opacity: .72, transform: [{ scale: .985 }] },
  disabled: { opacity: ESTADO.apagado },
  ocupado: { cursor: 'progress' } as any,

  // O botao primario e LUZ, nao cor: e a tese da identidade aplicada ao
  // controlo mais visivel da interface.
  // `overflow: hidden` para o brilho do modo inteligente ser recortado por
  // este botao: ele estica-se pelo pai e nao tem forma propria.
  button: { minHeight: 38, overflow: 'hidden', paddingHorizontal: ESP.lg, borderRadius: RAIO.cartao, backgroundColor: COR.metalClaro, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: ESP.sm, borderWidth: 1, borderColor: 'transparent' },
  buttonSecondary: { backgroundColor: 'transparent', borderColor: COR.linha },
  buttonMarcado: { backgroundColor: COR.metalSuave, borderColor: ESTADO.aresta },
  buttonDanger: { backgroundColor: 'rgba(190,95,98,.14)', borderColor: 'rgba(190,95,98,.45)' },
  buttonHover: { opacity: .88 },
  buttonText: { ...TIPO.corpo, fontWeight: '600' as any, color: COR.fundo },
  buttonTextSec: { color: COR.texto },
  buttonTextDanger: { color: COR.erro },

  fieldWrap: { height: 42, borderRadius: RAIO.cartao, borderWidth: 1, borderColor: COR.linha, backgroundColor: COR.elevado, flexDirection: 'row', alignItems: 'center', paddingHorizontal: ESP.md, gap: ESP.sm },
  field: { flex: 1, minWidth: 0, ...TIPO.corpo, color: COR.texto, outlineStyle: 'none' } as any,
  fieldPilula: { height: 44, borderRadius: 22, paddingLeft: 16, paddingRight: 10 },
  fieldAtalho: { fontFamily: FONT.mono, fontSize: 10, color: COR.textoMedio, borderWidth: 1, borderColor: COR.linha, borderRadius: 4, paddingVertical: 3, paddingHorizontal: 7 },

  empty: { minHeight: 330, alignItems: 'center', justifyContent: 'center', padding: ESP.xxl },
  emptyTitle: { ...TIPO.seccao, color: COR.texto, marginBottom: ESP.sm },
  emptyBody: { ...TIPO.legenda, color: COR.textoMedio, lineHeight: 19, maxWidth: 420, textAlign: 'center', marginBottom: ESP.lg },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: ESP.md },
  loadingText: { ...TIPO.legenda, color: COR.textoMedio },

  table: { borderWidth: 1, borderColor: COR.linhaSuave, borderRadius: RAIO.cartao, overflow: 'hidden', backgroundColor: COR.painel },
  tablePlain: { borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent', overflow: 'visible' },
  tableHeader: { height: 38, paddingHorizontal: ESP.md, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: COR.linhaSuave },
  // Sem a faixa escura e sem ficar preso (30/10, o João: "não pertence", em toda a app): o cabeçalho
  // de uma tabela aberta é só as letras e um fio, e rola com a lista. Preso, precisava de um fundo
  // quase opaco para a lista não passar por trás das letras, e via-se como um bloco preto no meio da cor.
  tableHeaderPlain: { paddingHorizontal: ESP.sm, borderTopWidth: 1, borderTopColor: COR.linhaSuave, backgroundColor: 'transparent' } as any,
  chips: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 3, borderRadius: 16, borderWidth: 1, borderColor: COR.linha, backgroundColor: 'rgba(233,234,238,0.04)' },
  chip: { height: 24, paddingHorizontal: 12, borderRadius: 12, justifyContent: 'center' },
  chipTexto: { fontFamily: FONT.body, fontSize: 12, fontWeight: '600', color: COR.textoMedio },
  // Redondo e discreto: e um atalho, nao um controlo do formulario.
  fieldLimpar: { width: 22, height: 22, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  // A marca de modo (o "1" do repeat) vive no canto, como a estrelinha do
  // shuffle inteligente: mesma gramatica para a mesma ideia.
  marcaDeModo: { position: 'absolute', top: 3, right: 3, minWidth: 11, height: 11, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: COR.texto },
  marcaDeModoTexto: { fontFamily: FONT.mono, fontSize: 8, lineHeight: 11, fontWeight: '700' as any, color: COR.fundo },
  colHead: { ...TIPO.micro, color: COR.textoFraco, paddingHorizontal: ESP.sm },
  // Altura unica em toda a app. Havia 62, 52 e 38 conforme o ecra, o que se
  // lia como tres aplicacoes diferentes.
  trackRow: { minHeight: LINHA_LISTA, paddingHorizontal: ESP.md, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COR.linhaSuave },
  // Era 68: uma lista de músicas com linhas de altura de cartão. Com 56 cabem
  // mais três no ecrã e a coluna continua a respirar.
  trackRowPlain: { minHeight: 52, paddingHorizontal: ESP.sm, borderRadius: RAIO.cartao, borderBottomWidth: 0 },
  // O título leva o espaço que sobra; o artista um pouco mais de metade dele.
  // Até 560 (8/11): numa janela larga a coluna passava dos 800 px, e entre um
  // título curto e o artista abria-se um buraco. O que sobra fica depois do
  // artista, antes da duração, como nas outras apps.
  colunaDoTitulo: { flex: 1, minWidth: 0, maxWidth: 560 },
  // 24 px à esquerda (9/11): com a fila aberta a tabela estreita, e o título cortado
  // ficava a 16 px do artista, a ler-se como uma linha só. Agora são 32 (os 8 da
  // célula do título e estes). Na cabeça e nas linhas, que ficam alinhadas.
  colunaDoArtista: { flex: 0.6, minWidth: 0, paddingLeft: ESP.xl, paddingRight: ESP.sm },
  trackHover: { backgroundColor: COR.hover },
  // Escolhida (9/11): o metal a 10 %, por cima do hover, com o ✓ no lugar do número.
  trackEscolhida: { backgroundColor: 'rgba(233,234,238,0.10)' },
  trackIndex: { ...TIPO.numero, color: COR.textoFraco, textAlign: 'center' },
  /** O lugar onde o número, o ▶ e as barrinhas se sobrepõem. */
  celaDoNumero: { width: 40, alignItems: 'center', justifyContent: 'center' },
  setaDeTocar: { position: 'absolute', alignItems: 'center', justifyContent: 'center' } as any,
  barrasATocar: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 14 },
  barraATocar: { width: 2, height: 4, borderRadius: 1, backgroundColor: COR.metalClaro },
  trackTitleATocar: { color: COR.metalClaro },
  trackTitleCell: { flexDirection: 'row', alignItems: 'center', gap: ESP.md, paddingHorizontal: ESP.sm, minWidth: 150 },
  trackTitle: { ...TIPO.corpo, color: COR.texto, fontWeight: '500' as any },
  trackSource: { ...TIPO.legenda, color: COR.textoMedio },
  discoveryDot: { ...TIPO.legenda, color: COR.textoFraco },
  discoveryReason: { ...TIPO.legenda, color: COR.textoFraco, flexShrink: 1 },
  trackMeta: { ...TIPO.legenda, color: COR.textoMedio, paddingHorizontal: ESP.sm },
  artFallback: { borderRadius: RAIO.ctrl, backgroundColor: COR.elevado, alignItems: 'center', justifyContent: 'center' },

  dialogLayer: { position: 'absolute', inset: 0, zIndex: 100, backgroundColor: 'rgba(3,3,4,.72)', alignItems: 'center', justifyContent: 'center' } as any,
  // A caixa de todos os diálogos (10/11): sem fio, com a luz em cima (`flutuante`).
  dialog: { paddingTop: 28, paddingHorizontal: 30, paddingBottom: 24, overflow: 'hidden', ...flutuante(RAIO_FLUTUANTE.dialogo, true) } as any,
  dialogHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  dialogTitle: { flex: 1, fontFamily: FONT.display, fontSize: 21, fontWeight: '650' as any, letterSpacing: -0.3, color: COR.texto },
  // O fechar é um disco discreto, e não um ícone solto ao canto.
  dialogFechar: { width: 34, height: 34, borderRadius: 17, backgroundColor: ESTADO.hover, marginTop: -4, marginRight: -6, overflow: 'hidden' },
  // A cor da capa a lavar o topo da caixa, como lava a janela (o equalizador).
  dialogLavagem: { position: 'absolute', left: 0, right: 0, top: 0, height: 240, pointerEvents: 'none' } as any,
  // Dentro de um diálogo os botões são pílulas: o "Cancel" sem contorno, o destrutivo com fundo.
  buttonNoDialogo: { borderRadius: RAIO.pilula, minHeight: 36 },
  buttonSecNoDialogo: { backgroundColor: ESTADO.hover, borderColor: 'transparent' },
  buttonDangerNoDialogo: { backgroundColor: 'rgba(190,95,98,.16)', borderColor: 'rgba(190,95,98,.38)' },
  fieldNoDialogo: { height: 46, borderRadius: 12, borderColor: 'transparent', backgroundColor: 'rgba(233,234,238,0.06)' },

  shelfTitle: { ...TIPO.titulo, color: COR.texto },
  shelfNota: { ...TIPO.legenda, color: COR.textoFraco },
  lavagem: { position: 'absolute', top: 0, left: 0, right: 0, height: 300 },
  shelfCard: { width: 148, borderRadius: RAIO.cartao, gap: 2 },
  cartaoDeMistura: { width: 232, height: 148, borderRadius: RAIO.superficie, padding: ESP.lg, borderWidth: 1, borderColor: COR.linhaSuave, overflow: 'hidden', backgroundColor: COR.elevado },
  misturaEtiqueta: { ...TIPO.micro, color: 'rgba(233,234,238,.62)' },
  misturaNome: { fontFamily: FONT.display, fontSize: 22, fontWeight: '800' as any, letterSpacing: -0.6, color: COR.texto, marginTop: ESP.xs, lineHeight: 24 },
  misturaDecada: { fontFamily: FONT.display, fontSize: 44, fontWeight: '900' as any, letterSpacing: -1.5, color: 'transparent', WebkitTextStroke: '1.2px rgba(233,234,238,.55)', lineHeight: 46, marginTop: ESP.xs } as any,
  misturaPilha: { flexDirection: 'row', alignItems: 'center' },
  misturaCirculo: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: 'rgba(11,11,13,.85)', backgroundColor: COR.elevado },
  // Antes era `opacity: .82`: passar o rato APAGAVA a capa. Agora aproxima-se
  // e acende, que é o que um cartão faz quando responde.
  shelfCardHover: { transform: [{ translateY: -3 }], filter: 'brightness(1.08)' } as any,

  /**
   * A lista da prateleira principal. Duas colunas em qualquer largura útil, e
   * a hierarquia é a da música: capa, título, artista, e por fim o motivo --
   * que fica à direita, apagado, porque é a última coisa que alguém lê.
   */
  grelhaDeCapas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: ESP.lg, rowGap: ESP.xl } as any,
  // Sem borda e mais pequeno: cinco capas com uma etiqueta de contorno claro
  // liam-se como cinco autocolantes, e o que interessa na prateleira é a capa.
  shelfSelo: {
    position: 'absolute', top: 6, left: 6, paddingHorizontal: 6, paddingVertical: 2,
    borderRadius: RAIO.ctrl, backgroundColor: 'rgba(6,6,8,0.62)',
  },
  shelfSeloTexto: { fontFamily: FONT.mono, fontSize: 8, letterSpacing: 1, textTransform: 'uppercase', color: COR.textoMedio },
  refrao: {
    position: 'absolute', right: 6, bottom: 6, width: 26, height: 26, borderRadius: 13,
    alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(6,6,8,0.62)',
  },
  separadores: {
    flexDirection: 'row', alignSelf: 'flex-start', gap: 2, padding: 3, marginBottom: ESP.lg,
    borderRadius: RAIO.pilula, backgroundColor: COR.elevado, borderWidth: 1, borderColor: COR.linhaSuave,
  },
  separador: { minHeight: 30, justifyContent: 'center', paddingHorizontal: ESP.md, borderRadius: RAIO.pilula },
  separadorHover: { backgroundColor: ESTADO.hover },
  /** A pílula que anda por baixo dos separadores. Absoluta, para o texto não
   * se mexer enquanto ela atravessa. */
  separadorPilula: { position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: RAIO.pilula, ...ESTADO.escolhido } as any,
  separadorTexto: { ...TIPO.legenda, color: COR.textoMedio },
  separadorTextoActivo: { color: COR.texto, fontWeight: '600' as any },
  shelfSeta: {
    width: 26, height: 26, borderRadius: RAIO.pilula,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: COR.elevado, borderWidth: 1, borderColor: COR.linha,
  },
  shelfSetaHover: { backgroundColor: COR.hover },
  // Apagada, mas continua la: uma seta que DESAPARECE na ponta faz as outras
  // saltarem de sitio, e a que sobra passa a estar onde estava a outra.
  shelfSetaInactiva: { opacity: .35 },
  // O mesmo mosaico do telemovel: quatro celulas de metade do lado, com o
  // fundo a fazer de celula vazia quando a mistura tem menos de quatro capas.
  mosaico: {
    width: 148, height: 148, flexDirection: 'row', flexWrap: 'wrap',
    borderRadius: RAIO.cartao, overflow: 'hidden', backgroundColor: COR.elevado,
  },
  mosaicoCelula: { width: '50%', height: '50%' },
  shelfCardTitle: { ...TIPO.corpo, color: COR.texto, fontWeight: '500' as any, marginTop: ESP.sm },
  shelfCardArtista: { ...TIPO.legenda, color: COR.textoMedio },

  toast: { position: 'absolute', right: ESP.xl, bottom: 110, zIndex: 110, minHeight: 42, paddingHorizontal: ESP.lg, flexDirection: 'row', alignItems: 'center', gap: ESP.sm, ...flutuante(RAIO_FLUTUANTE.aviso), overflow: 'hidden' } as any,
  toastText: { ...TIPO.legenda, color: COR.texto },
});
