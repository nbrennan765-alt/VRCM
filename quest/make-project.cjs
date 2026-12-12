// make-project.cjs — makes the Android (Meta Quest) project for VRCM without any questions.
// Run by .github/workflows/quest-build.yml:  node quest/make-project.cjs <versionCode> <versionName>
// Same answers you'd give to "bubblewrap init --metaquest":
//   immersive WebXR app, package com.vrcmstudios.vrcm, starts at index.html?pwa=1
const path = require('path');
const { execSync } = require('child_process');
const root = execSync('npm root -g').toString().trim();
const cli = path.join(root, '@meta-quest/bubblewrap-cli');
const req = (m) => { try { return require(path.join(cli, 'node_modules', m)); } catch (e) { return require(path.join(root, m)); } };
const core = req('@meta-quest/bubblewrap-core');
const shared = require(path.join(cli, 'dist/lib/cmds/shared'));
const { InquirerPrompt } = require(path.join(cli, 'dist/lib/Prompt'));

const MANIFEST = 'https://nbrennan765-alt.github.io/VRCM/manifest.webmanifest';
const PACKAGE_ID = 'com.vrcmstudios.vrcm';      // never change this: every Store update must use the same one

(async () => {
  const [versionCode = '1', versionName = '0.2'] = process.argv.slice(2);
  const dir = path.join(__dirname, 'build');
  require('fs').mkdirSync(dir, { recursive: true });
  const m = await core.TwaManifest.fromWebManifest(MANIFEST);
  m.isMetaQuest = true;
  m.minSdkVersion = 23;
  m.horizonOSAppMode = 'immersive';
  m.features = { ...m.features, horizonPlatformSDK: { enabled: true } };
  m.packageId = PACKAGE_ID;
  m.name = 'VRCM';
  m.launcherName = 'VRCM';
  m.display = 'standalone';
  m.orientation = 'default';
  m.appVersionCode = parseInt(versionCode, 10);
  m.appVersionName = versionName;
  m.signingKey = { path: path.join(__dirname, 'android.keystore'), alias: 'android' };
  const file = path.join(dir, 'twa-manifest.json');
  await m.saveToFile(file);
  await shared.generateTwaProject(new InquirerPrompt(), new core.TwaGenerator(), dir, m);
  await shared.generateManifestChecksumFile(file, dir);
  console.log('Android project ready:', PACKAGE_ID, 'version', versionCode, versionName);
})().catch((e) => { console.error(e); process.exit(1); });
