import ExpoModulesCore
import UIKit

/**
 * A barra de separadores do sistema (28/11, pedido do João com três capturas de
 * uma barra do iOS 26: parada, a segurar e a arrastar).
 *
 * A lente de vidro que se agarra e arrasta de separador para separador, com a
 * refração e as bordas de cor, é do UIKit e não tem API pública: só a têm a
 * `UITabBar`, os segmented controls, os sliders e os switches. Uma imitação em
 * JavaScript não chega lá (a 7.3.0 tentou). Por isso a barra é a verdadeira: uma
 * `UITabBar` sozinha, sem `UITabBarController` (a app continua com o pager do
 * React Navigation, e o deslizar entre separadores fica). Sem controlador não há o
 * "encolher ao rolar", que é dele.
 *
 * O JavaScript dá os botões (`itens`), o escolhido (`escolhido`, -1 para nenhum:
 * o Social, que não tem botão), as cores e a opacidade; recebe `onEscolher` (o
 * botão carregado, também o que já estava escolhido: leva ao topo da página) e
 * `onAltura` (a altura da barra, com o fundo do ecrã incluído).
 */
public class DuotoneSeparadoresModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DuotoneSeparadores")

    // Para o JavaScript saber que o binário tem a barra (modules/duotone-separadores/index.ts).
    Constant("versao") {
      1
    }

    View(DuotoneSeparadoresView.self) {
      Events("onEscolher", "onAltura", "onDiagnostico")

      Prop("itens") { (view: DuotoneSeparadoresView, itens: [ItemDoSeparador]) in
        view.definirItens(itens)
      }
      Prop("escolhido") { (view: DuotoneSeparadoresView, indice: Int) in
        view.definirEscolhido(indice)
      }
      Prop("comNomes") { (view: DuotoneSeparadoresView, comNomes: Bool) in
        view.definirComNomes(comNomes)
      }
      Prop("corEscolhida") { (view: DuotoneSeparadoresView, cor: UIColor?) in
        view.definirCorEscolhida(cor)
      }
      Prop("corOutros") { (view: DuotoneSeparadoresView, cor: UIColor?) in
        view.definirCorOutros(cor)
      }
      Prop("opacidade") { (view: DuotoneSeparadoresView, opacidade: Double) in
        view.definirOpacidade(opacidade)
      }
      Prop("desfocado") { (view: DuotoneSeparadoresView, desfocado: Double) in
        view.definirDesfocado(desfocado)
      }
    }
  }
}

/** Um botão da barra: ver `ItemDoSeparador` em modules/duotone-separadores/index.ts. */
struct ItemDoSeparador: Record {
  @Field var titulo: String = ""
  @Field var simbolo: String = ""
  @Field var simboloEscolhido: String = ""
  @Field var ponto: Bool = false
}

final class DuotoneSeparadoresView: ExpoView, UITabBarDelegate, UIGestureRecognizerDelegate {
  let onEscolher = EventDispatcher()
  let onAltura = EventDispatcher()
  /** Uma vez por arranque: como a barra está montada neste iPhone (para o João ler nos eventos). */
  let onDiagnostico = EventDispatcher()

  private let barra = UITabBar(frame: .zero)
  /**
   * A opacidade da Customise: um fundo escuro com a forma da cápsula, POR BAIXO da
   * barra. O vidro dela mostra-o, com o rebordo e a lente por cima.
   */
  private let fundo = UIView()
  /**
   * O desfocado por baixo da cápsula, por baixo de tudo, com a intensidade do
   * "Glass blur" da Customise (28/11, uma barra de 0 a 100): o material mais fino e
   * escuro, o mesmo das peças de vidro da app (`DESFOCADO_DO_VIDRO`). A 0, de
   * origem, não há: o vidro limpo.
   */
  private let desfocado = DesfocadoComIntensidade()
  private var intensidadeDoDesfocado: CGFloat = 0

  private var itens: [ItemDoSeparador] = []
  private var comNomes = true
  private var escolhido = -1
  private var opacidade: CGFloat = 0
  /** Os botões que estão na barra (títulos, símbolos e nomes): só se refazem quando mudam. */
  private var formaDosBotoes = ""
  /**
   * O botão escolhido a levantar o dedo, antes do UIKit (-1: nenhum). No iOS 26 o
   * `didSelect` só chega quando a lente acaba de pousar; a página muda já no toque,
   * e o `didSelect` desse botão não se repete.
   */
  private var cedo = -1
  private var alturaAvisada: CGFloat = -1
  private var porAplicar = false
  /** O vidro transparente que se pôs na cápsula da barra (UIGlassEffect no iOS 26). */
  private var efeitoLimpo: AnyObject?
  private var diagnosticoFeito = false

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    backgroundColor = .clear
    clipsToBounds = false

    desfocado.isUserInteractionEnabled = false
    desfocado.isHidden = true
    desfocado.clipsToBounds = true
    desfocado.layer.cornerCurve = .continuous
    addSubview(desfocado)

    fundo.isUserInteractionEnabled = false
    fundo.backgroundColor = UIColor(red: 6 / 255, green: 6 / 255, blue: 8 / 255, alpha: 1)
    fundo.alpha = 0
    fundo.isHidden = true
    fundo.layer.cornerCurve = .continuous
    addSubview(fundo)

    barra.delegate = self
    // A app é escura: a barra também, seja qual for o modo do iPhone.
    barra.overrideUserInterfaceStyle = .dark
    addSubview(barra)

    // Só para saber o botão quando o dedo levanta: não trava os gestos da barra.
    let toque = UILongPressGestureRecognizer(target: self, action: #selector(aoTocar(_:)))
    toque.minimumPressDuration = 0
    toque.allowableMovement = .greatestFiniteMagnitude
    toque.cancelsTouchesInView = false
    toque.delaysTouchesBegan = false
    toque.delaysTouchesEnded = false
    toque.delegate = self
    barra.addGestureRecognizer(toque)

    // O vidro da cápsula pode voltar ao do UIKit (B3 da análise de 28/11): ao voltar
    // à app, com o "Reduzir transparência" e quando o aspeto do sistema muda,
    // verifica-se outra vez (o layout seguinte podia demorar).
    NotificationCenter.default.addObserver(
      self, selector: #selector(voltarALimpar), name: UIApplication.willEnterForegroundNotification, object: nil)
    NotificationCenter.default.addObserver(
      self, selector: #selector(voltarALimpar), name: UIAccessibility.reduceTransparencyStatusDidChangeNotification, object: nil)
    if #available(iOS 17.0, *) {
      registerForTraitChanges(UITraitCollection.systemTraitsAffectingColorAppearance) { (vista: DuotoneSeparadoresView, _: UITraitCollection) in
        vista.voltarALimpar()
      }
    }
  }

  // MARK: - As props (o React aplica-as uma a uma; a barra muda uma vez no fim)

  func definirItens(_ novos: [ItemDoSeparador]) { itens = novos; marcar() }
  func definirEscolhido(_ indice: Int) { escolhido = indice; marcar() }
  func definirComNomes(_ valor: Bool) { comNomes = valor; marcar() }
  func definirCorEscolhida(_ cor: UIColor?) { barra.tintColor = cor }
  func definirCorOutros(_ cor: UIColor?) { barra.unselectedItemTintColor = cor }
  func definirOpacidade(_ valor: Double) {
    opacidade = CGFloat(max(0, min(1, valor)))
    fundo.alpha = opacidade
    colocarFundo()
  }
  func definirDesfocado(_ valor: Double) {
    intensidadeDoDesfocado = CGFloat(max(0, min(1, valor)))
    desfocado.definir(intensidadeDoDesfocado)
    colocarFundo()
  }

  private func marcar() {
    guard !porAplicar else { return }
    porAplicar = true
    DispatchQueue.main.async { [weak self] in self?.aplicar() }
  }

  private func aplicar() {
    porAplicar = false
    let forma = itens.map { "\($0.titulo)|\($0.simbolo)|\($0.simboloEscolhido)" }.joined(separator: "#") + "|\(comNomes)"
    if forma != formaDosBotoes {
      formaDosBotoes = forma
      let botoes = itens.enumerated().map { (i, item) -> UITabBarItem in
        let escolhida = item.simboloEscolhido.isEmpty ? item.simbolo : item.simboloEscolhido
        let botao = UITabBarItem(
          title: comNomes ? item.titulo : nil,
          image: UIImage(systemName: item.simbolo),
          selectedImage: UIImage(systemName: escolhida)
        )
        botao.tag = i
        // Também sem nomes: é por ele que o VoiceOver o lê e que o toque o encontra.
        botao.accessibilityLabel = item.titulo
        return botao
      }
      barra.setItems(botoes, animated: false)
      cedo = -1
    }
    // O ponto das mensagens por ler, sem refazer os botões.
    for (i, botao) in (barra.items ?? []).enumerated() where i < itens.count {
      let ponto = itens[i].ponto
      if ponto && botao.badgeValue == nil {
        botao.badgeValue = ""
        botao.badgeColor = UIColor(red: 1, green: 69 / 255, blue: 58 / 255, alpha: 1)
      } else if !ponto && botao.badgeValue != nil {
        botao.badgeValue = nil
      }
    }
    escolher()
    setNeedsLayout()
  }

  /** Põe na barra o escolhido do JavaScript (o pager a deslizar, ou um toque). */
  private func escolher() {
    guard let botoes = barra.items else { return }
    if escolhido >= 0 && escolhido < botoes.count {
      // A lente ainda a pousar neste: o UIKit escolhe-o no fim, e mexer-lhe agora cortava a animação.
      if escolhido == cedo { return }
      if barra.selectedItem !== botoes[escolhido] {
        barra.selectedItem = botoes[escolhido]
        voltarALimpar()
      }
    } else if barra.selectedItem != nil {
      barra.selectedItem = nil
    }
  }

  // MARK: - Os toques

  @objc private func aoTocar(_ gesto: UILongPressGestureRecognizer) {
    guard gesto.state == .ended, let i = botaoEm(gesto.location(in: barra)) else { return }
    cedo = i
    onEscolher(["indice": i])
    voltarALimpar()
    // Se o UIKit não chegar a escolher este (a lente largada noutro sítio), larga-se.
    DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { [weak self] in
      guard let self, self.cedo == i else { return }
      self.cedo = -1
      self.escolher()
    }
  }

  func tabBar(_ tabBar: UITabBar, didSelect item: UITabBarItem) {
    // A lente pousou: o UIKit pode ter refeito a cápsula com o vidro dele.
    voltarALimpar()
    let jaAvisado = cedo
    cedo = -1
    if item.tag == jaAvisado { return }
    onEscolher(["indice": item.tag])
  }

  func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer,
                         shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer) -> Bool {
    true
  }

  /** O botão debaixo do dedo: a vista da barra com o nome dele (os nomes são únicos). */
  private func botaoEm(_ ponto: CGPoint) -> Int? {
    guard barra.bounds.contains(ponto) else { return nil }
    var achado: Int?
    func procurar(_ vista: UIView) {
      for filha in vista.subviews where achado == nil {
        if let nome = filha.accessibilityLabel, !nome.isEmpty,
           let i = itens.firstIndex(where: { $0.titulo == nome }),
           filha.convert(filha.bounds, to: barra).contains(ponto) {
          achado = i
          return
        }
        procurar(filha)
      }
    }
    procurar(barra)
    return achado
  }

  /** O que não é a barra deixa passar o toque para a página por baixo. */
  override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
    let vista = super.hitTest(point, with: event)
    return vista === self ? nil : vista
  }

  // MARK: - O tamanho

  override func layoutSubviews() {
    super.layoutSubviews()
    igualarLarguras()
    // A barra sabe a altura dela, com o fundo do ecrã (o indicador de casa) incluído.
    let cabe = barra.sizeThatFits(bounds.size)
    barra.frame = CGRect(x: 0, y: bounds.height - cabe.height, width: bounds.width, height: cabe.height)
    barra.layoutIfNeeded()
    if abs(cabe.height - alturaAvisada) > 0.5 {
      alturaAvisada = cabe.height
      onAltura(["altura": Double(cabe.height)])
    }
    colocarFundo()
    // A cápsula do vidro arruma-se dentro da barra depois disto: volta-se a medir.
    DispatchQueue.main.async { [weak self] in self?.colocarFundo() }
    if !diagnosticoFeito, window != nil, !(barra.items ?? []).isEmpty, bounds.width > 0 {
      diagnosticoFeito = true
      DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in self?.mandarDiagnostico() }
    }
  }

  /**
   * Todos os botões com a mesma largura (28/11, a captura do João: o "Artists" fora
   * do centro). A barra do iOS 26 dá a cada botão a largura do nome, e um nome
   * comprido ("Liked Songs", depois "Playlists") empurrava os outros: o do meio não
   * ficava no meio. Centrados e com a largura útil repartida por igual, cada botão
   * fica no seu quinto, seja qual for o nome. A largura útil desconta as margens da
   * cápsula do iOS 26 (21 pt de cada lado) e uma folga dentro dela. Só muda quando a
   * largura muda (um layout não puxa outro).
   */
  private var larguraDosBotoes: CGFloat = -1
  private func igualarLarguras() {
    let quantos = barra.items?.count ?? 0
    guard quantos > 0, bounds.width > 0 else { return }
    let util = max(0, bounds.width - 2 * 21 - 2 * 6)
    let largura = floor(util / CGFloat(quantos))
    guard largura > 0, abs(largura - larguraDosBotoes) > 0.5 else { return }
    larguraDosBotoes = largura
    barra.itemPositioning = .centered
    barra.itemSpacing = 0
    barra.itemWidth = largura
  }

  override func safeAreaInsetsDidChange() {
    super.safeAreaInsetsDidChange()
    setNeedsLayout()
  }

  /**
   * O vidro da cápsula e o escurecimento por trás dela (28/11, depois da 7.3.2: "a
   * opacidade não muda, continua baço").
   *
   * Baço porque era escuro: no iOS 26 o vidro em modo escuro sai cinzento e
   * lamacento no aparelho (um relato nos fóruns da Apple, reproduzido pela Apple), e
   * a app força o escuro. A cápsula passa ao vidro transparente (`clear`) em modo
   * claro, como as outras peças de vidro da app. O quanto se vê através é a
   * opacidade da Customise: um fundo escuro POR TRÁS da cápsula, a camada que a
   * Apple recomenda por baixo do vidro transparente. A barra em si (os nomes, os
   * ícones, a lente) fica no escuro.
   *
   * O desfocado por baixo só com o "Glass blur" ligado (28/11, depois da 7.3.4): de
   * origem, o vidro limpo. O material desfoca muito e mete cinzento ("ainda assim não
   * está transparente"); o baço de antes era o "Reduzir transparência" do iPhone do
   * João, que torna fosco todo o vidro.
   */
  private func colocarFundo() {
    let capsula = acharCapsula()
    if let capsula { limparCapsula(capsula) }
    let moldura = capsula.map { $0.convert($0.bounds, to: self) } ?? molduraDosBotoes()
    guard let r = moldura, r.width > 0, r.height > 0 else {
      desfocado.isHidden = true
      fundo.isHidden = true
      return
    }
    let raio = min(r.width, r.height) / 2
    let comDesfocado = intensidadeDoDesfocado > 0
    desfocado.isHidden = !comDesfocado
    if comDesfocado {
      desfocado.frame = r
      desfocado.layer.cornerRadius = raio
    }
    fundo.isHidden = opacidade <= 0
    fundo.frame = r
    fundo.layer.cornerRadius = raio
  }

  /**
   * A cápsula de vidro da barra: a maior vista de efeito lá dentro que não é o
   * fundo da barra inteira (mais baixa do que a barra e mais larga do que metade
   * dela; a lente é mais pequena).
   */
  private func acharCapsula() -> UIVisualEffectView? {
    let alto = barra.bounds.height
    let largo = barra.bounds.width
    guard alto > 0, largo > 0 else { return nil }
    var melhor: UIVisualEffectView?
    var area: CGFloat = 0
    func procurar(_ vista: UIView) {
      for filha in vista.subviews {
        if let efeito = filha as? UIVisualEffectView {
          let r = efeito.convert(efeito.bounds, to: barra)
          if r.height < alto - 1, r.width > largo / 2, r.width * r.height > area {
            area = r.width * r.height
            melhor = efeito
          }
        }
        procurar(filha)
      }
    }
    procurar(barra)
    return melhor
  }

  /**
   * Volta a pôr o vidro limpo na cápsula depois de o UIKit mexer na barra (B3 da
   * análise de 28/11). Ao escolher outro separador, ou quando o aspeto muda, o UIKit
   * pode repor o vidro dele na cápsula, e antes só se voltava a verificar no
   * `layoutSubviews` seguinte: via-se o baço até lá. No ciclo seguinte, depois de o
   * UIKit acabar. É barato: a barra tem poucas vistas, e `limparCapsula` só troca o
   * efeito quando ele já não é o limpo.
   */
  @objc private func voltarALimpar() {
    DispatchQueue.main.async { [weak self] in self?.colocarFundo() }
  }

  /** O vidro da cápsula: transparente e em modo claro. Só se troca vidro por vidro. */
  private func limparCapsula(_ capsula: UIVisualEffectView) {
    if capsula.overrideUserInterfaceStyle != .light { capsula.overrideUserInterfaceStyle = .light }
    #if compiler(>=6.2)
    if #available(iOS 26.0, *) {
      if capsula.effect is UIGlassEffect, capsula.effect !== efeitoLimpo {
        let limpo = UIGlassEffect(style: .clear)
        efeitoLimpo = limpo
        capsula.effect = limpo
      }
    }
    #endif
  }

  /** Sem cápsula à vista: o fundo na forma dos botões (os que têm o nome de um separador). */
  private func molduraDosBotoes() -> CGRect? {
    var uniao: CGRect?
    func procurar(_ vista: UIView) {
      for filha in vista.subviews {
        if filha is UIControl, let nome = filha.accessibilityLabel, itens.contains(where: { $0.titulo == nome }) {
          let r = filha.convert(filha.bounds, to: self)
          uniao = uniao.map { $0.union(r) } ?? r
        } else {
          procurar(filha)
        }
      }
    }
    procurar(barra)
    return uniao?.insetBy(dx: -5, dy: -5)
  }

  /**
   * As vistas da barra, com a classe, o efeito e o sítio de cada uma: o que o UIKit
   * monta muda de uma versão do iOS para a outra, e sem isto só se adivinha. Vai
   * uma vez por arranque para os eventos (`barra_do_sistema`, só os do João saem do
   * aparelho).
   */
  private func mandarDiagnostico() {
    var linhas: [String] = []
    func andar(_ vista: UIView, _ nivel: Int) {
      guard nivel <= 7, linhas.count < 80 else { return }
      let r = vista.convert(vista.bounds, to: barra)
      var nome = String(describing: type(of: vista))
      if let efeito = (vista as? UIVisualEffectView)?.effect { nome += "[" + String(describing: type(of: efeito)) + "]" }
      if vista.isHidden { nome += "(oculta)" }
      linhas.append("\(nivel):\(nome)@\(Int(r.minX)),\(Int(r.minY)),\(Int(r.width))x\(Int(r.height))")
      for filha in vista.subviews { andar(filha, nivel + 1) }
    }
    andar(barra, 0)
    let capsula = acharCapsula()
    onDiagnostico([
      "arvore": linhas.joined(separator: " "),
      "capsula": capsula.map { String(describing: type(of: $0)) } ?? "nenhuma",
      "limpa": capsula?.effect === efeitoLimpo && efeitoLimpo != nil,
      "altura": Double(barra.bounds.height),
    ])
  }
}

/**
 * Um desfocado com intensidade, como o do `expo-blur` (o das peças de vidro da app):
 * o UIKit não tem intensidade para o desfocado, por isso corre-se a animação que o
 * liga e deixa-se parada na fração pedida. Ao voltar à app o iOS pode acabar as
 * animações paradas: refaz-se a esse sinal.
 */
final class DesfocadoComIntensidade: UIVisualEffectView {
  private let material = UIBlurEffect(style: .systemUltraThinMaterialDark)
  private var animador: UIViewPropertyAnimator?
  private var intensidade: CGFloat = 0

  init() {
    super.init(effect: nil)
    NotificationCenter.default.addObserver(
      self, selector: #selector(refazer), name: UIApplication.willEnterForegroundNotification, object: nil)
  }

  required init?(coder: NSCoder) { nil }

  deinit {
    NotificationCenter.default.removeObserver(self)
    animador?.stopAnimation(true)
  }

  /** De 0 a 1. */
  func definir(_ valor: CGFloat) {
    let v = max(0, min(1, valor))
    guard v != intensidade else { return }
    intensidade = v
    refazer()
  }

  @objc private func refazer() {
    animador?.stopAnimation(true)
    animador = nil
    effect = nil
    guard intensidade > 0 else { return }
    let novo = UIViewPropertyAnimator(duration: 1, curve: .linear) { [unowned self] in
      self.effect = self.material
    }
    novo.fractionComplete = intensidade
    animador = novo
  }
}
