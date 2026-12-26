const { getDefaultConfig } = require('expo/metro-config');
const path = require('node:path');

const config = getDefaultConfig(__dirname);
// The offline directory shares the exact source used to seed public.mountains.
config.watchFolders.push(path.resolve(__dirname, '../../content/mountains'));
module.exports = config;
