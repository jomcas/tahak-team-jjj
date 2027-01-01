package com.tahak.watch

import android.app.Application

class TahakWatchApp : Application() {
    lateinit var link: PhoneLink
        private set

    override fun onCreate() {
        super.onCreate()
        link = PhoneLink(this)
        Alarms(this, link).start()
    }
}
