package com.loopra.music

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build

class LoopraApplication : Application() {

    companion object {
        const val CHANNEL_ID_MEDIA = "loopra_media_channel"
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannels()
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channelName = getString(R.string.notification_channel_media)
            val channelDesc = getString(R.string.notification_channel_media_desc)
            val importance = NotificationManager.IMPORTANCE_LOW

            val mediaChannel = NotificationChannel(CHANNEL_ID_MEDIA, channelName, importance).apply {
                description = channelDesc
                setSound(null, null)
                enableVibration(false)
                setShowBadge(false)
            }

            val notificationManager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            notificationManager.createNotificationChannel(mediaChannel)
        }
    }
}
