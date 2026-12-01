import CarPlay
import ExpoModulesCore
import Foundation
import UIKit

// All access to this bridge is on the main queue. Requests expire and are
// cancelled on disconnect. The phone's own player remains the audio engine.
private final class CarPlayRequests {
  static let shared = CarPlayRequests()
  var emit: (([String: Any]) -> Void)?
  private var pending: [String: ([[String: String]]) -> Void] = [:]

  func request(_ action: String, value: String = "", reply: @escaping ([[String: String]]) -> Void) {
    guard let emit = emit else { reply([]); return }
    let id = UUID().uuidString
    pending[id] = reply
    emit(["id": id, "action": action, "value": value])
    DispatchQueue.main.asyncAfter(deadline: .now() + 12) { [weak self] in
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
public final class DuotoneCarPlaySceneDelegate: UIResponder, CPTemplateApplicationSceneDelegate, CPSearchTemplateDelegate {
  private weak var controller: CPInterfaceController?
  private var connection = UUID()
  private var searchVersion = 0

  public func templateApplicationScene(_ scene: CPTemplateApplicationScene, didConnect interfaceController: CPInterfaceController) {
    controller = interfaceController
    connection = UUID()
    let items = [
      menu("Now Playing", "Play, pause and skip") { [weak self] in self?.showNowPlaying() },
      menu("Liked Songs", "Your saved music") { [weak self] in self?.open("liked", title: "Liked Songs") },
      menu("Playlists", "Your library") { [weak self] in self?.open("playlists", title: "Playlists") },
      menu("Search", "Find music") { [weak self] in self?.showSearch() }
    ]
    interfaceController.setRootTemplate(CPListTemplate(title: "Duotone", sections: [CPListSection(items: items)]), animated: false, completion: nil)
  }

  public func templateApplicationScene(_ scene: CPTemplateApplicationScene, didDisconnect interfaceController: CPInterfaceController) {
    connection = UUID()
    controller = nil
    CarPlayRequests.shared.cancelAll()
  }

  private func menu(_ title: String, _ detail: String? = nil, action: @escaping () -> Void) -> CPListItem {
    let item = CPListItem(text: title, detailText: detail)
    item.handler = { _, done in action(); done() }
    return item
  }

  private func showNowPlaying() {
    guard let controller = controller, !(controller.topTemplate is CPNowPlayingTemplate) else { return }
    controller.pushTemplate(CPNowPlayingTemplate.shared, animated: true, completion: nil)
  }

  private func showSearch() {
    let search = CPSearchTemplate()
    search.delegate = self
    controller?.pushTemplate(search, animated: true, completion: nil)
  }

  private func open(_ action: String, title: String, value: String = "") {
    let currentConnection = connection
    let loading = CPListTemplate(title: title, sections: [CPListSection(items: [CPListItem(text: "Loading…", detailText: nil)])])
    controller?.pushTemplate(loading, animated: true, completion: nil)
    CarPlayRequests.shared.request(action, value: value) { [weak self, weak loading] rows in
      guard let self = self, self.connection == currentConnection, let loading = loading else { return }
      var items = rows.prefix(CPListTemplate.maximumItemCount).map { row in
        self.menu(row["title"] ?? "Untitled", row["detail"]) { [weak self] in
          guard let self = self, let token = row["token"] else { return }
          if action == "playlists" {
            self.open("playlist", title: row["title"] ?? "Playlist", value: token)
          } else { self.play(token) }
        }
      }
      if items.isEmpty {
        let empty = CPListItem(text: "No music available", detailText: "Open the phone app while parked, then retry.")
        empty.isEnabled = false
        items = [empty]
      }
      loading.updateSections([CPListSection(items: items)])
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
    searchVersion += 1
    let version = searchVersion
    guard searchText.trimmingCharacters(in: .whitespacesAndNewlines).count >= 2 else { completionHandler([]); return }
    let currentConnection = connection
    CarPlayRequests.shared.request("search", value: searchText) { [weak self] rows in
      guard let self = self, self.connection == currentConnection, self.searchVersion == version else { completionHandler([]); return }
      completionHandler(rows.prefix(12).map { row in
        let item = CPListItem(text: row["title"] ?? "Untitled", detailText: row["detail"])
        item.userInfo = row["token"]
        return item
      })
    }
  }

  public func searchTemplate(_ searchTemplate: CPSearchTemplate, selectedResult item: CPListItem, completionHandler: @escaping () -> Void) {
    if let token = item.userInfo as? String { play(token) }
    completionHandler()
  }
}
