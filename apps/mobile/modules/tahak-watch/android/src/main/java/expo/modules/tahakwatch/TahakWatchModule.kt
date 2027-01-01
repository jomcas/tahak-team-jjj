package expo.modules.tahakwatch

import android.util.Log
import com.google.android.gms.wearable.MessageClient
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val TAG = "TahakWatch"
private const val STATE_PATH = "/tahak/state"
private const val PING_PATH = "/tahak/ping"
private const val PONG_PATH = "/tahak/pong"
private const val PREFIX = "/tahak/"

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

    OnCreate {
      // Fails quietly on a phone without Google Play services.
      appContext.reactContext?.let { context ->
        Wearable.getMessageClient(context).addListener(messages)
          .addOnFailureListener { Log.w(TAG, "no watch link: ${it.message}") }
      }
    }

    OnDestroy {
      appContext.reactContext?.let { Wearable.getMessageClient(it).removeListener(messages) }
    }

    Function("publish") { json: String ->
      lastState = json
      appContext.reactContext?.let { context ->
        val request = PutDataMapRequest.create(STATE_PATH)
          .apply { dataMap.putString("json", json) }
          .asPutDataRequest()
          .setUrgent()
        Wearable.getDataClient(context).putDataItem(request)
          .addOnFailureListener { Log.w(TAG, "state not sent: ${it.message}") }
      }
      Unit
    }
  }
}
