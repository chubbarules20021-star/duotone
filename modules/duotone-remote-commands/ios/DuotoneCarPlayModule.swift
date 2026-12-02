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
  private var pending: [String: ([[String: String]]) -> Void] = [:]

  func request(_ action: String, value: String = "", timeout: TimeInterval = 12, reply: @escaping ([[String: String]]) -> Void) {
    guard let emit = emit else { reply([]); return }
    let id = UUID().uuidString
    pending[id] = reply
    emit(["id": id, "action": action, "value": value])
    DispatchQueue.main.asyncAfter(deadline: .now() + timeout) { [weak self] in
      self?.finish(id, rows: [])
    }
  }
  func finish(_ id: String, rows: [[String: String]]) {
    pending.removeValue(forKey: id)?(rows)
  }
  func cancelAll() {
    let callbacks = Array(pending.values)
    pending.removeAll()
    callbacks.forEach { $0([]) }
  }
}

public final class DuotoneCarPlayModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DuotoneCarPlay")
    Events("onRequest")
    OnStartObserving { [weak self] in
      DispatchQueue.main.async {
        CarPlayRequests.shared.emit = { [weak self] payload in self?.sendEvent("onRequest", payload) }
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
public final class DuotoneCarPlaySceneDelegate: UIResponder, CPTemplateApplicationSceneDelegate, CPSearchTemplateDelegate, CPSessionConfigurationDelegate {
  private weak var controller: CPInterfaceController?
  private var connection = UUID()
  private var activeSearchTemplate: CPSearchTemplate?
  private var keyboardCallbacks = 0
  private var searchText = ""
  private var sessionConfiguration: CPSessionConfiguration?
  private var searchItem: CPListItem?
  private let artworkCache = NSCache<NSURL, UIImage>()
  private lazy var artworkSession: URLSession = {
    let config = URLSessionConfiguration.ephemeral
    config.timeoutIntervalForRequest = 8
    config.timeoutIntervalForResource = 12
    config.httpMaximumConnectionsPerHost = 4
    config.httpShouldSetCookies = false
    return URLSession(configuration: config)
  }()

  private func loadArtwork(_ value: String?, completion: @escaping (UIImage) -> Void) {
    let candidates = (value ?? "").split(separator: "|").map(String.init)
    loadCandidate(candidates, index: 0, completion: completion)
  }

  private func loadCandidate(_ candidates: [String], index: Int, completion: @escaping (UIImage) -> Void) {
    guard index < candidates.count else { return }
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
              kCGImageSourceThumbnailMaxPixelSize: 640
            ] as CFDictionary) else {
        DispatchQueue.main.async { self?.loadCandidate(candidates, index: index + 1, completion: completion) }
        return
      }
      // Reject the small placeholder returned for nonexistent high-resolution video thumbnails.
      if candidates.count > index + 1 && min(cg.width, cg.height) < 160 {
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
    let covers = Array(rows.filter { !($0["artwork"] ?? "").isEmpty && $0["token"] != nil }.prefix(4))
    guard !covers.isEmpty else { return nil }
    let placeholder = UIImage(systemName: "music.note") ?? UIImage()
    var images = covers.map { _ in placeholder }
    let shelf = CPListImageRowItem(text: title, images: images)
    let currentConnection = connection
    shelf.listImageRowHandler = { [weak self] _, index, done in
      defer { done() }
      guard let self = self, self.connection == currentConnection, covers.indices.contains(index), let token = covers[index]["token"] else { return }
      if action == "playlists" { self.open("playlist", title: covers[index]["title"] ?? "Playlist", value: token) }
      else if action == "artists" || action == "albums" { self.open("group", title: covers[index]["title"] ?? "Music", value: token) }
      else { self.play(token) }
    }
    for (index, row) in covers.enumerated() {
      loadArtwork(row["artwork"]) { [weak self, weak shelf] image in
        guard self?.connection == currentConnection, let shelf = shelf else { return }
        images[index] = image
        shelf.update(images)
      }
    }
    return shelf
  }

  public func templateApplicationScene(_ scene: CPTemplateApplicationScene, didConnect interfaceController: CPInterfaceController) {
    controller = interfaceController
    connection = UUID()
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
    let homeItems = [
      menu("Now Playing", "Playback controls", symbol: "waveform") { [weak self] in self?.showNowPlaying() },
      menu("Recently Played", "Continue listening", symbol: "clock.arrow.circlepath") { [weak self] in self?.open("recent", title: "Recently Played") },
      menu("Daily Mix", "Made for you", symbol: "sparkles") { [weak self] in self?.open("daily", title: "Daily Mix") },
      menu("Heavy Rotation", "Your most played songs", symbol: "chart.bar.fill") { [weak self] in self?.open("heavy", title: "Heavy Rotation") }
    ]
    let libraryItems = [
      menu("Liked Songs", "Your favourites", symbol: "heart.fill") { [weak self] in self?.open("liked", title: "Liked Songs") },
      menu("Playlists", symbol: "square.stack") { [weak self] in self?.open("playlists", title: "Playlists") },
      menu("Artists", symbol: "music.mic") { [weak self] in self?.open("artists", title: "Artists") },
      menu("Albums", symbol: "square.stack.fill") { [weak self] in self?.open("albums", title: "Albums") },
      menu("Up Next", symbol: "list.number") { [weak self] in self?.open("queue", title: "Up Next") }
    ]
    let home = CPListTemplate(title: "Home", sections: [CPListSection(items: homeItems)])
    home.tabTitle = "Home"
    home.tabImage = UIImage(systemName: "house")
    let library = CPListTemplate(title: "Library", sections: [CPListSection(items: libraryItems)])
    library.tabTitle = "Library"
    library.tabImage = UIImage(systemName: "music.note.list")
    let searchPage = CPListTemplate(title: "Search", sections: [CPListSection(items: [search])])
    searchPage.tabTitle = "Search"
    searchPage.tabImage = UIImage(systemName: "magnifyingglass")
    if CPTabBarTemplate.maximumTabCount >= 3 {
      interfaceController.setRootTemplate(CPTabBarTemplate(templates: [home, library, searchPage]), animated: false, completion: nil)
    } else {
      home.updateSections([CPListSection(items: homeItems + [search]), CPListSection(items: libraryItems)])
      interfaceController.setRootTemplate(home, animated: false, completion: nil)
    }
    CarPlayRequests.shared.controlsChanged = { [weak self] in self?.updatePlaybackButtons() }
    updatePlaybackButtons()
    let currentConnection = connection
    CarPlayRequests.shared.request("recent") { [weak self, weak home] rows in
      guard let self = self, self.connection == currentConnection, let home = home,
            let shelf = self.coverShelf(rows, title: "Recently Played", action: "recent") else { return }
      if CPTabBarTemplate.maximumTabCount >= 3 {
        home.updateSections([CPListSection(items: [shelf]), CPListSection(items: homeItems)])
      } else {
        home.updateSections([CPListSection(items: [shelf]), CPListSection(items: homeItems + [search]), CPListSection(items: libraryItems)])
      }
    }
  }

  private func updatePlaybackButtons() {
    let state = CarPlayRequests.shared.controls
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
    sessionConfiguration = nil
    searchItem = nil
    searchText = ""
    activeSearchTemplate = nil
    CarPlayRequests.shared.controlsChanged = nil
    CPNowPlayingTemplate.shared.updateNowPlayingButtons([])
    keyboardCallbacks = 0
    CarPlayRequests.shared.cancelAll()
  }

  private func menu(_ title: String, _ detail: String? = nil, symbol: String = "music.note", action: @escaping () -> Void) -> CPListItem {
    let item = CPListItem(text: title, detailText: detail, image: UIImage(systemName: symbol))
    item.handler = { _, done in done(); DispatchQueue.main.async { action() } }
    return item
  }

  private func showNowPlaying() {
    guard let controller = controller, !(controller.topTemplate is CPNowPlayingTemplate) else { return }
    controller.pushTemplate(CPNowPlayingTemplate.shared, animated: true, completion: nil)
  }

  public func sessionConfiguration(_ sessionConfiguration: CPSessionConfiguration, limitedUserInterfacesChanged limitedUserInterfaces: CPLimitableUserInterface) {
    updateSearchAvailability()
  }

  private func updateSearchAvailability() {
    let restricted = sessionConfiguration?.limitedUserInterfaces.contains(.keyboard) == true
    let detail = restricted ? "Keyboard restricted by vehicle" : (keyboardCallbacks > 0 ? "Keyboard input received" : "Find songs and artists")
    searchItem?.setDetailText(detail)
  }

  private func showSearch() {
    if sessionConfiguration?.limitedUserInterfaces.contains(.keyboard) == true {
      let message = CPListItem(text: "Keyboard unavailable", detailText: "Park safely to type a search.")
      message.isEnabled = false
      let recent = menu("Recently Played", symbol: "clock") { [weak self] in self?.open("recent", title: "Recently Played") }
      let liked = menu("Liked Songs", symbol: "heart") { [weak self] in self?.open("liked", title: "Liked Songs") }
      controller?.pushTemplate(CPListTemplate(title: "Browse Music", sections: [CPListSection(items: [message, recent, liked])]), animated: true, completion: nil)
      return
    }
    guard #available(iOS 27.0, *) else { return }
    guard let controller = controller, !(controller.topTemplate is CPSearchTemplate) else { return }
    searchText = ""
    keyboardCallbacks = 0
    searchItem?.setDetailText("Waiting for keyboard input")
    let search = CPSearchTemplate()
    search.delegate = self
    activeSearchTemplate = search
    controller.pushTemplate(search, animated: true) { [weak self, weak search] success, _ in
      if !success, let self = self, self.activeSearchTemplate === search {
        self.activeSearchTemplate = nil
        self.searchItem?.setDetailText("Search could not open")
      }
    }
  }

  private func open(_ action: String, title: String, value: String = "") {
    let currentConnection = connection
    let loading = CPListTemplate(title: title, sections: [CPListSection(items: [CPListItem(text: "Loading…", detailText: nil)])])
    controller?.pushTemplate(loading, animated: true, completion: nil)
    CarPlayRequests.shared.request(action, value: value) { [weak self, weak loading] rows in
      guard let self = self, self.connection == currentConnection, let loading = loading else { return }
      var items = rows.prefix(max(1, CPListTemplate.maximumItemCount - 1)).map { row in
        let item = self.menu(row["title"] ?? "Untitled", row["detail"]) { [weak self] in
          guard let self = self, let token = row["token"] else { return }
          if action == "playlists" {
            self.open("playlist", title: row["title"] ?? "Playlist", value: token)
          } else if action == "artists" || action == "albums" {
            self.open("group", title: row["title"] ?? "Music", value: token)
          } else { self.play(token) }
        }
        self.attachArtwork(row["artwork"], to: item)
        return item
      }
      if items.isEmpty {
        let empty = CPListItem(text: "No music available", detailText: "Open the phone app while parked, then retry.")
        empty.isEnabled = false
        items = [empty]
      }
      var sections = [CPListSection(items: items)]
      if action == "playlists", let shelf = self.coverShelf(rows, title: "Playlist Covers", action: action) {
        sections.insert(CPListSection(items: [shelf]), at: 0)
      }
      loading.updateSections(sections)
    }
  }

  private func play(_ token: String) {
    let currentConnection = connection
    CarPlayRequests.shared.request("play", value: token) { [weak self] rows in
      guard let self = self, self.connection == currentConnection, !rows.isEmpty else { return }
      self.showNowPlaying()
    }
  }

  public func searchTemplate(_ searchTemplate: CPSearchTemplate, updatedSearchText searchText: String, completionHandler: @escaping ([CPListItem]) -> Void) {
    // Acknowledge every key immediately on the native side. No JS requests,
    // artwork downloads or stale asynchronous completions while typing.
    guard activeSearchTemplate === searchTemplate else { completionHandler([]); return }
    self.searchText = searchText.trimmingCharacters(in: .whitespacesAndNewlines)
    if !searchText.isEmpty {
      keyboardCallbacks += 1
      // Do not mutate the underlying list while the keyboard is active.
    }
    guard self.searchText.count >= 2 else { completionHandler([]); return }
    let item = CPListItem(text: "Search for " + self.searchText, detailText: "Find songs and artists", image: UIImage(systemName: "magnifyingglass"))
    item.userInfo = self.searchText
    completionHandler([item])
  }

  private func submitSearch(_ template: CPSearchTemplate, query: String) {
    guard activeSearchTemplate === template, controller?.topTemplate === template,
          sessionConfiguration?.limitedUserInterfaces.contains(.keyboard) != true, query.count >= 2 else { return }
    updateSearchAvailability()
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
