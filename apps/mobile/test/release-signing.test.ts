// Release builds must be able to use Tahak's private key, not Expo's public debug key.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const { addReleaseSigning } = require('../plugins/withReleaseSigning.js');
const { expo } = require('../app.config.js');

const TEMPLATE = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug
        }
    }
}
`;

test('only the release build uses the private key, and only once', () => {
  const out: string = addReleaseSigning(TEMPLATE);
  assert.match(out, /release \{[^}]*signingConfig signingConfigs\.findByName\('tahak'\) \?: signingConfigs\.debug/);
  assert.match(out, /debug \{\n\s*signingConfig signingConfigs\.debug\n/);
  assert.equal(addReleaseSigning(out), out);
});

test('fails loudly if the template changes, and is switched on', () => {
  assert.throws(() => addReleaseSigning('android {}'), /build\.gradle changed/);
  assert.ok(expo.plugins.includes('./plugins/withReleaseSigning'));
});
