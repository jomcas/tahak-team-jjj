package expo.modules.tahakwatch

import android.util.Log
import com.google.android.gms.tasks.Tasks
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.MessageClient
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.TimeUnit

private const val TAG = "TahakWatch"
private const val STATE_PATH = "/tahak/state"
private const val PING_PATH = "/tahak/ping"
private const val PONG_PATH = "/tahak/pong"
private const val PREFIX = "/tahak/"
/** Declared by the watch app, so a watch that has it has Tahak (apps/watch, res/values/values.xml). */
private const val WATCH_CAPABILITY = "tahak_watch"
private const val WAIT_S = 4L

/**
 * The phone's end of the link to the Wear OS app (apps/watch), over the Wearable Data Layer.
 *
 * - State goes out as one urgent data item: the newest wins, and a watch that was out of range
 *   gets it on reconnecting.
 * - The watch pings to check the phone is there. Answered here, with the last state, so it works
 *   while JavaScript has nothing new to say. The listener lives in Tahak's process: if Android
 *   has closed the app there is no answer, which is what the watch needs to know.
 * - Any other message is the watch asking for something; JavaScript decides what.
 */
class TahakWatchModule : Module() {
  @Volatile private var lastState: String? = null
  @Volatile private var listening = false

  private val messages = MessageClient.OnMessageReceivedListener { event ->
    when {
      event.path == PING_PATH -> lastState?.let { state ->
        appContext.reactContext?.let { context ->
          Wearable.getMessageClient(context)
            .sendMessage(event.sourceNodeId, PONG_PATH, state.toByteArray(Charsets.UTF_8))
            .addOnFailureListener { Log.w(TAG, "pong failed: ${it.message}") }
        }
      }
      event.path.startsWith(PREFIX) -> {
        Log.i(TAG, "received ${event.path}")
        sendEvent("onCommand", mapOf("path" to event.path))
      }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("TahakWatch")

    Events("onCommand")

    OnCreate { listen() }

    OnDestroy {
      appContext.reactContext?.let { Wearable.getMessageClient(it).removeListener(messages) }
    }

    // Every watch Play services knows of. `app` also lists watches that are away, when they have
    // Tahak; a watch without it is only known while it is connected.
    AsyncFunction("watches") {
      val context = appContext.reactContext ?: return@AsyncFunction emptyList<Map<String, Any>>()
      val connected = Tasks.await(Wearable.getNodeClient(context).connectedNodes, WAIT_S, TimeUnit.SECONDS)
      val withApp = Tasks.await(
        Wearable.getCapabilityClient(context).getCapability(WATCH_CAPABILITY, CapabilityClient.FILTER_ALL),
        WAIT_S, TimeUnit.SECONDS,
      ).nodes
      // Play services answers, so a watch was set up. If that happened since launch, catch up.
      if (!listening) listen()
      (connected + withApp).distinctBy { it.id }.map { node ->
        mapOf(
          "name" to node.displayName,
          // Nearby means a direct link. One through the internet is gone on the Trail (ADR 0002).
          "near" to connected.any { it.id == node.id && it.isNearby },
          "app" to withApp.any { it.id == node.id },
        )
      }
    }

    // True once it left for a watch in reach. Whether it arrived is for the watch to answer.
    AsyncFunction("send") { path: String ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      val node = Tasks.await(
        Wearable.getCapabilityClient(context).getCapability(WATCH_CAPABILITY, CapabilityClient.FILTER_REACHABLE),
        WAIT_S, TimeUnit.SECONDS,
      ).nodes.firstOrNull { it.isNearby } ?: return@AsyncFunction false
      Tasks.await(Wearable.getMessageClient(context).sendMessage(node.id, path, null), WAIT_S, TimeUnit.SECONDS)
      true
    }

    Function("publish") { json: String ->
      lastState = json
      put(json)
    }
  }

  /** Fails quietly while the phone has no watch set up: Play services has no watch API until then. */
  private fun listen() {
    val context = appContext.reactContext ?: return
    Wearable.getMessageClient(context).addListener(messages)
      .addOnSuccessListener {
        // What was sent before this got nowhere.
        if (!listening) lastState?.let(::put)
        listening = true
      }
      .addOnFailureListener { Log.w(TAG, "no watch link: ${it.message}") }
  }

  private fun put(json: String) {
    val context = appContext.reactContext ?: return
    val request = PutDataMapRequest.create(STATE_PATH)
      .apply { dataMap.putString("json", json) }
      .asPutDataRequest()
      .setUrgent()
    Wearable.getDataClient(context).putDataItem(request)
      .addOnFailureListener { Log.w(TAG, "state not sent: ${it.message}") }
  }
}
