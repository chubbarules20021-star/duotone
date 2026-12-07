#!/usr/bin/env python3
"""Patch the Expo scene lifecycle after prebuild, before compiling.
A CarPlay-only launch has no phone UIWindowScene. Retain a single React root
and reuse it when the phone scene connects; never create a fake phone window.
Fail the build if the installed Expo scene implementation has changed.
"""
from pathlib import Path
import re

def patch_expo(source):
    marker = "DuotoneCarPlayRuntime"
    if marker in source:
        return source
    anchor = "factory.startReactNative("
    if source.count(anchor) != 1:
        raise ValueError("Expected exactly one Expo phone scene startup call")
    start = source.index(anchor)
    end = start + len(anchor)
    depth = 1
    while depth and end < len(source):
        if source[end] == "(":
            depth += 1
        elif source[end] == ")":
            depth -= 1
        end += 1
    if depth:
        raise ValueError("Unbalanced Expo startup call")
    original = source[start:end]
    indent = source[source.rfind("\n", 0, start)+1:start]
    if indent.strip():
        raise ValueError("Unexpected Expo startup indentation")
    replacement = """if let prepared = DuotoneCarPlayRuntime.rootView {
      let controller = UIViewController()
      prepared.removeFromSuperview()
      controller.view = prepared
      window.rootViewController = controller
      window.makeKeyAndVisible()
    } else {
      """ + original + """
      DuotoneCarPlayRuntime.rootView = window.rootViewController?.view
    }"""
    source = source[:start] + replacement + source[end:]
    last = source.rfind("#endif")
    if last < 0 or source[last:].strip() != "#endif":
        raise ValueError("Unexpected Expo scene conditional")
    helper = """
// V17 CarPlay: one shared surface, including a CarPlay-only cold launch.
@available(iOSApplicationExtension, unavailable)
@MainActor
public enum DuotoneCarPlayRuntime {
  static var rootView: UIView?

  public static func startIfNeeded() {
    guard rootView == nil,
          let provider = UIApplication.shared.delegate as? ExpoReactNativeFactoryProvider,
          let factory = provider.reactNativeFactory as? ExpoReactNativeFactory else { return }
    // The phone scene owns the root when it already exists.
    if let view = provider.window?.rootViewController?.view {
      rootView = view
      return
    }
    rootView = factory.recreateRootView(withBundleURL: nil, moduleName: provider.reactNativeFactoryModuleName, initialProps: nil, launchOptions: nil)
    NSLog("[DuotoneCarPlay] Shared React root created without phone scene")
  }
}

"""
    return source[:last] + helper + source[last:]

def patch_app(source):
    if "DuotoneCarPlayStartRuntime" in source:
        return source
    anchor = "reactNativeFactory = factory"
    if source.count(anchor) != 1:
        raise ValueError("Cannot find unique React Native factory initialization")
    source = source.replace(anchor, anchor + """
    NotificationCenter.default.addObserver(self, selector: #selector(duotoneStartCarPlay), name: Notification.Name("DuotoneCarPlayStartRuntime"), object: nil)
""")
    match = re.search(r"class AppDelegate\s*:[^{]+\{", source)
    if not match:
        raise ValueError("Cannot locate generated AppDelegate")
    return source[:match.end()] + """
  @objc private func duotoneStartCarPlay() {
    DuotoneCarPlayRuntime.startIfNeeded()
  }
""" + source[match.end():]

def main():
    expo = list(Path("node_modules/expo/ios").rglob("ExpoAppSceneDelegate.swift"))
    app = list(Path("ios").glob("*/AppDelegate.swift"))
    if len(expo) != 1 or len(app) != 1:
        raise SystemExit(f"Cannot locate unique Expo/phone delegates: {expo}, {app}")
    new_expo = patch_expo(expo[0].read_text())
    new_app = patch_app(app[0].read_text())
    expo[0].write_text(new_expo)
    app[0].write_text(new_app)
    print("Installed CarPlay shared-runtime startup and phone scene reuse")

if __name__ == "__main__":
    main()
