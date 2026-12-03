import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, ESCALA_MAXIMA, radii, spacing, type } from '../theme';
import { abrirHistoriaDoAno, useAnoNaHome, useHistoriaDoAnoAFrente } from './HistoriaDoAno';
import { PlayDeMetal } from './PlayDeMetal';

/** A cor de baixo das faixas: a da abertura da story no iPhone; o PC não usa roxo (é metal). */
const COR_DA_STORY = ['#8B5CF6', '#cbbcff'] as const;

/**
 * Uma trança de faixas cromadas, como as da story (o mesmo corte de um tubo: claro em
 * cima, a linha escura do horizonte, a cor da story por baixo). Parada: só a story mexe.
 */
export function FaixasDeMetal({ style, quantas = 5, grossura = 6, cor = COR_DA_STORY }: {
  style?: StyleProp<ViewStyle>; quantas?: number; grossura?: number; cor?: readonly [string, string];
}) {
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', gap: grossura / 2 }, style]}>
      {Array.from({ length: quantas }, (_, i) => (
        <LinearGradient key={i}
          colors={['#ffffff', '#c4c7ce', '#5c5f68', '#1f2128', cor[0], cor[1]]}
          locations={[0, 0.25, 0.45, 0.55, 0.82, 1]}
          style={{ height: grossura, borderRadius: grossura / 2 }} />
      ))}
    </View>
  );
}

/**
 * "Your 2026" na Home do iPhone (3/12/2026), por cima da Daily mix e com a forma dela
 * (a altura, o quadrado à esquerda, o play de metal): depois de aparecer uma vez, a
 * story fica aqui durante a época. Ver `HistoriaDoAno.tsx`.
 */
export function CartaoDoAno({ style }: { style?: StyleProp<ViewStyle> }) {
  const ano = useAnoNaHome((s) => s.ano);
  const aFrente = useHistoriaDoAnoAFrente((s) => s.aFrente);
  const [aAbrir, setAAbrir] = useState(false);
  // A story lê o ano antes de abrir: até ela estar à frente, o play diz que está a tratar.
  useEffect(() => { if (aFrente) setAAbrir(false); }, [aFrente]);
  useEffect(() => {
    if (!aAbrir) return;
    const t = setTimeout(() => setAAbrir(false), 10000);
    return () => clearTimeout(t);
  }, [aAbrir]);
  if (ano === null) return null;
  const abrir = () => { setAAbrir(true); abrirHistoriaDoAno(ano); };
  return (
    <Pressable onPress={abrir} accessibilityRole="button" accessibilityLabel={`Your ${ano}, your year in music`}
      style={({ pressed }) => [estilos.cartao, style, { opacity: pressed ? 0.9 : 1 }]}>
      <LinearGradient colors={['#2a1a5e', '#140d2c', '#08070d']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {/* As faixas só espreitam pelas bordas: o texto fica no escuro do meio. */}
      <FaixasDeMetal style={{ left: '42%', right: -40, top: -36, transform: [{ rotate: '-7deg' }] }} />
      <FaixasDeMetal quantas={4} style={{ left: '40%', right: -40, bottom: -30, transform: [{ rotate: '-7deg' }], opacity: 0.85 }} />
      <View style={estilos.quadrado}>
        <LinearGradient colors={[colors.surfaceHigh, colors.bg]} style={StyleSheet.absoluteFill} />
        <Image source={require('../../assets/auth-logo.png')} style={{ width: 96, height: 96 }} contentFit="contain" />
      </View>
      <View style={estilos.textos}>
        <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={estilos.rotulo}>Your year in music</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={estilos.titulo}>Your {ano}</Text>
        <Text numberOfLines={3} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={[type.caption, { color: 'rgba(255,255,255,0.78)' }]}>Your minutes, top artists and song of the year.</Text>
      </View>
      <PlayDeMetal lado={48} label={`Watch your ${ano}`} onPress={abrir} ocupado={aAbrir} hitSlop={8}
        style={{ position: 'absolute', right: spacing.lg, bottom: spacing.lg }} />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  cartao: { height: 180, borderRadius: radii.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surfaceHigh },
  quadrado: {
    position: 'absolute', left: spacing.lg, top: spacing.lg, width: 148, height: 148, borderRadius: radii.md, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.16)',
  },
  textos: { position: 'absolute', left: spacing.lg + 148 + spacing.md, right: spacing.lg, top: spacing.lg, bottom: 76, gap: 4 },
  // O rótulo é o do "PLAYING FROM" do leitor.
  rotulo: { fontSize: 11, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase', color: 'rgba(255,255,255,0.62)' },
  titulo: { fontSize: 28, fontWeight: '800', color: '#fff' },
});
