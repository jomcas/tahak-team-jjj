package com.tahak.watch

import com.google.android.gms.wearable.CapabilityInfo
import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.MessageEvent
import com.google.android.gms.wearable.WearableListenerService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking

/**
 * Wakes the app when the phone sends something, so alarms reach the wrist with the app closed.
 * Called on a background thread; the link lives on the main one. Blocking here keeps the
 * service alive until the alarm is out.
 */
class PhoneListenerService : WearableListenerService() {
    private val link get() = (application as TahakWatchApp).link

    override fun onDataChanged(events: DataEventBuffer) {
        val states = events
            .filter { it.type == DataEvent.TYPE_CHANGED && it.dataItem.uri.path == STATE_PATH }
            .mapNotNull { DataMapItem.fromDataItem(it.dataItem).dataMap.getString("json") }
        runBlocking(Dispatchers.Main) { states.forEach { link.onState(it, live = true) } }
    }

    override fun onMessageReceived(event: MessageEvent) {
        if (event.path == TEST_PATH) return runBlocking(Dispatchers.Main) { link.onTest() }
        if (event.path != PONG_PATH) return
        val state = String(event.data, Charsets.UTF_8)
        runBlocking(Dispatchers.Main) { link.onState(state, live = true, newest = true) }
    }

    override fun onCapabilityChanged(info: CapabilityInfo) {
        if (info.name != PHONE_CAPABILITY) return
        runBlocking(Dispatchers.Main) { link.onReachable(info.nodes.isNotEmpty()) }
    }
}
