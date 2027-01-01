package com.footballverse.livescore

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper

/**
 * Triggered automatically by Android's deleteIntent whenever the user swipes away
 * the live match scoreboard notification on Android 14 / 15 / 16 (Xiaomi HyperOS, OneUI, Pixel).
 * Waits 250ms for the OS swipe animation to complete, then immediately re-posts the exact same
 * ongoing scoreboard notification — even when the app is completely closed in the background!
 * Stops restoring immediately once all tracked live matches finish.
 */
class LiveScoreRestoreReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    if (!LiveScoreStore.isActive(context)) return
    val matches = LiveScoreStore.getMatches(context)
    if (matches.isEmpty()) return

    val appCtx = context.applicationContext
    val pendingResult = goAsync()
    Handler(Looper.getMainLooper()).postDelayed({
      try {
        if (LiveScoreStore.isActive(appCtx)) {
          val latest = LiveScoreStore.getMatches(appCtx)
          if (latest.isNotEmpty()) {
            LiveScoreStore.postStickyNotification(appCtx, latest)
          }
        }
      } catch (_: Exception) {
      } finally {
        try {
          pendingResult.finish()
        } catch (_: Exception) {}
      }
    }, 250L)
  }

  companion object {
    const val ACTION_RESTORE_LIVE_NOTIF = "com.footballverse.livescore.ACTION_RESTORE_LIVE_NOTIF"
  }
}
