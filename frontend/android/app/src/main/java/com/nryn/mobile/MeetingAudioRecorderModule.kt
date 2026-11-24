package com.nryn.mobile

import android.media.MediaRecorder
import android.os.Build
import android.util.Base64
import com.facebook.react.bridge.*
import java.io.File

class MeetingAudioRecorderModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    private var mediaRecorder: MediaRecorder? = null
    private var currentAudioFile: File? = null
    private var isRecording = false
    private var startTimeMillis: Long = 0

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
                recorder.setAudioSamplingRate(44100)
                recorder.setAudioEncodingBitRate(128000)
                recorder.setOutputFile(audioFile.absolutePath)

                recorder.prepare()
                recorder.start()
                mediaRecorder = recorder

                promise.resolve(true)
            } catch (e: Exception) {
                isRecording = false
                try {
                    mediaRecorder?.release()
                } catch (ignored: Exception) {}
                mediaRecorder = null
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

                try {
                    mediaRecorder?.stop()
                    mediaRecorder?.release()
                } catch (ignored: Exception) {}
                mediaRecorder = null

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

    private fun stopInternal() {
        isRecording = false
        try {
            mediaRecorder?.stop()
            mediaRecorder?.release()
        } catch (ignored: Exception) {}
        mediaRecorder = null
        try {
            currentAudioFile?.delete()
        } catch (ignored: Exception) {}
        currentAudioFile = null
    }
}
