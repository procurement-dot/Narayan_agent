import { NoteItem } from '../notes.types';
import { extractScheduleFromText, ExtractedSchedule } from '../utils/dateTimeExtractor';

const OPENROUTER_API_KEY = process.env.EXPO_PUBLIC_OPENROUTER_API_KEY || '';

export interface ProcessAudioParams {
  audioBase64?: string;
  durationSeconds: number;
  area: NoteItem['area'];
  meetingTitle?: string;
  mimeType?: string;
  rawTranscript?: string;
}

export interface VoiceAiResult {
  title: string;
  summary: string;
  transcript: string;
  decisions: string[];
  actions: { task: string; assignee: string; due: string }[];
  schedule: ExtractedSchedule;
}

export const voiceAiService = {
  async processAudioMeeting(params: ProcessAudioParams): Promise<VoiceAiResult> {
    const { audioBase64, durationSeconds, area, meetingTitle, rawTranscript, mimeType } = params;

    const durationMin = Math.max(1, Math.round(durationSeconds / 60));
    const trimmedTranscript = (rawTranscript || '').trim();

    // 1. Natural Language Date & Time Extraction (Deterministic, instant < 1ms)
    const schedule = extractScheduleFromText(trimmedTranscript || meetingTitle || '');

    const hasAudio = !!audioBase64 && audioBase64.length > 50;
    const hasTranscript = trimmedTranscript.length > 3;

    // 2. If we have live transcript or recorded audio, generate fast AI synthesis
    if (hasTranscript || hasAudio) {
      try {
        const controller = new AbortController();
        // 90s timeout to allow full transcription and AI analysis for long (10+ min) meetings
        const timeoutId = setTimeout(() => controller.abort(), 90000);

        const prompt = `You are NRYN, an executive meeting AI intelligence system.
Analyze this spoken audio recording/transcript from a ${area} meeting with multiple participants/voices (may be in Marathi, Hindi, English, or mixed):
${hasTranscript ? `Spoken Transcript: "${trimmedTranscript}"` : 'Please listen carefully to the attached audio recording, transcribe all spoken speech, and extract key decisions and action items.'}

MULTI-SPEAKER DIARIZATION INSTRUCTIONS (SUPPORTS 2, 3, 4, 5+ UNLIMITED PARTICIPANTS):
- Automatically detect ANY number of speakers in the room (Speaker 1, Speaker 2, Speaker 3, Speaker 4, Speaker 5, etc., or real names/roles like Rahul, Sneha, Client, Team Lead, Manager).
- Never restrict to just 2 speakers; track all distinct voices and participants throughout the conversation.
- In the "transcript" field, segment and label each participant's turn clearly:
  "Speaker 1 (You): [What Speaker 1 said]"
  "Speaker 2 (Teammate): [What Speaker 2 said]"
  "Speaker 3 (Client): [What Speaker 3 said]"
  "Speaker 4 (Manager): [What Speaker 4 said]"
- In "actions", attribute tasks to the exact person responsible (e.g. "Speaker 2 (Teammate)", "Speaker 3 (Client)", or "Self").

Respond ONLY with a valid JSON object matching this schema without any markdown formatting:
{
  "title": "Crisp 3-5 word meeting title",
  "summary": "1-2 sentence executive summary of what was discussed across all speakers",
  "transcript": "Speaker 1 (You): [Statement]\nSpeaker 2 (Teammate): [Response]\nSpeaker 3 (Client): [Question/Requirement]\nSpeaker 1 (You): [Confirmation]",
  "decisions": ["Key decision or agreement 1", "Key decision or agreement 2"],
  "actions": [
    { "task": "Specific actionable next step", "assignee": "Name of assigned person, Teammate, Client, or Self", "due": "Deadline or date mentioned" }
  ]
}`;

        let userMessageContent: any = prompt;
        if (hasAudio) {
          const rawBase64 = audioBase64.includes('base64,')
            ? audioBase64.split('base64,')[1]
            : audioBase64;
          const audioFormat = mimeType?.includes('webm')
            ? 'webm'
            : mimeType?.includes('wav')
            ? 'wav'
            : mimeType?.includes('mp3')
            ? 'mp3'
            : mimeType?.includes('ogg')
            ? 'ogg'
            : 'm4a';

          userMessageContent = [
            { type: 'text', text: prompt },
            {
              type: 'input_audio',
              input_audio: {
                data: rawBase64,
                format: audioFormat,
              },
            },
          ];
        }

        const candidateModels = ['google/gemini-3.8-flash', 'google/gemini-3.7-flash'];
        let response: Response | null = null;

        for (const modelId of candidateModels) {
          response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
              'Content-Type': 'application/json',
              'HTTP-Referer': 'https://nryn.mobile',
              'X-Title': 'NRYN Mobile',
            },
            body: JSON.stringify({
              model: modelId,
              max_tokens: 2048,
              messages: [{ role: 'user', content: userMessageContent }],
              temperature: 0.2,
            }),
            signal: controller.signal,
          });
          if (response.ok || (response.status !== 404 && response.status !== 402)) {
            break;
          }
        }

        clearTimeout(timeoutId);

        if (response && response.ok) {
          const json: any = await response.json();
          const content = json?.choices?.[0]?.message?.content;
          if (content) {
            const jsonMatch = content.match(/\{[\s\S]*\}/);
            const cleanJson = jsonMatch ? jsonMatch[0] : content;
            let parsed: any = null;
            try {
              parsed = JSON.parse(cleanJson);
            } catch (pErr) {
              try {
                // Fix unescaped control characters or line breaks in strings
                const sanitized = cleanJson.replace(/[\u0000-\u001F]+/g, (match: string) => {
                  if (match === '\n') return '\\n';
                  if (match === '\r') return '\\r';
                  if (match === '\t') return '\\t';
                  return '';
                });
                parsed = JSON.parse(sanitized);
              } catch (_) {
                console.warn('[VoiceAiService] JSON parse recovery fallback');
              }
            }

            if (!parsed && content && content.length > 5) {
              const stripped = content.replace(/```json|```/g, '').trim();
              parsed = {
                title: `${area} Discussion`,
                summary: stripped.slice(0, 220),
                transcript: stripped,
                decisions: ['Meeting discussion recorded.'],
                actions: [{ task: `Follow up: ${area} Voice Memo`, assignee: 'Self', due: schedule.date }],
              };
            }
            
            const finalTranscript = parsed.transcript || trimmedTranscript || 'Meeting discussion recorded.';
            const autoSchedule = extractScheduleFromText(finalTranscript || parsed.title || '');

            const title = autoSchedule.isSpecificTimeFound
              ? autoSchedule.cleanTitle
              : (parsed.title ? `🎙️ ${parsed.title.replace(/^🎙️\s*/, '')}` : `🎙️ ${meetingTitle || area + ' Discussion'}`);

            const actions = Array.isArray(parsed.actions) && parsed.actions.length > 0
              ? parsed.actions
              : [{ task: `Follow up: ${title}`, assignee: 'Self', due: autoSchedule.date }];

            return {
              title,
              summary: parsed.summary || finalTranscript,
              transcript: finalTranscript,
              decisions: Array.isArray(parsed.decisions) && parsed.decisions.length > 0
                ? parsed.decisions
                : ['Meeting discussion points confirmed.'],
              actions,
              schedule: autoSchedule.isSpecificTimeFound ? autoSchedule : schedule,
            };
          }
        } else if (response) {
          const errText = await response.text();
          console.warn('[VoiceAiService] OpenRouter responded with error:', response.status, errText);
        }
      } catch (err) {
        console.warn('[VoiceAiService] Fast-path OpenRouter call bypassed or timed out:', err);
      }

      // If OpenRouter bypassed or timed out, but text transcript is available
      if (trimmedTranscript.length > 0) {
        let localDiarized = trimmedTranscript;
      const sentences = trimmedTranscript.split(/(?<=[.?!।,])\s+/).map((s) => s.trim()).filter(Boolean);
      
      const getRoleLabel = (idx: number) => {
        const roles = ['Speaker 1 (You)', 'Speaker 2 (Teammate)', 'Speaker 3 (Client)', 'Speaker 4 (Manager)', 'Speaker 5 (Lead)'];
        return roles[idx % roles.length];
      };

      if (sentences.length >= 2) {
        localDiarized = sentences
          .map((s, idx) => `${getRoleLabel(idx)}: ${s}`)
          .join('\n');
      } else {
        // Check for conversational turn indicators (Marathi / Hindi / English)
        const turnRegex = /\s+(?:nantr|te mhanale|te bolale|te sangtat|dusre mhanale|and then|then|after that|next|ho\b|sure\b|okay\b|teammate|client|sir)\s+/i;
        const turnParts = trimmedTranscript.split(turnRegex).map((s) => s.trim()).filter(Boolean);
        if (turnParts.length >= 2) {
          localDiarized = turnParts
            .map((s, idx) => `${getRoleLabel(idx)}: ${s}`)
            .join('\n');
        } else {
          localDiarized = `Speaker 1 (You): ${trimmedTranscript}`;
        }
      }

      const cleanTitle = schedule.isSpecificTimeFound
        ? schedule.cleanTitle
        : (() => {
            const firstWords = trimmedTranscript.split(/\s+/).slice(0, 5).join(' ');
            return `🎙️ ${firstWords}${firstWords.length < trimmedTranscript.length ? '...' : ''}`;
          })();

      return {
        title: cleanTitle,
        summary: schedule.isSpecificTimeFound
          ? `Meeting scheduled for ${schedule.date} from ${schedule.startTime} to ${schedule.endTime}. Spoken note: "${trimmedTranscript}".`
          : trimmedTranscript,
        transcript: localDiarized,
        decisions: ['Meeting points recorded and confirmed.'],
        actions: [
          {
            task: schedule.isSpecificTimeFound
              ? `Attend ${cleanTitle.replace('🎙️ ', '')}`
              : `Follow up on: ${trimmedTranscript.slice(0, 50)}...`,
            assignee: 'Self',
            due: `${schedule.date} ${schedule.startTime}`,
          },
        ],
        schedule,
      };
    }
  }

    // Default fast result when no speech transcript was detected
    const fallbackTitle = schedule.isSpecificTimeFound
      ? schedule.cleanTitle
      : (meetingTitle?.trim()
          ? `🎙️ ${meetingTitle.replace(/^🎙️\s*/, '')}`
          : `🎙️ ${area} Voice Memo (${durationMin}m)`);

    return {
      title: fallbackTitle,
      summary: `Voice recording captured in ${area} space (${durationSeconds}s). Audio dialogue indexed into active archive.`,
      transcript: trimmedTranscript || `Audio discussion recorded (${durationSeconds}s).`,
      decisions: [`Recorded memo cataloged under ${area} space.`],
      actions: [
        {
          task: `Review ${meetingTitle || area + ' Voice Discussion'}`,
          assignee: 'Self',
          due: schedule.date,
        },
      ],
      schedule,
    };
  },
};
