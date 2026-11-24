import { apiClient } from '../../shared/api/client';
import {
  PerspectiveResponse,
  SpiritSynthesis,
  MeditationLog,
  SpiritCategory,
} from './spirit.types';

export const spiritApi = {
  // 1. Seek Granth-grounded perspective
  async seekPerspective(payload: {
    thought: string;
    category: SpiritCategory;
    traditionId: string;
    birthContext?: { moonSign?: string };
  }): Promise<PerspectiveResponse> {
    const res = await apiClient.post('/spirit/reflect', payload);
    return res.data?.data ?? res.data;
  },

  // 2. Get today's synthesis, lesson, and meditation counters
  async getTodaySynthesis(): Promise<SpiritSynthesis> {
    const res = await apiClient.get('/spirit/today');
    return res.data?.data ?? res.data;
  },

  // 3. Log a completed meditation session
  async logMeditation(payload: {
    practiceName: string;
    durationMinutes: number;
    theme?: string;
  }): Promise<MeditationLog> {
    const res = await apiClient.post('/spirit/meditation', payload);
    return res.data?.data ?? res.data;
  },

  // 4. Keep daily contemplation intention to timeline
  async keepIntention(payload: {
    intentionText: string;
    traditionTitle?: string;
    syncToCalendar?: boolean;
  }): Promise<{ id: string; intentionText: string; syncedToCalendar: boolean }> {
    const res = await apiClient.post('/spirit/intention', payload);
    return res.data?.data ?? res.data;
  },
};
