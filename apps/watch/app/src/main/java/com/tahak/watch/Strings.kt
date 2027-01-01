package com.tahak.watch

// The watch's own text. It follows the phone app's language, not the watch's, so it cannot be
// Android string resources. Shared wording is copied from the phone's strings.ts files.
// The Filipino lines marked NEW have not been read by a native speaker yet.

class Strings(
    val offTrail: String,
    val trailIs: (String) -> String,
    val gotIt: String,
    val about: (Int, Int) -> String,
    val underMinute: String,
    val atTop: String,
    val atJumpOff: String,
    val waitingGps: String,
    val simulated: String,
    val allOnTrail: (Int) -> String,
    val needAttention: (Int) -> String,
    val awayCount: (Int) -> String,
    val ahead: (String) -> String,
    val behind: (String) -> String,
    val place: (String, String) -> String,
    val placeOfYou: (String, String) -> String,
    val away: String,
    val firedFlare: String,
    val friendFlare: (String) -> String,
    val friendOff: (String) -> String,
    val hold: String,
    val holding: String,
    val sending: String,
    val flareOn: String,
    val flareTorch: String,
    val flareNoTorch: String,
    val stopFlare: String,
    val notFired: String,
    val usePhoneSos: String,
    val flashScreen: String,
    val stop: String,
    val help: String,
    val outOfRange: String,
    val notAnswering: String,
    val noAlerts: String,
    val openOnPhone: String,
    val lastSeen: (String, Int) -> String,
    val startOnPhone: String,
    val connecting: String,
    val linked: String,
    val channelHike: String,
    val channelAlarm: String,
    val directions: Map<Compass, String>,
)

private val en = Strings(
    offTrail = "off the Trail",
    trailIs = { "Trail is $it" },
    gotIt = "Got it",
    about = { h, m -> if (h == 0) "about $m min" else "about $h h ${m.toString().padStart(2, '0')} min" },
    underMinute = "under 1 min",
    atTop = "End of the Trail",
    atJumpOff = "Back at the jump-off",
    waitingGps = "Waiting for GPS",
    simulated = "Simulated",
    allOnTrail = { "All $it on the Trail" },
    needAttention = { if (it == 1) "1 needs attention" else "$it need attention" },
    awayCount = { "$it out of range" },
    ahead = { "$it ahead" },
    behind = { "$it behind" },
    place = { d, dir -> "$d $dir" },
    placeOfYou = { d, dir -> "$d $dir of you" },
    away = "Out of range",
    firedFlare = "Fired the Flare",
    friendFlare = { "$it fired the Flare" },
    friendOff = { "$it is off the Trail" },
    hold = "Hold to fire the Flare",
    holding = "Keep holding…",
    sending = "Telling your phone…",
    flareOn = "Flare on",
    flareTorch = "Your phone is flashing and whistling",
    flareNoTorch = "Your phone is whistling",
    stopFlare = "Stop Flare",
    notFired = "Flare did not fire",
    usePhoneSos = "Use your phone’s SOS",
    flashScreen = "Flash this screen",
    stop = "Stop",
    help = "HELP",
    outOfRange = "Phone out of range",
    notAnswering = "Tahak isn’t answering",
    noAlerts = "No alerts for now",
    openOnPhone = "Open it on your phone",
    lastSeen = { d, min -> if (min < 1) "$d, just now" else "$d, $min min ago" },
    startOnPhone = "Start a Hike on your phone",
    connecting = "Finding your phone…",
    linked = "Linked to your phone",
    channelHike = "Hike in progress",
    channelAlarm = "Hike alarms",
    directions = mapOf(
        Compass.N to "north", Compass.NE to "north-east", Compass.E to "east", Compass.SE to "south-east",
        Compass.S to "south", Compass.SW to "south-west", Compass.W to "west", Compass.NW to "north-west",
    ),
)

private val fil = Strings(
    offTrail = "ang layo sa Trail", // NEW
    trailIs = { "Trail: $it" }, // NEW
    gotIt = "Sige", // NEW
    about = { h, m -> if (h == 0) "mga $m minuto" else "mga $h oras ${m.toString().padStart(2, '0')} minuto" },
    underMinute = "wala pang 1 minuto",
    atTop = "Dulo ng Trail", // NEW
    atJumpOff = "Nasa jump-off ka na", // NEW
    waitingGps = "Naghihintay ng GPS", // NEW
    simulated = "Kunwari",
    allOnTrail = { "Nasa Trail ang $it" }, // NEW
    needAttention = { "$it ang may alerto" }, // NEW
    awayCount = { "$it ang hindi maabot" },
    ahead = { "$it sa unahan" }, // NEW
    behind = { "$it sa likod" }, // NEW
    place = { d, dir -> "$d sa $dir" },
    placeOfYou = { d, dir -> "$d sa $dir mo" },
    away = "Hindi maabot",
    firedFlare = "Nagpaputok ng Flare", // NEW
    friendFlare = { "Pinaputok ni $it ang Flare" },
    friendOff = { "Lihis sa Trail si $it" },
    hold = "Pindutin nang matagal para sa Flare", // NEW
    holding = "Huwag bitawan…",
    sending = "Sinasabihan ang phone…", // NEW
    flareOn = "Bukas ang Flare",
    flareTorch = "Gumagana na sa phone", // NEW
    flareNoTorch = "Pumipito ang phone", // NEW
    stopFlare = "Itigil ang Flare",
    notFired = "Hindi umandar ang Flare", // NEW
    usePhoneSos = "Gamitin ang SOS ng phone", // NEW
    flashScreen = "Pakislapin ang relo", // NEW
    stop = "Itigil", // NEW
    help = "TULONG", // NEW
    outOfRange = "Hindi maabot ang phone", // NEW
    notAnswering = "Hindi sumasagot ang Tahak", // NEW
    noAlerts = "Walang alerto ngayon", // NEW
    openOnPhone = "Buksan ito sa phone", // NEW
    lastSeen = { d, min -> if (min < 1) "$d, kanina lang" else "$d, $min min na" }, // NEW
    startOnPhone = "Magsimula ng Hike sa phone mo", // NEW
    connecting = "Hinahanap ang phone…", // NEW
    linked = "Naka-link na sa phone mo", // NEW
    channelHike = "Kasalukuyang naka-Hike",
    channelAlarm = "Mga alarma sa Hike", // NEW
    directions = mapOf(
        Compass.N to "hilaga", Compass.NE to "hilagang-silangan", Compass.E to "silangan", Compass.SE to "timog-silangan",
        Compass.S to "timog", Compass.SW to "timog-kanluran", Compass.W to "kanluran", Compass.NW to "hilagang-kanluran",
    ),
)

fun stringsFor(lang: String?) = if (lang == "fil") fil else en

/** A bearing in degrees as one of eight compass points. */
fun compassPoint(bearing: Int): Compass = Compass.entries[Math.round(Math.floorMod(bearing, 360) / 45f) % 8]
