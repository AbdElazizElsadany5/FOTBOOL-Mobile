package com.footballverse.livescore

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject

data class LiveMatchItem(
  val id: String,
  val home: String,
  val away: String,
  val homeGoals: Int,
  val awayGoals: Int,
  val minute: String,
  val league: String
)

object LiveScoreStore {
  private const val PREFS_NAME = "fotbool_live_sticky_prefs_v1"
  private const val KEY_ACTIVE = "is_active"
  private const val KEY_MATCHES = "matches_json"
  private const val KEY_FAVS = "fav_teams_json"
  private const val KEY_ORIGIN = "api_origin"
  private const val KEY_PREV_SCORES = "prev_scores_json"

  const val LIVE_CHANNEL_ID = "footballverse_live_ongoing"
  const val ALERTS_CHANNEL_ID = "footballverse_alerts"
  const val NOTIF_ID = 77001

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  fun saveState(
    context: Context,
    active: Boolean,
    matchesJson: String,
    favTeamsJson: String? = null,
    apiOrigin: String? = null
  ) {
    val editor = prefs(context).edit()
      .putBoolean(KEY_ACTIVE, active)
      .putString(KEY_MATCHES, matchesJson)
    if (favTeamsJson != null) editor.putString(KEY_FAVS, favTeamsJson)
    if (!apiOrigin.isNullOrBlank()) editor.putString(KEY_ORIGIN, apiOrigin.trimEnd('/'))
    editor.apply()
  }

  fun setActive(context: Context, active: Boolean) {
    prefs(context).edit().putBoolean(KEY_ACTIVE, active).apply()
  }

  fun isActive(context: Context): Boolean =
    prefs(context).getBoolean(KEY_ACTIVE, false)

  fun getApiOrigin(context: Context): String =
    prefs(context).getString(KEY_ORIGIN, "https://fotbool.vercel.app") ?: "https://fotbool.vercel.app"

  fun getFavoriteTeams(context: Context): List<String> {
    val raw = prefs(context).getString(KEY_FAVS, "[]") ?: "[]"
    val list = mutableListOf<String>()
    try {
      val arr = JSONArray(raw)
      for (i in 0 until arr.length()) {
        val s = arr.optString(i, "").trim()
        if (s.isNotEmpty()) list.add(s)
      }
    } catch (_: Exception) {}
    return list
  }

  fun getMatches(context: Context): List<LiveMatchItem> {
    val raw = prefs(context).getString(KEY_MATCHES, "[]") ?: "[]"
    return parseMatches(raw)
  }

  fun parseMatches(raw: String): List<LiveMatchItem> {
    val list = mutableListOf<LiveMatchItem>()
    try {
      val arr = JSONArray(raw)
      for (i in 0 until arr.length()) {
        val o = arr.optJSONObject(i) ?: continue
        val id = o.optString("id", "").trim()
        val home = o.optString("home", "").trim()
        val away = o.optString("away", "").trim()
        if (id.isEmpty() || home.isEmpty() || away.isEmpty()) continue
        list.add(
          LiveMatchItem(
            id = id,
            home = home,
            away = away,
            homeGoals = o.optInt("homeGoals", 0),
            awayGoals = o.optInt("awayGoals", 0),
            minute = o.optString("minute", "مباشر").ifBlank { "مباشر" },
            league = o.optString("league", "FOTBOOL").ifBlank { "FOTBOOL" }
          )
        )
      }
    } catch (_: Exception) {}
    return list
  }

  fun serializeMatches(items: List<LiveMatchItem>): String {
    val arr = JSONArray()
    for (m in items) {
      val o = JSONObject()
      o.put("id", m.id)
      o.put("home", m.home)
      o.put("away", m.away)
      o.put("homeGoals", m.homeGoals)
      o.put("awayGoals", m.awayGoals)
      o.put("minute", m.minute)
      o.put("league", m.league)
      arr.put(o)
    }
    return arr.toString()
  }

  fun getPrevScores(context: Context): MutableMap<String, Pair<Int, Int>> {
    val out = mutableMapOf<String, Pair<Int, Int>>()
    try {
      val raw = prefs(context).getString(KEY_PREV_SCORES, "{}") ?: "{}"
      val obj = JSONObject(raw)
      val keys = obj.keys()
      while (keys.hasNext()) {
        val k = keys.next()
        val v = obj.optJSONObject(k) ?: continue
        out[k] = Pair(v.optInt("h", 0), v.optInt("a", 0))
      }
    } catch (_: Exception) {}
    return out
  }

  fun savePrevScores(context: Context, scores: Map<String, Pair<Int, Int>>) {
    try {
      val obj = JSONObject()
      for ((k, v) in scores) {
        val inner = JSONObject()
        inner.put("h", v.first)
        inner.put("a", v.second)
        obj.put(k, inner)
      }
      prefs(context).edit().putString(KEY_PREV_SCORES, obj.toString()).apply()
    } catch (_: Exception) {}
  }

  fun ensureChannels(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return

    if (nm.getNotificationChannel(LIVE_CHANNEL_ID) == null) {
      val liveCh = NotificationChannel(
        LIVE_CHANNEL_ID,
        "نتيجة المباراة المباشرة (مثبتة)",
        NotificationManager.IMPORTANCE_DEFAULT
      ).apply {
        setSound(null, null)
        enableVibration(false)
        setShowBadge(false)
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      }
      nm.createNotificationChannel(liveCh)
    }

    if (nm.getNotificationChannel(ALERTS_CHANNEL_ID) == null) {
      val alertCh = NotificationChannel(
        ALERTS_CHANNEL_ID,
        "تنبيهات المباريات والأهداف",
        NotificationManager.IMPORTANCE_HIGH
      ).apply {
        enableVibration(true)
        vibrationPattern = longArrayOf(0, 250, 150, 250)
        setShowBadge(true)
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      }
      nm.createNotificationChannel(alertCh)
    }
  }

  fun hasNotificationPermission(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < 33) return true
    return ContextCompat.checkSelfPermission(
      context,
      Manifest.permission.POST_NOTIFICATIONS
    ) == PackageManager.PERMISSION_GRANTED
  }

  private fun resolveSmallIcon(context: Context): Int {
    val expoIcon = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
    if (expoIcon != 0) return expoIcon
    return context.applicationInfo.icon
  }

  fun buildLiveNotification(context: Context, matches: List<LiveMatchItem>): Notification {
    ensureChannels(context)

    val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val contentPendingIntent = if (launchIntent != null) {
      PendingIntent.getActivity(
        context,
        77002,
        launchIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
    } else null

    // CRITICAL FOR ANDROID 14 / 15 / 16:
    // Whenever the user swipes the ongoing notification away on an unlocked screen,
    // Android triggers deleteIntent -> LiveScoreRestoreReceiver instantly re-posts it!
    val restoreIntent = Intent(context, LiveScoreRestoreReceiver::class.java).apply {
      action = LiveScoreRestoreReceiver.ACTION_RESTORE_LIVE_NOTIF
    }
    val deletePendingIntent = PendingIntent.getBroadcast(
      context,
      77003,
      restoreIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val first = matches.first()
    val title = if (matches.size == 1) {
      "⚽ ${first.home} ${first.homeGoals} - ${first.awayGoals} ${first.away}  (${first.minute})"
    } else {
      "⚽ ${matches.size} مباريات مباشرة الآن · ${first.home} ${first.homeGoals}-${first.awayGoals} ${first.away}"
    }
    val subtitle = if (matches.size == 1) {
      "${first.league} · مباشر الآن"
    } else {
      matches.take(3).joinToString("  |  ") { "${it.home} ${it.homeGoals}-${it.awayGoals} ${it.away} (${it.minute})" }
    }

    val builder = NotificationCompat.Builder(context, LIVE_CHANNEL_ID)
      .setSmallIcon(resolveSmallIcon(context))
      .setColor(0xFF39FF88.toInt())
      .setContentTitle(title)
      .setContentText(subtitle)
      .setOngoing(true)
      .setAutoCancel(false)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_EVENT)
      .setDeleteIntent(deletePendingIntent)

    if (contentPendingIntent != null) {
      builder.setContentIntent(contentPendingIntent)
    }

    if (matches.size > 1) {
      val inbox = NotificationCompat.InboxStyle().setBigContentTitle("⚽ نتائج المباريات المباشرة الآن")
      matches.take(6).forEach { m ->
        inbox.addLine("${m.home} ${m.homeGoals} - ${m.awayGoals} ${m.away}  (${m.minute}) · ${m.league}")
      }
      builder.setStyle(inbox)
    }

    val notif = builder.build()
    notif.flags = notif.flags or Notification.FLAG_ONGOING_EVENT or Notification.FLAG_NO_CLEAR
    return notif
  }

  fun postStickyNotification(context: Context, matches: List<LiveMatchItem>) {
    if (matches.isEmpty() || !hasNotificationPermission(context)) return
    try {
      val notif = buildLiveNotification(context, matches)
      NotificationManagerCompat.from(context).notify(NOTIF_ID, notif)
    } catch (_: Exception) {}
  }

  fun cancelStickyNotification(context: Context) {
    try {
      NotificationManagerCompat.from(context).cancel(NOTIF_ID)
    } catch (_: Exception) {}
  }

  fun postAlertNotification(context: Context, title: String, body: String, tagSeed: Int) {
    if (!hasNotificationPermission(context)) return
    try {
      ensureChannels(context)
      val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
        flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
      val pi = if (launchIntent != null) {
        PendingIntent.getActivity(
          context,
          77100 + (tagSeed and 0xFF),
          launchIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
      } else null

      val builder = NotificationCompat.Builder(context, ALERTS_CHANNEL_ID)
        .setSmallIcon(resolveSmallIcon(context))
        .setColor(0xFF39FF88.toInt())
        .setContentTitle(title)
        .setContentText(body)
        .setStyle(NotificationCompat.BigTextStyle().bigText(body))
        .setAutoCancel(true)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setPriority(NotificationCompat.PRIORITY_MAX)
        .setDefaults(NotificationCompat.DEFAULT_ALL)

      if (pi != null) builder.setContentIntent(pi)

      NotificationManagerCompat.from(context).notify(77200 + (tagSeed and 0xFFF), builder.build())
    } catch (_: Exception) {}
  }
}
