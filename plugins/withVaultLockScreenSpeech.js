const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withDangerousMod,
} = require('expo/config-plugins');

const KOTLIN_SOURCE = `package com.vault.lifetracker

import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import expo.modules.notifications.notifications.model.Notification
import expo.modules.notifications.service.NotificationsService
import java.util.Locale

/**
 * Native Android notification receiver that extends Expo's NotificationsService
 * so VAULT reminders vibrate reliably with ALARM usage and (when "Read Alerts Aloud"
 * is enabled) speak automatically via on-device TextToSpeech even when locked/closed.
 */
class VaultNotificationsService : NotificationsService() {
  override fun onPresentNotification(context: Context, intent: Intent) {
    super.onPresentNotification(context, intent)

    try {
      @Suppress("DEPRECATION")
      val notification = intent.extras?.getParcelable<Notification>(NOTIFICATION_KEY) ?: return
      val content = notification.notificationRequest.content
      val data = content.body ?: return

      val alertMode = data.optString("alertMode", "both")
      val dedupeKey = data.optString("reminderId", "").ifBlank {
        content.title ?: "vault_reminder"
      }

      if (alertMode != "alarm") {
        VaultAlarmVibrator.pulse(context.applicationContext, dedupeKey)
      }

      if (!data.optBoolean("speakAlerts", false)) return

      val voiceText = data.optString("voiceText", "").ifBlank {
        listOfNotNull(content.title, content.text)
          .map { it.trim() }
          .filter { it.isNotEmpty() }
          .joinToString(". ")
      }
      if (voiceText.isBlank()) return

      val voiceId = data.optString("voiceId", "")
      val speechDedupeKey = data.optString("reminderId", "").ifBlank { voiceText }
      VaultLockScreenSpeaker.speak(context.applicationContext, voiceText, voiceId, speechDedupeKey)
    } catch (_: Throwable) {
      // Never interfere with notification delivery if TTS or vibrator is unavailable.
    }
  }
}

private object VaultAlarmVibrator {
  private const val DEDUPE_MS = 2000L
  private var lastKey: String = ""
  private var lastAt: Long = 0L

  @Synchronized
  fun pulse(appContext: Context, dedupeKey: String) {
    val now = System.currentTimeMillis()
    if (dedupeKey == lastKey && now - lastAt < DEDUPE_MS) return
    lastKey = dedupeKey
    lastAt = now

    try {
      val vibrator: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val vm = appContext.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
        vm?.defaultVibrator
      } else {
        @Suppress("DEPRECATION")
        appContext.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
      }
      if (vibrator == null || !vibrator.hasVibrator()) return

      val pattern = longArrayOf(0L, 480L, 180L, 480L)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val effect = VibrationEffect.createWaveform(pattern, -1)
        val attrs = AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_ALARM)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build()
        @Suppress("DEPRECATION")
        vibrator.vibrate(effect, attrs)
      } else {
        @Suppress("DEPRECATION")
        vibrator.vibrate(pattern, -1)
      }
    } catch (_: Throwable) {
      // Ignore on devices without vibrator support
    }
  }
}

private object VaultLockScreenSpeaker {
  private const val DEDUPE_MS = 3000L
  private var lastKey: String = ""
  private var lastAt: Long = 0L

  @Synchronized
  fun speak(appContext: Context, text: String, preferredVoiceId: String, dedupeKey: String) {
    val now = System.currentTimeMillis()
    if (dedupeKey == lastKey && now - lastAt < DEDUPE_MS) return
    lastKey = dedupeKey
    lastAt = now

    var wakeLock: PowerManager.WakeLock? = null
    try {
      val pm = appContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
      wakeLock = pm?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "vault:AlertSpeechWakeLock")
      wakeLock?.setReferenceCounted(false)
      wakeLock?.acquire(10_000L)
    } catch (_: Throwable) {
      wakeLock = null
    }

    val releaseWakeLock = {
      try {
        if (wakeLock?.isHeld == true) wakeLock?.release()
      } catch (_: Throwable) {}
    }

    var ttsRef: TextToSpeech? = null
    ttsRef = TextToSpeech(appContext) { status ->
      val engine = ttsRef ?: run {
        releaseWakeLock()
        return@TextToSpeech
      }
      if (status != TextToSpeech.SUCCESS) {
        try {
          engine.shutdown()
        } catch (_: Throwable) {}
        releaseWakeLock()
        return@TextToSpeech
      }

      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
          val attrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build()
          engine.setAudioAttributes(attrs)
        }

        val isDevanagari = text.any { it in '\\u0900'..'\\u097F' }
        engine.language = if (isDevanagari) {
          Locale.Builder().setLanguage("ne").setRegion("NP").build()
        } else {
          Locale.UK
        }
        engine.setSpeechRate(1.0f)
        engine.setPitch(1.06f)

        val pickedVoice = if (preferredVoiceId.isNotBlank()) {
          engine.voices?.firstOrNull { it.name == preferredVoiceId }
        } else {
          val targetLang = if (isDevanagari) "ne" else "en"
          engine.voices?.firstOrNull { v ->
            v.locale?.language?.equals(targetLang, ignoreCase = true) == true &&
              !v.isNetworkConnectionRequired &&
              !v.name.contains("sfg", ignoreCase = true) &&
              !v.name.endsWith("-language", ignoreCase = true)
          }
        }
        pickedVoice?.let { engine.voice = it }

        val utteranceId = "vault_\${System.currentTimeMillis()}"
        engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
          override fun onStart(id: String?) {}
          override fun onDone(id: String?) {
            try {
              engine.shutdown()
            } catch (_: Throwable) {}
            releaseWakeLock()
          }
          @Deprecated("Deprecated in Java")
          override fun onError(id: String?) {
            try {
              engine.shutdown()
            } catch (_: Throwable) {}
            releaseWakeLock()
          }
        })

        val params = Bundle().apply {
          putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f)
        }
        engine.speak(text.take(400), TextToSpeech.QUEUE_FLUSH, params, utteranceId)
      } catch (_: Throwable) {
        try {
          engine.shutdown()
        } catch (_: Throwable) {}
        releaseWakeLock()
      }
    }
  }
}
`;

function withVaultLockScreenSpeech(config) {
  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const targetDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        'com',
        'vault',
        'lifetracker'
      );
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(
        path.join(targetDir, 'VaultNotificationsService.kt'),
        KOTLIN_SOURCE,
        'utf8'
      );
      return modConfig;
    },
  ]);

  config = withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest;
    manifest['uses-permission'] = manifest['uses-permission'] || [];
    const wakeLockPerm = 'android.permission.WAKE_LOCK';
    if (
      !manifest['uses-permission'].some(
        (p) => p.$ && p.$['android:name'] === wakeLockPerm
      )
    ) {
      manifest['uses-permission'].push({ $: { 'android:name': wakeLockPerm } });
    }

    const app = manifest.application?.[0];
    if (!app) return modConfig;
    app.receiver = app.receiver || [];

    const receiverName = '.VaultNotificationsService';
    const alreadyExists = app.receiver.some(
      (r) => r.$ && r.$['android:name'] === receiverName
    );
    if (!alreadyExists) {
      app.receiver.push({
        $: {
          'android:name': receiverName,
          'android:enabled': 'true',
          'android:exported': 'false',
        },
        'intent-filter': [
          {
            $: { 'android:priority': '10' },
            action: [
              { $: { 'android:name': 'expo.modules.notifications.NOTIFICATION_EVENT' } },
              { $: { 'android:name': 'android.intent.action.BOOT_COMPLETED' } },
              { $: { 'android:name': 'android.intent.action.REBOOT' } },
              { $: { 'android:name': 'android.intent.action.QUICKBOOT_POWERON' } },
              { $: { 'android:name': 'com.htc.intent.action.QUICKBOOT_POWERON' } },
              { $: { 'android:name': 'android.intent.action.MY_PACKAGE_REPLACED' } },
            ],
          },
        ],
      });
    }
    return modConfig;
  });

  return config;
}

module.exports = withVaultLockScreenSpeech;
