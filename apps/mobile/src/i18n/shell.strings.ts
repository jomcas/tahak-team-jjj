// UI text owned by the app shell: tabs, header, SOS control, settings, empty tabs.
// Pure data with no imports, so the catalog-parity test can load it with plain Node.
// Sentence case. Filipino is written as hikers say it, not translated word for word.

const en = {
  tabExplore: 'Explore',
  tabHike: 'Hike',
  tabAsk: 'Ask',
  tabGuides: 'Guides',
  tabProfile: 'Profile',
  sosLabel: 'SOS',
  sosHint: 'Opens the Flare, the emergency signal.',
  sosActiveLabel: 'SOS, Flare on',
  settingsButton: 'Settings',
  settingsTitle: 'Settings',
  themeHeading: 'Theme',
  themeDay: 'Day',
  themeNight: 'Night',
  languageHeading: 'Language',
  languageEnglish: 'English',
  languageFilipino: 'Filipino',
  simulationHeading: 'Simulation mode',
  simulationOff: 'Off',
  simulationOn: 'On',
  simulationHint: 'For demos and testing: walks a Trail by itself, without GPS. Simulation controls only appear while this is on.',
  simulationTag: 'Simulation mode',
  close: 'Close',
  emptyTitle: 'Nothing here yet',
  emptyBody: 'This part of Tahak is still being built.',
  hikeReturnBar: 'Hike in progress',
  hikeReturnAction: 'Return to Hike',
};

const fil: Record<keyof typeof en, string> = {
  tabExplore: 'Tuklasin',
  tabHike: 'Akyat',
  tabAsk: 'Magtanong',
  tabGuides: 'Mga gabay',
  tabProfile: 'Ako',
  // "SOS" is the same signal in both languages.
  sosLabel: 'SOS',
  sosHint: 'Bubuksan ang Flare, ang pang-emergency na senyas.',
  sosActiveLabel: 'SOS, bukas ang Flare',
  settingsButton: 'Mga setting',
  settingsTitle: 'Mga setting',
  themeHeading: 'Tema',
  themeDay: 'Araw',
  themeNight: 'Gabi',
  languageHeading: 'Wika',
  languageEnglish: 'Ingles',
  languageFilipino: 'Filipino',
  simulationHeading: 'Mode ng simulation',
  simulationOff: 'Naka-off',
  simulationOn: 'Naka-on',
  simulationHint: 'Para sa demo at testing: kusang nilalakad ang Trail, walang GPS. Lalabas lang ang mga kontrol ng simulation habang naka-on ito.',
  simulationTag: 'Mode ng simulation',
  close: 'Isara',
  emptyTitle: 'Wala pang laman dito',
  emptyBody: 'Ginagawa pa ang bahaging ito ng Tahak.',
  hikeReturnBar: 'Kasalukuyang naka-Hike',
  hikeReturnAction: 'Bumalik sa Hike',
};

export default { en, fil };
