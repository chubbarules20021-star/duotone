import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { PanGestureHandler, State, type PanGestureHandlerGestureEvent, type PanGestureHandlerStateChangeEvent } from 'react-native-gesture-handler';
import {
  BANDAS_NO_ECRA, FRASE_EM_REPOUSO, GANHO_MAXIMO, normalizar, ondaDoEqualizador, PERFIS, PLANO,
  SIMBOLO_DA_PRATELEIRA, type BandaNoEcra,
} from '../lib/equalizer';
import { presetDosGanhos } from '../lib/presetsDoEqualizador';
import { hapticSelection } from '../lib/haptics';
import { colors, radii, spacing, type } from '../theme';
import { SelectionPill } from './SelectionPill';

/**
 * O equalizador -- perfis, dez bandas, e o botao de repor -- sem saber a quem
 * pertencem os ganhos que mostra.
 *
 * **Porque saiu da folha do leitor.** Passou a haver DOIS sitios a mostrar o
 * mesmo equalizador: a folha, que mexe na faixa a tocar, e as Definicoes, que
 * mexem no padrao de todas as faixas. Com o desenho copiado nos dois, qualquer
 * acerto num deles deixava o outro para tras -- e sao dez deslizadores com
 * geometria a mao, que e precisamente o tipo de coisa que diverge em silencio.
 *
 * Nao le nem escreve na store: recebe os ganhos e devolve os novos. E o que
 * lhe permite servir uma faixa num sitio e o padrao no outro.
 */
/** A caixa de cada deslizador. Com ±20 dB, 150 pt dao quase quatro pontos por
 * dB -- a 128 os perfis (que andam pelos ±5) mal saiam do meio. */
const ALTURA = 150;
/** A linha do valor em dB, por cima de cada banda. */
const ALTURA_DO_VALOR = 14;
const ESPACO_DO_VALOR = 6;
const BOLA = 14;
/** A bola da banda com o dedo: cresce, com um halo, para se ver qual é. */
const BOLA_TOCADA = 20;
const HALO = 6;
/** A linha do que a banda faz, por cima das bandas. Fixa, para as bandas não
 * saltarem ao tocar: o título e até duas linhas de frase. */
const ALTURA_DA_LINHA = 64;
/** A onda desenha-se aos bocados (ver `OndaDoEqualizador`): de quantos em
 * quantos pontos vai a linha, e de quantos a area por baixo dela. */
const PASSO_DA_LINHA = 4;
const PASSO_DA_AREA = 3;
const ESPESSURA_DA_LINHA = 2;
const COR_DA_AREA = 'rgba(233,234,238,0.08)';

/** Escolhido a branco: e o "ligado" da app (os interruptores das Definicoes
 * tambem acendem a `colors.text`). Com o `surfaceHigh` de sempre, na folha --
 * que tem esse mesmo fundo -- o escolhido quase nao se distinguia. */
const PALETA_DOS_PERFIS = {
  fill: colors.text,
  text: colors.bg,
  muted: colors.textSecondary,
  border: colors.border,
  selectedBorder: colors.text,
};

/** "+4.5", "0", "−3": o sinal a frente, e o menos tipografico. */
export function formatarGanho(v: number): string {
  if (v === 0) return '0';
  return `${v > 0 ? '+' : '−'}${Math.abs(v)}`;
}

/**
 * Um deslizador vertical de uma banda.
 *
 * **Vertical, como em qualquer equalizador gráfico.** É a forma que diz "isto
 * é uma curva de frequências" antes de se ler uma única etiqueta; dez linhas
 * horizontais leriam-se como uma lista de definições.
 *
 * O desvio ao neutro já não é uma barra a sair do meio: é a onda por trás
 * (`OndaDoEqualizador`), que liga os dez pontos e diz o mesmo de uma vez.
 *
 * A etiqueta é a frequência (1/12, opção B), com ◣/◢ nas prateleiras. O nome e
 * o que a banda faz aparecem na linha por cima (`LinhaDaBanda`) enquanto o dedo
 * aqui estiver -- por isso o `aoTocar`.
 */
function DeslizadorDeBanda({
  valor,
  coluna,
  tocada,
  aoMudar,
  aoTocar,
}: {
  valor: number;
  coluna: BandaNoEcra;
  tocada: boolean;
  aoMudar: (v: number) => void;
  aoTocar: (sim: boolean) => void;
}) {
  const alturaRef = useRef(ALTURA);
  const aoMudarRef = useRef(aoMudar);
  aoMudarRef.current = aoMudar;
  const aoTocarRef = useRef(aoTocar);
  aoTocarRef.current = aoTocar;
  const ultimoRef = useRef(valor);
  ultimoRef.current = valor;
  const inicioRef = useRef(0);

  const aplicar = (y: number) => {
    const h = alturaRef.current;
    if (!h) return;
    // Em cima é +GANHO_MAXIMO, em baixo é −GANHO_MAXIMO.
    const f = 1 - Math.max(0, Math.min(1, y / h));
    // Meio dB por degrau: mais fino do que isso não se ouve nem se acerta.
    const novo = Math.round((f * 2 - 1) * GANHO_MAXIMO * 2) / 2;
    if (novo === ultimoRef.current) return;
    ultimoRef.current = novo;
    hapticSelection();
    aoMudarRef.current(novo);
  };

  /*
   * Do Gesture Handler (3/10). Era um PanResponder que recusava largar o dedo,
   * mas isso não trava o deslizar NATIVO de uma página: nas Definições, ajustar
   * uma banda arrastava a página toda. O gesto do Gesture Handler entra na
   * arbitragem do iOS e ativa ao primeiro ponto, antes de a página ter
   * distância para começar a deslizar -- e aí a página já não pode.
   */
  const aoMudarDeEstado = useMemo(() => (e: PanGestureHandlerStateChangeEvent) => {
    const estado = e.nativeEvent.state;
    // Tocar sem arrastar também acerta a banda onde se tocou.
    if (estado === State.BEGAN) {
      inicioRef.current = e.nativeEvent.y;
      aoTocarRef.current(true);
      aplicar(inicioRef.current);
    }
    // O dedo saiu (ou a página ficou com o gesto): a linha de cima volta à
    // frase de repouso.
    if (estado === State.END || estado === State.CANCELLED || estado === State.FAILED) {
      aoTocarRef.current(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const aoArrastar = useMemo(() => (e: PanGestureHandlerGestureEvent) => {
    aplicar(inicioRef.current + e.nativeEvent.translationY);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fraccao = 1 - (valor + GANHO_MAXIMO) / (GANHO_MAXIMO * 2);
  const bola = tocada ? BOLA_TOCADA : BOLA;

  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text
        numberOfLines={1}
        style={{
          height: ALTURA_DO_VALOR,
          lineHeight: ALTURA_DO_VALOR,
          fontSize: 11,
          fontWeight: '600',
          fontVariant: ['tabular-nums'],
          letterSpacing: -0.2,
          color: valor === 0 ? colors.textTertiary : colors.text,
        }}
      >
        {formatarGanho(valor)}
      </Text>
      <PanGestureHandler minDist={0} onHandlerStateChange={aoMudarDeEstado} onGestureEvent={aoArrastar}>
      <View
        onLayout={(e) => { alturaRef.current = e.nativeEvent.layout.height; }}
        collapsable={false}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={coluna.titulo}
        accessibilityHint={coluna.frase}
        accessibilityValue={{
          min: -GANHO_MAXIMO, max: GANHO_MAXIMO, now: valor, text: `${formatarGanho(valor)} dB`,
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          const passo = e.nativeEvent.actionName === 'increment' ? 0.5
            : e.nativeEvent.actionName === 'decrement' ? -0.5 : 0;
          const novo = Math.max(-GANHO_MAXIMO, Math.min(GANHO_MAXIMO, valor + passo));
          if (!passo || novo === valor) return;
          hapticSelection();
          aoMudarRef.current(novo);
        }}
        style={{ marginTop: ESPACO_DO_VALOR, height: ALTURA, alignSelf: 'stretch' }}
      >
        <View style={{
          position: 'absolute', left: '50%', marginLeft: -1.5, top: 0, bottom: 0,
          width: 3, borderRadius: radii.pill, backgroundColor: tocada ? colors.borderStrong : colors.border,
        }} />
        {tocada ? (
          <View style={{
            position: 'absolute', left: '50%', marginLeft: -(bola / 2 + HALO),
            top: `${fraccao * 100}%`, marginTop: -(bola / 2 + HALO),
            width: bola + HALO * 2, height: bola + HALO * 2, borderRadius: radii.pill,
            backgroundColor: 'rgba(233,234,238,0.12)',
          }} />
        ) : null}
        <View style={{
          position: 'absolute', left: '50%', marginLeft: -bola / 2,
          top: `${fraccao * 100}%`, marginTop: -bola / 2,
          width: bola, height: bola, borderRadius: radii.pill,
          backgroundColor: colors.text,
          shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 3, shadowOffset: { width: 0, height: 2 },
        }} />
      </View>
      </PanGestureHandler>
      {/* A frequência, a 11 pt como o resto da app (test-letra-minima.ts), e o
          ◣/◢ das prateleiras mais apagado. */}
      <Text
        numberOfLines={1}
        style={{
          marginTop: spacing.sm,
          alignSelf: 'stretch',
          textAlign: 'center',
          fontSize: 11,
          lineHeight: 14,
          fontWeight: '600',
          fontVariant: ['tabular-nums'],
          letterSpacing: -0.2,
          color: tocada ? colors.text : colors.textSecondary,
        }}
      >
        {coluna.prateleira === 'graves' ? (
          <Text style={{ color: colors.textTertiary }}>{SIMBOLO_DA_PRATELEIRA.graves}</Text>
        ) : null}
        {coluna.etiqueta}
        {coluna.prateleira === 'agudos' ? (
          <Text style={{ color: colors.textTertiary }}>{SIMBOLO_DA_PRATELEIRA.agudos}</Text>
        ) : null}
      </Text>
    </View>
  );
}

/**
 * A linha por cima das bandas (1/12): com o dedo numa banda, o nome dela, o
 * valor e o que faz; sem dedo, a frase que diz que se pode tocar. Altura fixa,
 * para as bandas não saltarem quando aparece.
 */
function LinhaDaBanda({ coluna, valor }: { coluna: BandaNoEcra | null; valor: number }) {
  return (
    <View
      // O leitor de ecrã já lê o nome e a frase em cada deslizador.
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        height: ALTURA_DA_LINHA,
        marginHorizontal: spacing.xs,
        marginBottom: spacing.sm,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: radii.md,
        borderCurve: 'continuous',
        backgroundColor: coluna ? colors.surfaceHigh : 'transparent',
        justifyContent: coluna ? 'flex-start' : 'center',
      }}
    >
      {coluna ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Text numberOfLines={1} style={{ flex: 1, fontSize: 12, lineHeight: 16, fontWeight: '600', color: colors.text }}>
              {coluna.titulo}
            </Text>
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: '600', fontVariant: ['tabular-nums'], color: colors.text }}>
              {`${formatarGanho(valor)} dB`}
            </Text>
          </View>
          <Text numberOfLines={2} style={{ fontSize: 12, lineHeight: 16, color: colors.textSecondary }}>
            {coluna.frase}
          </Text>
        </>
      ) : (
        <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, textAlign: 'center', color: colors.textTertiary }}>
          {FRASE_EM_REPOUSO}
        </Text>
      )}
    </View>
  );
}

/**
 * A onda entre os pontos das bandas, com a area ate a linha do 0 dB.
 *
 * **Feita de Views, sem SVG.** A app nao traz o react-native-svg, e trazer
 * um modulo nativo por um desenho obrigava a uma build nova so para isto. A
 * linha sao segmentos curtos rodados, e a area sao colunas finas -- umas
 * duzentas Views, que so se redesenham quando um ganho muda (e o `memo`
 * compara os ganhos por valor, nao por referencia).
 *
 * A forma sai do `ondaDoEqualizador` (lib/equalizer.ts), onde ha testes: passa
 * em todos os pontos e nunca sai da caixa.
 */
const OndaDoEqualizador = memo(function OndaDoEqualizador({
  ganhos,
  largura,
}: {
  ganhos: readonly number[];
  largura: number;
}) {
  if (largura <= 0) return null;
  const y = ondaDoEqualizador(ganhos, largura, ALTURA);
  const meio = ALTURA / 2;

  const area: React.ReactNode[] = [];
  for (let x = 0; x < largura; x += PASSO_DA_AREA) {
    const w = Math.min(PASSO_DA_AREA, largura - x);
    const topo = y(x + w / 2);
    const h = Math.abs(topo - meio);
    if (h < 0.5) continue;
    area.push(
      <View
        key={`a${x}`}
        style={{
          position: 'absolute', left: x, width: w,
          top: Math.min(topo, meio), height: h,
          backgroundColor: COR_DA_AREA,
        }}
      />,
    );
  }

  const linha: React.ReactNode[] = [];
  for (let x0 = 0; x0 < largura; x0 += PASSO_DA_LINHA) {
    const x1 = Math.min(largura, x0 + PASSO_DA_LINHA);
    const y0 = y(x0), y1 = y(x1);
    // Meio ponto a mais em cada segmento, para as juntas nao abrirem.
    const comprimento = Math.hypot(x1 - x0, y1 - y0) + 0.5;
    linha.push(
      <View
        key={`l${x0}`}
        style={{
          position: 'absolute',
          left: (x0 + x1) / 2 - comprimento / 2,
          top: (y0 + y1) / 2 - ESPESSURA_DA_LINHA / 2,
          width: comprimento,
          height: ESPESSURA_DA_LINHA,
          borderRadius: ESPESSURA_DA_LINHA / 2,
          backgroundColor: colors.text,
          transform: [{ rotate: `${Math.atan2(y1 - y0, x1 - x0)}rad` }],
        }}
      />,
    );
  }

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute', left: 0, right: 0,
        top: ALTURA_DO_VALOR + ESPACO_DO_VALOR, height: ALTURA,
      }}
    >
      {/* O 0 dB: sem ele nao se ve de onde a onda sobe ou desce. */}
      <View style={{
        position: 'absolute', left: 0, right: 0, top: meio - 0.5, height: 1,
        backgroundColor: colors.borderStrong,
      }} />
      {area}
      {/* Opacidade no grupo e nao em cada segmento: onde dois se tocam nao
          fica um ponto mais claro. */}
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, opacity: 0.9 }}>
        {linha}
      </View>
    </View>
  );
}, (a, b) => a.largura === b.largura
  && a.ganhos.length === b.ganhos.length
  && a.ganhos.every((v, i) => v === b.ganhos[i]));

/**
 * "Custom": o estado quando os ganhos nao batem com perfil nenhum. Nao se
 * carrega -- diz so onde se esta. Tracejado para nao se confundir com um perfil
 * escolhido, que e cheio.
 */
function PerfilAMao() {
  return (
    <View
      accessible
      accessibilityLabel="Custom, selected"
      style={{
        minHeight: 36,
        paddingHorizontal: 14,
        justifyContent: 'center',
        borderRadius: 24,
        borderCurve: 'continuous',
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: colors.borderStrong,
      }}
    >
      <Text style={{ fontSize: 12, fontWeight: '600', color: colors.text }}>Custom</Text>
    </View>
  );
}

/** Um preset como a fila o mostra. Os da app de origem, se ninguem passar
 * outros; quem tem os da pessoa passa os visiveis (lib/presetsDoEqualizador.ts). */
export type PresetNaFila = { id: string; nome: string; ganhos: readonly number[] };
/** Nao colide com preset nenhum: os teus comecam por `u-`, e os da app sao os do `PERFIS`. */
const ID_DO_RECOMENDADO = 'recomendado';
const DA_APP: readonly PresetNaFila[] = PERFIS;

export function Equalizador({
  ganhos,
  aoMudar,
  /** Uma nota por cima, quando ha alguma coisa a dizer (por exemplo, que o
   *  modulo nativo nao esta neste binario). */
  nota,
  /** As bandas num cartao proprio. A folha precisa dele; nas Definicoes o
   *  equalizador ja esta dentro do cartao da seccao. */
  moldura = false,
  /** Quanto a fila de perfis pode sair para os lados, ate a borda de quem a
   *  contem: assim desliza ate ao fim em vez de ser cortada a meio de um. */
  sangria = 0,
  /** Os presets da fila, pela ordem em que aparecem. */
  presets = DA_APP,
  aoEscolherPreset,
  /** Sem a fila de presets: so as bandas. E o editor de um preset, onde
   *  escolher outro a meio seria trocar o que se esta a editar. */
  semPresets = false,
  /** O Recommended (25/10): o primeiro da fila, sempre, e a linha do que esta
   *  ligado por baixo quando e o escolhido. Quem o passa decide o que o toque
   *  faz (na faixa ou no padrao). */
  recomendado,
  /** Só para ver (a seguir um amigo ou a Jam): sem a linha "Touch a band…",
   *  que ali seria mentira. */
  soVer = false,
}: {
  ganhos: readonly number[];
  aoMudar: (ganhos: number[]) => void;
  nota?: string;
  moldura?: boolean;
  sangria?: number;
  presets?: readonly PresetNaFila[];
  /** Distingue escolher um preset de ajustar uma banda. */
  aoEscolherPreset?: (id: string) => void;
  semPresets?: boolean;
  recomendado?: { escolhido: boolean; aoEscolher: () => void; linha: React.ReactNode };
  soVer?: boolean;
}) {
  const g = normalizar(ganhos);
  // A coluna (no ecrã) com o dedo, para a linha de cima e a bola que cresce.
  const [tocada, setTocada] = useState<number | null>(null);
  const colunaTocada = tocada === null ? null : BANDAS_NO_ECRA[tocada] ?? null;
  // Com o Recommended escolhido nenhum outro acende, mesmo que a curva dele
  // calhe ser a de um (plana, no altifalante, e a do Flat).
  const comRecomendado = !!recomendado?.escolhido;
  const perfil = comRecomendado ? null : presetDosGanhos(presets, g);
  const idEscolhido = comRecomendado ? ID_DO_RECOMENDADO : perfil?.id;
  const [largura, setLargura] = useState(0);

  // A fila de perfis desliza, e o escolhido tem de estar a vista: ao abrir
  // (o Late night e o ultimo) e quando muda. So se mexe se estiver tapado.
  const filaRef = useRef<ScrollView>(null);
  const posicoesRef = useRef<Record<string, { x: number; w: number }>>({});
  const visivelRef = useRef({ largura: 0, desvio: 0 });
  const mostrar = (id: string | undefined, animado: boolean) => {
    const p = id ? posicoesRef.current[id] : undefined;
    const { largura: vista, desvio } = visivelRef.current;
    if (!p || !vista) return;
    if (p.x + p.w > desvio + vista) {
      filaRef.current?.scrollTo({ x: p.x + p.w + sangria - vista, animated: animado });
    } else if (p.x < desvio) {
      filaRef.current?.scrollTo({ x: Math.max(0, p.x - sangria), animated: animado });
    }
  };
  // `mostrar` so le refs: nasce a cada render, e com ele nas dependencias a
  // fila mexia-se a cada ganho arrastado em vez de so quando o perfil muda.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { mostrar(idEscolhido, true); }, [idEscolhido]);

  // As colunas vão pela ordem do ecrã (por frequência, 1/12); cada uma lê e
  // escreve o ganho da sua banda (`coluna.banda`), que continua na ordem de
  // `BANDAS`. A onda faz a mesma troca por dentro (`ondaDoEqualizador`).
  const bandas = (
    <View>
      {soVer ? null : (
        <LinhaDaBanda coluna={colunaTocada} valor={colunaTocada ? g[colunaTocada.banda] : 0} />
      )}
      <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
        <OndaDoEqualizador ganhos={g} largura={largura} />
        <View style={{ flexDirection: 'row' }}>
          {BANDAS_NO_ECRA.map((coluna, i) => (
            <DeslizadorDeBanda
              key={coluna.etiqueta}
              valor={g[coluna.banda]}
              coluna={coluna}
              tocada={tocada === i}
              aoTocar={(sim) => setTocada((t) => (sim ? i : t === i ? null : t))}
              aoMudar={(v) => {
                const novo = g.slice();
                novo[coluna.banda] = v;
                aoMudar(normalizar(novo));
              }}
            />
          ))}
        </View>
      </View>
    </View>
  );

  return (
    <View style={{ gap: spacing.md }}>
      {nota ? (
        <Text style={[type.caption, { color: colors.textTertiary }]}>{nota}</Text>
      ) : null}

      {semPresets ? null : <ScrollView
        ref={filaRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -sangria }}
        contentContainerStyle={{ paddingHorizontal: sangria, gap: spacing.xs }}
        onLayout={(e) => {
          visivelRef.current.largura = e.nativeEvent.layout.width;
          mostrar(idEscolhido, false);
        }}
        onScroll={(e) => { visivelRef.current.desvio = e.nativeEvent.contentOffset.x; }}
        scrollEventThrottle={32}
      >
        {recomendado ? (
          <View onLayout={(e) => {
            const { x, width } = e.nativeEvent.layout;
            posicoesRef.current[ID_DO_RECOMENDADO] = { x, w: width };
            if (comRecomendado) mostrar(ID_DO_RECOMENDADO, false);
          }}>
            <SelectionPill
              selected={comRecomendado}
              label="Recommended"
              palette={PALETA_DOS_PERFIS}
              onPress={() => { hapticSelection(); recomendado.aoEscolher(); }}
            />
          </View>
        ) : null}
        {!perfil && !comRecomendado && <PerfilAMao />}
        {presets.map((p) => (
          <View
            key={p.id}
            onLayout={(e) => {
              const { x, width } = e.nativeEvent.layout;
              posicoesRef.current[p.id] = { x, w: width };
              if (p.id === perfil?.id) mostrar(p.id, false);
            }}
          >
            <SelectionPill
              selected={perfil?.id === p.id}
              label={p.nome}
              palette={PALETA_DOS_PERFIS}
              onPress={() => { hapticSelection(); aoEscolherPreset?.(p.id); aoMudar(normalizar(p.ganhos)); }}
            />
          </View>
        ))}
      </ScrollView>}
      {comRecomendado && !semPresets ? recomendado!.linha : null}

      {moldura ? (
        <View style={{
          backgroundColor: colors.surface,
          borderRadius: radii.lg,
          borderCurve: 'continuous',
          borderWidth: 0.5,
          borderColor: colors.border,
          paddingTop: spacing.md,
          paddingBottom: spacing.md,
          paddingHorizontal: spacing.xs,
        }}>
          {bandas}
        </View>
      ) : bandas}
    </View>
  );
}

/**
 * O "repor" a parte, para cada sitio o por onde lhe faz sentido. Uma pilula,
 * como o Reset da velocidade ao lado; apagada quando ja nao ha nada a repor.
 */
export function ReporEqualizador({ aoRepor, desativado = false }: { aoRepor: () => void; desativado?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Reset equalizer"
      accessibilityState={{ disabled: desativado }}
      disabled={desativado}
      hitSlop={6}
      onPress={() => { hapticSelection(); aoRepor(); }}
      style={({ pressed }) => ({
        minHeight: 28,
        paddingHorizontal: spacing.md,
        justifyContent: 'center',
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        opacity: desativado ? 0.35 : pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ fontSize: 12, fontWeight: '600', color: colors.textSecondary }}>Reset</Text>
    </Pressable>
  );
}

/**
 * Guardar a curva como preset: a mesma pilula do Reset, mas cheia -- e a acao
 * que se oferece, e o "ligado" da app e a branco. So aparece quando a curva
 * ainda nao e preset nenhum (`podeGuardarComoPreset`).
 */
export function BotaoGuardarPreset({ aoGuardar }: { aoGuardar: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Save as preset"
      hitSlop={6}
      onPress={() => { hapticSelection(); aoGuardar(); }}
      style={({ pressed }) => ({
        minHeight: 28,
        paddingHorizontal: spacing.md,
        justifyContent: 'center',
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.text,
        backgroundColor: colors.text,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ fontSize: 12, fontWeight: '600', color: colors.bg }}>Save</Text>
    </Pressable>
  );
}

const LARGURA_DA_MINIATURA = 46;
const ALTURA_DA_MINIATURA = 30;
/** Na miniatura a escala e mais apertada do que nas bandas: com os ±20 dB
 * inteiros, um perfil de ±5 era uma linha direita a 46 pontos de largura. */
const ESCALA_DA_MINIATURA = 2.5;

/**
 * A forma de um preset em ponto pequeno, para as listas das Definicoes. A
 * mesma onda das bandas (`ondaDoEqualizador`), com a escala apertada.
 */
export const MiniaturaDaCurva = memo(function MiniaturaDaCurva({ ganhos }: { ganhos: readonly number[] }) {
  const ampliados = normalizar(ganhos).map((v) => Math.max(-GANHO_MAXIMO, Math.min(GANHO_MAXIMO, v * ESCALA_DA_MINIATURA)));
  const w = LARGURA_DA_MINIATURA, h = ALTURA_DA_MINIATURA, meio = h / 2;
  const y = ondaDoEqualizador(ampliados, w, h);
  const pecas: React.ReactNode[] = [];
  for (let x0 = 0; x0 < w; x0 += 2) {
    const x1 = Math.min(w, x0 + 2);
    const y0 = y(x0), y1 = y(x1);
    const topo = y((x0 + x1) / 2);
    if (Math.abs(topo - meio) >= 0.5) {
      pecas.push(<View key={`a${x0}`} style={{
        position: 'absolute', left: x0, width: x1 - x0, top: Math.min(topo, meio),
        height: Math.abs(topo - meio), backgroundColor: COR_DA_AREA,
      }} />);
    }
    const comprimento = Math.hypot(x1 - x0, y1 - y0) + 0.5;
    pecas.push(<View key={`l${x0}`} style={{
      position: 'absolute', left: (x0 + x1) / 2 - comprimento / 2, top: (y0 + y1) / 2 - 0.75,
      width: comprimento, height: 1.5, borderRadius: 1, backgroundColor: colors.text,
      transform: [{ rotate: `${Math.atan2(y1 - y0, x1 - x0)}rad` }],
    }} />);
  }
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: w, height: h, borderRadius: radii.sm, overflow: 'hidden',
        backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.border,
      }}
    >
      <View style={{ position: 'absolute', left: 0, right: 0, top: meio - 0.5, height: 1, backgroundColor: colors.border }} />
      {pecas}
    </View>
  );
}, (a, b) => a.ganhos.length === b.ganhos.length && a.ganhos.every((v, i) => v === b.ganhos[i]));

export { PLANO, GANHO_MAXIMO };
