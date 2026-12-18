package com.babelsoftware.mino

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebView
import com.google.android.gms.games.PlayGames
import org.json.JSONObject

/**
 * WebView JavascriptInterface (`window.MinoPlayGamesBridge`) backed by
 * Google Play Games Services v2 with graceful fallback when Play Games
 * App ID is unconfigured or unavailable on the device.
 */
class PlayGamesBridge(
    private val activity: Activity,
    private val webViewProvider: () -> WebView?,
) {
    @Volatile
    private var authenticated: Boolean = false

    @Volatile
    private var playerId: String? = null

    @Volatile
    private var displayName: String? = null

    @Volatile
    private var serverAuthCode: String? = null

    @Volatile
    private var pendingInviteRoomCode: String? = null

    @Volatile
    private var lastError: String? = null

    private val configured: Boolean = isAppIdConfigured(activity)

    fun setPendingInviteRoomCode(code: String?) {
        pendingInviteRoomCode = sanitizeRoomCode(code)
    }

    /**
     * Performs a non-blocking silent authentication check on launch if configured.
     */
    fun attemptSilentSignIn() {
        if (!configured) return
        activity.runOnUiThread {
            runCatching {
                val signInClient = PlayGames.getGamesSignInClient(activity)
                signInClient.isAuthenticated.addOnCompleteListener { authTask ->
                    val isAuthed = authTask.isSuccessful && authTask.result?.isAuthenticated == true
                    authenticated = isAuthed
                    if (isAuthed) {
                        fetchCurrentPlayerAndAuthCode()
                    } else {
                        notifyWebAuthUpdate()
                    }
                }
            }.onFailure { err ->
                lastError = err.message
                Log.w(TAG, "Silent Play Games check failed: ${err.message}")
            }
        }
    }

    @JavascriptInterface
    fun isAvailable(): Boolean = configured

    @JavascriptInterface
    fun getPlayerInfoJson(): String {
        val json = JSONObject()
        json.put("available", configured)
        json.put("authenticated", authenticated)
        json.put("playerId", playerId ?: JSONObject.NULL)
        json.put("displayName", displayName ?: JSONObject.NULL)
        json.put("serverAuthCode", serverAuthCode ?: JSONObject.NULL)
        if (!configured) {
            json.put("reason", "play_games_not_configured")
        } else if (lastError != null) {
            json.put("reason", lastError)
        }
        return json.toString()
    }

    @JavascriptInterface
    fun signIn(): String {
        if (!configured) {
            return getPlayerInfoJson()
        }

        activity.runOnUiThread {
            runCatching {
                val signInClient = PlayGames.getGamesSignInClient(activity)
                signInClient.signIn().addOnCompleteListener { task ->
                    val isAuthed = task.isSuccessful && task.result?.isAuthenticated == true
                    authenticated = isAuthed
                    if (isAuthed) {
                        lastError = null
                        fetchCurrentPlayerAndAuthCode()
                    } else {
                        lastError = task.exception?.message ?: "sign_in_cancelled"
                        notifyWebAuthUpdate()
                    }
                }
            }.onFailure { err ->
                authenticated = false
                lastError = err.message ?: "sign_in_failed"
                Log.w(TAG, "Play Games signIn error: ${err.message}")
                notifyWebAuthUpdate()
            }
        }

        return getPlayerInfoJson()
    }

    @JavascriptInterface
    fun getServerAuthCode(): String? = serverAuthCode

    @JavascriptInterface
    fun shareInvite(roomCode: String?, url: String?): Boolean {
        val cleanCode = sanitizeRoomCode(roomCode) ?: return false
        val shareUrl = url?.trim().takeUnless { it.isNullOrEmpty() }
            ?: buildInviteUrl(cleanCode)

        return try {
            activity.runOnUiThread {
                val body = activity.getString(R.string.share_invite_body, cleanCode, shareUrl)
                val sendIntent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_SUBJECT, activity.getString(R.string.share_invite_subject))
                    putExtra(Intent.EXTRA_TEXT, body)
                }
                val chooser = Intent.createChooser(
                    sendIntent,
                    activity.getString(R.string.share_invite_chooser_title),
                )
                activity.startActivity(chooser)
            }
            true
        } catch (err: Exception) {
            Log.w(TAG, "Failed to open share sheet: ${err.message}")
            false
        }
    }

    /**
     * Convenience alias matching `src/net/playGamesBridge.ts` `inviteFriend(roomCode)`.
     */
    @JavascriptInterface
    fun inviteFriend(roomCode: String?): Boolean {
        val cleanCode = sanitizeRoomCode(roomCode) ?: return false
        return shareInvite(cleanCode, buildInviteUrl(cleanCode))
    }

    @JavascriptInterface
    fun getPendingInviteRoomCode(): String? = pendingInviteRoomCode

    @JavascriptInterface
    fun clearPendingInviteRoomCode() {
        pendingInviteRoomCode = null
    }

    private fun fetchCurrentPlayerAndAuthCode() {
        runCatching {
            PlayGames.getPlayersClient(activity).currentPlayer.addOnCompleteListener { playerTask ->
                if (playerTask.isSuccessful) {
                    val player = playerTask.result
                    playerId = player?.playerId
                    displayName = player?.displayName
                }
                val webClientId = activity.getString(R.string.play_games_web_client_id).trim()
                if (webClientId.isNotEmpty()) {
                    PlayGames.getGamesSignInClient(activity)
                        .requestServerSideAccess(webClientId, false)
                        .addOnCompleteListener { codeTask ->
                            if (codeTask.isSuccessful) {
                                serverAuthCode = codeTask.result
                            }
                            notifyWebAuthUpdate()
                        }
                } else {
                    notifyWebAuthUpdate()
                }
            }
        }.onFailure { err ->
            lastError = err.message
            notifyWebAuthUpdate()
        }
    }

    private fun notifyWebAuthUpdate() {
        val payload = getPlayerInfoJson()
        activity.runOnUiThread {
            val webView = webViewProvider() ?: return@runOnUiThread
            val js = "window.dispatchEvent(new CustomEvent('mino:playgames-auth', { detail: $payload }));"
            webView.evaluateJavascript(js, null)
        }
    }

    companion object {
        private const val TAG = "PlayGamesBridge"
        const val JS_BRIDGE_NAME = "MinoPlayGamesBridge"
        private const val PLACEHOLDER_APP_ID = "000000000000"
        private val ROOM_CODE_REGEX = Regex("^[A-Z0-9]{4,8}$")

        fun isAppIdConfigured(context: Context): Boolean {
            val appId = runCatching {
                context.getString(R.string.game_services_project_id).trim()
            }.getOrDefault("")
            return appId.length >= 6 && appId != PLACEHOLDER_APP_ID && appId.all { it.isDigit() }
        }

        fun sanitizeRoomCode(raw: String?): String? {
            val cleaned = raw?.trim()?.uppercase() ?: return null
            return cleaned.takeIf { ROOM_CODE_REGEX.matches(it) }
        }

        fun buildInviteUrl(roomCode: String): String {
            return "https://mino.babelsoftware.app/join?room=${Uri.encode(roomCode)}"
        }
    }
}
