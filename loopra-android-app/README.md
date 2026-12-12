# Loopra Standalone Android App

A complete, standalone Android Studio project for **Loopra Music** built with Kotlin, AndroidX WebKit, and Android MediaSession.

## Architecture & Features

1. **Complete Standalone Isolation**:
   - **Package / Application ID**: `com.loopra.music`
   - Completely isolated from existing TWA (`app.vercel.loopra1_twa.twa`) and live web deployment.
   - Built assets are served locally from `app/src/main/assets/public/` via `WebViewAssetLoader` on secure origin `https://appassets.androidview.app/`.

2. **Full Web & Feature Integration**:
   - Connects to Loopra Production Render backend (`https://afterhours-zvic.onrender.com`) for Auth, Rooms, Sync, Playlists, History, Search, and Socket.io real-time room communication.
   - 100% feature coverage: Collaborative Rooms (`?room=...`), Listen Together global sync, reactions, chat, multi-select playlist add, queue, persistent mini-player, and voice companion assistant.

3. **Native Android Media & Capabilities**:
   - **Foreground Media Service**: `MediaPlaybackService` with `MediaSessionCompat` & `NotificationCompat.MediaStyle` notification. Continuous background audio playback when screen turns off or app is minimized.
   - **Lock Screen & Notification Controls**: Play/Pause, Next, Previous track controls with track metadata and artwork.
   - **Deep Linking**: Opens `https://loopra1.vercel.app/?room=...` and `loopra://room/...` links directly in the Android app and routes straight to the specified room.
   - **Hardware Back Button**: Integrates with SPA navigation stack and modal overlays; double-tap exit prompt on root Home screen.
   - **Edge-to-Edge Safe Insets**: Configured status bar and navigation bar insets to prevent UI clipping.

---

## Quick Start & Build Instructions

### 1. Sync Web Assets to Android App
Run the sync script from the project root:
```bash
npm run android:sync
```
This compiles the Vite frontend (`frontend/dist/`) and syncs all production assets directly into `loopra-android-app/app/src/main/assets/public/`.

### 2. Open in Android Studio
1. Launch **Android Studio**.
2. Select **Open** and choose the folder: `C:/Users/panka/Desktop/song/afterhours/loopra-android-app`.
3. Allow Android Studio to perform Gradle sync.

### 3. Build & Test Debug APK
- **From Android Studio**: Select **app** run configuration and click **Run** (or press `Shift + F10`) to launch on a connected device/emulator.
- **From Terminal**:
  ```bash
  npm run android:build
  ```

### 4. Build Signed Release APK / AAB
1. In Android Studio, go to **Build > Generate Signed Bundle / APK...**
2. Choose **Android App Bundle (AAB)** for Google Play Store, or **APK** for direct distribution.
3. Select your release keystore and choose `release` build variant.
4. Output APK will be generated under `loopra-android-app/app/build/outputs/apk/release/`.
