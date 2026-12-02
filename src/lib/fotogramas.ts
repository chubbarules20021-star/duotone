/**
 * Esperar que o ecrã desenhe antes de arrancar uma animação.
 *
 * As molas do driver nativo contam o tempo no nativo: se arrancam com a thread
 * da interface presa (a montar uma árvore grande), o primeiro fotograma que se
 * vê já vem adiantado, e a animação parece congelar e saltar. Um
 * `requestAnimationFrame` só chega depois de a thread da interface desenhar
 * outra vez, por isso dois seguidos garantem que o trabalho que estava na fila
 * já foi feito e que se viu um fotograma limpo antes de a mola começar.
 *
 * Devolve como cancelar (uma mudança a meio da espera não arranca nada).
 */
export function depoisDoFotograma(f: () => void, fotogramas = 2): () => void {
  const pedir: (cb: () => void) => unknown = globalThis.requestAnimationFrame
    ?? ((cb: () => void) => setTimeout(cb, 16));
  const cancelar: (id: unknown) => void = globalThis.cancelAnimationFrame
    ? (id) => globalThis.cancelAnimationFrame(id as number)
    : (id) => clearTimeout(id as ReturnType<typeof setTimeout>);
  let cancelado = false;
  let pedido: unknown = null;
  const passo = (faltam: number) => {
    pedido = pedir(() => {
      pedido = null;
      if (cancelado) return;
      if (faltam <= 1) f();
      else passo(faltam - 1);
    });
  };
  passo(Math.max(1, fotogramas));
  return () => {
    cancelado = true;
    if (pedido !== null) cancelar(pedido);
  };
}
