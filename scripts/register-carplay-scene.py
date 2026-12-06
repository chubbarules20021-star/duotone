#!/usr/bin/env python3
"""Register CarPlay only after Expo has generated its phone scene."""
import plistlib
from pathlib import Path

def register_carplay(plist):
    manifest = plist.get("UIApplicationSceneManifest")
    if not isinstance(manifest, dict):
        raise ValueError("Expo did not generate a phone scene manifest.")
    scenes = manifest.get("UISceneConfigurations")
    if not isinstance(scenes, dict) or not scenes.get("UIWindowSceneSessionRoleApplication"):
        raise ValueError("Expo phone scene is missing after prebuild. Check expo-build-properties.")
    scenes["CPTemplateApplicationSceneSessionRoleApplication"] = [{
        "UISceneConfigurationName": "CarPlay Audio",
        "UISceneClassName": "CPTemplateApplicationScene",
        "UISceneDelegateClassName": "DuotoneCarPlaySceneDelegate",
    }]
    manifest["UIApplicationSupportsMultipleScenes"] = True
    modes = plist.setdefault("UIBackgroundModes", [])
    if "audio" not in modes:
        modes.append("audio")

def main():
    candidates = [p for p in Path("ios").glob("*/Info.plist")
                  if (p.parent / "AppDelegate.swift").is_file()]
    if len(candidates) != 1:
        raise SystemExit(f"Expected exactly one generated iOS app plist; found {candidates}")
    file = candidates[0]
    with file.open("rb") as f:
        plist = plistlib.load(f)
    register_carplay(plist)
    with file.open("wb") as f:
        plistlib.dump(plist, f, sort_keys=False)
    print(f"Verified Expo phone scene and registered CarPlay audio in {file}")

if __name__ == "__main__":
    main()
