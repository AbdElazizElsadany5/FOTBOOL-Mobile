package com.footballverse.livescore

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.view.View
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap

data class LiveMatchItem(
  val id: String,
  val home: String,
  val away: String,
  val homeGoals: Int,
  val awayGoals: Int,
  val minute: String,
  val league: String,
  val homeLogo: String? = null,
  val awayLogo: String? = null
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

  private val crestMemCache = ConcurrentHashMap<String, Bitmap>()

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
        val hl = if (o.isNull("homeLogo")) null else o.optString("homeLogo", "").trim().ifEmpty { null }
        val al = if (o.isNull("awayLogo")) null else o.optString("awayLogo", "").trim().ifEmpty { null }
        list.add(
          LiveMatchItem(
            id = id,
            home = home,
            away = away,
            homeGoals = o.optInt("homeGoals", 0),
            awayGoals = o.optInt("awayGoals", 0),
            minute = o.optString("minute", "مباشر").ifBlank { "مباشر" },
            league = o.optString("league", "FOTBOOL").ifBlank { "FOTBOOL" },
            homeLogo = hl,
            awayLogo = al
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
      if (!m.homeLogo.isNullOrBlank()) o.put("homeLogo", m.homeLogo)
      if (!m.awayLogo.isNullOrBlank()) o.put("awayLogo", m.awayLogo)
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

  // ── Club Crest Caching (Background download -> Memory + Disk cache, ZERO network on main thread!) ──

  private fun crestCacheKey(teamName: String, logoUrl: String?): String {
    val raw = "${teamName.lowercase().trim()}|${logoUrl.orEmpty().trim()}"
    val md = MessageDigest.getInstance("SHA-256").digest(raw.toByteArray())
    return md.take(12).joinToString("") { "%02x".format(it) }
  }

  private fun crestDiskFile(context: Context, key: String): File {
    val dir = File(context.applicationContext.cacheDir, "fv_notif_crests")
    if (!dir.exists()) dir.mkdirs()
    return File(dir, "$key.png")
  }

  fun getCachedCrest(context: Context, teamName: String, logoUrl: String?): Bitmap? {
    val key = crestCacheKey(teamName, logoUrl)
    crestMemCache[key]?.let { return it }
    try {
      val f = crestDiskFile(context, key)
      if (f.exists() && f.length() > 64) {
        val bmp = BitmapFactory.decodeFile(f.absolutePath)
        if (bmp != null) {
          crestMemCache[key] = bmp
          return bmp
        }
      }
    } catch (_: Exception) {}
    return null
  }

  private fun downloadCrestBitmap(urlStr: String): Bitmap? {
    var conn: HttpURLConnection? = null
    return try {
      conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
        requestMethod = "GET"
        connectTimeout = 4500
        readTimeout = 4500
        instanceFollowRedirects = true
        setRequestProperty("Accept", "image/png,image/jpeg,image/webp,*/*")
      }
      if (conn.responseCode in 200..299) {
        val bytes = conn.inputStream.readBytes()
        if (bytes.size > 64) {
          val decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return null
          Bitmap.createScaledBitmap(decoded, 64, 64, true)
        } else null
      } else null
    } catch (_: Exception) {
      null
    } finally {
      try { conn?.disconnect() } catch (_: Exception) {}
    }
  }

  /** Must be called from a background thread only. Pre-warms PNG bitmaps for all visible match crests. */
  fun warmCrestCache(context: Context, matches: List<LiveMatchItem>): Boolean {
    val origin = getApiOrigin(context)
    var downloadedAny = false
    for (m in matches.take(3)) {
      for ((teamName, rawLogo) in listOf(m.home to m.homeLogo, m.away to m.awayLogo)) {
        if (getCachedCrest(context, teamName, rawLogo) != null) continue
        val candidates = mutableListOf<String>()
        if (!rawLogo.isNullOrBlank() && !rawLogo.lowercase().contains(".svg")) {
          if (rawLogo.startsWith("http://") || rawLogo.startsWith("https://")) {
            candidates.add("$origin/api/img-proxy?url=${URLEncoder.encode(rawLogo, "UTF-8")}")
          } else if (rawLogo.startsWith("/")) {
            candidates.add("$origin$rawLogo")
          }
        }
        candidates.add("$origin/api/club-crest?name=${URLEncoder.encode(teamName, "UTF-8")}")

        for (u in candidates) {
          val bmp = downloadCrestBitmap(u)
          if (bmp != null) {
            val key = crestCacheKey(teamName, rawLogo)
            crestMemCache[key] = bmp
            try {
              FileOutputStream(crestDiskFile(context, key)).use { fos ->
                bmp.compress(Bitmap.CompressFormat.PNG, 90, fos)
              }
            } catch (_: Exception) {}
            downloadedAny = true
            break
          }
        }
      }
    }
    return downloadedAny
  }

  // ── Notification Channels & Broadcast Scoreboard Builder ──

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

  private fun formatLivePill(minute: String): String {
    val m = minute.trim()
    return when {
      m.isEmpty() || m == "مباشر" -> "مباشر"
      m == "استراحة" || m.equals("HT", ignoreCase = true) -> "استراحة"
      else -> "$m · مباشر"
    }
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
    val pkg = context.packageName

    // 1) Compact Collapsed Scoreboard View
    val collapsed = RemoteViews(pkg, R.layout.notif_live_collapsed)
    collapsed.setTextViewText(R.id.tv_collapsed_league, first.league)
    collapsed.setTextViewText(R.id.tv_collapsed_minute, formatLivePill(first.minute))
    collapsed.setTextViewText(R.id.tv_collapsed_home, first.home)
    collapsed.setTextViewText(R.id.tv_collapsed_score, "${first.homeGoals} - ${first.awayGoals}")
    collapsed.setTextViewText(R.id.tv_collapsed_away, first.away)

    if (matches.size > 1) {
      collapsed.setTextViewText(R.id.tv_collapsed_more, "+${matches.size - 1} أخرى")
      collapsed.setViewVisibility(R.id.tv_collapsed_more, View.VISIBLE)
    } else {
      collapsed.setViewVisibility(R.id.tv_collapsed_more, View.GONE)
    }

    val firstHomeBmp = getCachedCrest(context, first.home, first.homeLogo)
    if (firstHomeBmp != null) {
      collapsed.setImageViewBitmap(R.id.iv_collapsed_home, firstHomeBmp)
      collapsed.setViewVisibility(R.id.iv_collapsed_home, View.VISIBLE)
    } else {
      collapsed.setViewVisibility(R.id.iv_collapsed_home, View.GONE)
    }
    val firstAwayBmp = getCachedCrest(context, first.away, first.awayLogo)
    if (firstAwayBmp != null) {
      collapsed.setImageViewBitmap(R.id.iv_collapsed_away, firstAwayBmp)
      collapsed.setViewVisibility(R.id.iv_collapsed_away, View.VISIBLE)
    } else {
      collapsed.setViewVisibility(R.id.iv_collapsed_away, View.GONE)
    }

    // 2) Expanded Broadcast Scoreboard View (Each match in its own separated rounded card with crests!)
    val expanded = RemoteViews(pkg, R.layout.notif_live_expanded)
    expanded.removeAllViews(R.id.matches_container)

    val visibleMatches = matches.take(3)
    for (m in visibleMatches) {
      val row = RemoteViews(pkg, R.layout.notif_live_match_row)
      row.setTextViewText(R.id.tv_row_league, m.league)
      row.setTextViewText(R.id.tv_row_minute, formatLivePill(m.minute))
      row.setTextViewText(R.id.tv_row_home, m.home)
      row.setTextViewText(R.id.tv_row_score, "${m.homeGoals} - ${m.awayGoals}")
      row.setTextViewText(R.id.tv_row_away, m.away)

      val hb = getCachedCrest(context, m.home, m.homeLogo)
      if (hb != null) {
        row.setImageViewBitmap(R.id.iv_row_home, hb)
        row.setViewVisibility(R.id.iv_row_home, View.VISIBLE)
      } else {
        row.setViewVisibility(R.id.iv_row_home, View.GONE)
      }
      val ab = getCachedCrest(context, m.away, m.awayLogo)
      if (ab != null) {
        row.setImageViewBitmap(R.id.iv_row_away, ab)
        row.setViewVisibility(R.id.iv_row_away, View.VISIBLE)
      } else {
        row.setViewVisibility(R.id.iv_row_away, View.GONE)
      }

      expanded.addView(R.id.matches_container, row)
    }

    if (matches.size > 3) {
      expanded.setTextViewText(R.id.tv_expanded_footer, "+${matches.size - 3} مباريات أخرى مباشرة داخل التطبيق")
      expanded.setViewVisibility(R.id.tv_expanded_footer, View.VISIBLE)
    } else {
      expanded.setViewVisibility(R.id.tv_expanded_footer, View.GONE)
    }

    // Fallback plain text for accessibility / wearables
    val fallbackTitle = "${first.home} ${first.homeGoals} - ${first.awayGoals} ${first.away} (${first.minute})"
    val fallbackSub = if (matches.size == 1) first.league else "${matches.size} مباريات مباشرة الآن"

    val builder = NotificationCompat.Builder(context, LIVE_CHANNEL_ID)
      .setSmallIcon(resolveSmallIcon(context))
      .setColor(0xFF39FF88.toInt())
      .setContentTitle(fallbackTitle)
      .setContentText(fallbackSub)
      .setSubText("مباشر الآن")
      .setStyle(NotificationCompat.DecoratedCustomViewStyle())
      .setCustomContentView(collapsed)
      .setCustomBigContentView(expanded)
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
