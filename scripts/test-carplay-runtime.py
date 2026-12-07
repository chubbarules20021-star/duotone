import importlib.util
from pathlib import Path
spec=importlib.util.spec_from_file_location("runtime",Path(__file__).with_name("enable-carplay-runtime.py"))
runtime=importlib.util.module_from_spec(spec)
spec.loader.exec_module(runtime)
source='''#if os(iOS)
class Demo {
  func scene() {
    factory.startReactNative(withModuleName: provider.reactNativeFactoryModuleName, in: window, launchOptions: nil)
  }
}
#endif
'''
patched=runtime.patch_expo(source)
assert "factory.recreateRootView" in patched
assert "provider.reactNativeFactory as? ExpoReactNativeFactory" in patched
assert "prepared.removeFromSuperview()" in patched
assert runtime.patch_expo(patched)==patched
app='''class AppDelegate: ExpoAppDelegate {
  func launch() {
    reactNativeFactory = factory
  }
}'''
patched_app=runtime.patch_app(app)
assert "DuotoneCarPlayStartRuntime" in patched_app
assert runtime.patch_app(patched_app)==patched_app
try:
    runtime.patch_expo("unexpected source")
except ValueError:
    pass
else:
    raise AssertionError("Unsupported Expo source must fail closed")
print("CarPlay runtime patch fixture checks passed")
