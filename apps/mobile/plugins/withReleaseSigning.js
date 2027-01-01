// Signs release builds with Tahak's private key. Expo's template signs them with its debug key,
// which ships inside the public `expo` package, so anyone could sign an "update" with it.
//
// The key and password stay out of the repo. Gradle reads them from the environment:
//   TAHAK_KEYSTORE           path to tahak-release.jks
//   TAHAK_KEYSTORE_PASSWORD  its password (also the key's; the alias is "tahak")
// Without them a release build still works, signed with the debug key and a warning: fine for
// testing, never for publishing. apps/watch/app/build.gradle.kts follows the same rule.
const { withAppBuildGradle } = require('expo/config-plugins');

const DEBUG_CONFIG = /signingConfigs \{\n/;
const RELEASE_USES_DEBUG = /(release \{\n(?:\s*\/\/.*\n)*\s*signingConfig )signingConfigs\.debug/;

const RELEASE_CONFIG = `signingConfigs {
        if (System.getenv('TAHAK_KEYSTORE')) {
            tahak {
                storeFile file(System.getenv('TAHAK_KEYSTORE'))
                storePassword System.getenv('TAHAK_KEYSTORE_PASSWORD')
                keyAlias 'tahak'
                keyPassword System.getenv('TAHAK_KEYSTORE_PASSWORD')
            }
        } else {
            logger.warn('TAHAK_KEYSTORE is not set: release builds use the public debug key. Do not publish them.')
        }
`;

function addReleaseSigning(gradle) {
  if (gradle.includes('TAHAK_KEYSTORE')) return gradle;
  if (!DEBUG_CONFIG.test(gradle) || !RELEASE_USES_DEBUG.test(gradle)) {
    throw new Error("withReleaseSigning: Expo's build.gradle changed, so release signing can't be set.");
  }
  return gradle
    .replace(DEBUG_CONFIG, () => RELEASE_CONFIG)
    .replace(RELEASE_USES_DEBUG, "$1signingConfigs.findByName('tahak') ?: signingConfigs.debug");
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    cfg.modResults.contents = addReleaseSigning(cfg.modResults.contents);
    return cfg;
  });
};
module.exports.addReleaseSigning = addReleaseSigning;
