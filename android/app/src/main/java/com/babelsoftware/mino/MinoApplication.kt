package com.babelsoftware.mino

import android.app.Application
import android.util.Log
import com.google.android.gms.games.PlayGamesSdk

/**
 * Application entry point for MINO: Rooftop Tale.
 * Initializes Google Play Games Services v2 only when a real numeric Play Games
 * Project ID is configured in res/values/strings.xml so offline/local builds never crash.
 */
class MinoApplication : Application() {

    override fun onCreate() {
        super.onCreate()
        if (PlayGamesBridge.isAppIdConfigured(this)) {
            runCatching {
                PlayGamesSdk.initialize(this)
            }.onFailure { err ->
                Log.w(TAG, "PlayGamesSdk.initialize skipped due to error: ${err.message}")
            }
        } else {
            Log.i(TAG, "Play Games App ID placeholder active; running in offline/fallback mode.")
        }
    }

    companion object {
        private const val TAG = "MinoApplication"
    }
}
