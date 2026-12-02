import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import {
  PanGestureHandler, State,
  type PanGestureHandlerGestureEvent, type PanGestureHandlerStateChangeEvent,
} from 'react-native-gesture-handler';
import { limitarFim, limitarInicio, relogioDoCorte } from '../lib/corteDaFaixa';
import { hapticSelection } from '../lib/haptics';
import { colors, radii, type } from '../theme';

const ALTURA_TOQUE = 44;
const TRILHO = 4;
const BOLA = 18;
/** O toque vibra de cinco em cinco segundos: a um por segundo eram 180 toques numa música. */
const DEGRAU_DO_TOQUE_S = 5;

type Qual = 'inicio' | 'fim';

/**
 * A barra do início e do fim de uma música, no iPhone (1/12, lib/corteDaFaixa.ts).
 *
 * A mesma forma da barra da velocidade (`BarraVelocidade.tsx`): o trilho fino,
 * o troço escolhido aceso, as bolas brancas. Duas bolas em vez de uma: o dedo
 * agarra a mais próxima de onde tocou, e o tempo dela aparece por cima enquanto
 * se arrasta (um polegar tapa a bola).
 *
 * Do Gesture Handler, com `minDist` 0, pela razão da barra da velocidade: com o
 * PanResponder a folha nativa roubava o arrasto. O valor acompanha o dedo e só
 * se guarda ao largar: uma escrita por gesto, não por segundo.
 *
 * O leitor de ecrã vê duas peças ajustáveis, "Start" e "End", de um segundo
 * em um segundo.
 */
export function BarraDoCorte({
  duracaoS, inicioS, fimS, posicaoS, aoMudar,
}: {
  duracaoS: number;
  inicioS: number;
  fimS: number;
  /** Onde a música vai, quando é a que toca: uma risca no trilho. */
  posicaoS: number | null;
  aoMudar: (inicioS: number, fimS: number) => void;
}) {
  const [largura, setLargura] = useState(0);
  const [previa, setPrevia] = useState<{ inicio: number; fim: number; qual: Qual } | null>(null);
  const previaRef = useRef<typeof previa>(null);
  // Uma mudança de fora (o "Set to now", o outro aparelho) cancela o gesto por aplicar.
  useEffect(() => { previaRef.current = null; setPrevia(null); }, [inicioS, fimS, duracaoS]);

  // O gesto é criado UMA vez: o que muda entre renders passa por refs.
  const larguraRef = useRef(0);
  larguraRef.current = largura;
  const valoresRef = useRef({ duracaoS, inicioS, fimS });
  valoresRef.current = { duracaoS, inicioS, fimS };
  const aoMudarRef = useRef(aoMudar);
  aoMudarRef.current = aoMudar;

  const segundosEm = (x: number) => {
    const w = larguraRef.current;
    return w > 0 ? (Math.max(0, Math.min(x, w)) / w) * valoresRef.current.duracaoS : 0;
  };
  const mover = (x: number) => {
    const p = previaRef.current;
    if (!p) return;
    const { duracaoS: d } = valoresRef.current;
    const s = segundosEm(x);
    const novo = p.qual === 'inicio'
      ? { ...p, inicio: limitarInicio(s, p.fim, d) }
      : { ...p, fim: limitarFim(s, p.inicio, d) };
    const antes = p.qual === 'inicio' ? p.inicio : p.fim;
    const depois = p.qual === 'inicio' ? novo.inicio : novo.fim;
    if (antes === depois) return;
    if (Math.floor(antes / DEGRAU_DO_TOQUE_S) !== Math.floor(depois / DEGRAU_DO_TOQUE_S)) hapticSelection();
    previaRef.current = novo;
    setPrevia(novo);
  };

  const aoMexer = useMemo(() => (e: PanGestureHandlerGestureEvent) => {
    if (previaRef.current) mover(e.nativeEvent.x);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const aoMudarDeEstado = useMemo(() => (e: PanGestureHandlerStateChangeEvent) => {
    const { state, x } = e.nativeEvent;
    if (state === State.BEGAN || state === State.ACTIVE) {
      if (!previaRef.current) {
        // Agarra a bola mais perto do dedo; no meio das duas, a do lado para onde se tocou.
        const { inicioS: i, fimS: f } = valoresRef.current;
        const s = segundosEm(x);
        const qual: Qual = Math.abs(s - i) < Math.abs(s - f) || (Math.abs(s - i) === Math.abs(s - f) && s < i) ? 'inicio' : 'fim';
        previaRef.current = { inicio: i, fim: f, qual };
        setPrevia(previaRef.current);
        hapticSelection();
        mover(x);
      }
      return;
    }
    // FAILED depois do BEGAN é um TOQUE (como na barra da velocidade): conta.
    if (state === State.END || state === State.FAILED) {
      const p = previaRef.current;
      if (!p) return;
      mover(x);
      const fim = previaRef.current ?? p;
      previaRef.current = null; setPrevia(null);
      const { inicioS: i, fimS: f } = valoresRef.current;
      if (fim.inicio !== i || fim.fim !== f) aoMudarRef.current(fim.inicio, fim.fim);
      return;
    }
    if (state === State.CANCELLED) { previaRef.current = null; setPrevia(null); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const inicio = previa?.inicio ?? inicioS;
  const fim = previa?.fim ?? fimS;
  const fr = (s: number) => (duracaoS > 0 ? Math.max(0, Math.min(1, s / duracaoS)) : 0);
  const fInicio = fr(inicio), fFim = fr(fim);

  const ajustar = (qual: Qual, passo: number) => {
    const { duracaoS: d, inicioS: i, fimS: f } = valoresRef.current;
    if (qual === 'inicio') {
      const novo = limitarInicio(i + passo, f, d);
      if (novo !== i) { hapticSelection(); aoMudarRef.current(novo, f); }
    } else {
      const novo = limitarFim(f + passo, i, d);
      if (novo !== f) { hapticSelection(); aoMudarRef.current(i, novo); }
    }
  };
  const bola = (qual: Qual, f: number, s: number) => {
    const ativa = previa?.qual === qual;
    const tamanho = ativa ? BOLA + 4 : BOLA;
    return (
      <View
        key={qual}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={qual === 'inicio' ? 'Start' : 'End'}
        accessibilityValue={{ min: 0, max: Math.round(duracaoS), now: Math.round(s), text: relogioDoCorte(s) }}
        accessibilityActions={[{ name: 'increment', label: 'Later' }, { name: 'decrement', label: 'Earlier' }]}
        onAccessibilityAction={(ev) => ajustar(qual, ev.nativeEvent.actionName === 'increment' ? 1 : -1)}
        style={{
          position: 'absolute', left: `${f * 100}%`, top: (ALTURA_TOQUE - tamanho) / 2,
          width: tamanho, height: tamanho, marginLeft: -tamanho / 2,
          borderRadius: radii.pill, backgroundColor: colors.text,
        }}
      />
    );
  };

  return (
    <View>
      {/* O tempo da bola que se arrasta, por cima dela: o polegar tapa-a. Altura
          fixa, para a barra não saltar debaixo do dedo quando aparece. */}
      <View pointerEvents="none" style={{ height: 18 }}>
        {previa ? (
          <Text style={[type.caption, {
            position: 'absolute', left: `${(previa.qual === 'inicio' ? fInicio : fFim) * 100}%`, width: 60, marginLeft: -30,
            textAlign: 'center', color: colors.text, fontWeight: '700', fontVariant: ['tabular-nums'],
          }]}>
            {relogioDoCorte(previa.qual === 'inicio' ? previa.inicio : previa.fim)}
          </Text>
        ) : null}
      </View>
      <PanGestureHandler minDist={0} onGestureEvent={aoMexer} onHandlerStateChange={aoMudarDeEstado}>
        <View
          onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
          collapsable={false}
          style={{ height: ALTURA_TOQUE, justifyContent: 'center' }}
        >
          <View style={{ height: TRILHO, borderRadius: radii.pill, backgroundColor: colors.border, overflow: 'hidden' }}>
            <View style={{ position: 'absolute', left: `${fInicio * 100}%`, width: `${(fFim - fInicio) * 100}%`, height: TRILHO, backgroundColor: colors.text }} />
          </View>
          {/* Onde a música vai, quando é a que toca. */}
          {posicaoS != null && duracaoS > 0 ? (
            <View pointerEvents="none" style={{
              position: 'absolute', left: `${fr(posicaoS) * 100}%`, width: 2, height: 12, marginLeft: -1,
              borderRadius: 1, backgroundColor: colors.textTertiary,
            }} />
          ) : null}
          {bola('inicio', fInicio, inicio)}
          {bola('fim', fFim, fim)}
        </View>
      </PanGestureHandler>
    </View>
  );
}
