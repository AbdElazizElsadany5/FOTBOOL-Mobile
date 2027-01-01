package com.footballverse.livescore

import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LiveScoreStickyModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("LiveScoreSticky")

    Function("isAvailable") {
      true
    }

    AsyncFunction("startOrUpdate") { matchesJson: String, favTeamsJson: String, apiOrigin: String ->
      val appCtx = context.applicationContext
      val matches = LiveScoreStore.parseMatches(matchesJson)
      if (matches.isEmpty()) {
        LiveScoreStore.setActive(appCtx, false)
        LiveScoreStore.cancelStickyNotification(appCtx)
        try {
          val stopIntent = Intent(appCtx, LiveScoreForegroundService::class.java).apply {
            action = LiveScoreForegroundService.ACTION_STOP
          }
          appCtx.stopService(stopIntent)
        } catch (_: Exception) {}
      } else {
        LiveScoreStore.saveState(
          context = appCtx,
          active = true,
          matchesJson = matchesJson,
          favTeamsJson = favTeamsJson,
          apiOrigin = apiOrigin
        )

        // Start the persistent ForegroundService (with graceful fallback to direct sticky + deleteIntent if app is backgrounded)
        val startIntent = Intent(appCtx, LiveScoreForegroundService::class.java).apply {
          action = LiveScoreForegroundService.ACTION_START
        }
        try {
          ContextCompat.startForegroundService(appCtx, startIntent)
        } catch (_: Exception) {
          LiveScoreStore.postStickyNotification(appCtx, matches)
        }
      }
    }

    AsyncFunction("stop") {
      val appCtx = context.applicationContext
      LiveScoreStore.setActive(appCtx, false)
      LiveScoreStore.cancelStickyNotification(appCtx)
      try {
        val stopIntent = Intent(appCtx, LiveScoreForegroundService::class.java).apply {
          action = LiveScoreForegroundService.ACTION_STOP
        }
        appCtx.stopService(stopIntent)
      } catch (_: Exception) {}
    }
  }
}
