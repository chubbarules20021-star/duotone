/**
 * Um desfocado que entra e sai pela intensidade, e não pela opacidade (B4 da
 * análise do iPhone de 28/11).
 *
 * A Apple avisa que um `UIVisualEffectView` com alfa abaixo de 1, nele ou num
 * pai, "parece errado ou não aparece": o desfocado pisca, fica baço ou some de
 * repente. Por isso o véu escuro continua a desvanecer, e o desfocado cresce
 * de 0 até à intensidade dele, sem nenhum pai a mexer na opacidade.
 *
 * O expo-blur refaz o efeito a cada intensidade nova (um `UIViewPropertyAnimator`
 * parado a meio), por isso só se muda quando o salto já se nota: uns 10 passos
 * numa entrada, e só a folha do desfocado se redesenha.
 */

/** O salto mínimo entre duas intensidades desenhadas (de 0 a 100). */
export const PASSO_DO_DESFOCADO = 2;

/**
 * A intensidade ao fim de `t` ms de uma passagem de `de` para `para` que leva
 * `ms`: rápida no início e a pousar no fim, como a mola do menu.
 */
export function intensidadeNoInstante(de: number, para: number, t: number, ms: number): number {
  if (ms <= 0 || t >= ms) return para;
  const p = Math.max(0, t / ms);
  const f = 1 - (1 - p) ** 3;
  return de + (para - de) * f;
}

/** Se a intensidade nova merece um redesenho: no fim sempre, a meio só a saltar `PASSO_DO_DESFOCADO`. */
export function mudaODesfocado(antes: number, agora: number, fim: boolean): boolean {
  if (fim) return antes !== agora;
  return Math.abs(agora - antes) >= PASSO_DO_DESFOCADO;
}
