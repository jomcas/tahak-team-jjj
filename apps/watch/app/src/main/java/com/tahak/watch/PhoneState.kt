package com.tahak.watch

import org.json.JSONArray
import org.json.JSONObject

// What the phone sends during a Hike. The fields are written by
// apps/mobile/src/modules/watch/watchState.ts: change both together. Both sides' tests read
// app/src/test/resources/phone-state.json.

const val STATE_VERSION = 1

enum class Compass { N, NE, E, SE, S, SW, W, NW }

data class Place(val distanceM: Int, val compass: Compass)
data class Waypoint(val name: String, val distanceM: Int, val etaS: Int)
data class Deviation(val key: String, val offM: Int, val bearing: Int?)
data class Relative(val kind: String, val distanceM: Int, val compass: Compass?)
data class Member(val name: String, val initials: String, val relative: Relative?, val away: Boolean, val status: String)
data class Group(val count: Int, val members: List<Member>)
data class MemberAlert(val key: String, val flare: Boolean, val name: String, val where: Place?)

data class Hike(
    val id: String,
    val simulated: Boolean,
    val waiting: Boolean,
    val next: Waypoint?,
    val goingDown: Boolean,
    val percent: Int,
    val deviation: Deviation?,
    val group: Group?,
    val alerts: List<MemberAlert>,
)

data class PhoneState(val at: Long, val lang: String, val hike: Hike?, val flareActive: Boolean, val flareTorch: Boolean)

/** The state, or null for anything malformed or from a phone app this watch app cannot read. */
fun parsePhoneState(json: String): PhoneState? = try {
    val o = JSONObject(json)
    if (o.getInt("v") != STATE_VERSION) null
    else {
        val flare = o.getJSONObject("flare")
        PhoneState(
            at = o.getLong("at"),
            lang = o.getString("lang"),
            hike = o.obj("hike")?.let(::parseHike),
            flareActive = flare.getBoolean("active"),
            flareTorch = flare.getBoolean("torch"),
        )
    }
} catch (_: Exception) {
    null
}

private fun parseHike(o: JSONObject) = Hike(
    id = o.getString("id"),
    simulated = o.getBoolean("simulated"),
    waiting = o.getBoolean("waiting"),
    next = o.obj("next")?.let { Waypoint(it.getString("name"), it.getInt("distanceM"), it.getInt("etaS")) },
    goingDown = o.getString("leg") == "down",
    percent = o.getInt("percent").coerceIn(0, 100),
    deviation = o.obj("deviation")?.let {
        Deviation(it.getString("key"), it.getInt("offM"), if (it.isNull("bearing")) null else it.getInt("bearing"))
    },
    group = o.obj("group")?.let { g ->
        Group(g.getInt("count"), g.getJSONArray("members").objects().map { m ->
            Member(
                name = m.getString("name"),
                initials = m.getString("initials"),
                relative = m.obj("relative")?.let { r ->
                    Relative(r.getString("kind"), r.getInt("distanceM"), if (r.has("compass")) compass(r.getString("compass")) else null)
                },
                away = m.getBoolean("away"),
                status = m.getString("status"),
            )
        })
    },
    alerts = o.getJSONArray("alerts").objects().map { a ->
        MemberAlert(
            key = a.getString("key"),
            flare = a.getString("type") == "flare",
            name = a.getString("name"),
            where = a.obj("where")?.let { Place(it.getInt("distanceM"), compass(it.getString("compass"))) },
        )
    },
)

private fun compass(text: String) = Compass.valueOf(text.uppercase())
private fun JSONObject.obj(key: String): JSONObject? = if (isNull(key)) null else getJSONObject(key)
private fun JSONArray.objects(): List<JSONObject> = (0 until length()).map(::getJSONObject)
