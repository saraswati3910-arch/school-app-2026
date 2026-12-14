const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

module.exports = withNativeWind(config, {
  input: "./global.css",
  // Keep generated CSS in Metro's virtual graph during CI/production export.
  // Writing react-native-css-interop/.cache/web.css can race Metro's watcher
  // and make expo export fail with a SHA-1 lookup error.
  forceWriteFileSystem: false,
});
