# Retain annotations for JavascriptInterface
-keepattributes *Annotation*
-keepattributes JavascriptInterface

# Keep JavaScript Interface methods called from WebView
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Keep MediaSession and MediaPlaybackService classes
-keep class com.loopra.music.MediaPlaybackService { *; }
-keep class com.loopra.music.WebAppInterface { *; }

# Keep AndroidX WebKit assets loader
-keep class androidx.webkit.** { *; }
-keep class androidx.media.** { *; }
