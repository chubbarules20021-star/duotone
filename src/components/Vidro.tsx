import { BlurView } from 'expo-blur';
import React, { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { DESFOCADO_DO_VIDRO, fundoDoVidro } from '../lib/vidroDaBase';
import { useAparencia } from '../state/aparencia';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { pedirFluidez } from '../state/fluidez';

/**
 * O Liquid Glass do iOS 26 (27/11, pedido do João: "o liquid glass do iOS 26 para
 * a app, como opção na Customise; de origem vem como está").
 *
 * É o vidro do sistema (`UIGlassEffect`, pelo `expo-glass-effect`), e não uma
 * imitação: refrata o que está por baixo e reage ao toque. Só existe no iOS 26 com
 * um binário compilado com o SDK dele (o CI usa o Xcode 26); noutro sítio, ou num
 * binário sem o módulo, `temLiquidGlass` é falso, a opção não aparece na Customise,
 * e tudo fica como estava.
 */
export const temLiquidGlass: boolean = (() => {
  if (Platform.OS !== 'ios') return false;
  try { return isLiquidGlassAvailable(); } catch { return false; }
})();

/** A opção ligada E o vidro disponível neste iPhone. */
export function useVidro(): boolean {
  const ligado = useAparencia((s) => s.vidro);
  return ligado && temLiquidGlass;
}

/**
 * Uma peça de vidro: o fundo de quem a usa (os filhos vão por cima).
 *
 * O vidro é o `clear`, o transparente, como na maquete
 * (`docs/personalizar-ao-vivo-maquete.html`), e em modo CLARO (28/11, depois da
 * 7.3.2: "continua baço"): no iOS 26 o vidro em modo escuro sai cinzento e
 * lamacento no aparelho (um relato nos fóruns da Apple, que a Apple reproduziu), e
 * a 7.3.0 a 7.3.2 tinham-no escuro. O quanto se vê através é do João: a opacidade
 * da Customise põe um fundo escuro POR BAIXO do vidro (`fundoDoVidro`), a camada
 * que a Apple recomenda por baixo do vidro transparente, e o vidro mostra-o com o
 * rebordo e a refração por cima. Por baixo e não por cima: por cima tapava o rebordo.
 *
 * Sem nada por baixo a 0 % (28/11, depois da 7.3.4): a 7.3.4 punha lá o desfocado
 * do sistema (o material mais fino), e ele desfoca muito e mete cinzento -- o João:
 * "ainda assim não está transparente". O baço de antes era o "Reduzir transparência"
 * do iPhone dele ligado, que torna fosco todo o vidro; o de um amigo, só com o vidro
 * limpo, "está como deve estar". O desfocado ficou como opção, a 0 de origem (a
 * barra "Glass blur", `desfocadoDoVidro`, 0 a 100 de intensidade): por baixo de tudo,
 * e o escuro por cima dele.
 *
 * O raio vai no próprio vidro e no fundo, nunca numa vista de fora com `overflow`
 * (cortado, o vidro perde o rebordo). O desfocado corta-se a si próprio.
 *
 * Aparecer e desaparecer é pelo `visivel` (28/11, A4 da análise do iPhone), nunca
 * pela opacidade de um pai: um `UIVisualEffectView` com alfa abaixo de 1 (nele ou
 * num pai) "parece errado ou não aparece", e a cápsula da música piscava, ficava
 * baça ou sumia de repente ao sair. O vidro materializa-se e desfaz-se sozinho (o
 * `UIGlassEffect` a entrar e a sair numa animação do UIKit, o `animate` do
 * `expo-glass-effect`), e o escuro e o desfocado por baixo acompanham-no.
 */
const APARECER_S = 0.22;
export function Vidro({ style, children, interativo = false, visivel = true }: {
  style?: StyleProp<ViewStyle>; children?: React.ReactNode; interativo?: boolean; visivel?: boolean;
}) {
  const opacidade = useAparencia((s) => s.opacidadeDoVidro);
  const desfocado = useAparencia((s) => s.desfocadoDoVidro);
  const reduzido = useReducedMotion();
  const aparece = useRef(new Animated.Value(visivel ? 1 : 0)).current;
  const montado = useRef(false);
  useEffect(() => {
    if (!montado.current) { montado.current = true; return undefined; }
    if (reduzido) { aparece.setValue(visivel ? 1 : 0); return undefined; }
    pedirFluidez(400);
    const a = Animated.timing(aparece, { toValue: visivel ? 1 : 0, duration: APARECER_S * 1000, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [visivel, reduzido, aparece]);
  if (!temLiquidGlass) return <View style={style}>{children}</View>;
  const raio = StyleSheet.flatten(style)?.borderRadius;
  const forma = { borderRadius: raio, borderCurve: 'continuous' as const };
  const fundo = fundoDoVidro(opacidade);
  return (
    <View style={style}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: aparece }]}>
      {desfocado > 0 ? (
        <BlurView pointerEvents="none" tint={DESFOCADO_DO_VIDRO.tint} intensity={desfocado}
          style={[StyleSheet.absoluteFill, forma, styles.corta]} />
      ) : null}
      {fundo ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, forma, { backgroundColor: fundo }]} /> : null}
      </Animated.View>
      <GlassView glassEffectStyle={{ style: visivel ? 'clear' : 'none', animate: !reduzido, animationDuration: APARECER_S }}
        colorScheme="light" isInteractive={interativo} style={[StyleSheet.absoluteFill, forma]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  corta: { overflow: 'hidden' },
});
