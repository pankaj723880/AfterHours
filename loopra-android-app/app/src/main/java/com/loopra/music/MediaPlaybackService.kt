package com.loopra.music

import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Binder
import android.os.IBinder
import android.os.PowerManager
import android.support.v4.media.MediaMetadataCompat
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import android.util.Log
import androidx.media.session.MediaButtonReceiver
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

class MediaPlaybackService : Service() {

    private val binder = LocalBinder()
    private lateinit var mediaSession: MediaSessionCompat
    private lateinit var notificationManager: MediaNotificationManager
    private var wakeLock: PowerManager.WakeLock? = null

    var currentTitle: String = "Loopra"
    var currentArtist: String = "Loopra Music"
    var isPlaying: Boolean = false
    var currentArtwork: Bitmap? = null

    inner class LocalBinder : Binder() {
        fun getService(): MediaPlaybackService = this@MediaPlaybackService
    }

    override fun onCreate() {
        super.onCreate()
        notificationManager = MediaNotificationManager(this)

        val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Loopra::MediaPlaybackWakeLock")

        initMediaSession()
    }

    private fun initMediaSession() {
        mediaSession = MediaSessionCompat(this, LOG_TAG).apply {
            setFlags(
                MediaSessionCompat.FLAG_HANDLES_MEDIA_BUTTONS or
                        MediaSessionCompat.FLAG_HANDLES_TRANSPORT_CONTROLS
            )

            setCallback(object : MediaSessionCompat.Callback() {
                override fun onPlay() {
                    handleControlAction("toggle")
                }

                override fun onPause() {
                    handleControlAction("toggle")
                }

                override fun onSkipToNext() {
                    handleControlAction("next")
                }

                override fun onSkipToPrevious() {
                    handleControlAction("prev")
                }
            })

            isActive = true
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        MediaButtonReceiver.handleIntent(mediaSession, intent)

        intent?.action?.let { action ->
            when (action) {
                ACTION_TOGGLE -> handleControlAction("toggle")
                ACTION_NEXT -> handleControlAction("next")
                ACTION_PREVIOUS -> handleControlAction("prev")
                ACTION_UPDATE_TRACK -> {
                    val title = intent.getStringExtra(EXTRA_TITLE) ?: "Loopra"
                    val artist = intent.getStringExtra(EXTRA_ARTIST) ?: "Loopra Music"
                    val playing = intent.getBooleanExtra(EXTRA_IS_PLAYING, false)
                    val artworkUrl = intent.getStringExtra(EXTRA_ARTWORK_URL)

                    updateTrackMetadata(title, artist, playing, artworkUrl)
                }
                ACTION_SET_PLAYBACK_STATE -> {
                    val playing = intent.getBooleanExtra(EXTRA_IS_PLAYING, false)
                    updatePlaybackStateOnly(playing)
                }
                ACTION_STOP -> {
                    stopForegroundService()
                }
            }
        }

        return START_NOT_STICKY
    }

    fun updateTrackMetadata(title: String, artist: String, playing: Boolean, artworkUrl: String? = null) {
        currentTitle = title
        currentArtist = artist
        isPlaying = playing

        updateMediaSessionState()

        val urlToFetch = artworkUrl
        if (!urlToFetch.isNullOrBlank()) {
            fetchArtworkBitmap(urlToFetch) { bitmap ->
                currentArtwork = bitmap
                refreshNotification()
            }
        } else {
            currentArtwork = null
            refreshNotification()
        }
    }

    private fun updatePlaybackStateOnly(playing: Boolean) {
        isPlaying = playing
        updateMediaSessionState()
        refreshNotification()
    }

    private fun updateMediaSessionState() {
        val state = if (isPlaying) PlaybackStateCompat.STATE_PLAYING else PlaybackStateCompat.STATE_PAUSED
        val actions = PlaybackStateCompat.ACTION_PLAY or
                PlaybackStateCompat.ACTION_PAUSE or
                PlaybackStateCompat.ACTION_PLAY_PAUSE or
                PlaybackStateCompat.ACTION_SKIP_TO_NEXT or
                PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS

        mediaSession.setPlaybackState(
            PlaybackStateCompat.Builder()
                .setState(state, PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN, 1.0f)
                .setActions(actions)
                .build()
        )

        val metadataBuilder = MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, currentTitle)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, currentArtist)

        currentArtwork?.let {
            metadataBuilder.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, it)
        }

        mediaSession.setMetadata(metadataBuilder.build())

        if (isPlaying) {
            acquireWakeLock()
        } else {
            releaseWakeLock()
        }
    }

    private fun refreshNotification() {
        val notification = notificationManager.buildNotification(
            currentTitle,
            currentArtist,
            isPlaying,
            currentArtwork,
            mediaSession
        )

        try {
            startForeground(MediaNotificationManager.NOTIFICATION_ID, notification)
        } catch (e: Exception) {
            Log.e(LOG_TAG, "Failed to start foreground notification: ${e.message}")
        }
    }

    private fun handleControlAction(action: String) {
        // Dispatch action to MainActivity to control WebView JavaScript player
        MainActivity.dispatchNativeControlEvent(action)
    }

    private fun fetchArtworkBitmap(urlStr: String, callback: (Bitmap?) -> Unit) {
        thread {
            try {
                val url = URL(urlStr)
                val conn = url.openConnection() as HttpURLConnection
                conn.doInput = true
                conn.connectTimeout = 5000
                conn.readTimeout = 5000
                conn.connect()
                val input: InputStream = conn.inputStream
                val bitmap = BitmapFactory.decodeStream(input)
                callback(bitmap)
            } catch (e: Exception) {
                Log.w(LOG_TAG, "Artwork fetch failed for $urlStr: ${e.message}")
                callback(null)
            }
        }
    }

    private fun acquireWakeLock() {
        if (wakeLock?.isHeld != true) {
            try {
                wakeLock?.acquire(10 * 60 * 1000L) // 10 mins timeout safety
            } catch (e: Exception) {
                Log.w(LOG_TAG, "WakeLock acquire error: ${e.message}")
            }
        }
    }

    private fun releaseWakeLock() {
        if (wakeLock?.isHeld == true) {
            try {
                wakeLock?.release()
            } catch (e: Exception) {
                Log.w(LOG_TAG, "WakeLock release error: ${e.message}")
            }
        }
    }

    private fun stopForegroundService() {
        releaseWakeLock()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onBind(intent: Intent?): IBinder = binder

    override fun onDestroy() {
        releaseWakeLock()
        mediaSession.isActive = false
        mediaSession.release()
        super.onDestroy()
    }

    companion object {
        private const val LOG_TAG = "MediaPlaybackService"

        const val ACTION_TOGGLE = "com.loopra.music.ACTION_TOGGLE"
        const val ACTION_NEXT = "com.loopra.music.ACTION_NEXT"
        const val ACTION_PREVIOUS = "com.loopra.music.ACTION_PREVIOUS"
        const val ACTION_UPDATE_TRACK = "com.loopra.music.ACTION_UPDATE_TRACK"
        const val ACTION_SET_PLAYBACK_STATE = "com.loopra.music.ACTION_SET_PLAYBACK_STATE"
        const val ACTION_STOP = "com.loopra.music.ACTION_STOP"

        const val EXTRA_TITLE = "extra_title"
        const val EXTRA_ARTIST = "extra_artist"
        const val EXTRA_IS_PLAYING = "extra_is_playing"
        const val EXTRA_ARTWORK_URL = "extra_artwork_url"
    }
}

private fun String?.isNull_or_blank(): Boolean {
    return this == null || this.trim().isEmpty()
}
