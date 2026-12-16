export type SpiritTab = 'mind' | 'lesson' | 'meditate';

export type SpiritCategory = 'spiritual' | 'astro';

export interface Tradition {
  id: string;
  name: string;
  category: SpiritCategory;
  granth: string;
  subtitle: string;
  icon: string;
  description: string;
}

export interface PerspectiveResponse {
  category: SpiritCategory;
  traditionId: string;
  sourceTitle: string;
  authorOrSage: string;
  sutraOrVerse: string;
  insight: string;
  practiceOrRemedy: string;
  contemplationPrompt: string;
}

export interface StillnessPractice {
  id: string;
  name: string;
  duration: string;
  desc: string;
  guide: string;
  theme: string;
}

export interface MeditationLog {
  id: string;
  userId: string;
  practiceName: string;
  durationMinutes: number;
  theme?: string;
  completedAt: string;
}

export interface DailyLesson {
  title: string;
  body: string;
  prompt: string;
  tradition: string;
  source: string;
}

export interface SpiritSynthesis {
  todayLesson: DailyLesson;
  totalMinutesMeditated: number;
  totalSessions: number;
  streakDays: number;
  recentSessions: MeditationLog[];
}
