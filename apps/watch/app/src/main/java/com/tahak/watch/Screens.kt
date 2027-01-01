package com.tahak.watch

// Which screen the watch shows, and when it shakes. Pure, tested on the JVM.

/** Whether the phone can be trusted to be there. */
enum class Phone {
    /** A saved state was found but the phone has not answered yet. */
    CHECKING,
    OK,
    /** No Bluetooth link. */
    OUT_OF_RANGE,
    /** Linked, but Tahak is not running there. */
    NOT_ANSWERING,
}

enum class Attempt { NONE, SENDING, FAILED }

data class Model(
    val state: PhoneState? = null,
    val phone: Phone = Phone.CHECKING,
    /** SystemClock.elapsedRealtime() when the phone was last heard. */
    val heardAt: Long = 0,
    /** Alarms the hiker tapped Got it on. Only this watch goes quiet: the phone is not told. */
    val acked: Set<String> = emptySet(),
    val sosOpen: Boolean = false,
    val attempt: Attempt = Attempt.NONE,
    val strobe: Boolean = false,
    /** The phone is testing the link; on for a few seconds. */
    val testing: Boolean = false,
)

sealed interface Screen {
    data object Idle : Screen
    data object Connecting : Screen
    data object Linked : Screen
    data class OnTrail(val hike: Hike) : Screen
    data class OffTrail(val deviation: Deviation) : Screen
    data class Friend(val alert: MemberAlert) : Screen
    data class Lost(val hike: Hike, val outOfRange: Boolean) : Screen
    data object SosHold : Screen
    data object SosSending : Screen
    data class SosFailed(val outOfRange: Boolean) : Screen
    /** [phone] says why the watch can no longer tell, or stop it. */
    data class FlareOn(val torch: Boolean, val phone: Phone) : Screen
    data object Strobe : Screen
}

val Phone.lost get() = this == Phone.OUT_OF_RANGE || this == Phone.NOT_ANSWERING

fun Model.screen(): Screen {
    val hike = state?.hike
    return when {
        strobe -> Screen.Strobe
        // Only the phone can say the Flare is on. That also wins over a failure decided too early.
        state?.flareActive == true && phone != Phone.CHECKING -> Screen.FlareOn(state.flareTorch, phone)
        attempt == Attempt.SENDING -> Screen.SosSending
        attempt == Attempt.FAILED -> Screen.SosFailed(phone == Phone.OUT_OF_RANGE)
        sosOpen -> Screen.SosHold
        hike == null -> if (testing) Screen.Linked else Screen.Idle
        phone == Phone.CHECKING -> Screen.Connecting
        // Nothing the phone said before it went quiet is shown as if it were live.
        phone.lost -> Screen.Lost(hike, phone == Phone.OUT_OF_RANGE)
        hike.deviation != null && hike.deviation.ackKey !in acked -> Screen.OffTrail(hike.deviation)
        else -> hike.alerts.firstOrNull { it.ackKey !in acked }?.let(Screen::Friend) ?: if (testing) Screen.Linked else Screen.OnTrail(hike)
    }
}

val Deviation.ackKey get() = "self:$key"
val MemberAlert.ackKey get() = "member:$key"

/** Alarms that are over, so the same friend's next one shakes again. */
fun liveKeys(state: PhoneState?): Set<String> = buildSet {
    state?.hike?.deviation?.let { add(it.ackKey) }
    state?.hike?.alerts?.forEach { add(it.ackKey) }
}

/** Which of the alarms already shaken for are not over yet, on screen or silenced with Got it. */
fun stillShaken(shaken: Set<String>, m: Model): Set<String> {
    // Just restarted: nothing is known to be over until the phone's state is read.
    if (m.state == null) return shaken
    val live = liveKeys(m.state)
    val shown = m.screen().alarmKey
    return shaken.filter { it in live || it == shown }.toSet()
}

enum class Buzz { NONE, ONE_SHORT, TWO_SHORT, THREE_LONG, ONE_LONG, LONG_REPEATING }

/** The alarm a screen is about, so it shakes once per incident and not once per update. */
val Screen.alarmKey: String?
    get() = when (this) {
        is Screen.OffTrail -> deviation.ackKey
        is Screen.Friend -> alert.ackKey
        is Screen.Lost -> "lost"
        is Screen.FlareOn -> "flare-on"
        is Screen.SosFailed -> "flare-failed"
        Screen.Linked -> "linked"
        else -> null
    }

fun Screen.buzz(): Buzz = when (this) {
    is Screen.OffTrail -> Buzz.THREE_LONG
    is Screen.Friend -> if (alert.flare) Buzz.LONG_REPEATING else Buzz.TWO_SHORT
    is Screen.Lost, is Screen.SosFailed -> Buzz.ONE_SHORT
    is Screen.FlareOn -> Buzz.ONE_LONG
    Screen.Linked -> Buzz.TWO_SHORT
    else -> Buzz.NONE
}

/** "620 m", "1.2 km": the same rule as the phone (apps/mobile/src/modules/hike/format.ts). */
fun formatDistance(metres: Int): String =
    if (metres < 995) "${(metres + 5) / 10 * 10} m" else String.format(java.util.Locale.US, "%.1f km", metres / 1000.0)
