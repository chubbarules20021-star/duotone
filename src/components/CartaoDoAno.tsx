import { useIsFocused } from '@react-navigation/native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { runOnJS, SensorType, useAnimatedReaction, useAnimatedSensor, useSharedValue } from 'react-native-reanimated';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { traduzir } from '../i18n';
import { useAbertura } from '../state/abertura';
import { useAparencia } from '../state/aparencia';
import { pedirFluidez } from '../state/fluidez';
import { usePlayer } from '../state/player';
import { colors, ESCALA_MAXIMA, radii, spacing, type } from '../theme';
import { MARGEM_DA_PAGINA, paginaDoCartao } from '../wrapped/cartaoDoAno';
import { abrirHistoriaDoAno, useAnoNaHome, useOrigemDoAno, useSinalDoCartao } from './HistoriaDoAno';
import type { Origem } from './PassagemDaHistoria';
import { PlayDeMetal } from './PlayDeMetal';

/**
 * Uma trança de faixas cromadas, como as da story (o mesmo corte de um tubo: claro em
 * cima, a linha escura do horizonte, a cor da story por baixo). Parada: é o cartão de
 * antes, que fica enquanto o WebGL carrega e quando ele não existe.
 */
export function FaixasDeMetal({ style, quantas = 5, grossura = 6 }: { style?: StyleProp<ViewStyle>; quantas?: number; grossura?: number }) {
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', gap: grossura / 2 }, style]}>
      {Array.from({ length: quantas }, (_, i) => (
        <LinearGradient key={i}
          colors={['#ffffff', '#c4c7ce', '#5c5f68', '#1f2128', '#8B5CF6', '#cbbcff']}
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
 *
 * O cartão é WebGL (`wrapped/cartaoDoAno.ts`, a maquete `docs/cartao-holografico-maquete.html`):
 * o holográfico só nas fitas dos cantos, e o cartão a flutuar e a inclinar com o
 * telemóvel. Vive numa WebView, com o seu relógio a 30 fotogramas, parado fora da
 * Home, com o leitor aberto ou com a app escondida, e a dormir ao fim de um minuto
 * quieto. Por cima dela, o toque é nativo.
 */
export function CartaoDoAno({ style }: { style?: StyleProp<ViewStyle> }) {
  const ano = useAnoNaHome((s) => s.ano);
  if (ano === null) return null;
  return <CartaoVivo key={ano} ano={ano} style={style} />;
}

function CartaoVivo({ ano, style }: { ano: number; style?: StyleProp<ViewStyle> }) {
  const focado = useIsFocused();
  const leitorAberto = usePlayer((s) => s.expanded);
  const tapado = useAbertura((s) => s.aFrente);
  const [appAtiva, setAppAtiva] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => setAppAtiva(e === 'active'));
    return () => sub.remove();
  }, []);
  const ativo = focado && !leitorAberto && appAtiva;
  const play = useAparencia((s) => s.play) === 'metal' ? 'metal' : 'cheio';

  // A estreia gasta-se ao montar: o cartão entra uma vez.
  const estreia = useRef(useAnoNaHome.getState().estreia).current;
  useEffect(() => { if (estreia) useAnoNaHome.setState({ estreia: false }); }, [estreia]);

  const html = useMemo(() => paginaDoCartao({
    ano,
    rotulo: traduzir('Your year in music'),
    titulo: traduzir(`Your ${ano}`),
    legenda: traduzir('Your minutes, top artists and song of the year.'),
    play,
    entrada: estreia,
  }), [ano, play, estreia]);

  const web = useRef<WebView>(null);
  const mandar = useCallback((js: string) => {
    web.current?.injectJavaScript(`window.cartao && window.cartao.${js}; true;`);
  }, []);
  const [pronto, setPronto] = useState(false);
  const [semGL, setSemGL] = useState(false);
  // Na estreia o cartão parado não aparece; se o WebGL não disser nada em 3 s, aparece.
  const [demorou, setDemorou] = useState(false);
  useEffect(() => {
    if (pronto) return;
    const t = setTimeout(() => setDemorou(true), 3000);
    return () => clearTimeout(t);
  }, [pronto]);
  const vista = useRef(new Animated.Value(0)).current;
  const aoReceber = useCallback((e: WebViewMessageEvent) => {
    let m: { tipo?: string } | null = null;
    try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (m?.tipo === 'pronto') setPronto(true);
    else if (m?.tipo === 'semGL') setSemGL(true);
  }, []);
  // O WebGL pronto: entra por cima do cartão parado.
  useEffect(() => {
    if (!pronto) return;
    pedirFluidez(400);
    Animated.timing(vista, { toValue: 1, duration: estreia ? 1 : 260, useNativeDriver: true }).start();
  }, [pronto, estreia, vista]);

  // Parado quando não se vê.
  useEffect(() => { if (pronto) mandar(`ativo(${ativo ? 'true' : 'false'})`); }, [ativo, pronto, mandar]);

  // A estreia: as fitas desenham-se e as luas juntam-se, depois de a abertura sair da frente.
  const entrou = useRef(false);
  useEffect(() => {
    if (!estreia || entrou.current || !pronto || tapado) return;
    entrou.current = true;
    mandar('entrada()');
  }, [estreia, pronto, tapado, mandar]);

  // A passagem sai daqui (o clarão) e volta para aqui (pousa).
  const sinal = useSinalDoCartao((s) => s.n);
  useEffect(() => {
    const tipo = useSinalDoCartao.getState().tipo;
    if (!sinal || !tipo) return;
    mandar(tipo === 'abrir' ? 'abrir()' : 'pousar()');
  }, [sinal, mandar]);

  // Onde está o cartão, para o eclipse nascer nele.
  const caixa = useRef<View>(null);
  useEffect(() => {
    const medir = () => new Promise<Origem | null>((res) => {
      const v = caixa.current;
      if (!v) { res(null); return; }
      v.measureInWindow((x, y, w, h) => res(w > 0 && h > 0 ? { x, y, w, h } : null));
    });
    useOrigemDoAno.setState({ medir });
    return () => { if (useOrigemDoAno.getState().medir === medir) useOrigemDoAno.setState({ medir: null }); };
  }, []);

  const abrir = () => abrirHistoriaDoAno(ano);
  const inclinar = useCallback((x: number, y: number) => mandar(`giro(${x.toFixed(3)}, ${y.toFixed(3)})`), [mandar]);
  // Na estreia, o cartão parado não aparece: é o WebGL que entra (sem ele, aparece à mesma).
  const paradoVisivel = !estreia || semGL || (demorou && !pronto);
  return (
    <View ref={caixa} style={[estilos.lugar, style]}>
      {paradoVisivel ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: semGL ? 1 : vista.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
          <CartaoParado ano={ano} />
        </Animated.View>
      ) : null}
      {!semGL ? (
        <Animated.View pointerEvents="none" style={[estilos.pagina, { opacity: vista }]}>
          <WebView
            ref={web}
            source={{ html }}
            originWhitelist={['*']}
            onMessage={aoReceber}
            onShouldStartLoadWithRequest={(r) => r.url === 'about:blank'}
            style={estilos.transparente}
            containerStyle={estilos.transparente}
            scrollEnabled={false}
            bounces={false}
            overScrollMode="never"
            contentInsetAdjustmentBehavior="never"
            automaticallyAdjustContentInsets={false}
            javaScriptEnabled
            setSupportMultipleWindows={false}
            allowsLinkPreview={false}
            // Uma WebView que o sistema mata (memória) volta a nascer: o cartão parado cobre até lá.
            onContentProcessDidTerminate={() => { setPronto(false); vista.setValue(0); web.current?.reload(); }}
          />
        </Animated.View>
      ) : null}
      {ativo && pronto && !semGL ? <Giro aoInclinar={inclinar} /> : null}
      <Pressable onPress={abrir} onPressIn={() => mandar('acordar()')} accessibilityRole="button"
        accessibilityLabel={`Your ${ano}, your year in music`} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/**
 * A inclinação do telemóvel (a gravidade, do Reanimated: sem módulo nativo novo). A
 * referência segue devagar a posição em que se segura (~3 s): conta o mexer, não o
 * ângulo. Só chega ao JavaScript quando muda mais do que um pouco, e só com o cartão
 * à vista (este componente só existe então).
 */
function Giro({ aoInclinar }: { aoInclinar: (x: number, y: number) => void }) {
  const { sensor } = useAnimatedSensor(SensorType.GRAVITY, { interval: 50 });
  const base = useSharedValue<{ x: number; y: number } | null>(null);
  const ultimo = useSharedValue({ x: 0, y: 0 });
  useAnimatedReaction(() => sensor.value, (g) => {
    if (!base.value) { base.value = { x: g.x, y: g.y }; return; }
    const bx = base.value.x + (g.x - base.value.x) * 0.015;
    const by = base.value.y + (g.y - base.value.y) * 0.015;
    base.value = { x: bx, y: by };
    // 3 m/s² (uns 18°) é a inclinação toda.
    const px = Math.max(-1, Math.min(1, (g.x - bx) / 3));
    const py = Math.max(-1, Math.min(1, (g.y - by) / 3));
    if (Math.abs(px - ultimo.value.x) + Math.abs(py - ultimo.value.y) < 0.03) return;
    ultimo.value = { x: px, y: py };
    runOnJS(aoInclinar)(px, py);
  });
  return null;
}

/** O cartão de antes (sem WebGL, ou enquanto ele carrega). */
function CartaoParado({ ano }: { ano: number }) {
  return (
    <View style={estilos.cartao}>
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
      <PlayDeMetal lado={48} label={`Watch your ${ano}`} onPress={() => abrirHistoriaDoAno(ano)} hitSlop={8}
        style={{ position: 'absolute', right: spacing.lg, bottom: spacing.lg }} />
    </View>
  );
}

const M = MARGEM_DA_PAGINA;
const estilos = StyleSheet.create({
  lugar: { height: 180 },
  pagina: { position: 'absolute', left: -M, right: -M, top: -M, bottom: -M },
  transparente: { flex: 1, backgroundColor: 'transparent' },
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
