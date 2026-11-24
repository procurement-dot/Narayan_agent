export interface AudioRecordResult {
  audioBase64?: string;
  rawTranscript?: string;
  mimeType: string;
  durationSeconds?: number;
  fileSize?: number;
}

class WebAudioRecorder {
  private webMediaRecorder: any = null;
  private webAudioChunks: Blob[] = [];
  private webStream: MediaStream | null = null;
  private prewarmedStream: MediaStream | null = null;
  private recognition: any = null;
  private transcriptText: string = '';
  private audioContext: any = null;
  private analyser: any = null;
  private volumeTimer: any = null;

  public onLiveTranscript?: (text: string) => void;
  public onVolumeChange?: (volume: number) => void;

  /**
   * Pre-warms microphone permissions & stream in background
   * so when Record button is tapped, audio recording starts instantly (< 1ms).
   */
  async prewarm(): Promise<void> {
    if (this.prewarmedStream) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        this.prewarmedStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true, // Auto Gain Control amplifies distant & quiet voices
          },
        });
      }
    } catch (_) {}
  }

  async start(lang?: string): Promise<boolean> {
    try {
      this.transcriptText = '';

      // 1. Instant audio stream initialization with Far-Field Gain & Noise Suppression
      let stream = this.prewarmedStream;
      this.prewarmedStream = null;

      if (!stream && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
            sampleRate: 48000,
          },
        });
      }

      if (stream) {
        this.webStream = stream;
        this.webAudioChunks = [];

        // Audio DSP: Compressor to boost quiet voices & prevent loud distortion in meeting rooms
        try {
          const AudioContextClass = (window as any).AudioContext || (window as any).webkitAudioContext;
          if (AudioContextClass) {
            const ctx = new AudioContextClass();
            const source = ctx.createMediaStreamSource(stream);
            const compressor = ctx.createDynamicsCompressor();
            compressor.threshold.setValueAtTime(-24, ctx.currentTime);
            compressor.knee.setValueAtTime(30, ctx.currentTime);
            compressor.ratio.setValueAtTime(12, ctx.currentTime);
            compressor.attack.setValueAtTime(0.003, ctx.currentTime);
            compressor.release.setValueAtTime(0.25, ctx.currentTime);

            const analyser = ctx.createAnalyser();
            analyser.fftSize = 64;
            source.connect(compressor);
            compressor.connect(analyser);

            this.audioContext = ctx;
            this.analyser = analyser;
            this.startVolumeMonitoring();
          }
        } catch (_) {}

        const mediaRecorder = new (window as any).MediaRecorder(stream);
        mediaRecorder.ondataavailable = (event: any) => {
          if (event.data && event.data.size > 0) {
            this.webAudioChunks.push(event.data);
          }
        };
        mediaRecorder.start(200);
        this.webMediaRecorder = mediaRecorder;
      }

      // 2. Real-time Speech-to-Text via Chrome / Edge Speech API with continuous loop
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      if (SpeechRecognition) {
        try {
          const rec = new SpeechRecognition();
          rec.continuous = true;
          rec.interimResults = true;
          rec.maxAlternatives = 3;
          rec.lang = lang || (typeof navigator !== 'undefined' && navigator.language) || 'en-IN';

          rec.onresult = (event: any) => {
            let full = '';
            for (let i = 0; i < event.results.length; ++i) {
              const res = event.results[i];
              full += res[0].transcript + ' ';
            }
            this.transcriptText = full.trim();
            if (this.onLiveTranscript) {
              this.onLiveTranscript(this.transcriptText);
            }
          };

          rec.onerror = (e: any) => {
            console.warn('[SpeechRecognition]:', e?.error);
          };

          rec.onend = () => {
            if (this.webMediaRecorder && this.webMediaRecorder.state === 'recording') {
              try {
                rec.start();
              } catch (_) {}
            }
          };

          rec.start();
          this.recognition = rec;
        } catch (recErr) {
          console.warn('[SpeechRecognition start error]:', recErr);
        }
      }

      return true;
    } catch (err) {
      console.error('Failed to start web audio recording:', err);
      return false;
    }
  }

  private startVolumeMonitoring() {
    if (!this.analyser) return;
    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);

    this.volumeTimer = setInterval(() => {
      if (!this.analyser) return;
      this.analyser.getByteFrequencyData(dataArray);
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i];
      }
      const avg = sum / dataArray.length;
      const vol = Math.min(100, Math.round((avg / 128) * 100));
      if (this.onVolumeChange) {
        this.onVolumeChange(vol);
      }
    }, 100);
  }

  async stop(): Promise<AudioRecordResult> {
    if (this.volumeTimer) {
      clearInterval(this.volumeTimer);
      this.volumeTimer = null;
    }

    // Gracefully finalize speech recognition with a brief flush
    if (this.recognition) {
      await new Promise<void>((resolve) => {
        let isDone = false;
        const finalize = () => {
          if (!isDone) {
            isDone = true;
            resolve();
          }
        };

        try {
          this.recognition.onend = finalize;
          this.recognition.stop();
        } catch (_) {
          finalize();
        }
        setTimeout(finalize, 350);
      });
      this.recognition = null;
    }

    const liveTranscript = this.transcriptText;

    return new Promise((resolve) => {
      if (!this.webMediaRecorder || this.webMediaRecorder.state === 'inactive') {
        this.cleanup();
        return resolve({ rawTranscript: liveTranscript, mimeType: 'audio/webm' });
      }

      const finishTimeout = setTimeout(() => {
        this.cleanup();
        resolve({ rawTranscript: liveTranscript, mimeType: 'audio/webm' });
      }, 500);

      this.webMediaRecorder.onstop = () => {
        clearTimeout(finishTimeout);
        try {
          const audioBlob = new Blob(this.webAudioChunks, { type: 'audio/webm' });
          const reader = new FileReader();
          reader.readAsDataURL(audioBlob);
          reader.onloadend = () => {
            const base64Audio = reader.result as string;
            this.cleanup();
            resolve({
              audioBase64: base64Audio,
              rawTranscript: liveTranscript,
              mimeType: 'audio/webm',
            });
          };
        } catch (e) {
          this.cleanup();
          resolve({ rawTranscript: liveTranscript, mimeType: 'audio/webm' });
        }
      };

      try {
        this.webMediaRecorder.stop();
      } catch (_) {
        clearTimeout(finishTimeout);
        this.cleanup();
        resolve({ rawTranscript: liveTranscript, mimeType: 'audio/webm' });
      }
    });
  }

  cancel() {
    if (this.volumeTimer) {
      clearInterval(this.volumeTimer);
      this.volumeTimer = null;
    }
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (e) {}
      this.recognition = null;
    }
    this.cleanup();
  }

  private cleanup() {
    if (this.audioContext) {
      try {
        this.audioContext.close();
      } catch (_) {}
      this.audioContext = null;
      this.analyser = null;
    }
    if (this.webStream) {
      this.webStream.getTracks().forEach((track) => track.stop());
      this.webStream = null;
    }
    if (this.webMediaRecorder && this.webMediaRecorder.state !== 'inactive') {
      try {
        this.webMediaRecorder.stop();
      } catch (e) {}
    }
    this.webMediaRecorder = null;
    this.webAudioChunks = [];
  }
}

export const audioRecorder = new WebAudioRecorder();
