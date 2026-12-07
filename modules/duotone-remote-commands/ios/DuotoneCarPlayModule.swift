import CarPlay
import ExpoModulesCore
import Foundation
import UIKit
import ImageIO

// All access to this bridge is on the main queue. Requests expire and are
// cancelled on disconnect. The phone's own player remains the audio engine.
private final class CarPlayRequests {
  static let shared = CarPlayRequests()
  var emit: (([String: Any]) -> Void)?
  var controls: [String: Any] = [:]
  var controlsChanged: (() -> Void)?
  var bridgeReady: (() -> Void)?
  var homeInvalidated: (() -> Void)?
  private var pending: [String: ([[String: String]]) -> Void] = [:]
  private var queued: [String: [String: Any]] = [:]
  private var backgroundTasks: [String: UIBackgroundTaskIdentifier] = [:]
  private var connected = false

  func setConnected(_ value: Bool) {
    connected = value
    emit?(["id": "", "action": "connection", "value": value ? "connected" : "disconnected"])
  }

  func listenerReady() {
    emit?(["id": "", "action": "connection", "value": connected ? "connected" : "disconnected"])
    let waiting = Array(queued.values)
    queued.removeAll()
    for payload in waiting { emit?(payload) }
    bridgeReady?()
  }

  func request(_ action: String, value: String = "", timeout: TimeInterval = 12, limit: Int = 100, reply: @escaping ([[String: String]]) -> Void) {
    let id = UUID().uuidString
    pending[id] = reply
    // Only a finite, user-initiated operation gets additional time; never
    // start silent audio or an indefinite task just to keep the app alive.
    if value != "shelf" && action != "search-history" {
      let task = UIApplication.shared.beginBackgroundTask(withName: "Duotone CarPlay request") { [weak self] in
        DispatchQueue.main.async { self?.finish(id, rows: [], cancelled: true) }
      }
      if task != .invalid { backgroundTasks[id] = task }
    }
    let payload: [String: Any] = ["id": id, "action": action, "value": value, "limit": limit]
    if let emit = emit { emit(payload) }
    else {
      queued[id] = payload
      NotificationCenter.default.post(name: Notification.Name("DuotoneCarPlayStartRuntime"), object: nil)
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + timeout) { [weak self] in
      self?.finish(id, rows: [], cancelled: true)
    }
  }

  func finish(_ id: String, rows: [[String: String]], cancelled: Bool = false) {
    queued.removeValue(forKey: id)
    guard let callback = pending.removeValue(forKey: id) else { return }
    if cancelled { emit?(["id": id, "action": "cancel", "value": ""]) }
    callback(rows)
    if let task = backgroundTasks.removeValue(forKey: id) {
      UIApplication.shared.endBackgroundTask(task)
    }
  }

  func cancelAll() {
    let ids = Array(pending.keys)
    ids.forEach { finish($0, rows: [], cancelled: true) }
  }
}

public final class DuotoneCarPlayModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DuotoneCarPlay")
    Events("onRequest")
    OnStartObserving { [weak self] in
      DispatchQueue.main.async {
        CarPlayRequests.shared.emit = { [weak self] payload in self?.sendEvent("onRequest", payload) }
        CarPlayRequests.shared.listenerReady()
      }
    }
    OnStopObserving {
      DispatchQueue.main.async {
        CarPlayRequests.shared.emit = nil
        CarPlayRequests.shared.controls = [:]
        CarPlayRequests.shared.controlsChanged?()
        CarPlayRequests.shared.cancelAll()
      }
    }
    Function("invalidateHome") {
      DispatchQueue.main.async { CarPlayRequests.shared.homeInvalidated?() }
    }
    Function("setPlaybackControls") { (json: String) in
      let state = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any] ?? [:]
      DispatchQueue.main.async {
        CarPlayRequests.shared.controls = state
        CarPlayRequests.shared.controlsChanged?()
      }
    }
    Function("respond") { (id: String, json: String) in
      let rows = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [[String: String]] ?? []
      DispatchQueue.main.async { CarPlayRequests.shared.finish(id, rows: rows) }
    }
  }
}

@objc(DuotoneCarPlaySceneDelegate)
public final class DuotoneCarPlaySceneDelegate: UIResponder, CPTemplateApplicationSceneDelegate, CPSearchTemplateDelegate, CPSessionConfigurationDelegate, CPNowPlayingTemplateObserver, CPTabBarTemplateDelegate {
  private weak var controller: CPInterfaceController?
  private var connection = UUID()
  private var activeSearchTemplate: CPSearchTemplate?
  private var keyboardCallbacks = 0
  private var searchText = ""
  private var recentQueries: [String] = []
  private weak var searchPageTemplate: CPListTemplate?
  private var searchStatus: CPListItem?
  private var sessionConfiguration: CPSessionConfiguration?
  private var searchItem: CPListItem?
  private weak var homeTemplate: CPListTemplate?
  private var homeSections: [CPListSection] = []
  private weak var libraryTemplate: CPListTemplate?
  private var librarySections: [CPListSection] = []
  private var libraryShelves: [String: CPListImageRowItem] = [:]
  private var homeShelves: [String: CPListImageRowItem] = [:]
  private var homeGeneration = UUID()
  private var homeLoading = false
  private var navigationBusy = false
  private var playBusy = false
  private var lastControlsKey: String?
  private var heroKey: String?
  private var heroRow: CPListItem?
  private let tileCache = NSCache<NSString, UIImage>()
  private var artworkPending: [String: [(UIImage?) -> Void]] = [:]
  private var artworkJobs: [() -> Void] = []
  private var artworkRunning = 0
  private let artworkCache = NSCache<NSURL, UIImage>()
  private lazy var artworkSession: URLSession = {
    let config = URLSessionConfiguration.ephemeral
    config.timeoutIntervalForRequest = 4
    config.timeoutIntervalForResource = 6
    config.httpMaximumConnectionsPerHost = 3
    config.httpShouldSetCookies = false
    return URLSession(configuration: config)
  }()

  // Coalesce identical artwork requests and cap simultaneous downloads globally.
  private func loadArtwork(_ value: String?, completion: @escaping (UIImage) -> Void) {
    let all = (value ?? "").split(separator: "|").map(String.init)
    let candidates = all.count > 3 ? Array(all.prefix(2)) + Array(all.suffix(1)) : all
    guard !candidates.isEmpty else { return }
    let key = connection.uuidString + "|" + candidates.joined(separator: "|")
    let callback: (UIImage?) -> Void = { if let image = $0 { completion(image) } }
    if artworkPending[key] != nil {
      artworkPending[key]?.append(callback)
      return
    }
    if let url = URL(string: candidates[0]), let cached = artworkCache.object(forKey: url as NSURL) { completion(cached); return }
    guard artworkJobs.count < 36 else { return }
    artworkPending[key] = [callback]
    let session = connection
    artworkJobs.append { [weak self] in
      guard let self = self else { return }
      guard self.connection == session else { self.finishArtwork(key, image: nil); return }
      self.loadCandidate(candidates, index: 0) { [weak self] image in self?.finishArtwork(key, image: image) }
    }
    drainArtwork()
  }

  private func drainArtwork() {
    while artworkRunning < 3 && !artworkJobs.isEmpty {
      let work = artworkJobs.removeFirst()
      artworkRunning += 1
      // Avoid recursive draining on cache hits.
      DispatchQueue.main.async(execute: work)
    }
  }

  private func finishArtwork(_ key: String, image: UIImage?) {
    let callbacks = artworkPending.removeValue(forKey: key) ?? []
    artworkRunning = max(0, artworkRunning - 1)
    callbacks.forEach { $0(image) }
    drainArtwork()
  }

  private func loadCandidate(_ candidates: [String], index: Int, completion: @escaping (UIImage?) -> Void) {
    guard index < candidates.count else { completion(nil); return }
    guard let url = URL(string: candidates[index]), url.scheme == "https", url.host != nil else {
      loadCandidate(candidates, index: index + 1, completion: completion)
      return
    }
    if let cached = artworkCache.object(forKey: url as NSURL) { completion(cached); return }
    artworkSession.dataTask(with: url) { [weak self] data, response, _ in
      guard let data = data, data.count <= 8_000_000,
            let response = response as? HTTPURLResponse, (200..<300).contains(response.statusCode),
            let source = CGImageSourceCreateWithData(data as CFData, nil),
            let cg = CGImageSourceCreateThumbnailAtIndex(source, 0, [
              kCGImageSourceCreateThumbnailFromImageAlways: true,
              kCGImageSourceCreateThumbnailWithTransform: true,
              kCGImageSourceThumbnailMaxPixelSize: 320
            ] as CFDictionary) else {
        DispatchQueue.main.async { self?.loadCandidate(candidates, index: index + 1, completion: completion) }
        return
      }
      if candidates.count > index + 1 && min(cg.width, cg.height) < 120 {
        DispatchQueue.main.async { self?.loadCandidate(candidates, index: index + 1, completion: completion) }
        return
      }
      let side = min(cg.width, cg.height)
      let square = cg.cropping(to: CGRect(x: (cg.width-side)/2, y: (cg.height-side)/2, width: side, height: side)) ?? cg
      let image = UIImage(cgImage: square)
      DispatchQueue.main.async {
        guard let self = self else { return }
        self.artworkCache.setObject(image, forKey: url as NSURL, cost: square.width * square.height * 4)
        completion(image)
      }
    }.resume()
  }

  private func attachArtwork(_ value: String?, to item: CPListItem) {
    let currentConnection = connection
    loadArtwork(value) { [weak self, weak item] image in
      guard self?.connection == currentConnection else { return }
      item?.setImage(image)
    }
  }

  private func coverShelf(_ rows: [[String: String]], title: String, action: String) -> CPListImageRowItem? {
    // The same track can appear in several feeds, but never twice within a shelf.
    var seen = Set<String>()
    let covers = Array(rows.filter {
      guard $0["token"] != nil else { return false }
      let key = ($0["title"] ?? "") + "|" + ($0["detail"] ?? "")
      return seen.insert(key).inserted
    }.prefix(max(1, min(4, CPMaximumNumberOfGridImages))))
    guard !covers.isEmpty else { return nil }
    let placeholder = tileImage(symbol: "music.note", color: UIColor(red: 0.28, green: 0.22, blue: 0.46, alpha: 1))
    var images = covers.map { _ in placeholder }
    let shelf: CPListImageRowItem
    let useCards = true
    if #available(iOS 26.0, *) {
      if useCards {
        shelf = CPListImageRowItem(text: title, cardElements: makeCards(covers, images: images, action: action), allowsMultipleLines: false)
      } else {
        shelf = CPListImageRowItem(text: title, elements: makeRows(covers, images: images), allowsMultipleLines: false)
      }
    } else {
      shelf = CPListImageRowItem(text: title, images: images)
    }
    let currentConnection = connection
    if ["recent", "daily", "heavy", "liked", "playlists", "artists", "albums"].contains(action) {
      shelf.handler = { [weak self] _, done in
        done()
        guard let self = self, self.connection == currentConnection else { return }
        self.open(action, title: title)
      }
    }
    shelf.listImageRowHandler = { [weak self] _, index, done in
      defer { done() }
      guard let self = self, self.connection == currentConnection, covers.indices.contains(index), let token = covers[index]["token"] else { return }
      if action == "playlists" { self.open("playlist", title: covers[index]["title"] ?? "Playlist", value: token, artwork: covers[index]["artwork"]) }
      else if action == "artists" || action == "albums" { self.open("group", title: covers[index]["title"] ?? "Music", value: token, artwork: covers[index]["artwork"]) }
      else { self.play(token) }
    }
    // Batch artwork arrivals; never rebuild the whole shelf for each image.
    var repaint: DispatchWorkItem?
    for (index, row) in covers.enumerated() {
      loadArtwork(row["artwork"]) { [weak self, weak shelf] image in
        guard let self = self, self.connection == currentConnection, let shelf = shelf else { return }
        images[index] = image
        repaint?.cancel()
        let work = DispatchWorkItem { [weak self, weak shelf] in
          guard let self = self, self.connection == currentConnection, let shelf = shelf,
                !(self.controller?.topTemplate is CPSearchTemplate) else { return }
          if #available(iOS 26.0, *) {
            shelf.elements = self.makeCards(covers, images: images, action: action)
          } else {
            shelf.update(images)
          }
        }
        repaint = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.35, execute: work)
      }
    }
    return shelf
  }

  @available(iOS 26.0, *)
  private func makeCards(_ rows: [[String: String]], images: [UIImage], action: String) -> [CPListImageRowItemCardElement] {
    let tint: UIColor
    switch action {
    case "daily": tint = UIColor(red: 0.35, green: 0.18, blue: 0.56, alpha: 1)
    case "recent": tint = UIColor(red: 0.12, green: 0.24, blue: 0.38, alpha: 1)
    case "heavy": tint = UIColor(red: 0.08, green: 0.36, blue: 0.36, alpha: 1)
    case "liked": tint = UIColor(red: 0.37, green: 0.22, blue: 0.29, alpha: 1)
    case "albums": tint = UIColor(red: 0.45, green: 0.25, blue: 0.15, alpha: 1)
    case "artists": tint = UIColor(red: 0.29, green: 0.17, blue: 0.43, alpha: 1)
    default: tint = UIColor(red: 0.15, green: 0.31, blue: 0.30, alpha: 1)
    }
    return rows.enumerated().map { index, row in
      CPListImageRowItemCardElement(image: images[index], showsImageFullHeight: true,
        title: row["title"], subtitle: row["detail"], tintColor: tint)
    }
  }

  @available(iOS 26.0, *)
  private func makeRows(_ rows: [[String: String]], images: [UIImage]) -> [CPListImageRowItemRowElement] {
    rows.enumerated().map { index, row in
      CPListImageRowItemRowElement(image: images[index], title: row["title"], subtitle: row["detail"])
    }
  }

  private func tileImage(symbol: String, color: UIColor) -> UIImage {
    let cacheKey = (symbol + "|" + color.description) as NSString
    if let cached = tileCache.object(forKey: cacheKey) { return cached }
    let size = CGSize(width: 120, height: 120)
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    let image = UIGraphicsImageRenderer(size: size, format: format).image { ctx in
      // Solid, subdued tiles; album artwork supplies the visual identity.
      let base = color.resolvedColor(with: UITraitCollection(userInterfaceStyle: .dark))
      UIColor(white: 0.10, alpha: 1).setFill()
      ctx.fill(CGRect(origin: .zero, size: size))
      base.withAlphaComponent(0.33).setFill()
      ctx.fill(CGRect(origin: .zero, size: size))
      let config = UIImage.SymbolConfiguration(pointSize: 42, weight: .medium)
      if let glyph = UIImage(systemName: symbol, withConfiguration: config)?.withTintColor(.white, renderingMode: .alwaysOriginal) {
        glyph.draw(in: CGRect(x: (120-glyph.size.width)/2, y: (120-glyph.size.height)/2, width: glyph.size.width, height: glyph.size.height))
      }
    }
    let result = image.withRenderingMode(.alwaysOriginal)
    tileCache.setObject(result, forKey: cacheKey)
    return result
  }

  private func feature(_ title: String, _ detail: String, symbol: String, color: UIColor, action: @escaping () -> Void) -> CPListItem {
    let item = menu(title, detail, symbol: symbol, action: action)
    item.setImage(tileImage(symbol: symbol, color: color))
    return item
  }

  // Keep a navigation section within the head unit's actual template limits.
  private func boundedSections(_ sections: [CPListSection]) -> [CPListSection] {
    var remaining = max(1, CPListTemplate.maximumItemCount)
    var result: [CPListSection] = []
    for section in sections.prefix(max(1, CPListTemplate.maximumSectionCount)) {
      guard remaining > 0 else { break }
      let items = Array(section.items.prefix(remaining))
      if !items.isEmpty { result.append(CPListSection(items: items, header: section.header, sectionIndexTitle: nil)) }
      remaining -= items.count
    }
    return result
  }

  private func renderHome() {
    guard let home = homeTemplate else { return }
    let order = ["recent", "playlists", "liked"]
    let shelves = order.compactMap { homeShelves[$0] }
    let visual = shelves.isEmpty ? [] : [CPListSection(items: shelves.map { $0 as CPListTemplateItem }, header: "Recently listened", sectionIndexTitle: nil)]
    // On small displays, essential navigation stays first.
    let constrained = CPListTemplate.maximumSectionCount < 2 || CPListTemplate.maximumItemCount < 10
    let sections = constrained ? homeSections + visual : visual + homeSections
    home.updateSections(boundedSections(sections))
  }

  private func renderLibrary() {
    guard let library = libraryTemplate else { return }
    let shelves = ["playlists", "albums", "artists"].compactMap { libraryShelves[$0] }
    let visual = shelves.isEmpty ? [] : [CPListSection(items: shelves.map { $0 as CPListTemplateItem }, header: "Your collection", sectionIndexTitle: nil)]
    let constrained = CPListTemplate.maximumSectionCount < 2 || CPListTemplate.maximumItemCount < 9
    library.updateSections(boundedSections(constrained ? librarySections + visual : visual + librarySections))
  }

  private func refreshHome() {
    guard homeTemplate != nil, !homeLoading, CarPlayRequests.shared.emit != nil,
          !(controller?.topTemplate is CPSearchTemplate) else { return }
    homeLoading = true
    let generation = UUID()
    homeGeneration = generation
    let session = connection
    // Heavy Rotation, Daily Mix, albums and artists load only when selected.
    let requests = [("recent", "Recently Played"), ("liked", "Liked Songs"), ("playlists", "Your Playlists")]
    var remaining = requests.count
    for (action, title) in requests {
      CarPlayRequests.shared.request(action, value: "shelf", timeout: 12) { [weak self] rows in
        guard let self = self, self.connection == session, self.homeGeneration == generation else { return }
        if !rows.isEmpty {
          self.homeShelves[action] = self.coverShelf(rows, title: title, action: action)
        }
        remaining -= 1
        if remaining == 0 {
          self.homeLoading = false
          if !(self.controller?.topTemplate is CPSearchTemplate) { self.renderHome() }
        }
      }
    }
  }

  public func templateApplicationScene(_ scene: CPTemplateApplicationScene, didConnect interfaceController: CPInterfaceController) {
    controller = interfaceController
    connection = UUID()
    homeLoading = false
    navigationBusy = false
    playBusy = false
    lastControlsKey = nil
    heroKey = nil
    heroRow = nil
    tileCache.countLimit = 32
    homeShelves.removeAll()
    libraryShelves.removeAll()
    artworkCache.countLimit = 150
    sessionConfiguration = CPSessionConfiguration(delegate: self)
    let search = CPListItem(text: "Search", detailText: "Find music", image: UIImage(systemName: "magnifyingglass"))
    search.handler = { [weak self] _, done in
      done()
      DispatchQueue.main.async { self?.showSearch() }
    }
    searchItem = search
    updateSearchAvailability()
    artworkCache.totalCostLimit = 32 * 1024 * 1024
    let hero = feature("Now Playing", "Start listening to your music", symbol: "waveform", color: UIColor(red: 0.16, green: 0.42, blue: 0.43, alpha: 1)) { [weak self] in
      guard let self = self else { return }
      if CarPlayRequests.shared.controls["current"] as? Bool == true { self.showNowPlaying() }
      else { self.open("recent", title: "Recently Played") }
    }
    heroRow = hero
    let homeItems = [
      hero,
      feature("Continue Listening", "Recently played songs", symbol: "clock.arrow.circlepath", color: .systemIndigo) { [weak self] in self?.open("recent", title: "Recently Played") },
      feature("Daily Mix", "Made for you", symbol: "sparkles", color: .systemPurple) { [weak self] in self?.open("daily", title: "Daily Mix") },
      feature("Heavy Rotation", "Your most played songs", symbol: "chart.bar.fill", color: .systemTeal) { [weak self] in self?.open("heavy", title: "Heavy Rotation") },
      feature("Liked Songs", "Your favourites", symbol: "heart.fill", color: .systemPink) { [weak self] in self?.open("liked", title: "Liked Songs") }
    ]
    let refreshHomeItem = menu("Refresh Home", "Reload your music", symbol: "arrow.clockwise") { [weak self] in self?.refreshHome() }
    let libraryItems = [
      feature("Liked Songs", "Your favourites", symbol: "heart.fill", color: .systemPink) { [weak self] in self?.open("liked", title: "Liked Songs") },
      feature("Playlists", "Your collections", symbol: "square.stack", color: .systemIndigo) { [weak self] in self?.open("playlists", title: "Playlists") },
      feature("Artists", "Browse performers", symbol: "music.mic", color: .systemPurple) { [weak self] in self?.open("artists", title: "Artists") },
      feature("Albums", "Browse releases", symbol: "square.stack.fill", color: .systemOrange) { [weak self] in self?.open("albums", title: "Albums") },
      feature("Up Next", "Playback queue", symbol: "list.number", color: .systemTeal) { [weak self] in self?.open("queue", title: "Up Next") }
    ]
    let home = CPListTemplate(title: "Home", sections: [CPListSection(items: homeItems)])
    homeTemplate = home
    homeSections = [CPListSection(items: homeItems + [refreshHomeItem], header: "Browse", sectionIndexTitle: nil)]
    if #available(iOS 26.0, *), !supportsFeaturedHeader, CPTabBarTemplate.maximumTabCount >= 3,
       CPListTemplate.maximumHeaderGridButtonCount >= 2 {
      let specs: [(String, String, UIColor, String, String)] = [
        ("Now Playing", "waveform", .systemCyan, "now", "Now Playing"),
        ("Favourites", "heart.fill", .systemPink, "liked", "Liked Songs"),
        ("Daily Mix", "sparkles", .systemPurple, "daily", "Daily Mix"),
        ("Playlists", "square.stack.fill", .systemIndigo, "playlists", "Playlists"),
        ("Up Next", "list.number", .systemTeal, "queue", "Up Next")
      ]
      home.headerGridButtons = specs.prefix(CPListTemplate.maximumHeaderGridButtonCount).map { label, symbol, color, action, title in
        CPGridButton(titleVariants: [label], image: tileImage(symbol: symbol, color: color)) { [weak self] _ in
          if action == "now" { self?.showNowPlaying() }
          else { self?.open(action, title: title) }
        }
      }
      // History, rotation and any shortcuts that don't fit in the grid remain visible.
      let quickItems = CPListTemplate.maximumHeaderGridButtonCount >= 4 ? [homeItems[0], homeItems[1], homeItems[3]] : homeItems
      homeSections = [CPListSection(items: quickItems + [refreshHomeItem], header: "Quick access", sectionIndexTitle: nil)]
      home.updateSections(homeSections)
    }
    home.tabTitle = "Home"
    home.tabImage = UIImage(systemName: "house.fill")
    let library = CPListTemplate(title: "Library", sections: [CPListSection(items: libraryItems)])
    libraryTemplate = library
    librarySections = [CPListSection(items: libraryItems, header: "Browse all", sectionIndexTitle: nil)]
    library.tabTitle = "Library"
    library.tabImage = UIImage(systemName: "music.note.list")
    let searchPage = CPListTemplate(title: "Search", sections: [CPListSection(items: [search])])
    searchPageTemplate = searchPage
    searchPage.tabTitle = "Search"
    searchPage.tabImage = UIImage(systemName: "magnifyingglass")
    if CPTabBarTemplate.maximumTabCount >= 3 {
      let tabs = CPTabBarTemplate(templates: [home, library, searchPage])
      tabs.delegate = self
      interfaceController.setRootTemplate(tabs, animated: false, completion: nil)
    } else {
      homeSections = [CPListSection(items: [search] + homeItems + [refreshHomeItem]), CPListSection(items: libraryItems)]
      home.updateSections(homeSections)
      interfaceController.setRootTemplate(home, animated: false, completion: nil)
    }
    CPNowPlayingTemplate.shared.add(self)
    CPNowPlayingTemplate.shared.upNextTitle = "Up Next"
    CarPlayRequests.shared.controlsChanged = { [weak self] in self?.updatePlaybackButtons(); self?.updateHomeHero() }
    updatePlaybackButtons()
    updateHomeHero()
    CarPlayRequests.shared.bridgeReady = { [weak self] in self?.refreshHome(); self?.refreshSearchPage() }
    CarPlayRequests.shared.homeInvalidated = { [weak self] in
      guard let self = self else { return }
      self.homeGeneration = UUID()
      self.homeLoading = false
      self.homeShelves.removeAll()
      self.libraryShelves.removeAll()
      self.renderHome()
      self.renderLibrary()
      self.updateHomeHero()
      self.refreshHome()
      self.recentQueries.removeAll()
      self.refreshSearchPage()
    }
    CarPlayRequests.shared.setConnected(true)
    NotificationCenter.default.post(name: Notification.Name("DuotoneCarPlayStartRuntime"), object: nil)
    // Install the root before asking JavaScript for content.
    let session = connection
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in
      guard let self = self, self.connection == session else { return }
      self.refreshHome()
      self.refreshSearchPage()
    }
  }

  private var supportsFeaturedHeader: Bool {
    if #available(iOS 26.4, *) { return true }
    return false
  }

  // Use the actual current song, not decorative or simulated playback data.
  // Updating a single row/header only when track metadata changes avoids extra refreshes.
  private func updateHomeHero() {
    guard let home = homeTemplate, let row = heroRow else { return }
    guard !(controller?.topTemplate is CPSearchTemplate) else { return }
    let state = CarPlayRequests.shared.controls
    let hasTrack = state["current"] as? Bool == true
    let title = hasTrack ? (state["trackTitle"] as? String ?? "Now Playing") : "Now Playing"
    let artist = hasTrack ? (state["trackArtist"] as? String ?? "") : "Start listening to your music"
    let artwork = hasTrack ? (state["trackArtwork"] as? String ?? "") : ""
    let key = "\(hasTrack)|\(state["trackID"] as? String ?? "")|\(title)|\(artist)|\(artwork)"
    guard heroKey != key else { return }
    heroKey = key
    let placeholder = tileImage(symbol: "waveform", color: UIColor(red: 0.16, green: 0.42, blue: 0.43, alpha: 1))
    row.setText(title)
    row.setDetailText(hasTrack ? "Now Playing · " + artist : artist)
    row.setImage(placeholder)
    if #available(iOS 26.4, *) {
      if hasTrack {
        let player = CPButton(image: UIImage(systemName: "waveform") ?? UIImage()) { [weak self] _ in self?.showNowPlaying() }
        let queue = CPButton(image: UIImage(systemName: "list.number") ?? UIImage()) { [weak self] _ in self?.open("queue", title: "Up Next") }
        let header = CPListTemplateDetailsHeader(thumbnail: CPThumbnailImage(image: placeholder), title: title, subtitle: artist, actionButtons: [player, queue])
        home.listHeader = header
        loadArtwork(artwork) { [weak self, weak header, weak row] image in
          guard self?.heroKey == key else { return }
          header?.thumbnail = CPThumbnailImage(image: image)
          row?.setImage(image)
        }
        return
      }
      home.listHeader = nil
    }
    loadArtwork(artwork) { [weak self, weak row] image in
      guard self?.heroKey == key else { return }
      row?.setImage(image)
    }
  }

  public func tabBarTemplate(_ tabBarTemplate: CPTabBarTemplate, didSelect selectedTemplate: CPTemplate) {
    if selectedTemplate === homeTemplate {
      updateHomeHero()
      renderHome()
    } else if selectedTemplate === searchPageTemplate {
      updateSearchAvailability()
      refreshSearchPage()
    }
  }

  private func updatePlaybackButtons() {
    let state = CarPlayRequests.shared.controls
    let key = "\(state["current"] as? Bool == true)|\(state["liked"] as? Bool == true)|\(state["shuffle"] as? Bool == true)|\(state["repeat"] as? String ?? "off")"
    guard key != lastControlsKey else { return }
    lastControlsKey = key
    CPNowPlayingTemplate.shared.isUpNextButtonEnabled = state["current"] as? Bool == true
    guard state["current"] as? Bool == true else {
      CPNowPlayingTemplate.shared.updateNowPlayingButtons([])
      return
    }
    let liked = state["liked"] as? Bool == true
    let shuffle = state["shuffle"] as? Bool == true
    let repeatMode = state["repeat"] as? String ?? "off"
    let buttons: [(String,String,Bool)] = [
      ("like", liked ? "heart.fill" : "heart", liked),
      ("shuffle", "shuffle", shuffle),
      ("repeat", repeatMode == "one" ? "repeat.1" : "repeat", repeatMode != "off")
    ]
    let result: [CPNowPlayingButton] = buttons.compactMap { action, symbol, selected in
      guard let image = UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 22, weight: selected ? .bold : .regular)) else { return nil }
      let button = CPNowPlayingImageButton(image: image) { _ in
        CarPlayRequests.shared.request("control", value: action) { _ in }
      }
      button.isSelected = selected
      return button
    }
    CPNowPlayingTemplate.shared.updateNowPlayingButtons(result)
  }

  public func templateApplicationScene(_ scene: CPTemplateApplicationScene, didDisconnect interfaceController: CPInterfaceController) {
    connection = UUID()
    controller = nil
    navigationBusy = false
    playBusy = false
    lastControlsKey = nil
    heroKey = nil
    heroRow = nil
    sessionConfiguration = nil
    searchItem = nil
    searchPageTemplate = nil
    searchStatus = nil
    recentQueries.removeAll()
    searchText = ""
    activeSearchTemplate = nil
    homeTemplate = nil
    libraryTemplate = nil
    libraryShelves.removeAll()
    librarySections.removeAll()
    CPNowPlayingTemplate.shared.isUpNextButtonEnabled = false
    CPNowPlayingTemplate.shared.remove(self)
    homeShelves.removeAll()
    homeSections.removeAll()
    homeLoading = false
    homeGeneration = UUID()
    CarPlayRequests.shared.bridgeReady = nil
    CarPlayRequests.shared.homeInvalidated = nil
    CarPlayRequests.shared.controlsChanged = nil
    CPNowPlayingTemplate.shared.updateNowPlayingButtons([])
    keyboardCallbacks = 0
    CarPlayRequests.shared.setConnected(false)
    CarPlayRequests.shared.cancelAll()
  }

  private func menu(_ title: String, _ detail: String? = nil, symbol: String = "music.note", action: @escaping () -> Void) -> CPListItem {
    let item = CPListItem(text: title, detailText: detail, image: UIImage(systemName: symbol))
    item.handler = { _, done in done(); DispatchQueue.main.async { action() } }
    return item
  }

  public func nowPlayingTemplateUpNextButtonTapped(_ nowPlayingTemplate: CPNowPlayingTemplate) {
    guard controller?.topTemplate === nowPlayingTemplate else { return }
    open("queue", title: "Up Next")
  }

  private func showNowPlaying() {
    guard let controller = controller, !navigationBusy, !(controller.topTemplate is CPNowPlayingTemplate) else { return }
    let now = CPNowPlayingTemplate.shared
    if controller.templates.contains(where: { $0 === now }) {
      controller.pop(to: now, animated: true, completion: { _, _ in })
    } else {
      controller.pushTemplate(now, animated: true, completion: { _, _ in })
    }
  }

  public func sessionConfiguration(_ sessionConfiguration: CPSessionConfiguration, limitedUserInterfacesChanged limitedUserInterfaces: CPLimitableUserInterface) {
    updateSearchAvailability()
  }

  private func updateSearchAvailability() {
    let restricted = sessionConfiguration?.limitedUserInterfaces.contains(.keyboard) == true
    let detail: String
    if restricted { detail = "Keyboard restricted by vehicle" }
    else if keyboardCallbacks > 0 { detail = "Input received: \(keyboardCallbacks) text updates" }
    else { detail = "No text updates received yet" }
    searchStatus?.setDetailText(detail)
    searchItem?.setDetailText(restricted ? "Use recent searches or browse" : "Type a song or artist when parked")
  }

  private func refreshSearchPage() {
    guard searchPageTemplate != nil else { return }
    updateSearchAvailability()
    let session = connection
    CarPlayRequests.shared.request("search-history", timeout: 5) { [weak self] rows in
      guard let self = self, self.connection == session else { return }
      self.recentQueries = rows.compactMap { $0["title"] }.filter { !$0.isEmpty }
      // Updating the backing list while the keyboard is active can disrupt its focus.
      guard !(self.controller?.topTemplate is CPSearchTemplate) else { return }
      self.renderSearchPage()
    }
  }

  private func renderSearchPage() {
    guard let page = searchPageTemplate, let search = searchItem else { return }
    let history = recentQueries.map { query in
      menu(query, "Search again", symbol: "clock.arrow.circlepath") { [weak self] in
        self?.open("search-full", title: query, value: query)
      }
    }
    let refresh = menu("Refresh recent searches", "Search on your iPhone when parked, then refresh here", symbol: "arrow.clockwise") { [weak self] in self?.refreshSearchPage() }
    let status = CPListItem(text: "Keyboard status", detailText: nil, image: UIImage(systemName: "keyboard"))
    status.isEnabled = false
    searchStatus = status
    updateSearchAvailability()
    let browse = [
      menu("Recently Played", symbol: "clock") { [weak self] in self?.open("recent", title: "Recently Played") },
      menu("Artists", symbol: "music.mic") { [weak self] in self?.open("artists", title: "Artists") },
      menu("Liked Songs", symbol: "heart") { [weak self] in self?.open("liked", title: "Liked Songs") }
    ]
    var sections = [CPListSection(items: [search, refresh, status], header: "Find music", sectionIndexTitle: nil)]
    if !history.isEmpty {
      sections.append(CPListSection(items: history, header: "Recent searches", sectionIndexTitle: nil))
    }
    sections.append(CPListSection(items: browse, header: "Browse without typing", sectionIndexTitle: nil))
    page.updateSections(boundedSections(sections))
  }

  private func showSearch() {
    if sessionConfiguration?.limitedUserInterfaces.contains(.keyboard) == true {
      updateSearchAvailability()
      return
    }
    guard #available(iOS 27.0, *) else {
      searchStatus?.setDetailText("Native music keyboard requires iOS 27")
      return
    }
    guard let controller = controller, !navigationBusy, !(controller.topTemplate is CPSearchTemplate) else { return }
    navigationBusy = true
    searchText = ""
    keyboardCallbacks = 0
    let search = CPSearchTemplate()
    activeSearchTemplate = search
    search.delegate = self
    controller.pushTemplate(search, animated: true) { [weak self, weak search] success, _ in
      guard let self = self else { return }
      self.navigationBusy = false
      if !success, self.activeSearchTemplate === search {
        self.activeSearchTemplate = nil
        self.searchStatus?.setDetailText("System declined the search template")
      } else if success {
        // Diagnostic only. Do not change the backing list while typing.
        NSLog("[DuotoneCarPlay] Native search opened; awaiting keyboard callbacks")
      }
    }
  }

  private func open(_ action: String, title: String, value: String = "", artwork: String? = nil) {
    guard let controller = controller, !navigationBusy else { return }
    navigationBusy = true
    let currentConnection = connection
    let pending = CPListItem(text: "Loading…", detailText: nil)
    pending.isEnabled = false
    let loading = CPListTemplate(title: title, sections: [CPListSection(items: [pending])])
    controller.pushTemplate(loading, animated: true) { [weak self, weak loading] success, _ in
      guard let self = self, self.connection == currentConnection else { return }
      self.navigationBusy = false
      guard success, let loading = loading else { return }
      self.loadList(action, title: title, value: value, artwork: artwork, into: loading)
    }
  }

  private func loadList(_ action: String, title: String, value: String, artwork: String?, into loading: CPListTemplate) {
    let currentConnection = connection
    let pending = CPListItem(text: "Loading…", detailText: nil)
    pending.isEnabled = false
    loading.updateSections([CPListSection(items: [pending])])
    let limit = max(1, min(100, CPListTemplate.maximumItemCount))
    CarPlayRequests.shared.request(action, value: value, timeout: 16, limit: limit) { [weak self, weak loading] rows in
      guard let self = self, self.connection == currentConnection, let loading = loading,
            self.controller?.templates.contains(where: { $0 === loading }) == true else { return }
      var items = rows.prefix(limit).enumerated().map { index, row in
        let kind = row["kind"] ?? ""
        let item = self.menu(row["title"] ?? "Untitled", row["detail"], symbol: kind == "page" ? "arrow.left.arrow.right" : "music.note") { [weak self, weak loading] in
          guard let self = self, self.connection == currentConnection, let token = row["token"] else { return }
          if kind == "page", let loading = loading {
            self.loadList("page", title: title, value: token, artwork: artwork, into: loading)
          } else if kind == "playlist" || action == "playlists" {
            self.open("playlist", title: row["title"] ?? "Playlist", value: token, artwork: row["artwork"])
          } else if kind == "group" || action == "artists" || action == "albums" {
            self.open("group", title: row["title"] ?? "Music", value: token, artwork: row["artwork"])
          } else { self.play(token) }
        }
        if index < 12 && kind != "page" { self.attachArtwork(row["artwork"], to: item) }
        return item
      }
      if items.isEmpty {
        items = [self.menu("Try again", "No results or music service unavailable", symbol: "arrow.clockwise") { [weak self, weak loading] in
          guard let self = self, let loading = loading, self.connection == currentConnection else { return }
          self.loadList(action, title: title, value: value, artwork: artwork, into: loading)
        }]
      }
      loading.updateSections([CPListSection(items: items)])
      if #available(iOS 26.4, *), ["playlist", "group", "daily", "liked"].contains(action),
         let first = rows.first(where: { $0["kind"] != "page" }), let token = first["token"] {
        let playButton = CPButton(image: UIImage(systemName: "play.fill") ?? UIImage()) { [weak self] _ in
          guard let self = self, self.connection == currentConnection else { return }
          self.play(token)
        }
        let fallback = self.tileImage(symbol: action == "liked" ? "heart.fill" : "music.note.list", color: .systemIndigo)
        let header = CPListTemplateDetailsHeader(thumbnail: CPThumbnailImage(image: fallback), title: title, subtitle: "Songs", actionButtons: [playButton])
        loading.listHeader = header
        self.loadArtwork(artwork ?? first["artwork"]) { [weak self, weak header] image in
          guard self?.connection == currentConnection else { return }
          header?.thumbnail = CPThumbnailImage(image: image)
        }
      } else if #available(iOS 26.4, *) { loading.listHeader = nil }
    }
  }

  private func play(_ token: String) {
    guard !playBusy else { return }
    playBusy = true
    let currentConnection = connection
    CarPlayRequests.shared.request("play", value: token, timeout: 18) { [weak self] rows in
      guard let self = self, self.connection == currentConnection else { return }
      self.playBusy = false
      guard !rows.isEmpty else {
        NSLog("[DuotoneCarPlay] Playback selection failed or expired")
        return
      }
      self.showNowPlaying()
    }
  }

  public func searchTemplate(_ searchTemplate: CPSearchTemplate, updatedSearchText searchText: String, completionHandler: @escaping ([CPListItem]) -> Void) {
    // Acknowledge native input immediately; do not wait on network or JS.
    // The framework owns keyboard focus and may deliver callbacks during push.
    guard controller != nil, activeSearchTemplate === searchTemplate else { completionHandler([]); return }
    self.searchText = searchText.trimmingCharacters(in: .whitespacesAndNewlines)
    keyboardCallbacks += 1
    if keyboardCallbacks == 1 { NSLog("[DuotoneCarPlay] First keyboard text callback received") }
    var items: [CPListItem] = []
    if !self.searchText.isEmpty {
      let item = CPListItem(text: "Search for " + self.searchText, detailText: "Find songs and artists", image: UIImage(systemName: "magnifyingglass"))
      item.userInfo = self.searchText
      items.append(item)
    }
    let query = self.searchText
    for recent in recentQueries.filter({ query.isEmpty || $0.localizedCaseInsensitiveContains(query) }).prefix(5) {
      let item = CPListItem(text: recent, detailText: "Recent search", image: UIImage(systemName: "clock"))
      item.userInfo = recent
      items.append(item)
    }
    completionHandler(items)
  }

  private func submitSearch(_ template: CPSearchTemplate, query: String) {
    guard activeSearchTemplate === template, controller?.topTemplate === template,
          sessionConfiguration?.limitedUserInterfaces.contains(.keyboard) != true, !query.isEmpty else { return }
    open("search-full", title: "Search Results", value: query)
  }

  public func searchTemplateSearchButtonPressed(_ searchTemplate: CPSearchTemplate) {
    submitSearch(searchTemplate, query: searchText)
  }

  public func searchTemplate(_ searchTemplate: CPSearchTemplate, selectedResult item: CPListItem, completionHandler: @escaping () -> Void) {
    completionHandler()
    guard let query = item.userInfo as? String else { return }
    DispatchQueue.main.async { [weak self, weak searchTemplate] in
      guard let template = searchTemplate else { return }
      self?.submitSearch(template, query: query)
    }
  }
}
