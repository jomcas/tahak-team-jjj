package com.tahak.watch

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ScreensTest {
    private val json = javaClass.classLoader!!.getResource("phone-state.json")!!.readText()
    private val sent = parsePhoneState(json)!!
    private val calm = sent.copy(hike = sent.hike!!.copy(deviation = null, alerts = emptyList()))
    private fun model(state: PhoneState? = calm, phone: Phone = Phone.OK) = Model(state, phone, heardAt = 1)

    @Test fun readsWhatThePhoneSends() {
        val hike = sent.hike!!
        assertEquals("fil", sent.lang)
        assertEquals(Waypoint("Peak 8 campsite", 620, 1500), hike.next)
        assertEquals(Deviation("5", 60, 45), hike.deviation)
        assertEquals(Relative("direction", 1200, Compass.SW), hike.group!!.members[1].relative)
        assertEquals(MemberAlert("Ana:flare", true, "Ana", Place(230, Compass.N)), hike.alerts.single())
    }

    @Test fun refusesWhatItCannotRead() {
        assertNull(parsePhoneState("{"))
        assertNull(parsePhoneState(json.replace("\"v\": 1", "\"v\": 2")))
    }

    @Test fun noHikeIsIdleEvenWithoutThePhone() {
        assertEquals(Screen.Idle, model(null, Phone.OUT_OF_RANGE).screen())
        assertEquals(Screen.Idle, model(calm.copy(hike = null)).screen())
    }

    @Test fun ownDeviationComesBeforeAFriendsFlare() {
        assertEquals(Screen.OffTrail(sent.hike!!.deviation!!), model(sent).screen())
        val quiet = model(sent).copy(acked = setOf(sent.hike!!.deviation!!.ackKey))
        assertEquals(Screen.Friend(sent.hike!!.alerts.single()), quiet.screen())
        assertEquals(Screen.OnTrail(sent.hike!!), quiet.copy(acked = liveKeys(sent)).screen())
    }

    @Test fun neverShowsOldDataAsLive() {
        assertEquals(Screen.Connecting, model(sent, Phone.CHECKING).screen())
        assertEquals(Screen.Lost(sent.hike!!, true), model(sent, Phone.OUT_OF_RANGE).screen())
        assertEquals(Screen.Lost(sent.hike!!, false), model(sent, Phone.NOT_ANSWERING).screen())
    }

    @Test fun flareOnNeedsThePhonesWord() {
        val sending = model().copy(sosOpen = true, attempt = Attempt.SENDING)
        assertEquals(Screen.SosSending, sending.screen())
        assertEquals(Screen.SosFailed(true), sending.copy(attempt = Attempt.FAILED, phone = Phone.OUT_OF_RANGE).screen())
        // A late confirmation corrects a failure decided too early.
        val late = sending.copy(attempt = Attempt.FAILED, state = calm.copy(flareActive = true, flareTorch = true))
        assertEquals(Screen.FlareOn(torch = true, phone = Phone.OK), late.screen())
    }

    @Test fun sosWorksWithThePhoneGone() {
        assertEquals(Screen.SosHold, model(phone = Phone.OUT_OF_RANGE).copy(sosOpen = true).screen())
        assertEquals(Screen.Strobe, model(phone = Phone.OUT_OF_RANGE).copy(strobe = true).screen())
    }

    @Test fun shakesOncePerIncident() {
        val near = Screen.OffTrail(Deviation("5", 60, 45))
        assertEquals(near.alarmKey, Screen.OffTrail(Deviation("5", 90, 50)).alarmKey)
        assertTrue(near.alarmKey != Screen.OffTrail(Deviation("6", 60, 45)).alarmKey)
        assertEquals(Buzz.THREE_LONG, near.buzz())
        assertEquals(Buzz.NONE, model().screen().buzz())
    }

    @Test fun aSilencedFriendsNextDeviationShakesAgain() {
        val key = sent.hike!!.alerts.single().ackKey
        val friend = sent.copy(hike = sent.hike!!.copy(deviation = null))
        // Got it: still going on, so still remembered although no alarm is on screen.
        val silenced = model(friend).copy(acked = setOf(key))
        assertNull(silenced.screen().alarmKey)
        assertEquals(setOf(key), stillShaken(setOf(key), silenced))
        // Over: forgotten, because their next one has the same key.
        assertEquals(emptySet<String>(), stillShaken(setOf(key), model(calm)))
        // A restarted process knows nothing yet, which does not mean it is over.
        assertEquals(setOf(key), stillShaken(setOf(key), Model()))
    }

    @Test fun aLinkTestShakesButNeverCoversAnAlarm() {
        assertEquals(Screen.Linked, model(null).copy(testing = true).screen())
        assertEquals(Screen.Linked, model(calm).copy(testing = true).screen())
        assertEquals(Buzz.TWO_SHORT, Screen.Linked.buzz())
        assertEquals(model(sent).screen(), model(sent).copy(testing = true).screen())
    }

    @Test fun distancesAndDirections() {
        assertEquals("620 m", formatDistance(620))
        assertEquals("990 m", formatDistance(994))
        assertEquals("1.0 km", formatDistance(995))
        assertEquals(Compass.N, compassPoint(350))
        assertEquals(Compass.NE, compassPoint(45))
    }
}
