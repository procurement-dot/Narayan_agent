import { create } from 'zustand';
import {
  KickstartTab,
  TimelineItem,
  CreateTimelineItemInput,
  WeatherInfo,
  NewsArticle,
  AstroReflection,
  AudioBrief,
} from './kickstart.types';
import { kickstartApi } from './kickstart.api';
import {
  MOCK_TIMELINE,
  MOCK_WEATHER,
  MOCK_NEWS,
  MOCK_ASTRO,
  MOCK_AUDIO_BRIEF,
} from './kickstart.mock';

interface KickstartState {
  currentTab: KickstartTab;
  isPlaying: boolean;
  selectedItemId: string | null;

  audioBrief: AudioBrief | null;
  timeline: TimelineItem[];
  weather: WeatherInfo | null;
  news: NewsArticle[];
  astro: AstroReflection[];

  isLoading: boolean;
  error: string | null;

  isAddTimelineOpen: boolean;
  selectedTopics: string[];
  isCuratingNews: boolean;

  setTab: (tab: KickstartTab) => void;
  togglePlay: () => void;
  selectItem: (id: string | null) => void;
  setAddTimelineOpen: (open: boolean) => void;
  setSelectedTopics: (topics: string[]) => void;
  curateNewsByTopics: (topics: string[]) => Promise<void>;

  fetchKickstartData: () => Promise<void>;
  toggleTimelineItem: (id: string) => Promise<boolean>;
  addTimelineItem: (input: CreateTimelineItemInput) => Promise<boolean>;
}

const safeStorage = {
  getItem: (key: string): string | null => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(key);
      }
    } catch {}
    return null;
  },
  setItem: (key: string, value: string): void => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
    } catch {}
  },
};

const CLIENT_TOPIC_KNOWLEDGE: Record<
  string,
  { category: string; title: string; detail: string; sourceName: string; url: string }[]
> = {
  cricket: [
    {
      category: 'CRICKET',
      title: 'Indian Cricket Team Finalizes High-Intensity Squad Blueprint Ahead of Marquee Championship',
      detail: 'BCCI and coaching staff establish aggressive batting templates, fast-bowling workload rotation, and fielding benchmarks.',
      sourceName: 'ESPN Cricinfo / The Indian Express',
      url: 'https://www.espncricinfo.com/team/india-6',
    },
    {
      category: 'CRICKET',
      title: 'IPL Strategic Retentions & Data-Driven Auction Modeling Unlock Unprecedented Valuations',
      detail: 'Franchises deploy advanced sabermetrics and match-up analytics to assemble deep, high-strike-rate batting lineups.',
      sourceName: 'Sportstar / Cricbuzz',
      url: 'https://www.cricbuzz.com',
    },
    {
      category: 'CRICKET',
      title: 'ICC Approves Sub-Air Aeration & Drainage Mandates for Modern International Cricket Stadiums',
      detail: 'Next-generation groundkeeping technology ensures play resumes within 20 minutes of severe downpours, eliminating washouts.',
      sourceName: 'ESPN Cricinfo',
      url: 'https://www.espncricinfo.com',
    },
  ],
  sports: [
    {
      category: 'SPORTS',
      title: 'Indian Distance Runners Break Historic Endurance Records at High-Altitude Camp',
      detail: 'National athletics federation certifies benchmark cardiovascular thresholds during rigorous Olympic training blocks in Ooty.',
      sourceName: 'The Indian Express Sports / Sportstar',
      url: 'https://indianexpress.com/section/sports',
    },
    {
      category: 'SPORTS',
      title: 'National Badminton & Tennis Squads Advance to Quarter-Finals in Asian Circuit',
      detail: 'Intensive tactical preparation and fitness regimens deliver straight-set victories in continental tour championships.',
      sourceName: 'Sportstar / The Hindu',
      url: 'https://sportstar.thehindu.com',
    },
  ],
  pune: [
    {
      category: 'PUNE',
      title: 'Pune Metro Line 3 Commences Dynamic Trials Along Hinjawadi–Shivajinagar Viaduct',
      detail: 'PMRDA and Tata-Siemens consortium accelerate safety testing on the 23.3 km elevated route, targeting mid-2027 commercial service.',
      sourceName: 'The Indian Express / Sakal',
      url: 'https://indianexpress.com/section/cities/pune',
    },
    {
      category: 'PUNE',
      title: 'Pune Ring Road Western Alignment Receives Accelerated Land Acquisition Clearance',
      detail: 'Infrastructure package approves fast-track compensation disbursals to ease freight congestion across western bypass nodes.',
      sourceName: 'Pune Mirror / Sakal',
      url: 'https://esakal.com/pune',
    },
  ],
  world: [
    {
      category: 'WORLD',
      title: 'Global Clean Energy Accords Establish Cross-Border Grid Interconnections',
      detail: 'International summit ratifies multilateral frameworks for high-voltage DC cross-border green power distribution.',
      sourceName: 'BBC News / Reuters',
      url: 'https://bbc.com/news/world',
    },
  ],
};

function buildClientCuratedNews(topics: string[]): NewsArticle[] {
  const result: NewsArticle[] = [];
  let counter = 1;
  const aliasMap: Record<string, string> = {
    cricket: 'cricket',
    ipl: 'cricket',
    bcci: 'cricket',
    cric: 'cricket',
    sports: 'sports',
    sport: 'sports',
    pune: 'pune',
    maharashtra: 'pune',
    world: 'world',
    global: 'world',
  };

  for (const topic of topics) {
    const lower = topic.toLowerCase().trim();
    const key = aliasMap[lower] || lower;
    const articles = CLIENT_TOPIC_KNOWLEDGE[key];
    if (articles && articles.length > 0) {
      for (const art of articles) {
        result.push({
          id: `client_news_${counter}_${key}`,
          orderNum: String(counter).padStart(2, '0'),
          category: art.category,
          title: art.title,
          detail: art.detail,
          sourceName: art.sourceName,
          publishedAt: 'Just now',
          url: art.url,
        });
        counter++;
      }
    } else {
      const titleCase = topic.charAt(0).toUpperCase() + topic.slice(1);
      result.push({
        id: `client_news_${counter}_${lower.replace(/\s+/g, '_')}`,
        orderNum: String(counter).padStart(2, '0'),
        category: topic.toUpperCase(),
        title: `Strategic Developments & Industry Milestones in ${titleCase}`,
        detail: `Sector intelligence monitors accelerating investments, policy frameworks, and operational breakthroughs across ${titleCase}.`,
        sourceName: 'Executive Syndicate / Market Intelligence',
        publishedAt: 'Just now',
        url: `https://news.google.com/search?q=${encodeURIComponent(topic)}`,
      });
      counter++;
    }
  }
  return result;
}

export const useKickstartStore = create<KickstartState>((set, get) => ({
  currentTab: 'weather',
  isPlaying: false,
  selectedItemId: null,

  audioBrief: MOCK_AUDIO_BRIEF,
  timeline: MOCK_TIMELINE,
  weather: MOCK_WEATHER,
  news: MOCK_NEWS,
  astro: MOCK_ASTRO,

  isLoading: false,
  error: null,

  isAddTimelineOpen: false,
  selectedTopics: ['Cricket', 'Sports', 'Pune', 'World'],
  isCuratingNews: false,

  setTab: (tab) => set({ currentTab: tab }),
  togglePlay: () => set((state) => ({ isPlaying: !state.isPlaying })),
  selectItem: (id) => set({ selectedItemId: id }),
  setAddTimelineOpen: (open) => set({ isAddTimelineOpen: open }),

  setSelectedTopics: (topics) => {
    set({ selectedTopics: topics });
    safeStorage.setItem('@nryn_news_topics', JSON.stringify(topics));
  },

  curateNewsByTopics: async (topics: string[]) => {
    set({ isCuratingNews: true, selectedTopics: topics });
    safeStorage.setItem('@nryn_news_topics', JSON.stringify(topics));
    try {
      const curated = await kickstartApi.curateNews(topics);
      if (curated && Array.isArray(curated) && curated.length > 0) {
        set({ news: curated, isCuratingNews: false });
        safeStorage.setItem('@nryn_curated_news', JSON.stringify(curated));
        return;
      }
    } catch (err) {
      console.warn('[KickstartStore] curateNewsByTopics API failed, using instant client fallback:', err);
    }

    // Instant client-side fallback matrix
    const fallbackList = buildClientCuratedNews(topics);
    set({ news: fallbackList, isCuratingNews: false });
    safeStorage.setItem('@nryn_curated_news', JSON.stringify(fallbackList));
  },

  fetchKickstartData: async () => {
    set({ isLoading: true, error: null });

    // Load saved topics if available
    try {
      const savedTopics = safeStorage.getItem('@nryn_news_topics');
      if (savedTopics) {
        set({ selectedTopics: JSON.parse(savedTopics) });
      }
      const savedNews = safeStorage.getItem('@nryn_curated_news');
      if (savedNews) {
        const parsed = JSON.parse(savedNews);
        if (Array.isArray(parsed) && parsed.length > 0) {
          set({ news: parsed });
        }
      }
    } catch {}

    try {
      const todayData = await kickstartApi.getTodayBrief();
      if (todayData) {
        // Only override news if we don't have custom curated topics saved
        const hasSavedCurated = Boolean(safeStorage.getItem('@nryn_curated_news'));
        set({
          audioBrief: todayData.audioBrief || MOCK_AUDIO_BRIEF,
          timeline: todayData.timeline?.length ? todayData.timeline : MOCK_TIMELINE,
          weather: todayData.weather || MOCK_WEATHER,
          news: hasSavedCurated && get().news.length > 0 ? get().news : (todayData.news?.length ? todayData.news : MOCK_NEWS),
          astro: todayData.astro?.length ? todayData.astro : MOCK_ASTRO,
          isLoading: false,
        });
      }
    } catch (err: any) {
      console.warn('[KickstartStore] fetchKickstartData fallback to curated client intelligence:', err);
      const currentTopics = get().selectedTopics || ['Cricket', 'Sports', 'Pune', 'World'];
      const curatedFallback = buildClientCuratedNews(currentTopics);
      set({
        audioBrief: MOCK_AUDIO_BRIEF,
        timeline: MOCK_TIMELINE,
        weather: MOCK_WEATHER,
        news: curatedFallback.length > 0 ? curatedFallback : MOCK_NEWS,
        astro: MOCK_ASTRO,
        isLoading: false,
      });
    }
  },

  toggleTimelineItem: async (id: string) => {
    const { timeline } = get();
    const currentItem = timeline.find((t) => t.id === id);
    if (!currentItem) return false;

    const nextCompleted = !currentItem.isCompleted;

    // 1. Optimistic Update (instant UI response)
    set({
      timeline: timeline.map((t) =>
        t.id === id ? { ...t, isCompleted: nextCompleted } : t
      ),
    });

    // 2. Call Backend API
    try {
      const serverUpdated = await kickstartApi.toggleTimelineItem(id);
      if (serverUpdated) {
        set((state) => ({
          timeline: state.timeline.map((t) => (t.id === id ? { ...t, ...serverUpdated } : t)),
        }));
      }
      return true;
    } catch (err) {
      console.warn('[KickstartStore] toggleTimelineItem offline fallback maintained:', err);
      return true;
    }
  },

  addTimelineItem: async (input: CreateTimelineItemInput) => {
    try {
      const created = await kickstartApi.createTimelineItem(input);
      set((state) => ({
        timeline: [...state.timeline, created],
        isAddTimelineOpen: false,
      }));
      return true;
    } catch {
      // Local fallback
      const localItem: TimelineItem = {
        id: 't_' + Date.now(),
        timeSlot: input.timeSlot,
        title: input.title,
        detail: input.detail || '',
        isEmphasized: Boolean(input.isEmphasized),
        isCompleted: false,
        orderIndex: get().timeline.length + 1,
      };
      set((state) => ({
        timeline: [...state.timeline, localItem],
        isAddTimelineOpen: false,
      }));
      return true;
    }
  },
}));
