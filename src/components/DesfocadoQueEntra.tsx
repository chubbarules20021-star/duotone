import { BlurView } from 'expo-blur';
import React from 'react';
import { StyleSheet } from 'react-native';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { intensidadeNoInstante, mudaODesfocado } from '../lib/desfocadoQueEntra';

/**
 * Um desfocado do ecrã inteiro que aparece a crescer e sai a encolher, sem
 * nenhuma opacidade por cima (ver `lib/desfocadoQueEntra.ts`). Não apanha
 * toques: quem o põe decide o que o toque faz.
 */
export function DesfocadoQueEntra({ aceso, intensidade, ms, tint = 'dark' }: {
  aceso: boolean;
  intensidade: number;
  /** Quanto leva a entrar ou a sair (a duração da animação que o acompanha). */
  ms: number;
  tint?: 'dark' | 'light' | 'default';
}) {
  const reduzido = useReducedMotion();
  const [valor, setValor] = React.useState(0);
  const valorRef = React.useRef(0);

  React.useEffect(() => {
    const alvo = aceso ? intensidade : 0;
    const de = valorRef.current;
    if (de === alvo) return;
    if (reduzido) { valorRef.current = alvo; setValor(alvo); return; }
    const inicio = Date.now();
    let quadro = 0;
    const passo = () => {
      const t = Date.now() - inicio;
      const fim = t >= ms;
      const v = fim ? alvo : intensidadeNoInstante(de, alvo, t, ms);
      if (mudaODesfocado(valorRef.current, v, fim)) {
        valorRef.current = v;
        setValor(v);
      }
      if (!fim) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [aceso, intensidade, ms, reduzido]);

  // A zero o expo-blur ainda desfoca 1 %: sem nada para mostrar, não se monta.
  if (valor <= 0) return null;
  return <BlurView pointerEvents="none" intensity={valor} tint={tint} style={StyleSheet.absoluteFill} />;
}
