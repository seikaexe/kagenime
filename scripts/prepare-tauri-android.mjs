// Reproduce the Android project after 'tauri android init' on any host.
import { rmSync, readdirSync, copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
const app = 'src-tauri/gen/android/app';
if (!existsSync(app + '/build.gradle.kts')) {
  execFileSync(process.execPath, [resolve('node_modules/@tauri-apps/cli/tauri.js'), 'android', 'init', '--ci', '--skip-targets-install'], {stdio:'inherit'});
}
const main = app + '/src/main';
const original = 'android/app/src/main';
const pkg = '/java/com/kagenime/app';
const read = path => readFileSync(path, 'utf8');
const put = (path, content) => writeFileSync(path, content);
const java = main + '/java/com/kagenime/app';
mkdirSync(java, {recursive:true});
cpSync('src-tauri/mobile/android', java, {recursive:true});
// Pin the optional account-service origin at build time, outside the WebView.
const configuredOrigin = process.env.VITE_KAGENIME_API?.trim();
let origin = '';
if (configuredOrigin) {
  const url = new URL(configuredOrigin);
  if (url.protocol !== 'https:' || url.pathname !== '/' || url.username || url.password || url.search || url.hash ||
      !/^[a-z0-9.-]+(:[0-9]+)?$/.test(url.host)) throw new Error('Expected a valid Kagenime API origin');
  origin = url.origin;
}
put(java + '/AccountOrigin.kt', 'package com.kagenime.app\ninternal const val ACCOUNT_ORIGIN = ' + JSON.stringify(origin) + '\n');
for (const name of ['DownloadNotificationService', 'UpdateInstalledReceiver']) {
  copyFileSync(original + pkg + '/' + name + '.java', java + '/' + name + '.java');
}
// Share the Android media, catalog, installer and notification implementations
// with the upgrade baseline. Only the lifecycle and call adapter are different.
for (const name of ['NativeDownloadStoragePlugin', 'DownloadNotificationPlugin']) {
  const source = read(original + pkg + '/' + name + '.java')
    .replace(/^import com\.getcapacitor\..*$/gm, '')
    .replace(/^\s*@(CapacitorPlugin|PluginMethod).*$/gm, '')
    .replace('extends Plugin {', 'extends NativeModule {')
    .replaceAll('LocalMediaProxyPlugin.getFileUrl(', 'localMediaUrl(')
    .replaceAll('JSArray', 'org.json.JSONArray')
    .replace('JSObject record = call.getObject', 'JSONObject record = call.getObject');
  if (!source.includes('extends NativeModule {') || source.includes('com.getcapacitor')) throw new Error('Unexpected Android module ' + name);
  put(java + '/' + name + '.java', source);
}
for (const icon of ['ic_stat_download', 'ic_stat_download_done']) {
  mkdirSync(main + '/res/drawable', {recursive:true});
  copyFileSync(original + '/res/drawable/' + icon + '.xml', main + '/res/drawable/' + icon + '.xml');
}
// One launcher source for every density. Clear the generated Tauri defaults.
for (const folder of readdirSync(main + '/res').filter(x => x.startsWith('mipmap'))) {
  const dir = main + '/res/' + folder;
  for (const file of readdirSync(dir).filter(x => /^ic_launcher[._]/.test(x))) rmSync(dir + '/' + file);
}
for (const folder of ['mipmap-nodpi','mipmap-anydpi-v26','drawable-nodpi','values']) mkdirSync(main+'/res/'+folder,{recursive:true});
copyFileSync('public/kagenime.webp',main+'/res/drawable-nodpi/kagenime.webp');
for (const name of ['ic_launcher','ic_launcher_round']) {
  copyFileSync('public/kagenime.webp',main+'/res/mipmap-nodpi/'+name+'.webp');
  put(main+'/res/mipmap-anydpi-v26/'+name+'.xml','<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/kage_black"/><foreground><inset android:inset="13%" android:drawable="@drawable/kagenime"/></foreground></adaptive-icon>');
}
put(main+'/res/values/kagenime.xml','<resources><color name="kage_black">#090909</color><style name="KageLaunch" parent="Theme.AppCompat.DayNight.NoActionBar"><item name="android:windowBackground">@drawable/kage_splash</item><item name="android:statusBarColor">@color/kage_black</item><item name="android:navigationBarColor">@color/kage_black</item></style></resources>');
put(main+'/res/drawable/kage_splash.xml','<layer-list xmlns:android="http://schemas.android.com/apk/res/android"><item android:drawable="@color/kage_black"/><item android:gravity="center" android:width="118dp" android:height="118dp" android:drawable="@drawable/kagenime"/></layer-list>');
// The debug build always uses Google's sample application and rewarded unit.
const appOverride = process.env.KAGENIME_ADMOB_APP_ID?.trim();
const unitOverride = process.env.KAGENIME_ADMOB_REWARDED_ID?.trim();
if (Boolean(appOverride) !== Boolean(unitOverride)) throw new Error('Override both AdMob IDs together');
// Public Android resource identifiers. The debug overlay always wins for debug builds.
const adsApp = appOverride || 'ca-app-pub-2508505478063065~9803705225';
const adsUnit = unitOverride || 'ca-app-pub-2508505478063065/9125561726';
if ((adsApp || adsUnit) && (!/^ca-app-pub-\d{16}~\d{10}$/.test(adsApp) ||
    !/^ca-app-pub-\d{16}\/\d{10}$/.test(adsUnit) || adsApp.split('~')[0] !== adsUnit.split('/')[0])) {
  throw new Error('Set both Android AdMob IDs for the same publisher');
}
const demoApp = 'ca-app-pub-3940256099942544~3347511713';
const demoUnit = 'ca-app-pub-3940256099942544/5224354917';
for (const [variant, id, unit] of [['main', adsApp || demoApp, adsUnit], ['debug', demoApp, demoUnit]]) {
  const values = app + '/src/' + variant + '/res/values';
  mkdirSync(values, {recursive:true});
  put(values + '/admob.xml', '<resources><string name="admob_app" translatable="false">' + id +
    '</string><string name="admob_rewarded" translatable="false">' + unit + '</string></resources>');
}
const manifestPath = main + '/AndroidManifest.xml';
let manifest = read(manifestPath).replace(/android:allowBackup="true"/g,'android:allowBackup="false"')
  .replace(/<activity\b[^>]*MainActivity[^>]*>/, tag => tag.includes('android:theme=') ? tag.replace(/android:theme="[^"]*"/, 'android:theme="@style/KageLaunch"') : tag.replace('<activity','<activity android:theme="@style/KageLaunch"'));
if (!manifest.includes('com.google.android.gms.ads.APPLICATION_ID')) {
  manifest = manifest.replace(/<application\b[^>]*>/, tag => tag +
    '\n        <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="@string/admob_app" />');
}
put(manifestPath, manifest);
if (!manifest.includes('DownloadNotificationService')) {
  manifest = manifest.replace('<application', ['ACCESS_NETWORK_STATE','REQUEST_INSTALL_PACKAGES','POST_NOTIFICATIONS','FOREGROUND_SERVICE','FOREGROUND_SERVICE_DATA_SYNC','WAKE_LOCK'].map(p => '<uses-permission android:name="android.permission.'+p+'" />').join('\n    ')+'\n    <application')
    .replace('android:launchMode="singleTask"', 'android:supportsPictureInPicture="true" android:launchMode="singleTask"')
    .replace('</application>', `<service android:name=".DownloadNotificationService" android:exported="false" android:foregroundServiceType="dataSync"/>
        <receiver android:name=".UpdateInstalledReceiver" android:exported="false">
            <intent-filter><action android:name="android.intent.action.MY_PACKAGE_REPLACED"/></intent-filter>
        </receiver>
    </application>`);
  put(manifestPath, manifest);
}
const gradle = app + '/build.gradle.kts';
const build = read(gradle);
// WorkManager (from Mobile Ads) uses Room reflection before MainActivity starts.
// Preserve the generated implementation and its constructor under R8 full mode.
const roomRules='kagenime-room-rules.txt';
copyFileSync('src-tauri/mobile/room-rules.pro', app+'/'+roomRules);
const deps = [
  'com.squareup.okhttp3:okhttp:4.12.0',
  'com.google.android.gms:play-services-auth:21.5.0',
  'com.google.android.gms:play-services-ads:25.5.0',
  'com.google.android.ump:user-messaging-platform:4.0.0',
  'com.google.mlkit:translate:17.0.3',
  'com.google.mlkit:language-id:17.0.6',
  'com.google.mlkit:text-recognition:16.0.1',
  'com.google.mlkit:text-recognition-japanese:16.0.1',
  'com.google.mlkit:text-recognition-chinese:16.0.1',
  'com.google.mlkit:text-recognition-korean:16.0.1',
  'org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.8.1',
  'androidx.credentials:credentials:1.3.0',
  'androidx.credentials:credentials-play-services-auth:1.3.0',
  'com.google.android.libraries.identity.googleid:googleid:1.1.1',
  'org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1',
  'androidx.appcompat:appcompat:1.7.0'
].filter(id => !build.includes(id)).map(id => '    implementation("' + id + '")');
let synced=build.replace(/^[ \t]+implementation\("com\.google\.android\.gms:play-services-ads:25\.6\.0"\)\r?\n/gm, '');
if (deps.length) synced=synced.replace('dependencies {',['dependencies {', ...deps].join('\n'));
if (!synced.includes(roomRules)) {
  synced += '\nandroid.buildTypes.getByName("release").proguardFile("' + roomRules + '")\n';
}
if (synced !== build) put(gradle,synced);
put(main+'/res/values/strings.xml',read(main+'/res/values/strings.xml').replace(/(<string name="(?:app_name|main_activity_title)">)[^<]*/g,'$1Kagenime'));
mkdirSync(app+'/src/debug/res/values',{recursive:true});
put(app+'/src/debug/res/values/strings.xml','<resources><string name="app_name">Kagenime Debug</string><string name="main_activity_title">Kagenime Debug</string></resources>');


mkdirSync(main + '/assets', {recursive:true});
copyFileSync('src-tauri/mobile/legacy.html', main + '/assets/legacy.html');
