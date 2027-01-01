// This module's own UI text. Pure data with no imports (see src/i18n/types.ts).
// {name} placeholders are filled in with fill() from ./format.
//
// The gate describes what the Assistant really does (src/modules/assistant). Keep it in step
// with pipeline.ts, photoPrompt.ts and ADR 0003, 0005 and 0006.

const en = {
  gateTitle: 'Ask about your hike, even with no signal',
  gateBody:
    'The Assistant is an AI that runs on your phone. Download it once, then ask about your Destination, hiking, camping and gear while offline.',

  examplesTitle: 'What you can ask',
  exampleWater: '“Is there water on the trail?”',
  exampleWaterFrom: 'Uses your downloaded Destination Pack',
  exampleCamp: '“How do I set up a tent?”',
  exampleCampFrom: 'Uses Tahak’s built-in Guides',
  examplePhoto: '“What plant is this?”',
  examplePhotoFrom: 'Looks at a photo you take or choose',

  howTitle: 'How it answers',
  privateTitle: 'It stays on your phone',
  privateBody: 'Your questions and photos are never sent anywhere. After the download, no signal is needed.',
  sourcesTitle: 'It shows its sources',
  sourcesBody: 'Answers to written questions link to the Guide or passage they came from. Tap one to check it.',
  limitsTitle: 'It has limits',
  limitsBody:
    'If it finds no source for your question, it says it can’t help. It can still make mistakes, so never rely on it to decide if a wild plant or water is safe.',

  nowTitle: 'Ready now, without this download',
  nowBody:
    'Guides, including first aid, and the SOS Flare are already on your phone. Trail maps are separate, much smaller downloads in Explore.',
  openGuides: 'Open Guides',

  cardTitle: 'Offline Assistant',
  cardAbout: 'Answers hiking questions and looks at trail photos, with no signal.',
  sizeNote: '{size}, one time. Wi-Fi recommended.',
  spaceNote: 'You need at least {size} of free space.',
  statusDownloading: 'Downloading',
  statusPaused: 'Download paused',
  statusError: 'Download stopped',
  statusReady: 'Ready on your phone. Works offline.',
  progress: '{done} of {total} · {percent}%',
  pausedNote: 'Your progress is saved. Resume when you are on Wi-Fi.',
  errorNote: 'Your progress is saved. If the connection dropped, Tahak tries again on its own.',
  errorDetail: 'Reason: {message}',
  download: 'Download ({size})',
  pause: 'Pause',
  resume: 'Resume download',
  retryNow: 'Try again now',
  keepsRunning: 'You can use the other tabs. Keep Tahak open until it is done.',
  progressLabel: 'Download progress',
  testSource: 'Test download (developer mode)',
};

const fil: Record<keyof typeof en, string> = {
  gateTitle: 'Magtanong tungkol sa hike mo, kahit walang signal',
  gateBody:
    'AI ang Assistant na tumatakbo sa phone mo. I-download ito nang isang beses, tapos magtanong kahit offline tungkol sa Destination mo, hiking, camping at gamit.',

  examplesTitle: 'Mga puwede mong itanong',
  exampleWater: '“May tubig ba sa trail?”',
  exampleWaterFrom: 'Gamit ang na-download mong Destination Pack',
  exampleCamp: '“Paano magtayo ng tent?”',
  exampleCampFrom: 'Gamit ang mga gabay na kasama sa Tahak',
  examplePhoto: '“Anong halaman ito?”',
  examplePhotoFrom: 'Tinitingnan ang litratong kinuha o pinili mo',

  howTitle: 'Paano ito sumasagot',
  privateTitle: 'Nasa phone mo lang',
  privateBody:
    'Hindi ipinapadala kahit saan ang mga tanong at litrato mo. Pagkatapos ng download, hindi na kailangan ng signal.',
  sourcesTitle: 'Ipinapakita ang pinagkunan',
  sourcesBody:
    'May link sa gabay o passage na pinagkunan ang mga sagot sa nakasulat na tanong. Pindutin ito para tingnan.',
  limitsTitle: 'May hangganan ito',
  limitsBody:
    'Kapag wala itong mahanap na mapagkukunan, sasabihin nitong hindi ito makakatulong. Puwede pa rin itong magkamali, kaya huwag umasa rito para malaman kung ligtas ang ligaw na halaman o tubig.',

  nowTitle: 'Magagamit na ngayon, kahit wala ito',
  nowBody:
    'Nasa phone mo na ang mga gabay, kasama ang first aid, at ang SOS Flare. Hiwalay at mas maliit ang download ng mga mapa ng Trail sa Explore.',
  openGuides: 'Buksan ang mga gabay',

  cardTitle: 'Offline na Assistant',
  cardAbout: 'Sumasagot sa mga tanong sa hiking at tumitingin ng mga litrato sa trail, kahit walang signal.',
  sizeNote: '{size}, isang beses lang. Mas mabuti kung naka-Wi-Fi.',
  spaceNote: 'Kailangan ng hindi bababa sa {size} na bakanteng espasyo.',
  statusDownloading: 'Dina-download',
  statusPaused: 'Naka-pause ang download',
  statusError: 'Huminto ang download',
  statusReady: 'Nasa phone mo na. Gumagana offline.',
  progress: '{done} sa {total} · {percent}%',
  pausedNote: 'Naka-save ang na-download na. Ituloy kapag naka-Wi-Fi ka na.',
  errorNote: 'Naka-save ang na-download na. Kung naputol ang koneksiyon, kusang susubok ulit ang Tahak.',
  errorDetail: 'Dahilan: {message}',
  download: 'I-download ({size})',
  pause: 'I-pause',
  resume: 'Ituloy ang download',
  retryNow: 'Subukan ulit ngayon',
  keepsRunning: 'Puwede mong gamitin ang ibang tab. Huwag isara ang Tahak hangga’t hindi tapos.',
  progressLabel: 'Progreso ng download',
  testSource: 'Test na download (para sa developer)',
};

export default { en, fil };
