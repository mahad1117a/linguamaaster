import { APP_VERSION } from '../constants/version';
import type { KotlinSourceFile } from './kotlinBlueprint';

export function buildAndroidApkWrapperFiles(appUrl: string): KotlinSourceFile[] {
  const safeUrl =
    appUrl && /^https?:\/\//i.test(appUrl)
      ? appUrl.replace(/"/g, '')
      : 'https://ais-pre-y6pj3sct6jgf5i2a5yms4b-991338881939.asia-southeast1.run.app';

  return [
    {
      path: 'settings.gradle.kts',
      module: 'root',
      description: 'Gradle settings for LinguaMaster Android WebView APK Wrapper.',
      content: `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "LinguaMasterAPK"
include(":app")
`,
    },
    {
      path: 'build.gradle.kts',
      module: 'root',
      description: 'Top-level Gradle plugins configuration for Android APK build.',
      content: `plugins {
    id("com.android.application") version "8.7.2" apply false
    id("org.jetbrains.kotlin.android") version "2.0.21" apply false
}
`,
    },
    {
      path: 'gradle.properties',
      module: 'root',
      description: 'AndroidX and Gradle memory defaults.',
      content: `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`,
    },
    {
      path: 'app/build.gradle.kts',
      module: 'app',
      description: 'Android app module configuration targeting SDK 35 with WebView & Webkit support.',
      content: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.linguamaster.apk"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.linguamaster.apk"
        minSdk = 24
        targetSdk = 35
        versionCode = 401
        versionName = "${APP_VERSION}"
        buildConfigField("String", "APP_START_URL", "\\"${safeUrl}\\"")
    }

    buildFeatures {
        buildConfig = true
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.12.1")
}
`,
    },
    {
      path: 'app/src/main/AndroidManifest.xml',
      module: 'app',
      description: 'Android manifest declaring internet access, microphone recording, and main launcher activity.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />

    <application
        android:allowBackup="true"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:usesCleartextTraffic="false"
        android:theme="@style/Theme.LinguaMaster">
        <activity
            android:name=".MainActivity"
            android:configChanges="orientation|screenSize|keyboardHidden"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`,
    },
    {
      path: 'app/src/main/java/com/linguamaster/apk/MainActivity.kt',
      module: 'app',
      description: 'WebView host with IndexedDB persistence, offline caching, TTS/audio, and mic permission handling.',
      content: `package com.linguamaster.apk

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.os.Bundle
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var pendingPermissionRequest: PermissionRequest? = null

    private val micPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val req = pendingPermissionRequest
        pendingPermissionRequest = null
        if (granted) {
            req?.grant(req.resources)
        } else {
            req?.deny()
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = WebView(this)
        setContentView(webView)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = true
            mediaPlaybackRequiresUserGesture = false
            cacheMode = WebSettings.LOAD_DEFAULT
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                return false
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                val wantsAudio = request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                if (!wantsAudio) {
                    request.deny()
                    return
                }
                val hasMic = ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.RECORD_AUDIO
                ) == PackageManager.PERMISSION_GRANTED
                if (hasMic) {
                    request.grant(request.resources)
                } else {
                    pendingPermissionRequest = request
                    micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                }
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    finish()
                }
            }
        })

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState)
        } else {
            webView.loadUrl(BuildConfig.APP_START_URL)
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }
}
`,
    },
    {
      path: 'app/src/main/res/values/strings.xml',
      module: 'res',
      description: 'Android app name string resource.',
      content: `<resources>
    <string name="app_name">LinguaMaster</string>
</resources>
`,
    },
    {
      path: 'app/src/main/res/values/themes.xml',
      module: 'res',
      description: 'Clean Material/AppCompat theme matching LinguaMaster status bar colors.',
      content: `<resources>
    <style name="Theme.LinguaMaster" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="android:statusBarColor">#0F294A</item>
    </style>
</resources>
`,
    },
    {
      path: '.github/workflows/build-apk.yml',
      module: 'ci',
      description: 'GitHub Actions workflow to compile app-debug.apk in the cloud without local Android Studio.',
      content: `name: Build LinguaMaster APK

on:
  workflow_dispatch:
  push:
    branches: [ main, master ]

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 17
      - uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.10.2'
      - name: Assemble Debug APK
        run: gradle assembleDebug --no-daemon
      - name: Upload LinguaMaster APK
        uses: actions/upload-artifact@v4
        with:
          name: LinguaMaster-v${APP_VERSION}-debug-apk
          path: app/build/outputs/apk/debug/app-debug.apk
`,
    },
    {
      path: 'README.md',
      module: 'docs',
      description: 'Instructions to compile the installable Android .apk locally or in GitHub Actions.',
      content: `# LinguaMaster v${APP_VERSION} — Android APK Wrapper Project

This ready-to-build Gradle project wraps your LinguaMaster Academy (${safeUrl}) into an installable Android \`.apk\` with full IndexedDB persistence, offline service worker cache, Web Speech audio, and microphone recording permissions.

## Option 1: Build APK Without Android Studio (Free via GitHub Actions)
1. Create a free GitHub repository and upload the contents of this ZIP.
2. Open the **Actions** tab and run **Build LinguaMaster APK**.
3. Download \`LinguaMaster-v${APP_VERSION}-debug-apk\` from the workflow artifacts and install \`app-debug.apk\` on your Android phone.

## Option 2: Build Locally in Android Studio
1. Open this folder in Android Studio (JDK 17, Android SDK 35).
2. Wait for Gradle sync, then choose **Build -> Build Bundle(s) / APK(s) -> Build APK(s)**.
3. Copy \`app/build/outputs/apk/debug/app-debug.apk\` to your mobile phone and tap to install.

## Option 3: Instant Zero-Code APK via PWABuilder
1. Open https://www.pwabuilder.com in any browser.
2. Paste your live LinguaMaster Shared App URL and click **Start**.
3. Select **Package for stores -> Android -> Generate Package** to download a ready-to-install \`.apk\` directly.
`,
    },
  ];
}
