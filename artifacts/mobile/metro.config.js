// Expo's default Metro setup already understands this pnpm workspace (it watches the workspace root).
const { getDefaultConfig } = require('expo/metro-config');
module.exports = getDefaultConfig(__dirname);
