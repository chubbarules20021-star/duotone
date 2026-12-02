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
        CarPlayRequests.shared.cancelAll()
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
    guard let value = value, let url = URL(string: value), url.scheme == "https", url.host != nil else { return }
    if let cached = artworkCache.object(forKey: url as NSURL) { completion(cached); return }
    artworkSession.dataTask(with: url) { [weak self] data, response, _ in
      guard let data = data, data.count <= 5_000_000,
            let response = response as? HTTPURLResponse, (200..<300).contains(response.statusCode),
            let source = CGImageSourceCreateWithData(data as CFData, nil),
            let cg = CGImageSourceCreateThumbnailAtIndex(source, 0, [
              kCGImageSourceCreateThumbnailFromImageAlways: true,
              kCGImageSourceCreateThumbnailWithTransform: true,
              kCGImageSourceThumbnailMaxPixelSize: 480
            ] as CFDictionary) else { return }
      let image = UIImage(cgImage: cg)
      DispatchQueue.main.async {
        guard let self = self else { return }
        self.artworkCache.setObject(image, forKey: url as NSURL)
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
    let items = [
      menu("Now Playing", "Play, pause and skip", symbol: "waveform") { [weak self] in self?.showNowPlaying() },
      menu("Recently Played", "Your listening history", symbol: "clock.arrow.circlepath") { [weak self] in self?.open("recent", title: "Recently Played") },
      menu("Up Next", "Your playback queue", symbol: "list.number") { [weak self] in self?.open("queue", title: "Up Next") },
      menu("Liked Songs", "Your saved music", symbol: "heart.fill") { [weak self] in self?.open("liked", title: "Liked Songs") },
      menu("Playlists", "Your library", symbol: "square.stack") { [weak self] in self?.open("playlists", title: "Playlists") },
      menu("Daily Mix", "Made for you", symbol: "sparkles") { [weak self] in self?.open("daily", title: "Daily Mix") },
      menu("Heavy Rotation", "Your most played songs", symbol: "chart.bar.fill") { [weak self] in self?.open("heavy", title: "Heavy Rotation") },
      search
    ]
    let root = CPListTemplate(title: "Duotone", sections: [CPListSection(items: items)])
    interfaceController.setRootTemplate(root, animated: false, completion: nil)
    let currentConnection = connection
    CarPlayRequests.shared.request("recent") { [weak self, weak root] rows in
      guard let self = self, self.connection == currentConnection, let root = root,
            let shelf = self.coverShelf(rows, title: "Recently Played", action: "recent") else { return }
      root.updateSections([CPListSection(items: [shelf]), CPListSection(items: items)])
    }
  }

  public func templateApplicationScene(_ scene: CPTemplateApplicationScene, didDisconnect interfaceController: CPInterfaceController) {
    connection = UUID()
    controller = nil
    sessionConfiguration = nil
    searchItem = nil
    searchText = ""
    activeSearchTemplate = nil
    keyboardCallbacks = 0
    CarPlayRequests.shared.cancelAll()
  }

  private func menu(_ title: String, _ detail: String? = nil, symbol: String = "music.note", action: @escaping () -> Void) -> CPListItem {
    let item = CPListItem(text: title, detailText: detail, image: UIImage(systemName: symbol))
    item.handler = { _, done in action(); done() }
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
      if let shelf = self.coverShelf(rows, title: action == "playlists" ? "Playlist Covers" : "Cover Picks", action: action) {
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
      updateSearchAvailability()
    }
    guard self.searchText.count >= 2 else { completionHandler([]); return }
    let item = CPListItem(text: "Search for " + self.searchText, detailText: "Find songs and artists", image: UIImage(systemName: "magnifyingglass"))
    item.userInfo = self.searchText
    completionHandler([item])
  }

  private func submitSearch(_ template: CPSearchTemplate, query: String) {
    guard activeSearchTemplate === template, controller?.topTemplate === template,
          sessionConfiguration?.limitedUserInterfaces.contains(.keyboard) != true, query.count >= 2 else { return }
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
