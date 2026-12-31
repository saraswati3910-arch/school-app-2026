import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const release = JSON.parse(fs.readFileSync(path.join(root, "release.json"), "utf8"));
const rootPackage = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const desktopPackage = JSON.parse(fs.readFileSync(path.join(root, "desktop/package.json"), "utf8"));
const appConfig = fs.readFileSync(path.join(root, "app.config.ts"), "utf8");
const eas = JSON.parse(fs.readFileSync(path.join(root, "eas.json"), "utf8"));

const appVersion = appConfig.match(/^\s*version:\s*["']([^"']+)["']/m)?.[1];
const androidVersionCode = Number(appConfig.match(/^\s*versionCode:\s*(\d+)/m)?.[1]);
const errors = [];

for (const [label, version] of [
  ["release.json", release.version],
  ["root package.json", rootPackage.version],
  ["app.config.ts", appVersion],
  ["desktop/package.json", desktopPackage.version],
]) {
  if (version !== release.version) errors.push(`${label} is ${version ?? "missing"}; expected ${release.version}`);
}

if (androidVersionCode !== release.androidVersionCode) {
  errors.push(`Android versionCode is ${androidVersionCode}; expected ${release.androidVersionCode}`);
}
const runtimeVersion = appConfig.match(/^\\s*runtimeVersion:\\s*["']([^"']+)["']/m)?.[1];
if (runtimeVersion !== release.androidOtaRuntimeVersion) {
  errors.push(`Android OTA runtimeVersion is ${runtimeVersion ?? "missing"}; expected ${release.androidOtaRuntimeVersion} for already-distributed APKs.`);
}
if (!appConfig.includes('checkAutomatically: "ON_LOAD"')) {
  errors.push("Expo OTA updates must be checked when the app loads.");
}
if (eas.build?.production?.channel !== release.channel) {
  errors.push(`EAS production channel must be ${release.channel}`);
}

if (errors.length) {
  console.error("Release version validation failed:");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`Release versions aligned: ${release.version} (Android versionCode ${release.androidVersionCode}, EAS channel ${release.channel}).`);
