import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import {
  PanGestureHandler, State, TapGestureHandler, type PanGestureHandlerGestureEvent,
  type PanGestureHandlerStateChangeEvent, type TapGestureHandlerStateChangeEvent,
} from 'react-native-gesture-handler';
import { colors, radii } from '../theme';
import { hapticSelection } from '../lib/haptics';
import { ESTADO } from '../lib/movimento';
import { pedirFluidez, segurarFluidez } from '../state/fluidez';

const BOLA = 26;

/**
 * Uma barra que se arrasta (28/11, a opacidade do Liquid Glass na Customise: o
 * João pediu "uma dragable bar"). Anda aos `passo`, com um toque a cada um, e o
 * valor vai à direita.
 *
 * O dedo só é da barra quando anda na horizontal (28/11, B1 da análise do
 * iPhone). Antes ativava ao primeiro ponto (`minDist` 0) e aplicava logo no
 * BEGAN, como as bandas do equalizador: um dedo que pousava na pista para rolar
 * a Customise mudava a opacidade ou o desfocado e a página não rolava. Agora o
 * arrasto ativa a 6 pt na horizontal e falha a 8 pt na vertical (a página rola),
 * e um toque parado acerta o valor por um `TapGestureHandler` à parte, que falha
 * sozinho se a página começar a rolar.
 *
 * A bola segue o dedo no driver nativo (28/11, B2): antes só andava quando o
 * valor mudava na store, aos saltos de 5 % (~15 pt). O `x` do dedo vai direto
 * para a bola e para o cheio (um `Animated.event`), e só o valor arredondado vai
 * à store, com o toque a cada passo; ao largar, a bola assenta no passo.
 */
export function Deslizador({ valor, min = 0, max = 100, passo = 5, rotulo, formatar, aoMudar }: {
  valor: number;
  min?: number;
  max?: number;
  passo?: number;
  /** Para o VoiceOver. */
  rotulo: string;
  formatar: (v: number) => string;
  aoMudar: (v: number) => void;
}) {
  const larguraRef = useRef(0);
  const [largura, setLargura] = useState(0);
  /** O centro da bola, em pontos a contar da esquerda da pista. */
  const dedo = useRef(new Animated.Value(0)).current;
  const largarRef = useRef<(() => void) | null>(null);
  const ultimoRef = useRef(valor);
  ultimoRef.current = valor;
  const aoMudarRef = useRef(aoMudar);
  aoMudarRef.current = aoMudar;
  const arrastoRef = useRef(false);

  const aplicar = (x: number) => {
    const w = larguraRef.current - BOLA;
    if (w <= 0) return;
    const f = Math.max(0, Math.min(1, (x - BOLA / 2) / w));
    const novo = Math.round((min + f * (max - min)) / passo) * passo;
    if (novo === ultimoRef.current) return;
    ultimoRef.current = novo;
    hapticSelection();
    aoMudarRef.current(novo);
  };
  const centroDe = (v: number) => {
    const w = larguraRef.current - BOLA;
    const f = max > min ? (Math.min(max, Math.max(min, v)) - min) / (max - min) : 0;
    return BOLA / 2 + Math.max(0, w) * f;
  };
  // Fora do arrasto, a bola mostra o valor (um toque, o VoiceOver, um preset).
  useEffect(() => {
    if (!arrastoRef.current) dedo.setValue(centroDe(valor));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor, largura]);
  // O `x` do Gesture Handler é relativo à própria pista, em todo o gesto.
  const aoMudarDeEstado = useMemo(() => (e: PanGestureHandlerStateChangeEvent) => {
    const { state, x } = e.nativeEvent;
    if (state === State.ACTIVE) {
      arrastoRef.current = true;
      largarRef.current?.();
      largarRef.current = segurarFluidez(400);
      dedo.setValue(x);
      aplicar(x);
      return;
    }
    if (state === State.END || state === State.FAILED || state === State.CANCELLED) {
      if (!arrastoRef.current) return;
      arrastoRef.current = false;
      largarRef.current?.();
      largarRef.current = null;
      // A bola assenta no passo que ficou.
      pedirFluidez(400);
      Animated.spring(dedo, { toValue: centroDe(ultimoRef.current), ...ESTADO, useNativeDriver: true }).start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const aoArrastar = useMemo(() => Animated.event([{ nativeEvent: { x: dedo } }], {
    useNativeDriver: true,
    listener: (e: PanGestureHandlerGestureEvent) => { if (arrastoRef.current) aplicar(e.nativeEvent.x); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);
  useEffect(() => () => { largarRef.current?.(); }, []);
  const aoTocar = useMemo(() => (e: TapGestureHandlerStateChangeEvent) => {
    if (e.nativeEvent.state === State.ACTIVE) aplicar(e.nativeEvent.x);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A bola e o cheio andam pelo `dedo`, presos às pontas da pista.
  const ponta = Math.max(BOLA / 2 + 1, largura - BOLA / 2);
  const preso = dedo.interpolate({ inputRange: [BOLA / 2, ponta], outputRange: [BOLA / 2, ponta], extrapolate: 'clamp' });
  const bolaX = Animated.subtract(preso, BOLA / 2);
  const cheioX = Animated.subtract(preso, largura);
  return (
    <View style={styles.linha}>
      <TapGestureHandler maxDist={8} onHandlerStateChange={aoTocar}>
      <View collapsable={false} style={styles.alvo}>
      <PanGestureHandler activeOffsetX={[-6, 6]} failOffsetY={[-8, 8]}
        onHandlerStateChange={aoMudarDeEstado} onGestureEvent={aoArrastar}>
        <View
          collapsable={false}
          onLayout={(e) => { larguraRef.current = e.nativeEvent.layout.width; setLargura(e.nativeEvent.layout.width); }}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={rotulo}
          accessibilityValue={{ min, max, now: valor, text: formatar(valor) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => {
            const p = e.nativeEvent.actionName === 'increment' ? passo : e.nativeEvent.actionName === 'decrement' ? -passo : 0;
            const novo = Math.max(min, Math.min(max, valor + p));
            if (!p || novo === valor) return;
            hapticSelection();
            aoMudarRef.current(novo);
          }}
          style={styles.pista}
        >
          <View style={styles.fundo}>
            <Animated.View style={[styles.cheio, { transform: [{ translateX: cheioX }] }]} />
          </View>
          <Animated.View style={[styles.bola, { opacity: largura > 0 ? 1 : 0, transform: [{ translateX: bolaX }] }]} />
        </View>
      </PanGestureHandler>
      </View>
      </TapGestureHandler>
      <Text style={styles.valor}>{formatar(valor)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  alvo: { flex: 1 },
  pista: { height: 36, justifyContent: 'center' },
  fundo: { position: 'absolute', left: 0, right: 0, height: 4, borderRadius: radii.pill, backgroundColor: colors.border, overflow: 'hidden' },
  // O cheio tem a largura toda e anda para a esquerda: a ponta direita fica no centro da bola.
  cheio: { position: 'absolute', left: 0, right: 0, height: 4, backgroundColor: colors.text },
  bola: {
    position: 'absolute', left: 0, width: BOLA, height: BOLA, borderRadius: BOLA / 2, backgroundColor: '#fff',
    shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 4, shadowOffset: { width: 0, height: 2 },
  },
  valor: { minWidth: 42, textAlign: 'right', fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'], color: colors.textSecondary },
});
