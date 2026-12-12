package com.loopra.music

import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.core.app.NotificationCompat
import androidx.media.app.NotificationCompat.MediaStyle

class MediaNotificationManager(private val service: MediaPlaybackService) {

    fun buildNotification(
        title: String,
        artist: String,
        isPlaying: Boolean,
        artwork: Bitmap?,
        mediaSession: MediaSessionCompat
    ): Notification {
        val context: Context = service

        // Content Intent: Tapping notification opens MainActivity
        val openAppIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val contentPendingIntent = PendingIntent.getActivity(
            context,
            0,
            openAppIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        // Notification Action Intents
        val prevPendingIntent = PendingIntent.getService(
            context,
            1,
            Intent(context, MediaPlaybackService::class.java).apply { action = MediaPlaybackService.ACTION_PREVIOUS },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val togglePendingIntent = PendingIntent.getService(
            context,
            2,
            Intent(context, MediaPlaybackService::class.java).apply { action = MediaPlaybackService.ACTION_TOGGLE },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val nextPendingIntent = PendingIntent.getService(
            context,
            3,
            Intent(context, MediaPlaybackService::class.java).apply { action = MediaPlaybackService.ACTION_NEXT },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val playPauseIcon = if (isPlaying) R.drawable.ic_pause else R.drawable.ic_play
        val playPauseTitle = if (isPlaying) context.getString(R.string.pause) else context.getString(R.string.play)

        val builder = NotificationCompat.Builder(context, LoopraApplication.CHANNEL_ID_MEDIA)
            .setSmallIcon(R.drawable.ic_notification_logo)
            .setContentTitle(title.ifBlank { "Loopra" })
            .setContentText(artist.ifBlank { "Loopra Music" })
            .setLargeIcon(artwork ?: BitmapFactory.decodeResource(context.resources, R.drawable.ic_notification_logo))
            .setContentIntent(contentPendingIntent)
            .setOngoing(isPlaying)
            .setOnlyAlertOnce(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .addAction(R.drawable.ic_skip_previous, context.getString(R.string.previous), prevPendingIntent)
            .addAction(playPauseIcon, playPauseTitle, togglePendingIntent)
            .addAction(R.drawable.ic_skip_next, context.getString(R.string.next), nextPendingIntent)
            .setStyle(
                MediaStyle()
                    .setMediaSession(mediaSession.sessionToken)
                    .setShowActionsInCompactView(0, 1, 2)
            )

        return builder.build()
    }

    companion object {
        const val NOTIFICATION_ID = 1001
    }
}
