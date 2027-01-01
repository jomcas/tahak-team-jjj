import './src/shell/installExpoFetchCancelPatch';
import './src/modules/hike/location/backgroundTask';

import { registerRootComponent } from 'expo';

import App from './src/App';
import { startWatchLink } from './src/modules/watch';

// Here rather than in a screen: the watch can fire the Flare from any tab.
startWatchLink();

// registerRootComponent calls AppRegistry.registerComponent('main', () => App).
registerRootComponent(App);
