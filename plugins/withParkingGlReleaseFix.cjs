'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

// Expo GL's view constructor is called by reflection and GLContext.flush by JNI.
// SDK 58 enables release minification, but expo-gl 58.0.4 ships no consumer rules.
// Keep only this native module; retain R8 optimization for the rest of the app.
// https://github.com/expo/expo/issues/51948
module.exports = function withParkingGlReleaseFix(config) {
  return withDangerousMod(config, ['android', async config => {
    const file = path.join(config.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
    const existing = await fs.readFile(file, 'utf8');
    const rule = '-keep class expo.modules.gl.** { *; }';
    if (!existing.split(/\r?\n/).some(line => line.trim() === rule)) {
      await fs.writeFile(file, `${existing.trimEnd()}\n\n# PASS: preserve Expo GL reflection/JNI entry points in release APKs.\n${rule}\n`);
    }
    return config;
  }]);
};
