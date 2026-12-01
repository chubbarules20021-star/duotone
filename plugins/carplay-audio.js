const { withInfoPlist } = require('@expo/config-plugins');
module.exports = function withCarPlayAudio(config) {
  return withInfoPlist(config, cfg => {
    const plist = cfg.modResults;
    const manifest = plist.UIApplicationSceneManifest || {};
    const scenes = manifest.UISceneConfigurations || {};
    if (!scenes.UIWindowSceneSessionRoleApplication?.length) {
      throw new Error('CarPlay requires the Expo phone scene. Verify ios.enableSceneSupport and plugin ordering.');
    }
    scenes.CPTemplateApplicationSceneSessionRoleApplication = [{
      UISceneConfigurationName: 'CarPlay Audio',
      UISceneClassName: 'CPTemplateApplicationScene',
      UISceneDelegateClassName: 'DuotoneCarPlaySceneDelegate',
    }];
    manifest.UISceneConfigurations = scenes;
    manifest.UIApplicationSupportsMultipleScenes = true;
    plist.UIApplicationSceneManifest = manifest;
    return cfg;
  });
};
