package com.tahak.watch

import android.content.Context
import android.os.SystemClock
import android.util.Log
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.Wearable
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeoutOrNull

private const val TAG = "TahakWatch"
const val PHONE_CAPABILITY = "tahak_phone"
const val STATE_PATH = "/tahak/state"
const val PONG_PATH = "/tahak/pong"
const val TEST_PATH = "/tahak/test"
private const val TEST_ANSWER_PATH = "/tahak/test/ok"
private const val PING_PATH = "/tahak/ping"
private const val FIRE_PATH = "/tahak/flare/fire"
private const val STOP_PATH = "/tahak/flare/stop"

/** How long the phone has to confirm the Flare before the watch says it did not fire. */
private const val FLARE_CONFIRM_MS = 6_000L
private const val PONG_MS = 4_000L
private const val TEST_SHOWN_MS = 5_000L

/**
 * The watch's end of the link to the phone, and everything the watch knows. One per process,
 * shared by the activity and PhoneListenerService, on the main thread.
 *
 * The phone is trusted only while it answers pings. Silence alone proves nothing: a resting
 * hiker causes no updates.
 */
class PhoneLink(private val context: Context) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val prefs = context.getSharedPreferences("link", Context.MODE_PRIVATE)
    private val _model = MutableStateFlow(Model(acked = prefs.getStringSet("acked", null)?.toSet() ?: emptySet()))
    val model: StateFlow<Model> = _model

    /** Debug builds can stand in for the phone (src/debug). */
    var pretend = false

    /** The phone app's language, remembered for before the phone is found. */
    val lang: String? get() = _model.value.state?.lang ?: prefs.getString("lang", null)

    /** Reads what the phone last left behind, then checks that it is really there. */
    fun start() {
        if (pretend) return
        scope.launch {
            try {
                val items = Wearable.getDataClient(context).dataItems.await()
                items.filter { it.uri.path == STATE_PATH }
                    .mapNotNull { DataMapItem.fromDataItem(it).dataMap.getString("json") }
                    .forEach { onState(it, live = false) }
                items.release()
            } catch (e: Exception) {
                Log.w(TAG, "no saved state: ${e.message}")
            }
            check()
        }
    }

    /** @param live the phone sent this just now, so it is there. */
    fun onState(json: String, live: Boolean, newest: Boolean = false) {
        val next = parsePhoneState(json) ?: return Unit.also { Log.w(TAG, "unreadable state") }
        _model.update { m ->
            val known = m.state
            val state = if (newest || known == null || next.at >= known.at) next else known
            m.copy(
                state = state,
                phone = if (live) Phone.OK else m.phone,
                heardAt = if (live) SystemClock.elapsedRealtime() else m.heardAt,
                acked = m.acked intersect liveKeys(state),
                attempt = if (state.flareActive) Attempt.NONE else m.attempt,
                sosOpen = m.sosOpen && !state.flareActive,
            )
        }
        prefs.edit().putString("lang", next.lang).putStringSet("acked", _model.value.acked).apply()
    }

    /** Pings the phone; if nothing comes back, says whether it is out of range or not running. */
    suspend fun check() {
        if (pretend) return
        val asked = SystemClock.elapsedRealtime()
        val sent = send(PING_PATH)
        if (sent) {
            val answered = withTimeoutOrNull(PONG_MS) { model.first { it.heardAt >= asked } }
            if (answered != null) return
        }
        _model.update { m ->
            if (m.heardAt >= asked) m else m.copy(phone = if (sent) Phone.NOT_ANSWERING else Phone.OUT_OF_RANGE)
        }
    }

    /** Google Play services noticed the phone coming or going. Waits out a brief drop. */
    suspend fun onReachable(reachable: Boolean) {
        if (!reachable) delay(3_000)
        check()
    }

    /** The phone's "Test the watch": Alarms shakes for the Linked screen, and the phone hears back. */
    fun onTest() {
        _model.update { it.copy(phone = Phone.OK, heardAt = SystemClock.elapsedRealtime(), testing = true) }
        scope.launch { send(TEST_ANSWER_PATH) }
        testEnd?.cancel()
        testEnd = scope.launch {
            delay(TEST_SHOWN_MS)
            _model.update { it.copy(testing = false) }
        }
    }

    private var testEnd: Job? = null

    fun openSos(open: Boolean) = _model.update { it.copy(sosOpen = open, attempt = Attempt.NONE) }

    fun gotIt(key: String) {
        _model.update { it.copy(acked = it.acked + key) }
        prefs.edit().putStringSet("acked", _model.value.acked).apply()
    }

    fun strobe(on: Boolean) = _model.update { it.copy(strobe = on, sosOpen = false, attempt = Attempt.NONE) }

    /** Asks the phone to fire the Flare. "Flare on" appears only once the phone says so. */
    fun fireFlare() {
        if (_model.value.attempt == Attempt.SENDING) return
        _model.update { it.copy(attempt = Attempt.SENDING) }
        scope.launch {
            val fired = send(FIRE_PATH) &&
                withTimeoutOrNull(FLARE_CONFIRM_MS) { model.first { it.state?.flareActive == true } } != null
            if (fired) return@launch
            _model.update { if (it.attempt == Attempt.SENDING) it.copy(attempt = Attempt.FAILED) else it }
            check()
        }
    }

    fun stopFlare() {
        scope.launch { if (!send(STOP_PATH)) check() }
    }

    fun debugPhone(phone: Phone) = _model.update { it.copy(phone = phone) }

    private suspend fun send(path: String): Boolean {
        if (pretend) return _model.value.phone != Phone.OUT_OF_RANGE
        return try {
            val nodes = Wearable.getCapabilityClient(context)
                .getCapability(PHONE_CAPABILITY, CapabilityClient.FILTER_REACHABLE).await().nodes
            val node = nodes.firstOrNull { it.isNearby } ?: nodes.firstOrNull() ?: return false
            Wearable.getMessageClient(context).sendMessage(node.id, path, null).await()
            true
        } catch (e: Exception) {
            Log.w(TAG, "$path not sent: ${e.message}")
            false
        }
    }
}
