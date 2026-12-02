import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useCorDoAmbiente } from '../hooks/useCorDoAmbiente';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { comAlfa } from '../lib/doca';
import { useAparencia } from '../state/aparencia';
import { acenderCamada, esquecerCorDoFundo, trocarCorDoFundo, useFundoDaMusica } from '../state/fundoDaMusica';
import { usePlayer } from '../state/player';

/**
 * O fundo da app a seguir a música (27/11, opção da Customise, desligada de origem).
 *
 * O João perguntou por pôr o fundo do Now Playing (o da capa) na app toda. A
 * imagem desfocada em todas as páginas tirava contraste às listas; ficou a COR da
 * capa (`useCorDoAmbiente`, já puxada para o escuro para o branco se ler) a lavar o
 * topo das páginas, a desvanecer até meio. Quando a música muda, a cor nova acende
 * por cima da antiga em 0,9 s, no motor nativo. As páginas com cor própria (um
 * artista, um álbum) desenham-na por cima, como antes.
 *
 * Vive no `RootNavigator`, por cima do fundo escuro e por baixo das páginas (que
 * são transparentes), e é a cópia que `conduz`: lê a capa e acende cada cor nova.
 * As cópias da barra de cima das páginas só a mostram (C1 da análise de 28/11:
 * a mesma cor e a mesma animação para todas, `state/fundoDaMusica.ts`).
 */
export function FundoDaMusica({ conduz = false }: {
  /** A do `RootNavigator`: a única que lê a capa e anima. */
  conduz?: boolean;
} = {}) {
  const ligado = useAparencia((s) => s.fundoDaMusica);
  if (!ligado) return null;
  return <>
    {conduz ? <ConduzirACor /> : null}
    <Lavagens conduz={conduz} />
  </>;
}

/** A cor da capa que toca, para o store. Não desenha nada. */
function ConduzirACor() {
  const arte = usePlayer((s) => s.current?.artworkUrl ?? null);
  const cor = useCorDoAmbiente(arte ? capaParaLista(arte) : null);
  const reduzido = useReducedMotion();
  useEffect(() => {
    if (cor) trocarCorDoFundo(cor, reduzido);
  }, [cor, reduzido]);
  // Desligada a opção (ou a sair da conta), esquece as cores: ao voltar a
  // ligar não aparece a de uma música antiga antes de se ler a capa nova.
  useEffect(() => () => esquecerCorDoFundo(), []);
  return null;
}

/** A de baixo é a cor anterior, inteira; a de cima é a nova, a acender. */
function Lavagens({ conduz }: { conduz: boolean }) {
  const baixo = useFundoDaMusica((s) => s.baixo);
  const cima = useFundoDaMusica((s) => s.cima);
  // Depois do commit, com as vistas já ligadas ao valor: uma animação só.
  useEffect(() => {
    if (conduz && cima) acenderCamada(cima);
  }, [conduz, cima]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {baixo ? <Lavagem cor={baixo} /> : null}
      {cima ? (
        <Animated.View key={cima.n} style={[StyleSheet.absoluteFill, { opacity: cima.acender }]}>
          <Lavagem cor={cima.cor} />
        </Animated.View>
      ) : null}
    </View>
  );
}

function Lavagem({ cor }: { cor: string }) {
  return (
    <LinearGradient
      colors={[comAlfa(cor, 0.55), comAlfa(cor, 0.22), comAlfa(cor, 0)]}
      locations={[0, 0.28, 0.6]}
      style={StyleSheet.absoluteFill}
    />
  );
}
