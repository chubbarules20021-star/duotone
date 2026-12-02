import Foundation

/**
 * O limiter do EQ do iPhone (`modules/duotone-audio/ios/Puro/LimitadorDoEq.swift`)
 * contra o JavaScript (`ganhosDoBloco` de `src/lib/limitador.ts`): os casos de
 * `gerar-casos-limitador.ts` dizem os ganhos que o JS deu, bloco a bloco, e o
 * Swift tem de dar os mesmos (a menos do arredondamento de Float). Verifica
 * tambem o que importa ao ouvido: nenhum pico passa do teto.
 *
 * O Windows nao compila Swift; corre no CI (`.github/workflows/swift-puro.yml`):
 *   swiftc -O -parse-as-library <os .swift de modules/duotone-audio/ios/Puro> scripts/swift/teste-limitador.swift -o teste
 *   ./teste <pasta dos casos>
 */

func numeros(_ v: Any?) -> [Float] {
  guard let lista = v as? [Any] else { return [] }
  return lista.map { x in
    if let n = x as? NSNumber { return n.floatValue }
    if let d = x as? Double { return Float(d) }
    return .nan
  }
}

@main
struct TesteLimitador {
  static func main() {
    let args = CommandLine.arguments
    guard args.count == 2 else { print("uso: teste-limitador <pasta dos casos>"); exit(2) }
    let url = URL(fileURLWithPath: args[1]).appendingPathComponent("limitador.json")
    guard let dados = try? Data(contentsOf: url),
          let casos = try? JSONSerialization.jsonObject(with: dados) as? [[String: Any]]
    else { fatalError("não li \(url.path)") }

    var falhas = 0
    var pior: Float = 0
    for caso in casos {
      let nome = caso["nome"] as? String ?? "?"
      let taxa = (caso["taxa"] as? NSNumber)?.floatValue ?? 48000
      let capacidade = (caso["capacidade"] as? NSNumber)?.intValue ?? 4096
      var limitador = LimitadorDoEq(capacidade: capacidade)
      limitador.preparar(taxa: taxa, maxFrames: capacidade)
      let blocos = caso["blocos"] as? [[String: Any]] ?? []
      for (b, bloco) in blocos.enumerated() {
        let picos = numeros(bloco["picos"])
        let esperado = numeros(bloco["ganhos"])
        var ganhos: [Float] = []
        var inicio = 0
        while inicio < picos.count {
          let quantas = min(limitador.capacidade, picos.count - inicio)
          for i in 0..<quantas { limitador.definirPico(picos[inicio + i], em: i) }
          limitador.calcularGanhos(frames: quantas)
          for i in 0..<quantas { ganhos.append(limitador.ganho(em: i)) }
          inicio += quantas
        }
        guard ganhos.count == esperado.count else {
          falhas += 1
          print("  FALHOU - \(nome), bloco \(b): \(ganhos.count) ganhos em vez de \(esperado.count)")
          continue
        }
        for i in 0..<ganhos.count {
          let diferenca = abs(ganhos[i] - esperado[i])
          pior = max(pior, diferenca)
          if diferenca > 1e-4 {
            falhas += 1
            if falhas <= 25 { print("  FALHOU - \(nome), bloco \(b), amostra \(i): \(ganhos[i]) em vez de \(esperado[i])") }
            break
          }
          if picos[i] * ganhos[i] > limitador.teto * 1.0001 {
            falhas += 1
            if falhas <= 25 { print("  FALHOU - \(nome), bloco \(b), amostra \(i): o pico \(picos[i]) passa do teto") }
            break
          }
        }
      }
      print("  \(nome): \(blocos.count) blocos")
    }
    if falhas > 0 {
      print("\n  \(falhas) caso(s) falharam.")
      exit(1)
    }
    print("\n  O limiter do Swift dá os mesmos ganhos que o JavaScript (maior diferença \(pior)), e nenhum pico passa do teto.")
  }
}
