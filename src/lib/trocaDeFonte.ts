/**
 * Nunca dois `replaceAsync` ao mesmo tempo no mesmo motor.
 *
 * ## O bug que isto contorna
 *
 * Está no `expo-video` 57.0.3, não aqui, e é o que obrigava a reiniciar a app
 * depois de tocar várias faixas não descarregadas em cima umas das outras.
 *
 * No `VideoPlayer.swift`, o setter do `currentTime` faz:
 *
 *     if dangerousPropertiesStore.ownerIsReplacing {
 *       dangerousPropertiesStore.currentTime = clampedTime
 *       return          // guarda e NAO aplica
 *     }
 *
 * Ou seja: enquanto essa bandeira estiver levantada, todos os seeks são
 * engolidos em silêncio. E a bandeira pode ficar levantada para sempre:
 *
 *     dangerousPropertiesStore.ownerIsReplacing = true
 *     guard let playerItem = try await videoSourceLoader.load(...) else {
 *       // "The caller that cancelled this task should handle
 *       //  dangerousPropertiesStore"
 *       return        // <- sai com a bandeira levantada, de proposito
 *     }
 *
 * A limpeza fica delegada em quem cancelou. Só que o `VideoSourceLoader.load`
 * tem um erro de contabilidade: a chamada CANCELADA continua a correr até ao
 * fim e executa `self.currentTask = nil`, apagando o registo da tarefa VIVA.
 * A chamada seguinte encontra `currentTask` a nulo, não cancela ninguém, e a
 * corrente de "o próximo limpa a bandeira" parte-se. Quando a última chamada a
 * terminar for uma das que saiu pelo `else`, a bandeira fica levantada.
 *
 * A partir daí o motor aceita fontes mas recusa posições. A faixa fica em
 * 0:00, trocar de música não resolve -- é o mesmo motor -- e só recriar o
 * player limpa aquilo. Daí o reinício.
 *
 * ## Porque é que a solução é serializar
 *
 * Todo o problema nasce do caminho de cancelamento. Sem duas cargas ao mesmo
 * tempo não há cancelamento nenhum, e a bandeira é sempre limpa por quem a
 * levantou. Não se corrige a biblioteca -- evita-se o estado que a parte.
 *
 * Custa pouco: as fontes são ficheiros locais já descarregados, e carregar um
 * é rápido. O que se perde é a hipótese de duas trocas em paralelo, que nunca
 * foi coisa que se quisesse.
 *
 * ## E o prazo
 *
 * Se mesmo assim uma troca não voltar, a cadeia deste motor ficaria trancada
 * para sempre -- trocaríamos um encravamento por outro. Ao fim do prazo
 * desiste-se de a esperar e a seguinte avança. A troca abandonada pode ainda
 * assentar mais tarde; é menos mau do que a fila parar.
 *
 * **E quem chamou fica a saber que FALHOU** (27/9, revisão do Codex): o prazo
 * resolvia como se a troca tivesse corrido bem, e quem chamou começava a tocar
 * -- ou marcava a seguinte do crossfade como pronta -- com a fonte por trocar.
 * Agora rejeita com `TROCA_SEM_RESPOSTA`, e todos os que chamam já tratam um
 * erro como falha (recurso pela rede, HLS, embed; a seguinte fica não pronta).
 */
export const TROCA_SEM_RESPOSTA = 'troca de fonte sem resposta';

/** Quanto se espera por uma troca antes de deixar a seguinte passar. */
export const PRAZO_DA_TROCA_MS = 20_000;

type Motor = { replaceAsync(fonte: unknown): Promise<unknown>; bufferOptions?: unknown };

/**
 * Se o motor espera pelo buffer antes de tocar esta fonte (2/12, o João: "notei a
 * demora extra a começar a música"). O AVPlayer, por omissão
 * (`automaticallyWaitsToMinimizeStalling`), atrasa o arranque para não engasgar a
 * meio: numa fonte da rede faz sentido, num ficheiro que já está todo em disco só
 * atrasa o som. As fontes `file:` não esperam; as da rede (o HLS, o recurso)
 * esperam, como sempre. Se o "tocar enquanto descarrega" voltar (um ficheiro que
 * cresce), esse caminho tem de esperar.
 */
export function esperaPeloBuffer(fonte: unknown): boolean {
  const uri = (fonte as { uri?: unknown } | null)?.uri;
  return !(typeof uri === 'string' && uri.startsWith('file:'));
}

/** O que cada motor tem posto, para só mexer quando muda. */
const esperaDoMotor = new WeakMap<Motor, boolean>();

function acertarOBuffer(motor: Motor, fonte: unknown): void {
  const espera = esperaPeloBuffer(fonte);
  if (esperaDoMotor.get(motor) === espera) return;
  try {
    motor.bufferOptions = { waitsToMinimizeStalling: espera };
    esperaDoMotor.set(motor, espera);
  } catch { /* um binário sem a opção toca como antes */ }
}

/**
 * A última troca pedida a cada motor. `WeakMap` porque a chave é o motor: se
 * ele for deitado fora, a entrada vai com ele.
 */
const cadeias = new WeakMap<Motor, Promise<void>>();

export type OpcoesDaTroca = {
  /**
   * Chamada mesmo antes de trocar, já com a vez. `true` salta a troca.
   *
   * Serializar significa esperar, e quem espera pode deixar de ser preciso --
   * o utilizador saltou outra vez de faixa. Carregar uma fonte que já ninguém
   * quer não faz mal nenhum ao motor, mas atrasa a que interessa.
   */
  desistir?: () => boolean;
  prazoMs?: number;
};

/**
 * Quem quer saber quando uma troca chega ao motor e quando ele responde (1/12: a
 * medição da abertura do leitor, `state/medicaoDaAbertura.ts`). Um só ouvinte; um
 * ouvinte que atire nunca parte a troca.
 */
let aoTrocar: ((fase: 'pedida' | 'feita') => void) | null = null;
export function ouvirTrocas(fn: ((fase: 'pedida' | 'feita') => void) | null): void {
  aoTrocar = fn;
}
function avisar(fase: 'pedida' | 'feita'): void {
  try { aoTrocar?.(fase); } catch { /* medir nunca parte a troca */ }
}

/** Só para testes: esquece a cadeia de um motor. */
export function limparCadeia(motor: Motor): void {
  cadeias.delete(motor);
}

export async function trocarFonte(
  motor: Motor,
  fonte: unknown,
  opcoes: OpcoesDaTroca = {}
): Promise<void> {
  const { desistir, prazoMs = PRAZO_DA_TROCA_MS } = opcoes;

  const anterior = cadeias.get(motor) ?? Promise.resolve();

  const minha = (async () => {
    // Esperar pela anterior, mas nunca falhar por causa dela: um erro numa
    // troca antiga não pode impedir a seguinte de acontecer.
    await anterior.catch(() => {});
    if (desistir?.()) return;
    let prazo: ReturnType<typeof setTimeout> | undefined;
    try {
      acertarOBuffer(motor, fonte);
      avisar('pedida');
      await Promise.race([
        motor.replaceAsync(fonte).then(() => { avisar('feita'); }),
        new Promise<never>((_, rejeitar) => {
          prazo = setTimeout(() => rejeitar(new Error(TROCA_SEM_RESPOSTA)), prazoMs);
        }),
      ]);
    } finally {
      clearTimeout(prazo);
    }
  })();

  // A cadeia guarda uma versão que NUNCA rejeita, senão um erro aqui deixava
  // uma rejeição sem tratamento presa no mapa e contaminava a troca seguinte.
  cadeias.set(motor, minha.catch(() => {}));
  return minha;
}
