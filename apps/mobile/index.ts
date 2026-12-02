import './src/shell/installExpoFetchCancelPatch';
import './src/modules/hike/location/backgroundTask';

import { registerRootComponent } from 'expo';

import App from './src/App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App).
registerRootComponent(App);
