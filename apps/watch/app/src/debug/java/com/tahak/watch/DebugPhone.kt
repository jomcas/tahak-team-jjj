package com.tahak.watch

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Base64

/** scripts/pretend-phone.py sends the JSON the phone would, so the app runs without one. */
class DebugPhone : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val link = (context.applicationContext as TahakWatchApp).link
        link.pretend = true
        intent.getStringExtra("json")?.let {
            link.onState(String(Base64.decode(it, Base64.DEFAULT), Charsets.UTF_8), live = true, newest = true)
        }
        if (intent.hasExtra("test")) return link.onTest()
        intent.getStringExtra("phone")?.let { link.debugPhone(Phone.valueOf(it)) }
    }
}
