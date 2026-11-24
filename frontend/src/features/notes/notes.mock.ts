import { NoteItem } from './notes.types';

export const INITIAL_NOTES: NoteItem[] = [
  {
    id: 'note-v-1600',
    title: '🎙️ Multi-Stakeholder Meeting',
    body: 'Executive meeting scheduled for today at 04:00 PM with project team and client. Discussion points and multi-speaker dialogue synced with calendar.',
    area: 'Work',
    date: 'Just now',
    duration_seconds: 180,
    source: 'Multi-Voice Note',
    source_type: 'voice_meeting',
    is_pinned: true,
    transcript:
      'Speaker 1 (You): Today 4 pm meeting madhe project deliverables ani client timeline finalize karu.\nSpeaker 2 (Teammate): Ho, mi presentation deck and financial metrics ready thevle ahet.\nSpeaker 3 (Client): Please ensure the deployment architecture and API security report are covered.\nSpeaker 1 (You): Sure, 4:00 PM la he sarva points cover karun sign-off gheu.',
    mom_data: {
      summary: 'Cross-functional review with team and client confirmed for today at 04:00 PM. Presentation deck, financial metrics, and API security architecture ready for sign-off.',
      decisions: [
        'Meeting confirmed for 04:00 PM today.',
        'Presentation deck and financial metrics signed off by teammate.',
        'API security architecture review added to today\'s 4 PM agenda.',
      ],
      actions: [
        {
          task: 'Attend 04:00 PM Meeting Discussion',
          assignee: 'Speaker 1 (You)',
          due: 'Today 04:00 PM',
        },
        {
          task: 'Present financial metrics deck',
          assignee: 'Speaker 2 (Teammate)',
          due: 'Today 04:00 PM',
        },
        {
          task: 'Review API security sign-off document',
          assignee: 'Speaker 3 (Client)',
          due: 'Today 04:30 PM',
        },
      ],
    },
  },
];
