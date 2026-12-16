export type KickstartTab = 'today' | 'weather' | 'news' | 'astro';

// ==========================================
// 1. Daily Agenda Timeline
// ==========================================

export interface TimelineItem {
  id: string;
  timeSlot: string;
  title: string;
  detail?: string;
  isEmphasized?: boolean;
  isCompleted?: boolean;
  orderIndex?: number;
  createdAt?: string;
}

export interface CreateTimelineItemInput {
  timeSlot: string;
  title: string;
  detail?: string;
  isEmphasized?: boolean;
}

// ==========================================
// 2. Weather & Air Quality
// ==========================================

export interface HourlyWeatherPoint {
  time: string;
  condition: string;
  tempC: number;
  rainChancePct?: number;
  humidityPct?: number;
  aqi?: number;
  isRadar?: boolean;
}

export interface WeatherInfo {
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
  hourly?: HourlyWeatherPoint[];
  updatedAt?: string;
}

// ==========================================
// 3. Curated News & Headlines
// ==========================================

export type NewsCategoryType =
  | 'WORLD'
  | 'INDIA'
  | 'MAHARASHTRA'
  | 'TECH & AI'
  | 'SPORTS'
  | 'SCIENCE'
  | 'LEARNING'
  | 'headlines'
  | 'world'
  | 'india'
  | 'local'
  | 'interests'
  | (string & {});

export interface NewsArticle {
  id: string;
  orderNum: string;
  category: NewsCategoryType;
  title: string;
  detail: string;
  sourceName: string;
  publishedAt?: string;
  url?: string;
  imageUrl?: string;
  imageCaption?: string;
}

// ==========================================
// 4. Astrological & Mindset Reflection
// ==========================================

export interface AstroReflection {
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
// 5. Audio Briefing
// ==========================================

export interface AudioBrief {
  id: string;
  title: string;
  summary: string;
  durationSeconds: number;
  audioUrl: string;
  createdAt?: string;
}

// ==========================================
// 6. Aggregated Executive Brief
// ==========================================

export interface KickstartTodayData {
  audioBrief: AudioBrief;
  timeline: TimelineItem[];
  weather: WeatherInfo;
  news: NewsArticle[];
  astro: AstroReflection[];
}

// ==========================================
// 7. Horoscope & Astro Intelligence Types
// ==========================================

export interface TraditionalYogaItem {
  id: string;
  yogaName: string;
  category: 'travel' | 'career' | 'wealth' | 'life' | 'timing';
  housePlacement: string;
  patrikaVerdict: string;
  aiSynthesisInsight: string;
  isStrong: boolean;
}

export interface UploadedBirthchart {
  fileName: string;
  fileSize?: number;
  mimeType?: string;
  pagesCount: number;
  uploadedAt: string;
  hasForeignTravelYoga: boolean;
  hasRajYoga: boolean;
  hasLakshmiYoga: boolean;
  sourceNote?: string;
  originalYogas?: TraditionalYogaItem[];
}

export interface BirthchartSynthesisContext {
  isBirthchartAttached: boolean;
  chartSummary: string;
  sourcePanditTitle: string;
  foreignTravelTiming: string;
  careerExpansionTiming: string;
  alignmentMatchPct: number;
  traditionalYogas: TraditionalYogaItem[];
  matchingAffirmation: string;
}

export interface AstroProfileInput {
  birthdate: string; // YYYY-MM-DD
  birthplace: string; // e.g. "Pune, India"
  sunSign: string;
  moonSign: string;
  timeOfBirth?: string;
  birthchart?: UploadedBirthchart;
}

export interface VedicPanchangContext {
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

export interface LifeAreaForecast {
  overview: string;
  career: string;
  health: string;
  relationships: string;
  finance: string;
  highlight?: string;
}

export interface HoroscopeTimeframes {
  daily: LifeAreaForecast;
  monthly: LifeAreaForecast;
  yearly: LifeAreaForecast;
}

export interface AstroSynthesisResult {
  headline: string;
  dailyTheme: string;
  energyLevel: string;
  bestWindow: string;
  mindfulCaution: string;
  directorAffirmation: string;
  focusKeywords: string[];
  vedicPanchang: VedicPanchangContext;
  birthchartSynthesis?: BirthchartSynthesisContext;
  timeframes?: HoroscopeTimeframes;
  kundaliTimeframes?: HoroscopeTimeframes;
}
