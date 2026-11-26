package com.nryn.mobile

import android.content.Context
import android.content.Intent
import android.media.MediaRecorder
import android.os.Build
import android.os.PowerManager
import android.util.Base64
import com.facebook.react.bridge.*
import java.io.File

class MeetingAudioRecorderModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    private var mediaRecorder: MediaRecorder? = null
    private var currentAudioFile: File? = null
    private var isRecording = false
    private var startTimeMillis: Long = 0
    private var localWakeLock: PowerManager.WakeLock? = null

    override fun getName(): String = "MeetingAudioRecorder"

    @ReactMethod
    fun startRecording(promise: Promise) {
        UiThreadUtil.runOnUiThread {
            try {
                if (isRecording) {
                    stopInternal()
                }

                isRecording = true
                startTimeMillis = System.currentTimeMillis()

                // 1. Start Android Foreground Service for persistent recording across screen off / lock
                try {
                    val serviceIntent = Intent(reactApplicationContext, MeetingRecordingService::class.java).apply {
                        action = MeetingRecordingService.ACTION_START
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        reactApplicationContext.startForegroundService(serviceIntent)
                    } else {
                        reactApplicationContext.startService(serviceIntent)
                    }
                } catch (e: Exception) {
                    e.printStackTrace()
                }

                // 2. Local WakeLock dual-protection
                try {
                    val powerManager = reactApplicationContext.getSystemService(Context.POWER_SERVICE) as PowerManager
                    if (localWakeLock == null) {
                        localWakeLock = powerManager.newWakeLock(
                            PowerManager.PARTIAL_WAKE_LOCK,
                            "NRYN:LocalRecorderWakeLock"
                        ).apply {
                            setReferenceCounted(false)
                            acquire(2 * 60 * 60 * 1000L) // 2 hours
                        }
                    }
                } catch (e: Exception) {
                    e.printStackTrace()
                }

                val cacheDir = reactApplicationContext.cacheDir
                val audioFile = File(cacheDir, "meeting_recording_${System.currentTimeMillis()}.m4a")
                currentAudioFile = audioFile

                val recorder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    MediaRecorder(reactApplicationContext)
                } else {
                    @Suppress("DEPRECATION")
                    MediaRecorder()
                }

                // AudioSource.MIC works on 100% of Android phones with exclusive hardware mic access
                recorder.setAudioSource(MediaRecorder.AudioSource.MIC)
                recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
                recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
                recorder.setAudioChannels(1) // Mono: Speech-optimized
                recorder.setAudioSamplingRate(16000) // 16kHz speech standard for high-accuracy Whisper & Gemini AI
                recorder.setAudioEncodingBitRate(32000) // 32kbps: 4x lighter file size, uploads in seconds
                recorder.setOutputFile(audioFile.absolutePath)

                recorder.prepare()
                recorder.start()
                mediaRecorder = recorder

                promise.resolve(true)
            } catch (e: Exception) {
                isRecording = false
                stopInternal()
                promise.resolve(false)
            }
        }
    }

    @ReactMethod
    fun stopRecording(promise: Promise) {
        UiThreadUtil.runOnUiThread {
            try {
                isRecording = false
                val durationSeconds = ((System.currentTimeMillis() - startTimeMillis) / 1000.0).coerceAtLeast(1.0)

                // Stop recorder
                try {
                    mediaRecorder?.stop()
                    mediaRecorder?.release()
                } catch (ignored: Exception) {}
                mediaRecorder = null

                // Stop foreground service and release WakeLocks
                stopServiceAndWakeLock()

                var base64Audio = ""
                val file = currentAudioFile
                val fileSize = file?.length() ?: 0L

                if (file != null && file.exists() && fileSize > 0) {
                    val bytes = file.readBytes()
                    if (bytes.isNotEmpty()) {
                        base64Audio = "data:audio/m4a;base64," + Base64.encodeToString(bytes, Base64.NO_WRAP)
                    }
                }

                val result = Arguments.createMap().apply {
                    putString("audioBase64", base64Audio)
                    putString("mimeType", "audio/m4a")
                    putDouble("durationSeconds", durationSeconds)
                    putDouble("fileSize", fileSize.toDouble())
                }

                promise.resolve(result)
            } catch (e: Exception) {
                stopServiceAndWakeLock()
                val errResult = Arguments.createMap().apply {
                    putString("audioBase64", "")
                    putString("mimeType", "audio/m4a")
                    putDouble("durationSeconds", 1.0)
                    putDouble("fileSize", 0.0)
                }
                promise.resolve(errResult)
            }
        }
    }

    @ReactMethod
    fun cancelRecording(promise: Promise) {
        UiThreadUtil.runOnUiThread {
            stopInternal()
            promise.resolve(true)
        }
    }

    private fun stopServiceAndWakeLock() {
        try {
            val serviceIntent = Intent(reactApplicationContext, MeetingRecordingService::class.java).apply {
                action = MeetingRecordingService.ACTION_STOP
            }
            reactApplicationContext.startService(serviceIntent)
        } catch (e: Exception) {
            e.printStackTrace()
        }

        try {
            if (localWakeLock?.isHeld == true) {
                localWakeLock?.release()
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
        localWakeLock = null
    }

    private fun stopInternal() {
        isRecording = false
        try {
            mediaRecorder?.stop()
            mediaRecorder?.release()
        } catch (ignored: Exception) {}
        mediaRecorder = null

        stopServiceAndWakeLock()

        try {
            currentAudioFile?.delete()
        } catch (ignored: Exception) {}
        currentAudioFile = null
    }
}
