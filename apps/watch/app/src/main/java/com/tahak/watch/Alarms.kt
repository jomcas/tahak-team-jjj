package com.tahak.watch

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.wear.ongoing.OngoingActivity
import androidx.wear.ongoing.Status
import androidx.wear.phone.interactions.notifications.BridgingConfig
import androidx.wear.phone.interactions.notifications.BridgingManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

private const val HIKE_CHANNEL = "hike"
private const val ALARM_CHANNEL = "alarm"
private const val HIKE_ID = 1
private const val ALARM_ID = 2

/**
 * What the watch does beyond drawing its screen: shakes, pops up an alarm over the watch face, keeps
 * the Hike one tap away from the watch face, and decides who shows the phone's notifications.
 */
class Alarms(private val context: Context, private val link: PhoneLink) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val notifications = context.getSystemService(NotificationManager::class.java)
    private val prefs = context.getSharedPreferences("alarms", Context.MODE_PRIVATE)

    /** The alarm last shaken for; saved, so a restarted process does not shake again for it. */
    private var shaken: Set<String> = prefs.getStringSet("shaken", null)?.toSet() ?: emptySet()

    @Suppress("DEPRECATION")
    private val vibrator = context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator

    fun start() {
        // Its own collector, ahead of the one that shakes: after Got it no alarm is on screen, so
        // the screen does not change when that alarm ends, and the friend's next one has its key.
        scope.launch { link.model.collect { remember(stillShaken(shaken, it)) } }
        scope.launch {
            link.model.map { it.screen() }.distinctUntilChanged { a, b -> a.alarmKey == b.alarmKey }.collect(::onAlarm)
        }
        scope.launch { link.model.map(::hikeLine).distinctUntilChanged().collect(::onHikeLine) }
        // While this app is getting live data it raises the alarms itself, so the phone's copies
        // would only double them. In any other case the phone's notifications must come through.
        scope.launch {
            link.model.map { it.phone == Phone.OK && it.state?.hike != null }.distinctUntilChanged().collect { live ->
                try {
                    BridgingManager.fromContext(context).setConfig(BridgingConfig.Builder(context, !live).build())
                } catch (e: Exception) {
                    Log.w("TahakWatch", "bridging unchanged: ${e.message}")
                }
            }
        }
    }

    private fun onAlarm(screen: Screen) {
        val key = screen.alarmKey
        val buzz = screen.buzz()
        // Ends a friend's repeating shake as soon as its screen goes.
        vibrator.cancel()
        notifications.cancel(ALARM_ID)
        if (key != null && (key !in shaken || buzz == Buzz.LONG_REPEATING)) {
            shake(buzz)
            if (!MainActivity.visible) postAlarm(screen)
        }
        if (key != null) remember(shaken + key)
    }

    private fun remember(keys: Set<String>) {
        if (keys == shaken) return
        shaken = keys
        prefs.edit().putStringSet("shaken", keys).apply()
    }

    private fun shake(buzz: Buzz) {
        val long = 700L
        val short = 200L
        val (pattern, repeat) = when (buzz) {
            Buzz.NONE -> return
            Buzz.ONE_SHORT -> longArrayOf(0, short) to -1
            Buzz.TWO_SHORT -> longArrayOf(0, short, 200, short) to -1
            // The same three pulses as the phone's Deviation alarm.
            Buzz.THREE_LONG -> longArrayOf(0, long, 250, long, 250, long) to -1
            Buzz.ONE_LONG -> longArrayOf(0, long) to -1
            Buzz.LONG_REPEATING -> longArrayOf(0, long, 900) to 0
        }
        val effect = VibrationEffect.createWaveform(pattern, repeat)
        // As an alarm: it must shake with the app in the background and in silent mode.
        if (Build.VERSION.SDK_INT >= 33) {
            vibrator.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
        } else {
            @Suppress("DEPRECATION")
            vibrator.vibrate(effect, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
        }
    }

    private fun postAlarm(screen: Screen) {
        val s = stringsFor(link.lang)
        val title = when (screen) {
            is Screen.OffTrail -> "${formatDistance(screen.deviation.offM)} ${s.offTrail}"
            is Screen.Friend -> if (screen.alert.flare) s.friendFlare(screen.alert.name) else s.friendOff(screen.alert.name)
            is Screen.Lost -> if (screen.outOfRange) s.outOfRange else s.notAnswering
            is Screen.FlareOn -> s.flareOn
            is Screen.SosFailed -> s.notFired
            Screen.Linked -> s.linked
            else -> return
        }
        val where = when (screen) {
            is Screen.OffTrail -> screen.deviation.bearing?.let { s.trailIs(s.directions.getValue(compassPoint(it))) }
            is Screen.Friend -> screen.alert.where?.let { s.placeOfYou(formatDistance(it.distanceM), s.directions.getValue(it.compass)) }
            else -> null
        }
        if (!allowed()) return
        channel(ALARM_CHANNEL, s.channelAlarm, NotificationManager.IMPORTANCE_HIGH)
        notifications.notify(
            ALARM_ID,
            NotificationCompat.Builder(context, ALARM_CHANNEL)
                .setSmallIcon(R.drawable.ic_alert)
                .setContentTitle(title)
                .setContentText(where)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setContentIntent(open())
                .setAutoCancel(true)
                .setLocalOnly(true)
                .build(),
        )
    }

    /** The line under Tahak's icon on the watch face, or null without a Hike. */
    private fun hikeLine(m: Model): String? {
        val hike = m.state?.hike ?: return null
        val s = stringsFor(m.state.lang)
        return when {
            m.phone == Phone.CHECKING -> s.connecting
            m.phone == Phone.OUT_OF_RANGE -> s.outOfRange
            m.phone == Phone.NOT_ANSWERING -> s.notAnswering
            hike.next != null -> "${formatDistance(hike.next.distanceM)} · ${hike.next.name}"
            else -> s.channelHike
        }
    }

    private fun onHikeLine(line: String?) {
        if (line == null) return notifications.cancel(HIKE_ID)
        if (!allowed()) return
        channel(HIKE_CHANNEL, stringsFor(link.lang).channelHike, NotificationManager.IMPORTANCE_LOW)
        val builder = NotificationCompat.Builder(context, HIKE_CHANNEL)
            .setSmallIcon(R.drawable.ic_hiking)
            .setContentTitle(line)
            .setCategory(NotificationCompat.CATEGORY_WORKOUT)
            .setContentIntent(open())
            .setOngoing(true)
            .setLocalOnly(true)
        OngoingActivity.Builder(context, HIKE_ID, builder)
            .setStaticIcon(R.drawable.ic_hiking)
            .setTouchIntent(open())
            .setStatus(Status.Builder().addTemplate(line).build())
            .build()
            .apply(context)
        notifications.notify(HIKE_ID, builder.build())
    }

    /** Called when the hiker allows notifications, as the Hike's line was skipped before. */
    fun refresh() = onHikeLine(hikeLine(link.model.value))

    private fun allowed() = Build.VERSION.SDK_INT < 33 ||
        context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    /**
     * Wear OS has no full-screen intents, so an alarm reaches the watch face only as a pop-up,
     * and it pops up only on a channel that vibrates. The shake itself comes from [shake], which
     * runs as an alarm and so wins over the channel's own.
     */
    private fun channel(id: String, name: String, importance: Int) {
        notifications.createNotificationChannel(
            NotificationChannel(id, name, importance).apply {
                setSound(null, null)
                enableVibration(id == ALARM_CHANNEL)
            },
        )
    }

    private fun open() = PendingIntent.getActivity(
        context, 0, Intent(context, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
}
