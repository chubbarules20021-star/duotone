import { Animated, Easing } from 'react-native';
import { create } from 'zustand';
import { pedirFluidez } from './fluidez';

/**
 * A cor da música no fundo, partilhada por todas as cópias (C1 da análise do
 * iPhone de 28/11).
 *
 * O fundo das páginas desenha-se no `RootNavigator` e de novo na barra de cima
 * de cada página que encolhe (`FundoDasPaginas imediato`). Cada cópia tinha o
 * seu par de cores e acendia a cor nova com a sua animação de 900 ms: com
 * cinco páginas montadas, eram cinco animações por música. Agora a cor vem
 * daqui, e cada cor nova traz UM valor animado que todas as cópias usam (um
 * valor nativo mexe em várias vistas de uma vez). Uma cópia montada a meio
 * mostra o mesmo ponto da passagem que o fundo de baixo.
 *
 * Cada cor tem o seu próprio valor, que nasce apagado: a cor nova e a sua
 * opacidade chegam às vistas no mesmo commit, sem um fotograma da cor inteira
 * antes de apagar.
 */
export type CamadaDoFundo = {
  cor: string;
  /** Conta as cores: a chave da camada, mesmo que uma cor volte. */
  n: number;
  /** 0 apagada, 1 inteira. */
  acender: Animated.Value;
  /** Quem acende começa a animação uma vez, depois de as vistas estarem ligadas. */
  comecou: boolean;
  parar: (() => void) | null;
};

export const useFundoDaMusica = create<{ baixo: string | null; cima: CamadaDoFundo | null }>(() => ({
  baixo: null,
  cima: null,
}));

const ACENDER_MS = 900;
let contador = 0;

/**
 * Uma cor nova por cima da que estava. `imediata` (Reduzir movimento): entra
 * já inteira. A mesma cor seguida não faz nada.
 */
export function trocarCorDoFundo(cor: string, imediata = false): void {
  const { cima } = useFundoDaMusica.getState();
  if (cima?.cor === cor) return;
  // A que acendia fica por baixo, inteira (como antes): pára a animação dela.
  cima?.parar?.();
  useFundoDaMusica.setState({
    baixo: cima?.cor ?? null,
    cima: { cor, n: ++contador, acender: new Animated.Value(imediata ? 1 : 0), comecou: imediata, parar: null },
  });
}

/**
 * Acende a camada de cima, se ainda não começou. Chama-se depois do commit
 * (num efeito), quando as vistas já estão ligadas ao valor.
 */
export function acenderCamada(camada: CamadaDoFundo): void {
  if (camada.comecou) return;
  camada.comecou = true;
  pedirFluidez(ACENDER_MS + 100); // 28/11, A3 da análise do iPhone
  const a = Animated.timing(camada.acender, {
    toValue: 1, duration: ACENDER_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true,
  });
  camada.parar = () => a.stop();
  a.start(() => { camada.parar = null; });
}

/** Sem fundo da música: pára o que acendia e esquece as duas cores. */
export function esquecerCorDoFundo(): void {
  useFundoDaMusica.getState().cima?.parar?.();
  useFundoDaMusica.setState({ baixo: null, cima: null });
}
