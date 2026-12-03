import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

jest.mock('expo/config-plugins', () => ({
  withDangerousMod: (config: any, [platform, action]: any[]) => ({ ...config, platform, runAndroidMod: action }),
}));

const plugin = require('../plugins/withParkingGlReleaseFix.cjs');
const appConfig = require('../app.json');
let root: string;

beforeEach(async () => { root = await fs.mkdtemp(path.join(os.tmpdir(), 'pass-parking-release-')); });
afterEach(async () => { await fs.rm(root, { recursive: true, force: true }); });

test('release config registers the GL protection and preserves existing Android rules across repeated prebuilds', async () => {
  expect(appConfig.expo.plugins).toContain('./plugins/withParkingGlReleaseFix.cjs');
  await fs.mkdir(path.join(root, 'app'));
  const file = path.join(root, 'app', 'proguard-rules.pro');
  const existing = '# Other application rules\n-keep class example.Existing { *; }\n';
  await fs.writeFile(file, existing);
  const config = plugin({ modRequest: { platformProjectRoot: root } });
  expect(config.platform).toBe('android');
  await config.runAndroidMod(config);
  const once = await fs.readFile(file, 'utf8');
  expect(once).toContain(existing.trimEnd());
  expect(once).toContain('-keep class expo.modules.gl.** { *; }');
  await config.runAndroidMod(config);
  expect(await fs.readFile(file, 'utf8')).toBe(once);
});

test('prebuild fails if protection cannot be written instead of silently producing an unprotected APK', async () => {
  const config = plugin({ modRequest: { platformProjectRoot: root } });
  await expect(config.runAndroidMod(config)).rejects.toThrow();
});
