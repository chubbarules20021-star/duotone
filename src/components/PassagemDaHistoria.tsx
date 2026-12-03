import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { pedirFluidez } from '../state/fluidez';

/** Um retângulo no ecrã (o do cartão da Home, `measureInWindow`). */
export type Origem = { x: number; y: number; w: number; h: number };

/**
 * As fases da passagem:
 *  - `abrir`: o eclipse cresce a partir do cartão até tapar o ecrã;
 *  - `revelar`: com a story pronta, o escuro some e ela começa à vista;
 *  - `aberta`: só a story;
 *  - `tapar`: ao fechar, o escuro volta por cima da story;
 *  - `fechar`: o eclipse encolhe de volta para dentro do cartão.
 */
export type FaseDaPassagem = 'abrir' | 'revelar' | 'aberta' | 'tapar' | 'fechar';

const DURACAO: Record<FaseDaPassagem, number> = { abrir: 640, revelar: 360, aberta: 0, tapar: 220, fechar: 560 };
const NATIVO = Platform.OS !== 'web';
const FUNDO = '#060608';
/** A luz à frente do escuro: o roxo da abertura da story no iPhone; metal no PC (sem roxo). */
const AURA = Platform.OS === 'web' ? 'rgba(233,234,238,0.22)' : 'rgba(139,92,246,0.5)';
const AURA_LONGE = Platform.OS === 'web' ? 'rgba(233,234,238,0.08)' : 'rgba(236,72,153,0.22)';

/** O ecrã inteiro cabe num círculo com este diâmetro, a partir de (cx, cy). */
export function diametroQueTapa(cx: number, cy: number, largura: number, altura: number): number {
  return 2 * Math.hypot(Math.max(cx, largura - cx), Math.max(cy, altura - cy)) + 4;
}

/** O cartão está à vista (e não noutro separador, fora do ecrã)? */
export function origemAVista(o: Origem | null, largura: number, altura: number): boolean {
  return !!o && o.w > 8 && o.h > 8 && o.x + o.w > 0 && o.x < largura && o.y + o.h > 0 && o.y < altura;
}

/**
 * "Your 2026" (3/12/2026, o João: "uma transição fixe ao entrar no wrap, e quando
 * aparece pela primeira vez também"): um eclipse. O escuro da story nasce no meio do
 * cartão da Home e cresce até tapar o ecrã, com uma aura à frente; a story começa
 * por baixo dele, às escuras, e as fitas da abertura entram quando ele some. Ao
 * fechar, o mesmo ao contrário: o escuro encolhe para dentro do cartão.
 *
 * Sem cartão à vista (o Year in review, outro separador), nasce no meio do ecrã.
 * Um círculo só com cor e raio, escalado: no iPhone não tem imagem por trás, e a
 * escala corre no relógio nativo.
 */
export function PassagemDaHistoria({ fase, origem, aoFim }: {
  fase: FaseDaPassagem;
  origem: Origem | null;
  aoFim: (fase: FaseDaPassagem) => void;
}) {
  const { width, height } = useWindowDimensions();
  const aVista = origemAVista(origem, width, height);
  const cx = aVista ? origem!.x + origem!.w / 2 : width / 2;
  const cy = aVista ? origem!.y + origem!.h / 2 : height / 2;
  const D = diametroQueTapa(cx, cy, width, height);
  const escala = useRef(new Animated.Value(fase === 'abrir' ? 0 : 1)).current;
  const opacidade = useRef(new Animated.Value(fase === 'revelar' ? 1 : fase === 'aberta' ? 0 : 1)).current;
  const fim = useRef(aoFim);
  fim.current = aoFim;

  useEffect(() => {
    const ms = DURACAO[fase];
    let anim: Animated.CompositeAnimation | null = null;
    // Uma curva de entrada e saída suave: arranca devagar (vê-se o círculo nascer no
    // cartão), corre a meio, e pousa.
    const curva = Easing.bezier(0.7, 0, 0.3, 1);
    if (fase === 'abrir') {
      opacidade.setValue(1);
      anim = Animated.timing(escala, { toValue: 1, duration: ms, easing: curva, useNativeDriver: NATIVO });
    } else if (fase === 'revelar') {
      escala.setValue(1);
      anim = Animated.timing(opacidade, { toValue: 0, duration: ms, easing: Easing.out(Easing.quad), useNativeDriver: NATIVO });
    } else if (fase === 'tapar') {
      escala.setValue(1);
      anim = Animated.timing(opacidade, { toValue: 1, duration: ms, easing: Easing.in(Easing.quad), useNativeDriver: NATIVO });
    } else if (fase === 'fechar') {
      opacidade.setValue(1);
      anim = Animated.timing(escala, { toValue: 0, duration: ms, easing: curva, useNativeDriver: NATIVO });
    }
    if (!anim) return;
    pedirFluidez(ms + 150);
    anim.start(({ finished }) => { if (finished) fim.current(fase); });
    return () => anim?.stop();
  }, [fase, escala, opacidade]);

  if (fase === 'aberta') return null;
  const circulo = { position: 'absolute' as const, left: cx - D / 2, top: cy - D / 2, width: D, height: D, borderRadius: D / 2 };
  // A aura vai um pouco à frente do escuro, e apaga-se quando ele chega aos cantos.
  const aura = (folga: number) => ({
    transform: [{ scale: Animated.add(escala, folga) }],
    opacity: escala.interpolate({ inputRange: [0, 0.03, 0.8, 1], outputRange: [0, 1, 0.6, 0], extrapolate: 'clamp' }),
  });
  return (
    <Animated.View pointerEvents={fase === 'revelar' ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, { opacity: opacidade }]}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Animated.View style={[circulo, { backgroundColor: AURA_LONGE }, aura(0.06)]} />
        <Animated.View style={[circulo, { backgroundColor: AURA }, aura(0.025)]} />
        <Animated.View style={[circulo, { backgroundColor: FUNDO, transform: [{ scale: escala }] }]} />
      </View>
    </Animated.View>
  );
}
