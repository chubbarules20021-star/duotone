import Foundation
import QuartzCore

/**
 * Os fotogramas da thread da interface durante uma transição (30/11).
 *
 * Nasceu da abertura do leitor do iPhone: nos vídeos do João, do dedo a largar
 * ao primeiro fotograma passavam ~470 ms, e a abertura ficava ~100 ms presa no
 * primeiro. O JavaScript vê o tempo dele; isto vê o da thread principal, que é a
 * que desenha. Um relógio próprio (`CADisplayLink`), só durante a janela pedida:
 *
 *  - `primeiroMs`: do pedido (no JavaScript) ao primeiro tique na thread
 *    principal. Grande quer dizer a thread ocupada quando a transição arrancou;
 *  - os intervalos entre tiques: um `perdido` é um intervalo maior do que 1,5
 *    vezes o período pedido, e o `maiorMs` é o pior;
 *  - `maiorEmMs` (1/12): do pedido ao fim do pior intervalo. Diz QUANDO a thread
 *    ficou presa, para o juntar ao que a app fazia nesse instante.
 *
 * Pede 120 Hz para si (não mexe no relógio das animações: o seletor é outro, e a
 * troca do `DuotoneFluidez` deixa-o passar). Sem pedido, não existe relógio.
 */
final class DuotoneMedidorDeFotogramas: NSObject {
  static let shared = DuotoneMedidorDeFotogramas()

  private let trinco = NSLock()
  private var link: CADisplayLink?
  private var pedidoEm: CFTimeInterval = 0
  private var ate: CFTimeInterval = 0
  private var ultimo: CFTimeInterval = 0
  private var quadros = 0
  private var perdidos = 0
  private var maiorMs: Double = 0
  private var maiorEmMs: Double = -1
  private var primeiroMs: Double = -1
  private var periodoMs: Double = 0

  /** Começa a contar agora, durante `ms`. Chamado do JavaScript. */
  func comecar(ms: Double) {
    let pedido = CACurrentMediaTime()
    trinco.lock()
    pedidoEm = pedido
    ate = pedido + max(100, min(ms, 5000)) / 1000
    ultimo = 0
    quadros = 0
    perdidos = 0
    maiorMs = 0
    maiorEmMs = -1
    primeiroMs = -1
    periodoMs = 0
    trinco.unlock()
    DispatchQueue.main.async {
      self.link?.invalidate()
      let novo = CADisplayLink(target: self, selector: #selector(self.tique(_:)))
      if #available(iOS 15.0, *) {
        novo.preferredFrameRateRange = CAFrameRateRange(minimum: 60, maximum: 120, preferred: 120)
      }
      novo.add(to: .main, forMode: .common)
      self.link = novo
    }
  }

  @objc private func tique(_ l: CADisplayLink) {
    let agora = CACurrentMediaTime()
    trinco.lock()
    if primeiroMs < 0 { primeiroMs = (agora - pedidoEm) * 1000 }
    let periodo = (l.targetTimestamp - l.timestamp) * 1000
    if periodo > 0 { periodoMs = periodoMs == 0 ? periodo : min(periodoMs, periodo) }
    if ultimo > 0 {
      let intervalo = (l.timestamp - ultimo) * 1000
      if intervalo > maiorMs {
        maiorMs = intervalo
        maiorEmMs = (l.timestamp - pedidoEm) * 1000
      }
      let esperado = periodoMs > 0 ? periodoMs : 1000.0 / 60.0
      if intervalo > esperado * 1.5 { perdidos += 1 }
    }
    ultimo = l.timestamp
    quadros += 1
    let acabou = agora >= ate
    trinco.unlock()
    if acabou {
      l.invalidate()
      if link === l { link = nil }
    }
  }

  /** O que se contou (ou se está a contar). */
  func ler() -> [String: Any] {
    trinco.lock()
    defer { trinco.unlock() }
    return [
      "quadros": quadros,
      "perdidos": perdidos,
      "maiorMs": (maiorMs * 10).rounded() / 10,
      "maiorEmMs": (maiorEmMs * 10).rounded() / 10,
      "primeiroMs": (primeiroMs * 10).rounded() / 10,
      "periodoMs": (periodoMs * 10).rounded() / 10,
    ]
  }
}
