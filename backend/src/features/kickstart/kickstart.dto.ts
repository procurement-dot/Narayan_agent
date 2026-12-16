import { z } from 'zod';

// ==========================================
// 1. Timeline (Daily Agenda)
// ==========================================

export const createTimelineItemSchema = z.object({
  timeSlot: z.string().min(1, 'Time slot is required (e.g. 07:00, 15:30)'),
  title: z.string().min(1, 'Title is required'),
  detail: z.string().optional().default(''),
  isEmphasized: z.boolean().optional().default(false),
});

export const updateTimelineItemSchema = z.object({
  timeSlot: z.string().optional(),
  title: z.string().optional(),
  detail: z.string().optional(),
  isEmphasized: z.boolean().optional(),
  isCompleted: z.boolean().optional(),
});

export interface TimelineItemDto {
  id: string;
  timeSlot: string;
  title: string;
  detail?: string;
  isEmphasized: boolean;
  isCompleted: boolean;
  orderIndex: number;
  createdAt?: string;
}

// ==========================================
// 2. Weather & Air Quality
// ==========================================

export interface HourlyWeatherPointDto {
  time: string;
  condition: string;
  tempC: number;
  rainChancePct?: number;
  humidityPct?: number;
  aqi?: number;
  isRadar?: boolean;
}

export interface WeatherDto {
  id: string;
  city: string;
  tempC: number;
  highTempC: number;
  lowTempC: number;
  condition: string;
  humidityPct: number;
  aqi: number;
  aqiStatus: string;
  runningOutlook: string;
  hourly?: HourlyWeatherPointDto[];
  updatedAt?: string;
}

// ==========================================
// 3. News & Headlines
// ==========================================

export interface NewsItemDto {
  id: string;
  orderNum: string;
  category: string;
  title: string;
  detail: string;
  sourceName: string;
  publishedAt?: string;
  url?: string;
  imageUrl?: string;
  imageCaption?: string;
}

export const curateNewsSchema = z.object({
  topics: z.array(z.string()).min(1, 'At least one topic is required'),
});

export type CurateNewsInput = z.infer<typeof curateNewsSchema>;

// ==========================================
// 4. Astro & Mindset Reflection
// ==========================================

export interface AstroDto {
  id: string;
  orderNum: string;
  title: string;
  detail: string;
  perspective: string;
  todayFocus: string;
  monthlyOutlook: string;
  moonPhase: string;
  date: string;
}

// ==========================================
// 5. Audio Brief
// ==========================================

export interface AudioBriefDto {
  id: string;
  title: string;
  summary: string;
  durationSeconds: number;
  audioUrl: string;
  createdAt?: string;
}

// ==========================================
// 6. Today Executive Brief Synthesis
// ==========================================

export interface KickstartTodayDto {
  audioBrief: AudioBriefDto;
  timeline: TimelineItemDto[];
  weather: WeatherDto;
  news: NewsItemDto[];
  astro: AstroDto[];
}

// ==========================================
// 7. Horoscope & Astro Intelligence Synthesis
// ==========================================

export const traditionalYogaSchema = z.object({
  id: z.string(),
  yogaName: z.string(),
  category: z.enum(['travel', 'career', 'wealth', 'life', 'timing']),
  housePlacement: z.string(),
  patrikaVerdict: z.string(),
  aiSynthesisInsight: z.string(),
  isStrong: z.boolean(),
});

export const uploadedBirthchartSchema = z.object({
  fileName: z.string(),
  fileSize: z.number().optional(),
  mimeType: z.string().optional(),
  pagesCount: z.number().default(5),
  uploadedAt: z.string(),
  hasForeignTravelYoga: z.boolean().default(true),
  hasRajYoga: z.boolean().default(true),
  hasLakshmiYoga: z.boolean().default(true),
  sourceNote: z.string().optional(),
  originalYogas: z.array(traditionalYogaSchema).optional(),
});

export const synthesizeHoroscopeSchema = z.object({
  birthdate: z.string().min(4, 'Birthdate is required (YYYY-MM-DD)'),
  birthplace: z.string().min(1, 'Birthplace is required (e.g. Pune)'),
  sunSign: z.string().min(1, 'Sun sign is required'),
  moonSign: z.string().min(1, 'Moon sign is required'),
  timeOfBirth: z.string().optional(),
  birthchart: uploadedBirthchartSchema.optional(),
});

export type SynthesizeHoroscopeInput = z.infer<typeof synthesizeHoroscopeSchema>;

export interface TraditionalYogaDto {
  id: string;
  yogaName: string;
  category: 'travel' | 'career' | 'wealth' | 'life' | 'timing';
  housePlacement: string;
  patrikaVerdict: string;
  aiSynthesisInsight: string;
  isStrong: boolean;
}

export interface BirthchartSynthesisDto {
  isBirthchartAttached: boolean;
  chartSummary: string;
  sourcePanditTitle: string;
  foreignTravelTiming: string;
  careerExpansionTiming: string;
  alignmentMatchPct: number;
  traditionalYogas: TraditionalYogaDto[];
  matchingAffirmation: string;
}

export interface VedicPanchangDto {
  chandraRashi: string;
  chandraRashiVedic?: string;
  chandraRashiMarathi?: string;
  chandraLord: string;
  suryaRashi: string;
  suryaRashiVedic?: string;
  suryaRashiMarathi?: string;
  todayMoonTransit: string;
  auspiciousMuhurat: string;
  rahuKaalPeriod: string;
  elementalBalance: string;
  sourcesUsed: string[];
}

export interface HoroscopeSynthesisDto {
  headline: string;
  dailyTheme: string;
  energyLevel: string;
  bestWindow: string;
  mindfulCaution: string;
  directorAffirmation: string;
  focusKeywords: string[];
  vedicPanchang: VedicPanchangDto;
  birthchartSynthesis?: BirthchartSynthesisDto;
}
