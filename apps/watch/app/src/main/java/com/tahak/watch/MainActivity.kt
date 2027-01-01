package com.tahak.watch

import android.Manifest
import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.wear.ambient.AmbientLifecycleObserver
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val link get() = (application as TahakWatchApp).link
    private var ambient by mutableStateOf(false)
    /** Goes up once a minute in ambient mode, when nothing else redraws the screen. */
    private var tick by mutableIntStateOf(0)

    private val askNotifications = registerForActivityResult(ActivityResultContracts.RequestPermission()) {}

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        lifecycle.addObserver(AmbientLifecycleObserver(this, object : AmbientLifecycleObserver.AmbientLifecycleCallback {
            override fun onEnterAmbient(ambientDetails: AmbientLifecycleObserver.AmbientDetails) { ambient = true }
            override fun onUpdateAmbient() {
                tick++
                lifecycleScope.launch { link.check() }
            }
            override fun onExitAmbient() {
                ambient = false
                lifecycleScope.launch { link.check() }
            }
        }))
        // Without it the watch still shakes; only the line on the watch face is missing.
        if (Build.VERSION.SDK_INT >= 33) askNotifications.launch(Manifest.permission.POST_NOTIFICATIONS)

        link.start()
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.RESUMED) {
                while (true) {
                    delay(10_000)
                    link.check()
                }
            }
        }
        setContent { WatchUi(link, ambient, tick, ::finish, ::holdScreen) }
    }

    /** Full brightness and a screen that stays on, while the watch itself is the signal. */
    private fun holdScreen(on: Boolean) {
        if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.attributes = window.attributes.apply {
            screenBrightness =
                if (on) WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_FULL else WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
        }
    }

    override fun onResume() { super.onResume(); visible = true }
    override fun onPause() { visible = false; super.onPause() }

    companion object {
        /** An alarm draws itself when the app is on screen, and posts a notification otherwise. */
        var visible = false
            private set
    }
}

/**
 * Which way the top of the watch points, in degrees from north, in steps of 5. Null without a
 * compass or while it is unreliable: then only the words give the direction. Magnetic north,
 * which in the Philippines is within about 3 degrees of true north.
 */
@Composable
fun rememberHeading(): Int? {
    val context = LocalContext.current
    var heading by remember { mutableStateOf<Int?>(null) }
    DisposableEffect(Unit) {
        val sensors = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
        val sensor = sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
        val listener = object : SensorEventListener {
            private val matrix = FloatArray(9)
            private val angles = FloatArray(3)
            private var reliable = true
            override fun onSensorChanged(event: SensorEvent) {
                if (!reliable) return
                SensorManager.getRotationMatrixFromVector(matrix, event.values)
                SensorManager.getOrientation(matrix, angles)
                heading = Math.floorMod(Math.round(Math.toDegrees(angles[0].toDouble()) / 5).toInt() * 5, 360)
            }
            override fun onAccuracyChanged(sensor: Sensor, accuracy: Int) {
                reliable = accuracy != SensorManager.SENSOR_STATUS_UNRELIABLE
                if (!reliable) heading = null
            }
        }
        if (sensor != null) sensors.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_UI)
        onDispose { sensors.unregisterListener(listener) }
    }
    return heading
}
