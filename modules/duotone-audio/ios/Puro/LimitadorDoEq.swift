import Foundation

/**
 * O limiter depois do EQ do iPhone (2/12), gemeo do `ganhosDoBloco` de
 * `src/lib/limitador.ts` -- a explicacao toda vive la.
 *
 * O de antes baixava o ganho de repente, amostra a amostra, no proprio pico, e
 * soltava logo a seguir: num grave reforcado entortava cada ciclo da onda e
 * ouvia-se como distorcao. Este antecipa dentro do bloco (o tap recebe milhares
 * de amostras de cada vez): desce em rampa ate ao pico, segura 30 ms (mais do
 * que um ciclo a 40 Hz) e solta em 150 ms. Teto a -1 dBFS.
 *
 * Aqui so Foundation: o `scripts/swift/teste-limitador.swift` compila este
 * ficheiro em Linux (CI, `swift-puro.yml`) e compara-o com o JavaScript.
 *
 * Tempo real: nada se aloca fora do `preparar`. Quem o usa escreve o pico de
 * cada amostra (`definirPico`), pede os ganhos (`calcularGanhos`) e le-os
 * (`ganho`), aos bocados de `capacidade` amostras.
 */
public struct LimitadorDoEq {
  public static let tetoDb: Float = -1
  public static let antecipacaoMs: Float = 5
  public static let segurarMs: Float = 30
  public static let soltarMs: Float = 150

  public let teto: Float = powf(10, LimitadorDoEq.tetoDb / 20)
  private var ataque: Float = 0
  private var soltar: Float = 0
  private var segurarAmostras = 0
  private var envelope: Float = 1
  private var segurar = 0
  /** Os picos de um bloco, que passam a ganhos no mesmo sitio. */
  private var trabalho: [Float]

  public init(capacidade: Int = 4096) {
    trabalho = [Float](repeating: 1, count: max(1, capacidade))
    preparar(taxa: 48000, maxFrames: max(1, capacidade))
  }

  /** Quantas amostras cabem num bocado. */
  public var capacidade: Int { trabalho.count }

  /** O envelope de agora (1 = nao esta a baixar nada), para os testes. */
  public var envelopeAtual: Float { envelope }

  /** Fora da thread de audio: a taxa e o maior bloco que o tap pode receber. */
  public mutating func preparar(taxa: Float, maxFrames: Int) {
    let t = max(1, taxa)
    ataque = expf(-1 / max(1, LimitadorDoEq.antecipacaoMs * t / 1000 / 3))
    soltar = expf(-1 / max(1, LimitadorDoEq.soltarMs * t / 1000))
    segurarAmostras = Int((LimitadorDoEq.segurarMs * t / 1000).rounded())
    envelope = 1
    segurar = 0
    if maxFrames > trabalho.count {
      trabalho = [Float](repeating: 1, count: maxFrames)
    }
  }

  /** O pico da amostra `i` do bocado: o maior dos canais, ja com a margem. */
  @inline(__always)
  public mutating func definirPico(_ pico: Float, em i: Int) {
    trabalho[i] = pico
  }

  /** O ganho da amostra `i` (sem a margem), depois do `calcularGanhos`. */
  @inline(__always)
  public func ganho(em i: Int) -> Float {
    trabalho[i]
  }

  /** Os picos das `frames` primeiras amostras passam a ganhos. */
  public mutating func calcularGanhos(frames: Int) {
    let n = min(frames, trabalho.count)
    guard n > 0 else { return }
    // De tras para a frente: a rampa que desce ate cada pico que vem.
    var depois: Float = 1
    var i = n - 1
    while i >= 0 {
      let pico = trabalho[i]
      let pedido: Float = pico > teto ? teto / pico : 1
      let aqui = 1 - (1 - depois) * ataque
      depois = pedido < aqui ? pedido : aqui
      trabalho[i] = depois
      i -= 1
    }
    // Da frente para tras: desce logo, segura, e so depois solta.
    for j in 0..<n {
      let alvo = trabalho[j]
      if alvo <= envelope {
        envelope = alvo
        segurar = segurarAmostras
      } else if segurar > 0 {
        segurar -= 1
      } else {
        envelope = alvo + (envelope - alvo) * soltar
      }
      trabalho[j] = envelope
    }
  }
}
