import { NativeModules, Platform, PermissionsAndroid } from 'react-native';

export interface AudioRecordResult {
  audioBase64?: string;
  rawTranscript?: string;
  mimeType: string;
  durationSeconds?: number;
  fileSize?: number;
}

class NativeAudioRecorder {
  public onLiveTranscript?: (text: string) => void;
  public onVolumeChange?: (volume: number) => void;

  async prewarm(): Promise<void> {}

  async start(): Promise<boolean> {
    try {
      if (Platform.OS === 'android') {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          {
            title: 'Meeting Microphone Access',
            message: 'NRYN needs access to your microphone to capture voice meetings and generate automated Minutes of Meeting (MoM).',
            buttonPositive: 'Allow',
            buttonNegative: 'Deny',
          }
        );

        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          console.warn('[MeetingAudioRecorder] RECORD_AUDIO permission was denied by user');
          return false;
        }

        // On Android 13+ (API 33+), request notification permission for the persistent recording status
        if (typeof Platform.Version === 'number' && Platform.Version >= 33) {
          try {
            await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as any);
          } catch (ignored) {}
        }

        if (NativeModules.MeetingAudioRecorder?.startRecording) {
          const started = await NativeModules.MeetingAudioRecorder.startRecording();
          return started;
        }
      }
      return false;
    } catch (err) {
      console.error('[NativeAudioRecorder] start error:', err);
      return false;
    }
  }

  async stop(): Promise<AudioRecordResult> {
    try {
      if (Platform.OS === 'android' && NativeModules.MeetingAudioRecorder?.stopRecording) {
        const result = await NativeModules.MeetingAudioRecorder.stopRecording();
        return {
          rawTranscript: '',
          audioBase64: result?.audioBase64 || undefined,
          mimeType: result?.mimeType || 'audio/m4a',
          durationSeconds: result?.durationSeconds || 1,
          fileSize: result?.fileSize || 0,
        };
      }
      return { rawTranscript: '', mimeType: 'audio/m4a' };
    } catch (err) {
      console.error('[NativeAudioRecorder] stop error:', err);
      return { rawTranscript: '', mimeType: 'audio/m4a' };
    }
  }

  cancel() {
    try {
      if (Platform.OS === 'android' && NativeModules.MeetingAudioRecorder?.cancelRecording) {
        NativeModules.MeetingAudioRecorder.cancelRecording();
      }
    } catch (err) {
      console.error('[NativeAudioRecorder] cancel error:', err);
    }
  }
}

export const audioRecorder = new NativeAudioRecorder();
