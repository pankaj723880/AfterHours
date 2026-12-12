package com.loopra.music

import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebView
import java.util.Locale

class WebAppInterface(
    private val activity: MainActivity,
    private val webView: WebView
) : TextToSpeech.OnInitListener {

    private val context: Context = activity.applicationContext
    private val mainHandler = Handler(Looper.getMainLooper())
    private val prefs: SharedPreferences = context.getSharedPreferences("loopra_native_prefs", Context.MODE_PRIVATE)

    @Volatile
    var canGoBackInWeb: Boolean = false

    private var speechRecognizer: SpeechRecognizer? = null
    private var textToSpeech: TextToSpeech? = null
    private var isTtsReady: Boolean = false

    init {
        mainHandler.post {
            try {
                if (SpeechRecognizer.isRecognitionAvailable(context)) {
                    speechRecognizer = SpeechRecognizer.createSpeechRecognizer(context)
                }
                textToSpeech = TextToSpeech(context, this)
            } catch (e: Exception) {
                Log.w(TAG, "Voice initialization error: ${e.message}")
            }
        }
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            textToSpeech?.language = Locale.getDefault()
            isTtsReady = true
        }
    }

    // --- Media Playback & Notification Bridge ---

    @JavascriptInterface
    fun updateTrackInfo(title: String, artist: String, isPlaying: Boolean) {
        updateTrackInfo(title, artist, isPlaying, null)
    }

    @JavascriptInterface
    fun updateTrackInfo(title: String, artist: String, isPlaying: Boolean, artworkUrl: String?) {
        val intent = Intent(context, MediaPlaybackService::class.java).apply {
            action = MediaPlaybackService.ACTION_UPDATE_TRACK
            putExtra(MediaPlaybackService.EXTRA_TITLE, title)
            putExtra(MediaPlaybackService.EXTRA_ARTIST, artist)
            putExtra(MediaPlaybackService.EXTRA_IS_PLAYING, isPlaying)
            if (!artworkUrl.isNullOrEmpty()) {
                putExtra(MediaPlaybackService.EXTRA_ARTWORK_URL, artworkUrl)
            }
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to start MediaPlaybackService: ${e.message}")
        }
    }

    @JavascriptInterface
    fun setPlaybackState(isPlaying: Boolean) {
        val intent = Intent(context, MediaPlaybackService::class.java).apply {
            action = MediaPlaybackService.ACTION_SET_PLAYBACK_STATE
            putExtra(MediaPlaybackService.EXTRA_IS_PLAYING, isPlaying)
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to update playback state: ${e.message}")
        }
    }

    @JavascriptInterface
    fun setVideoMode(isVideoMode: Boolean) {
        mainHandler.post {
            activity.setKeepScreenOn(isVideoMode)
        }
    }

    @JavascriptInterface
    fun setCanGoBack(canGoBack: Boolean) {
        this.canGoBackInWeb = canGoBack
    }

    // --- App Build & Updates Bridge ---

    @JavascriptInterface
    fun getAppVersionName(): String = BuildConfig.VERSION_NAME

    @JavascriptInterface
    fun getAppVersionCode(): Int = BuildConfig.VERSION_CODE

    @JavascriptInterface
    fun snoozeUpdatePrompt(versionCode: Int, snoozeUntilTimestamp: Long) {
        prefs.edit()
            .putInt("snooze_version", versionCode)
            .putLong("snooze_until", snoozeUntilTimestamp)
            .apply()
    }

    @JavascriptInterface
    fun clearUpdateSnooze() {
        prefs.edit()
            .remove("snooze_version")
            .remove("snooze_until")
            .apply()
    }

    @JavascriptInterface
    fun downloadAndInstallApk(url: String, sha256: String?, versionCode: Int) {
        downloadApk(url)
    }

    @JavascriptInterface
    fun downloadApk(url: String) {
        try {
            val uri = Uri.parse(url)
            val request = DownloadManager.Request(uri).apply {
                setTitle("Downloading Loopra Update")
                setDescription("Loopra App Update APK")
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "Loopra-Update.apk")
                setMimeType("application/vnd.android.package-archive")
            }
            val manager = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            manager.enqueue(request)
        } catch (e: Exception) {
            Log.e(TAG, "Download APK failed: ${e.message}")
            openInBrowser(url)
        }
    }

    @JavascriptInterface
    fun openInBrowser(url: String) {
        try {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (e: Exception) {
            Log.e(TAG, "Open browser failed: ${e.message}")
        }
    }

    @JavascriptInterface
    fun requestOverlayPermission() {
        try {
            val intent = Intent(android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION).apply {
                data = Uri.parse("package:${context.packageName}")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (e: Exception) {
            Log.w(TAG, "Request overlay permission error: ${e.message}")
        }
    }

    // --- Voice Assistant Native Speech & TTS Bridge ---

    @JavascriptInterface
    fun isNativeSpeechAvailable(): Boolean {
        return SpeechRecognizer.isRecognitionAvailable(context)
    }

    @JavascriptInterface
    fun startSpeechRecognition(lang: String?) {
        mainHandler.post {
            try {
                if (speechRecognizer == null && SpeechRecognizer.isRecognitionAvailable(context)) {
                    speechRecognizer = SpeechRecognizer.createSpeechRecognizer(context)
                }

                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang ?: Locale.getDefault().language)
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                }

                speechRecognizer?.setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: android.os.Bundle?) {}
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {}
                    override fun onError(error: Int) {
                        dispatchJsSpeechResult("", true, "Speech recognition error: $error")
                    }

                    override fun onResults(results: android.os.Bundle?) {
                        val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val text = matches?.firstOrNull() ?: ""
                        dispatchJsSpeechResult(text, true, null)
                    }

                    override fun onPartialResults(partialResults: android.os.Bundle?) {
                        val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val text = matches?.firstOrNull() ?: ""
                        if (text.isNotEmpty()) {
                            dispatchJsSpeechResult(text, false, null)
                        }
                    }

                    override fun onEvent(eventType: Int, params: android.os.Bundle?) {}
                })

                speechRecognizer?.startListening(intent)
            } catch (e: Exception) {
                Log.e(TAG, "startSpeechRecognition failed: ${e.message}")
                dispatchJsSpeechResult("", true, e.message)
            }
        }
    }

    @JavascriptInterface
    fun stopSpeechRecognition() {
        mainHandler.post {
            try {
                speechRecognizer?.stopListening()
            } catch (e: Exception) {
                Log.w(TAG, "stopSpeechRecognition error: ${e.message}")
            }
        }
    }

    @JavascriptInterface
    fun isNativeTtsAvailable(): Boolean = isTtsReady

    @JavascriptInterface
    fun speak(text: String) {
        if (!isTtsReady || text.isBlank()) return
        mainHandler.post {
            try {
                textToSpeech?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "LoopraTts_${System.currentTimeMillis()}")
            } catch (e: Exception) {
                Log.e(TAG, "TTS speak failed: ${e.message}")
            }
        }
    }

    @JavascriptInterface
    fun stopSpeaking() {
        mainHandler.post {
            try {
                textToSpeech?.stop()
            } catch (e: Exception) {
                Log.w(TAG, "TTS stop failed: ${e.message}")
            }
        }
    }

    private fun dispatchJsSpeechResult(text: String, isFinal: Boolean, error: String?) {
        val safeText = text.replace("'", "\\'").replace("\n", " ")
        val safeError = error?.replace("'", "\\'") ?: ""
        val js = """
            window.dispatchEvent(new CustomEvent('loopra-speech-result', {
                detail: { text: '$safeText', isFinal: $isFinal, error: ${if (safeError.isEmpty()) "null" else "'$safeError'"} }
            }));
        """.trimIndent()
        mainHandler.post {
            webView.evaluateJavascript(js, null)
        }
    }

    companion object {
        private const val TAG = "WebAppInterface"
    }
}
