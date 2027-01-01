package com.tahak.watch

import android.os.SystemClock
import androidx.annotation.DrawableRes
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.collectAsState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onLongClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.foundation.BasicSwipeToDismissBox
import androidx.wear.compose.foundation.pager.VerticalPager
import androidx.wear.compose.foundation.pager.rememberPagerState
import androidx.wear.compose.foundation.rememberSwipeToDismissBoxState
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

// The night palette of apps/mobile/src/theme/tokens.ts. Red means danger only (ADR 0004).
private val Ink = Color(0xFFEDEBE3)
private val Muted = Color(0xFFA9AFA5)
private val Olive = Color(0xFFC9D4B0)
private val OliveTint = Color(0xFF2A3122)
private val Line = Color(0xFF2A2A2A)
private val Surface = Color(0xFF141414)
private val TrailOrange = Color(0xFFFF8A3D)
private val Amber = Color(0xFFF5DC8A)
private val DangerText = Color(0xFFFF8A80)
private val Danger = Color(0xFFA8201A)

private val Condensed = FontFamily(
    Font(R.font.barlow_condensed_semibold, FontWeight.SemiBold),
    Font(R.font.barlow_condensed_bold, FontWeight.Bold),
)
private val Barlow = FontFamily(Font(R.font.barlow_medium, FontWeight.Medium), Font(R.font.barlow_semibold, FontWeight.SemiBold))

private const val HOLD_MS = 1500
/** Slower than 3 flashes a second, like the phone's strobe. */
private const val STROBE_MS = 500L

private val LocalStrings = compositionLocalOf<Strings> { error("no strings") }
private val LocalTime = compositionLocalOf { "" }
/** Small watches (192 dp) get tighter sizes. */
private val LocalSmall = compositionLocalOf { false }

@Composable
fun WatchUi(link: PhoneLink, ambient: Boolean, tick: Int, onExit: () -> Unit, holdScreen: (Boolean) -> Unit) {
    val model by link.model.collectAsState()
    val screen = model.screen()
    val density = LocalDensity.current
    BoxWithConstraints(Modifier.fillMaxSize().background(Color.Black)) {
        CompositionLocalProvider(
            LocalStrings provides stringsFor(model.state?.lang ?: link.lang),
            LocalTime provides clock(ambient, tick),
            LocalSmall provides (maxWidth < 210.dp),
            // A round screen has no room for the largest text sizes: a clipped alarm is worse.
            LocalDensity provides Density(density.density, density.fontScale.coerceAtMost(1.1f)),
        ) {
            if (ambient && screen != Screen.Strobe) {
                Ambient(screen, model.heardAt)
                return@CompositionLocalProvider
            }
            val dismiss = rememberSwipeToDismissBoxState()
            BasicSwipeToDismissBox(
                state = dismiss,
                onDismissed = {
                    when (screen) {
                        Screen.SosHold, is Screen.SosFailed -> link.openSos(false)
                        is Screen.OffTrail -> link.gotIt(screen.deviation.ackKey)
                        is Screen.Friend -> link.gotIt(screen.alert.ackKey)
                        else -> onExit()
                    }
                },
                // The hold must not turn into a swipe, and nothing is behind a running request.
                userSwipeEnabled = screen != Screen.SosSending && screen != Screen.Strobe,
            ) { isBackground ->
                if (isBackground) Box(Modifier.fillMaxSize().background(Color.Black))
                else Live(screen, model, link, holdScreen)
            }
            LaunchedEffect(screen::class) { dismiss.snapTo(androidx.wear.compose.foundation.SwipeToDismissValue.Default) }
        }
    }
}

@Composable
private fun Live(screen: Screen, model: Model, link: PhoneLink, holdScreen: (Boolean) -> Unit) {
    when (screen) {
        Screen.Idle -> Idle()
        Screen.Connecting -> Message(R.drawable.ic_cellphone_wireless, Muted, LocalStrings.current.connecting)
        Screen.Linked -> Message(R.drawable.ic_cellphone_wireless, Olive, LocalStrings.current.linked)
        is Screen.OnTrail -> OnTrail(screen.hike, openSos = { link.openSos(true) })
        is Screen.OffTrail -> OffTrail(screen.deviation) { link.gotIt(screen.deviation.ackKey) }
        is Screen.Friend -> Friend(screen.alert) { link.gotIt(screen.alert.ackKey) }
        is Screen.Lost -> Lost(screen, model.heardAt) { link.openSos(true) }
        Screen.SosHold -> SosHold(link::fireFlare)
        Screen.SosSending -> Message(R.drawable.ic_cellphone_wireless, Ink, LocalStrings.current.sending)
        is Screen.SosFailed -> SosFailed(screen) { link.strobe(true) }
        is Screen.FlareOn -> FlareOn(screen, stop = link::stopFlare) { link.strobe(true) }
        Screen.Strobe -> Strobe(holdScreen) { link.strobe(false) }
    }
}

// --- screens ---

@Composable
private fun Idle() {
    Face(time = true) {
        Icon(R.drawable.ic_hiking, Olive, 44.dp)
        Title(LocalStrings.current.startOnPhone)
    }
}

@Composable
private fun Message(@DrawableRes icon: Int, color: Color, text: String) {
    Face {
        Icon(icon, color, 32.dp)
        Title(text)
    }
}

@Composable
private fun OnTrail(hike: Hike, openSos: () -> Unit) {
    val members = hike.group?.members.orEmpty().chunked(2)
    val pages = rememberPagerState { 1 + members.size }
    Box(Modifier.fillMaxSize()) {
        VerticalPager(pages, Modifier.fillMaxSize()) { page ->
            if (page == 0) Next(hike) else Crew(hike, members.getOrElse(page - 1) { emptyList() })
        }
        if (members.isNotEmpty()) PageDots(pages.currentPage, 1 + members.size)
        SosPill(openSos)
    }
}

@Composable
private fun Next(hike: Hike) {
    val s = LocalStrings.current
    val small = LocalSmall.current
    val off = hike.deviation
    if (off != null) {
        // Got it was tapped: quiet, but still red until the hiker is back.
        Ring(1f, DangerText, dashed = true)
        Face(pill = true) { WayBack(off, DangerText, Muted, if (small) 34.dp else 44.dp, if (small) 34 else 40) }
        return
    }
    Ring(hike.percent / 100f, TrailOrange)
    Face(time = true, pill = true, simulated = hike.simulated) {
        when {
            hike.waiting -> {
                Icon(R.drawable.ic_crosshairs_gps, Amber, 30.dp)
                Title(s.waitingGps)
            }
            hike.next != null -> {
                Number(formatDistance(hike.next.distanceM), TrailOrange, if (small) 46 else 54)
                Strong(hike.next.name)
                Quiet(eta(s, hike.next.etaS))
            }
            else -> {
                Number("${hike.percent}%", TrailOrange, if (small) 46 else 54)
                Strong(if (hike.goingDown) s.atJumpOff else s.atTop)
            }
        }
    }
}

@Composable
private fun Crew(hike: Hike, rows: List<Member>) {
    val s = LocalStrings.current
    val group = hike.group ?: return
    val alerting = hike.alerts.size
    val away = group.members.count { it.away }
    Face(time = true, pill = true, gap = 7.dp) {
        when {
            alerting > 0 -> Strong(s.needAttention(alerting), DangerText)
            away > 0 -> Strong(s.awayCount(away), Amber)
            else -> Strong(s.allOnTrail(group.count))
        }
        rows.forEach { member ->
            Row(Modifier.width(if (LocalSmall.current) 140.dp else 154.dp), verticalAlignment = Alignment.CenterVertically) {
                val danger = member.status != "ok"
                Box(
                    Modifier.size(28.dp).background(if (danger) Danger else if (member.away) Surface else Olive, CircleShape)
                        .border(1.dp, if (member.away && !danger) Amber else Color.Transparent, CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    Label(member.initials, if (danger) Color.White else if (member.away) Amber else Color.Black, 12, FontWeight.SemiBold)
                }
                Column(Modifier.padding(start = 8.dp)) {
                    Label(member.name, Ink, 14, FontWeight.SemiBold, align = TextAlign.Start, lines = 1)
                    val (text, color) = when {
                        member.status == "flare" -> s.firedFlare to DangerText
                        member.status == "deviation" -> s.offTrail.replaceFirstChar { it.uppercase() } to DangerText
                        member.away -> s.away to Amber
                        else -> where(s, member.relative) to Muted
                    }
                    if (text.isNotEmpty()) Label(text, color, 13, align = TextAlign.Start, lines = 1)
                }
            }
        }
    }
}

@Composable
private fun OffTrail(deviation: Deviation, gotIt: () -> Unit) {
    val small = LocalSmall.current
    Face(background = Danger) {
        WayBack(deviation, Color.White, Color.White, if (small) 42.dp else 52.dp, if (small) 36 else 42)
        Pill(LocalStrings.current.gotIt, Color.White, Danger, gotIt)
    }
}

/** How far off, and which way back: an arrow that turns with the wrist, and words. */
@Composable
private fun ColumnScope.WayBack(deviation: Deviation, color: Color, quiet: Color, arrow: Dp, number: Int) {
    val s = LocalStrings.current
    val heading = rememberHeading()
    if (deviation.bearing != null && heading != null) Arrow(deviation.bearing - heading, color, arrow)
    Number(formatDistance(deviation.offM), color, number)
    Strong(s.offTrail, if (quiet == Color.White) Color.White else Ink)
    deviation.bearing?.let { Quiet(s.trailIs(s.directions.getValue(compassPoint(it))), quiet) }
}

@Composable
private fun Friend(alert: MemberAlert, gotIt: () -> Unit) {
    val s = LocalStrings.current
    Face(gap = 6.dp) {
        Icon(if (alert.flare) R.drawable.ic_alarm_light else R.drawable.ic_alert, DangerText, 38.dp)
        Title(if (alert.flare) s.friendFlare(alert.name) else s.friendOff(alert.name))
        alert.where?.let { Quiet(s.placeOfYou(formatDistance(it.distanceM), s.directions.getValue(it.compass))) }
        Pill(s.gotIt, OliveTint, Olive, gotIt)
    }
}

@Composable
private fun Lost(screen: Screen.Lost, heardAt: Long, openSos: () -> Unit) {
    val s = LocalStrings.current
    Box(Modifier.fillMaxSize()) {
        Face(pill = true, gap = 4.dp) {
            Icon(R.drawable.ic_cellphone_off, Amber, 26.dp)
            Title(if (screen.outOfRange) s.outOfRange else s.notAnswering)
            Strong(if (screen.outOfRange) s.noAlerts else s.openOnPhone, Amber)
            lastSeen(s, screen.hike, heardAt)?.let { Quiet(it) }
        }
        SosPill(openSos)
    }
}

@Composable
private fun SosHold(fire: () -> Unit) {
    val s = LocalStrings.current
    val scope = rememberCoroutineScope()
    val progress = remember { Animatable(0f) }
    var holding by remember { mutableStateOf(false) }
    val size = if (LocalSmall.current) 88.dp else 106.dp
    Face(gap = 12.dp) {
        Box(
            Modifier.size(size + 18.dp)
                .semantics {
                    role = Role.Button
                    contentDescription = s.hold
                    onLongClick(s.hold) { fire(); true }
                }
                .pointerInput(Unit) {
                    awaitEachGesture {
                        // Consumed, so a finger sliding a little does not become a swipe away.
                        awaitFirstDown().consume()
                        holding = true
                        val run = scope.launch {
                            progress.snapTo(0f)
                            progress.animateTo(1f, tween(HOLD_MS, easing = LinearEasing))
                            fire()
                        }
                        do {
                            val event = awaitPointerEvent()
                            event.changes.forEach { it.consume() }
                        } while (event.changes.any { it.pressed })
                        run.cancel()
                        holding = false
                        scope.launch { progress.snapTo(0f) }
                    }
                },
            contentAlignment = Alignment.Center,
        ) {
            Canvas(Modifier.fillMaxSize()) {
                drawArc(DangerText, -90f, 360f * progress.value, false, Offset(3.dp.toPx(), 3.dp.toPx()),
                    Size(this.size.width - 6.dp.toPx(), this.size.height - 6.dp.toPx()), style = Stroke(6.dp.toPx()))
            }
            Box(Modifier.size(size).background(Danger, CircleShape), contentAlignment = Alignment.Center) {
                Icon(R.drawable.ic_alarm_light, Color.White, 42.dp)
            }
        }
        Strong(if (holding) s.holding else s.hold)
    }
}

@Composable
private fun SosFailed(screen: Screen.SosFailed, flash: () -> Unit) {
    val s = LocalStrings.current
    Face(gap = 4.dp) {
        Icon(R.drawable.ic_cellphone_off, Amber, 26.dp)
        Title(s.notFired)
        Quiet(s.usePhoneSos)
        Pill(s.flashScreen, OliveTint, Olive, flash)
    }
}

@Composable
private fun FlareOn(screen: Screen.FlareOn, stop: () -> Unit, flash: () -> Unit) {
    val s = LocalStrings.current
    Face(background = Danger, gap = 5.dp) {
        Icon(R.drawable.ic_alarm_light, Color.White, 34.dp)
        Title(s.flareOn, Color.White)
        // Out of touch, the watch cannot know whether it still is, and cannot stop it.
        if (screen.phone.lost) {
            Strong(s.lost(screen.phone), Color.White)
            Pill(s.flashScreen, Color.White, Danger, flash)
        } else {
            Strong(if (screen.torch) s.flareTorch else s.flareNoTorch, Color.White)
            Pill(s.stopFlare, Color.White, Danger, stop)
        }
    }
}

@Composable
private fun Strobe(holdScreen: (Boolean) -> Unit, stop: () -> Unit) {
    val s = LocalStrings.current
    var light by remember { mutableStateOf(true) }
    DisposableEffect(Unit) {
        holdScreen(true)
        onDispose { holdScreen(false) }
    }
    LaunchedEffect(Unit) {
        while (true) {
            delay(STROBE_MS)
            light = !light
        }
    }
    Face(background = if (light) Color.White else Danger) {
        Number(s.help, if (light) Danger else Color.White, 54)
        Pill(s.stop, Color.Black, Color.White, stop)
    }
}

/** Wrist down: mostly black, no fills, redrawn about once a minute. */
@Composable
private fun Ambient(screen: Screen, heardAt: Long) {
    val s = LocalStrings.current
    val (big, line) = when (screen) {
        is Screen.OnTrail -> when {
            screen.hike.deviation != null -> formatDistance(screen.hike.deviation.offM) to s.offTrail
            screen.hike.waiting -> null to s.waitingGps
            screen.hike.next != null -> formatDistance(screen.hike.next.distanceM) to screen.hike.next.name
            else -> "${screen.hike.percent}%" to if (screen.hike.goingDown) s.atJumpOff else s.atTop
        }
        is Screen.OffTrail -> formatDistance(screen.deviation.offM) to s.offTrail
        is Screen.Friend -> null to if (screen.alert.flare) s.friendFlare(screen.alert.name) else s.friendOff(screen.alert.name)
        is Screen.Lost -> null to if (screen.outOfRange) s.outOfRange else s.notAnswering
        is Screen.FlareOn -> null to if (screen.phone.lost) s.lost(screen.phone) else s.flareOn
        is Screen.SosFailed -> null to s.notFired
        Screen.Linked -> null to s.linked
        Screen.Connecting, Screen.SosSending -> null to s.connecting
        Screen.Idle, Screen.SosHold, Screen.Strobe -> null to null
    }
    Box(Modifier.fillMaxSize().background(Color.Black)) {
        Face {
            Label(LocalTime.current, Ink, 24, FontWeight.SemiBold)
            if (big != null) Number(big, Ink, if (LocalSmall.current) 44 else 52)
            if (line != null) if (big == null) Title(line) else Quiet(line)
            if (screen is Screen.Lost) lastSeen(s, screen.hike, heardAt)?.let { Quiet(it) }
        }
    }
}

// --- parts ---

/** Centres its content in the round screen, clear of the clock and the SOS pill when shown. */
@Composable
private fun Face(
    background: Color = Color.Transparent,
    time: Boolean = false,
    pill: Boolean = false,
    simulated: Boolean = false,
    gap: Dp = 3.dp,
    content: @Composable ColumnScope.() -> Unit,
) {
    Box(Modifier.fillMaxSize().background(background)) {
        if (time) {
            Box(Modifier.align(Alignment.TopCenter).padding(top = 14.dp)) {
                if (simulated) Label(LocalStrings.current.simulated, Amber, 13, FontWeight.SemiBold)
                else Label(LocalTime.current, Muted, 14, FontWeight.SemiBold)
            }
        }
        Column(
            Modifier.fillMaxSize().padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = if (pill) 42.dp else 12.dp),
            verticalArrangement = Arrangement.spacedBy(gap, Alignment.CenterVertically),
            horizontalAlignment = Alignment.CenterHorizontally,
            content = content,
        )
    }
}

@Composable
private fun Ring(fraction: Float, color: Color, dashed: Boolean = false) {
    Canvas(Modifier.fillMaxSize()) {
        val inset = 7.dp.toPx()
        val at = Offset(inset, inset)
        val box = Size(size.width - 2 * inset, size.height - 2 * inset)
        val dash = if (dashed) PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 13.dp.toPx())) else null
        // Open at the bottom, where the SOS pill sits.
        if (!dashed) drawArc(Line, 125f, 290f, false, at, box, style = Stroke(7.dp.toPx(), cap = StrokeCap.Round))
        if (fraction > 0) {
            drawArc(color, 125f, 290f * fraction, false, at, box, style = Stroke(7.dp.toPx(), cap = StrokeCap.Round, pathEffect = dash))
        }
    }
}

@Composable
private fun Arrow(degrees: Int, color: Color, size: Dp) {
    Canvas(Modifier.size(size).rotate(degrees.toFloat())) {
        val u = this.size.width / 24
        drawPath(
            Path().apply {
                moveTo(12 * u, 2 * u); lineTo(20 * u, 11 * u); lineTo(15 * u, 11 * u); lineTo(15 * u, 22 * u)
                lineTo(9 * u, 22 * u); lineTo(9 * u, 11 * u); lineTo(4 * u, 11 * u); close()
            },
            color,
        )
    }
}

@Composable
private fun BoxScope.PageDots(current: Int, count: Int) {
    Column(Modifier.align(Alignment.CenterEnd).padding(end = 13.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
        repeat(count) {
            Box(Modifier.size(6.dp, if (it == current) 12.dp else 6.dp).background(if (it == current) Ink else Color(0xFF555B52), CircleShape))
        }
    }
}

/** Opens the hold screen. Tapping it fires nothing (ADR 0004). */
@Composable
private fun BoxScope.SosPill(open: () -> Unit) {
    // The touch target is 48 dp high; only the pill is drawn.
    Box(Modifier.align(Alignment.BottomCenter).size(96.dp, 48.dp).clickable(role = Role.Button, onClick = open), contentAlignment = Alignment.BottomCenter) {
        Row(
            Modifier.padding(bottom = 7.dp).size(74.dp, 34.dp).background(Surface, CircleShape).border(1.dp, Line, CircleShape),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp, Alignment.CenterHorizontally),
        ) {
            Icon(R.drawable.ic_alarm_light, DangerText, 17.dp)
            BasicText("SOS", style = TextStyle(DangerText, 17.sp, FontWeight.Bold, fontFamily = Condensed, letterSpacing = 0.6.sp))
        }
    }
}

@Composable
private fun Pill(text: String, fill: Color, color: Color, onClick: () -> Unit) {
    Box(Modifier.defaultMinSize(minHeight = 44.dp).clickable(role = Role.Button, onClick = onClick), contentAlignment = Alignment.Center) {
        Box(
            Modifier.height(36.dp).defaultMinSize(minWidth = 88.dp).clip(CircleShape).background(fill).padding(horizontal = 14.dp),
            contentAlignment = Alignment.Center,
        ) { Label(text, color, 14, FontWeight.SemiBold, lines = 1) }
    }
}

@Composable
private fun Icon(@DrawableRes id: Int, color: Color, size: Dp) =
    Image(painterResource(id), null, Modifier.size(size), colorFilter = ColorFilter.tint(color))

@Composable
private fun Number(text: String, color: Color, size: Int) = BasicText(
    text, maxLines = 1,
    style = TextStyle(color, size.sp, FontWeight.Bold, fontFamily = Condensed, fontFeatureSettings = "tnum", lineHeight = (size * 0.95).sp),
)

@Composable
private fun Title(text: String, color: Color = Ink) {
    val small = LocalSmall.current
    Label(text, color, if (small) 20 else 22, FontWeight.SemiBold, if (small) 142.dp else 165.dp, family = Condensed)
}

@Composable
private fun Strong(text: String, color: Color = Ink) =
    Label(text, color, if (LocalSmall.current) 14 else 15, FontWeight.SemiBold, if (LocalSmall.current) 146.dp else 164.dp)

@Composable
private fun Quiet(text: String, color: Color = Muted) = Label(text, color, if (LocalSmall.current) 13 else 14, lines = 1)

@Composable
private fun Label(
    text: String, color: Color, size: Int, weight: FontWeight = FontWeight.Medium, maxWidth: Dp = Dp.Unspecified,
    align: TextAlign = TextAlign.Center, lines: Int = 2, family: FontFamily = Barlow,
) = BasicText(
    text, Modifier.widthIn(max = maxWidth), maxLines = lines, overflow = TextOverflow.Ellipsis,
    style = TextStyle(color, size.sp, weight, fontFamily = family, textAlign = align, lineHeight = (size * 1.15).sp),
)

// --- words ---

private fun Strings.lost(phone: Phone) = if (phone == Phone.OUT_OF_RANGE) outOfRange else notAnswering

private fun eta(s: Strings, seconds: Int): String {
    val minutes = (seconds + 59) / 60
    return if (minutes == 0) s.underMinute else s.about(minutes / 60, minutes % 60)
}

private fun where(s: Strings, relative: Relative?): String {
    if (relative == null) return ""
    val distance = formatDistance(relative.distanceM)
    return when (relative.kind) {
        "ahead" -> s.ahead(distance)
        "behind" -> s.behind(distance)
        else -> relative.compass?.let { s.place(distance, s.directions.getValue(it)) } ?: distance
    }
}

/** The last distance with its age, or null when the watch never heard one itself. */
private fun lastSeen(s: Strings, hike: Hike, heardAt: Long): String? {
    val next = hike.next ?: return null
    if (heardAt == 0L) return null
    return s.lastSeen(formatDistance(next.distanceM), ((SystemClock.elapsedRealtime() - heardAt) / 60_000).toInt())
}

/** The time, kept right on the minute. In ambient mode [tick] redraws it instead. */
@Composable
private fun clock(ambient: Boolean, tick: Int): String {
    var now by remember { mutableStateOf(System.currentTimeMillis()) }
    LaunchedEffect(ambient, tick) {
        while (true) {
            now = System.currentTimeMillis()
            if (ambient) break
            delay(60_000 - now % 60_000)
        }
    }
    val h24 = android.text.format.DateFormat.is24HourFormat(androidx.compose.ui.platform.LocalContext.current)
    return SimpleDateFormat(if (h24) "HH:mm" else "h:mm", Locale.US).format(Date(now))
}
