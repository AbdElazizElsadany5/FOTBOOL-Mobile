package com.footballverse.livescore

import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.ServiceCompat
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit

/**
 * Native Android Foreground Service (`dataSync`) that:
 * 1. Keeps the permanent live match scoreboard pinned & non-dismissible even when the app is killed.
 * 2. Polls /api/matches every 45s in the background, updating minute & score silently.
 * 3. Fires a SEPARATE loud heads-up goal alert with scorer name, minute, team & assist on every goal.
 * 4. Automatically releases the lock, posts Full-Time alert, and stops itself when matches end.
 */
class LiveScoreForegroundService : Service() {
  private var scheduler: ScheduledExecutorService? = null

  private val clubSynonyms: Map<String, List<String>> = mapOf(
    "al-ahly" to listOf("al ahly", "الأهلي", "ahly"),
    "zamalek" to listOf("zamalek", "الزمالك"),
    "pyramids" to listOf("pyramids", "بيراميدز"),
    "al-hilal" to listOf("al hilal", "الهلال"),
    "al-nassr" to listOf("al nassr", "النصر"),
    "al-ittihad" to listOf("al ittihad", "الاتحاد"),
    "real-madrid" to listOf("real madrid", "ريال مدريد"),
    "barcelona" to listOf("barcelona", "برشلونة"),
    "liverpool" to listOf("liverpool", "ليفربول"),
    "man-city" to listOf("manchester city", "man city", "مانشستر سيتي"),
    "man-utd" to listOf("manchester united", "man utd", "مانشستر يونايتد"),
    "arsenal" to listOf("arsenal", "أرسنال"),
    "chelsea" to listOf("chelsea", "تشيلسي")
  )

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      stopCleanly()
      return START_NOT_STICKY
    }

    val matches = LiveScoreStore.getMatches(this)
    if (!LiveScoreStore.isActive(this) || matches.isEmpty()) {
      stopCleanly()
      return START_NOT_STICKY
    }

    // Seed previous scores for newly tracked matches so first poll doesn't fire false goals
    val prevScores = LiveScoreStore.getPrevScores(this)
    var dirty = false
    for (m in matches) {
      if (!prevScores.containsKey(m.id)) {
        prevScores[m.id] = Pair(m.homeGoals, m.awayGoals)
        dirty = true
      }
    }
    if (dirty) LiveScoreStore.savePrevScores(this, prevScores)

    try {
      val notif = LiveScoreStore.buildLiveNotification(this, matches)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        ServiceCompat.startForeground(
          this,
          LiveScoreStore.NOTIF_ID,
          notif,
          ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
        )
      } else {
        startForeground(LiveScoreStore.NOTIF_ID, notif)
      }
    } catch (_: Exception) {
      LiveScoreStore.postStickyNotification(this, matches)
    }

    // Warm club crests off the main thread immediately & refresh the custom scoreboard cards
    Thread {
      try {
        if (LiveScoreStore.warmCrestCache(this, matches) && LiveScoreStore.isActive(this)) {
          val latest = LiveScoreStore.getMatches(this)
          if (latest.isNotEmpty()) LiveScoreStore.postStickyNotification(this, latest)
        }
      } catch (_: Exception) {}
    }.start()

    ensurePollerRunning()
    return START_STICKY
  }

  private fun ensurePollerRunning() {
    if (scheduler != null && !scheduler!!.isShutdown) return
    scheduler = Executors.newSingleThreadScheduledExecutor()
    scheduler?.scheduleWithFixedDelay({
      try {
        pollLiveMatches()
      } catch (_: Exception) {}
    }, 45L, 45L, TimeUnit.SECONDS)
  }

  private fun cairoToday(): String {
    val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.US)
    fmt.timeZone = TimeZone.getTimeZone("Africa/Cairo")
    return fmt.format(Date())
  }

  private fun teamMatchesFav(teamName: String, fav: String): Boolean {
    val n = teamName.lowercase(Locale.ROOT).trim()
    val f = fav.lowercase(Locale.ROOT).trim()
    if (n.isEmpty() || f.isEmpty()) return false
    if (n.contains(f) || f.contains(n)) return true
    for ((slug, syns) in clubSynonyms) {
      val group = listOf(slug, slug.replace("-", " ")) + syns
      if (group.any { f.contains(it) || it.contains(f) }) {
        if (group.any { n.contains(it) }) return true
      }
    }
    return false
  }

  private fun httpGet(urlStr: String, timeoutMs: Int = 8000): String? {
    var conn: HttpURLConnection? = null
    return try {
      conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
        requestMethod = "GET"
        connectTimeout = timeoutMs
        readTimeout = timeoutMs
        setRequestProperty("Accept", "application/json")
      }
      if (conn.responseCode in 200..299) {
        conn.inputStream.bufferedReader().use { it.readText() }
      } else null
    } catch (_: Exception) {
      null
    } finally {
      try { conn?.disconnect() } catch (_: Exception) {}
    }
  }

  private data class GoalDetail(
    val scorer: String?,
    val minute: String?,
    val assist: String?,
    val team: String?
  )

  private fun fetchGoalDetail(origin: String, matchId: String, homeName: String, awayName: String): GoalDetail? {
    try {
      if (matchId.startsWith("goal-")) {
        val cleanId = matchId.removePrefix("goal-")
        val raw = httpGet("$origin/api/football/goal-fixture?id=${URLEncoder.encode(cleanId, "UTF-8")}", 5000) ?: return null
        val json = JSONObject(raw)
        val dataArr = json.optJSONArray("data") ?: return null
        val detail = dataArr.optJSONObject(0)?.optJSONObject("detail") ?: return null
        val events = detail.optJSONArray("events") ?: return null
        var latestGoal: JSONObject? = null
        for (i in 0 until events.length()) {
          val ev = events.optJSONObject(i) ?: continue
          if (ev.optString("type", "").uppercase(Locale.ROOT).contains("GOAL")) {
            latestGoal = ev
          }
        }
        val g = latestGoal ?: return null
        val scorer = g.optString("player", g.optString("scorer", "")).trim().ifEmpty { null }
        val minute = g.optString("minute", g.optString("time", "")).replace(Regex("[^0-9+]"), "").ifEmpty { null }
        val assist = g.optString("assist", g.optString("secondaryPlayer", g.optString("assistPlayer", ""))).trim().ifEmpty { null }
        val side = g.optString("side", "")
        val team = when (side) {
          "home" -> homeName
          "away" -> awayName
          else -> g.optString("team", "").trim().ifEmpty { null }
        }
        return GoalDetail(scorer, minute, assist, team)
      }
      if (matchId.startsWith("espn-")) {
        val m = Regex("^espn-([a-z0-9.-]+)-(\\d{4,12})$", RegexOption.IGNORE_CASE).find(matchId) ?: return null
        val raw = httpGet("https://site.api.espn.com/apis/site/v2/sports/soccer/${m.groupValues[1]}/summary?event=${m.groupValues[2]}", 5000) ?: return null
        val json = JSONObject(raw)
        val keyEvents = json.optJSONArray("keyEvents") ?: return null
        var latestGoal: JSONObject? = null
        for (i in 0 until keyEvents.length()) {
          val ev = keyEvents.optJSONObject(i) ?: continue
          val txt = ev.optJSONObject("type")?.optString("text", "") ?: ""
          if (txt.contains("goal", ignoreCase = true)) latestGoal = ev
        }
        val g = latestGoal ?: return null
        val participants = g.optJSONArray("participants")
        val scorer = participants?.optJSONObject(0)?.optJSONObject("athlete")?.optString("displayName", "")?.trim()?.ifEmpty { null }
        val assist = participants?.optJSONObject(1)?.optJSONObject("athlete")?.optString("displayName", "")?.trim()?.ifEmpty { null }
        val minute = g.optJSONObject("clock")?.optString("displayValue", "")?.replace(Regex("[^0-9+]"), "")?.ifEmpty { null }
        val team = g.optJSONObject("team")?.optString("displayName", "")?.trim()?.ifEmpty { null }
        return GoalDetail(scorer, minute, assist, team)
      }
    } catch (_: Exception) {}
    return null
  }

  private fun pollLiveMatches() {
    if (!LiveScoreStore.isActive(this)) {
      stopCleanly()
      return
    }
    val origin = LiveScoreStore.getApiOrigin(this)
    val trackedBefore = LiveScoreStore.getMatches(this)
    val trackedIds = trackedBefore.map { it.id }.toSet()
    val favTeams = LiveScoreStore.getFavoriteTeams(this)
    val prevScores = LiveScoreStore.getPrevScores(this)

    val raw = httpGet("$origin/api/matches?date=${cairoToday()}", 9000) ?: return
    val json = JSONObject(raw)
    val arr: JSONArray = json.optJSONArray("matches") ?: return

    val nextLive = mutableListOf<LiveMatchItem>()

    for (i in 0 until arr.length()) {
      val m = arr.optJSONObject(i) ?: continue
      val id = m.optString("id", "").trim()
      if (id.isEmpty()) continue
      val state = m.optString("state", "")
      val homeObj = m.optJSONObject("home")
      val awayObj = m.optJSONObject("away")
      val homeName = homeObj?.optString("name", "")?.trim() ?: ""
      val awayName = awayObj?.optString("name", "")?.trim() ?: ""
      val homeLogo = homeObj?.optString("photo", "")?.trim()?.ifEmpty { null }
      val awayLogo = awayObj?.optString("photo", "")?.trim()?.ifEmpty { null }
      if (homeName.isEmpty() || awayName.isEmpty()) continue

      val isTracked = trackedIds.contains(id)
      val isFav = favTeams.any { teamMatchesFav(homeName, it) || teamMatchesFav(awayName, it) }
      if (!isTracked && !isFav) continue

      val goalsObj = m.optJSONObject("goals")
      val h = goalsObj?.optInt("home", 0) ?: 0
      val a = goalsObj?.optInt("away", 0) ?: 0
      val leagueName = m.optJSONObject("league")?.optString("name", "FOTBOOL")?.ifBlank { "FOTBOOL" } ?: "FOTBOOL"
      val status = m.optString("status", "")
      val clockLabel = m.optString("clockLabel", "")
      val elapsed = if (m.isNull("elapsed")) null else m.optInt("elapsed", -1).takeIf { it >= 0 }

      val prev = prevScores[id]

      if (state == "live") {
        val minuteStr = when {
          status == "HT" || clockLabel == "HT" -> "استراحة"
          clockLabel.isNotBlank() -> "$clockLabel'"
          elapsed != null -> "$elapsed'"
          else -> "مباشر"
        }

        nextLive.add(LiveMatchItem(id, homeName, awayName, h, a, minuteStr, leagueName, homeLogo, awayLogo))

        // Goal scored -> fire SEPARATE loud heads-up goal alert with scorer, minute, team & assist!
        if (prev != null && (h > prev.first || a > prev.second)) {
          val fallbackTeam = if (h > prev.first) homeName else awayName
          val g = fetchGoalDetail(origin, id, homeName, awayName)
          val minLbl = g?.minute ?: clockLabel.ifBlank { elapsed?.toString() ?: "" }
          val teamLbl = g?.team ?: fallbackTeam
          val scorer = g?.scorer
          val assist = g?.assist
          val goalTitle = if (!scorer.isNullOrBlank()) {
            "⚽ هدف! $scorer${if (minLbl.isNotBlank()) " ($minLbl')" else ""} — $teamLbl"
          } else {
            "⚽ هدف لصالح $teamLbl!${if (minLbl.isNotBlank()) " ($minLbl')" else ""}"
          }
          val assistSuffix = if (!assist.isNullOrBlank()) " · أسيست: $assist" else ""
          val goalBody = "$homeName $h - $a $awayName$assistSuffix · $leagueName"
          LiveScoreStore.postAlertNotification(this, goalTitle, goalBody, (id + "$h-$a").hashCode())
        }

        prevScores[id] = Pair(h, a)
      } else if (state == "finished" && isTracked) {
        LiveScoreStore.postAlertNotification(
          this,
          "🏆 انتهت المباراة: $homeName $h - $a $awayName",
          "$leagueName — اضغط لعرض الإحصائيات والملخص الكامل.",
          (id + "ft").hashCode()
        )
        prevScores.remove(id)
      }
    }

    LiveScoreStore.savePrevScores(this, prevScores)

    if (nextLive.isEmpty()) {
      stopCleanly()
    } else {
      LiveScoreStore.warmCrestCache(this, nextLive)
      LiveScoreStore.saveState(this, true, LiveScoreStore.serializeMatches(nextLive))
      LiveScoreStore.postStickyNotification(this, nextLive)
    }
  }

  private fun stopCleanly() {
    LiveScoreStore.setActive(this, false)
    LiveScoreStore.cancelStickyNotification(this)
    try { scheduler?.shutdownNow() } catch (_: Exception) {}
    scheduler = null
    try {
      ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    } catch (_: Exception) {}
    stopSelf()
  }

  override fun onDestroy() {
    try { scheduler?.shutdownNow() } catch (_: Exception) {}
    scheduler = null
    super.onDestroy()
  }

  companion object {
    const val ACTION_START = "com.footballverse.livescore.ACTION_START"
    const val ACTION_STOP = "com.footballverse.livescore.ACTION_STOP"
  }
}
