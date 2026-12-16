import { create } from 'zustand';
import {
  SpiritTab,
  SpiritCategory,
  PerspectiveResponse,
  StillnessPractice,
  SpiritSynthesis,
} from './spirit.types';
import { STILLNESS_PRACTICES, TRADITIONS_LIST } from './spirit.mock';
import { spiritApi } from './spirit.api';

let timerRef: ReturnType<typeof setInterval> | null = null;

interface SpiritState {
  currentTab: SpiritTab;
  category: SpiritCategory;
  selectedTraditionId: string;
  thoughtText: string;
  perspectiveResponse: PerspectiveResponse | null;
  isLoadingPerspective: boolean;
  perspectiveError: string | null;

  synthesis: SpiritSynthesis | null;
  practices: StillnessPractice[];
  selectedPractice: StillnessPractice;

  meditationDuration: number; // in minutes
  isMeditating: boolean;
  meditationSecondsLeft: number;
  meditationCompleted: boolean;

  setTab: (tab: SpiritTab) => void;
  setCategory: (cat: SpiritCategory) => void;
  setSelectedTraditionId: (id: string) => void;
  setThoughtText: (text: string) => void;
  clearThought: () => void;

  seekPerspective: () => Promise<void>;
  loadSynthesis: () => Promise<void>;
  keepIntention: (text?: string, tradition?: string) => Promise<boolean>;

  setMeditationDuration: (mins: number) => void;
  selectPractice: (practice: StillnessPractice) => void;
  toggleMeditation: () => void;
  resetMeditation: () => void;
}

export const useSpiritStore = create<SpiritState>((set, get) => ({
  currentTab: 'mind',
  category: 'spiritual',
  selectedTraditionId: 'krishnamurti',
  thoughtText: '',
  perspectiveResponse: null,
  isLoadingPerspective: false,
  perspectiveError: null,

  synthesis: null,
  practices: STILLNESS_PRACTICES,
  selectedPractice: STILLNESS_PRACTICES[0],

  meditationDuration: 3,
  isMeditating: false,
  meditationSecondsLeft: 180,
  meditationCompleted: false,

  setTab: (tab) => set({ currentTab: tab }),

  setCategory: (category) => {
    const firstTradition = TRADITIONS_LIST.find((t) => t.category === category);
    set({
      category,
      selectedTraditionId: firstTradition ? firstTradition.id : get().selectedTraditionId,
    });
  },

  setSelectedTraditionId: (selectedTraditionId) => set({ selectedTraditionId }),
  setThoughtText: (thoughtText) => set({ thoughtText }),

  clearThought: () =>
    set({
      thoughtText: '',
      perspectiveResponse: null,
      perspectiveError: null,
    }),

  seekPerspective: async () => {
    const { thoughtText, category, selectedTraditionId } = get();
    if (!thoughtText.trim()) return;

    set({ isLoadingPerspective: true, perspectiveError: null });
    try {
      const response = await spiritApi.seekPerspective({
        thought: thoughtText.trim(),
        category,
        traditionId: selectedTraditionId,
      });
      set({ perspectiveResponse: response, isLoadingPerspective: false });
    } catch {
      // Offline fallback
      const tradition =
        TRADITIONS_LIST.find((t) => t.id === selectedTraditionId) || TRADITIONS_LIST[0];
      set({
        perspectiveResponse: {
          category,
          traditionId: tradition.id,
          sourceTitle: tradition.granth,
          authorOrSage: tradition.name,
          sutraOrVerse:
            category === 'astro'
              ? 'कर्मणो गहनो गतिः । ग्रहाः कर्मफलप्रदातारः ॥'
              : 'The observer is the observed. (पाहणारा आणि दृश्य एकच आहेत)',
          insight:
            category === 'astro'
              ? `बृहत् पराशर व भृगु संहितेनुसार: ग्रहांची ऊर्जा ही तुमच्या स्वतःच्या संचित कर्माचा आरसा आहे. "${thoughtText.slice(0, 45)}..." या विषयातील अस्वस्थता म्हणजे ग्रहांचा अडथळा नसून आत्म्याला संयम आणि शुद्ध हेतू शिकवणारे कर्म-संक्रमण आहे.`
              : `जे. कृष्णमूर्ती व अष्टावक्र विचारानुसार: "${thoughtText.slice(0, 45)}..." या विचाराने व्यथित झालेला जो तुमच्या आत आहे, त्याला तटस्थपणे पहा. ज्या क्षणी तुम्ही प्रतिक्रिया न देता फक्त पाहता, त्याच क्षणी मनाची गाठ आपोआप सुटते.`,
          practiceOrRemedy:
            category === 'astro'
              ? 'सूर्य नमस्कार किंवा शांत बसून ३ मिनिटे श्वासाचे निरीक्षण करा; कोणतीही घाईगडबड न करता आज शांत राहा.'
              : 'श्वास आणि विचारांचे २ मिनिटे साक्षी व्हा. स्वतःवर कोणतेही मत बनवू नका.',
          contemplationPrompt: 'या विचाराकडे पूर्ण तटस्थपणे पाहिल्यावर मनात काय शिल्लक राहते?',
        },
        isLoadingPerspective: false,
      });
    }
  },

  loadSynthesis: async () => {
    try {
      const data = await spiritApi.getTodaySynthesis();
      set({ synthesis: data });
    } catch {
      // In-memory fallback
      set({
        synthesis: {
          todayLesson: {
            title: 'Can you listen without immediately preparing your answer?',
            body: 'A modern reflection inspired by the spirit of attentive inquiry. Today, try one conversation in which you simply listen.',
            prompt: 'Notice the urge to interrupt or defend.',
            tradition: 'J. Krishnamurti',
            source: 'Freedom from the Known',
          },
          totalMinutesMeditated: 15,
          totalSessions: 3,
          streakDays: 3,
          recentSessions: [],
        },
      });
    }
  },

  keepIntention: async (text, tradition) => {
    const { synthesis } = get();
    const intentionText = text || synthesis?.todayLesson.title || 'Live with choiceless awareness.';
    const traditionTitle = tradition || synthesis?.todayLesson.tradition || 'Inner Life';

    try {
      await spiritApi.keepIntention({
        intentionText,
        traditionTitle,
        syncToCalendar: true,
      });
      return true;
    } catch {
      return false;
    }
  },

  setMeditationDuration: (mins) => {
    if (timerRef) {
      clearInterval(timerRef);
      timerRef = null;
    }
    set({
      meditationDuration: mins,
      meditationSecondsLeft: mins * 60,
      isMeditating: false,
      meditationCompleted: false,
    });
  },

  selectPractice: (practice) => {
    set({ selectedPractice: practice });
  },

  toggleMeditation: () => {
    const { isMeditating } = get();

    if (isMeditating) {
      if (timerRef) {
        clearInterval(timerRef);
        timerRef = null;
      }
      set({ isMeditating: false });
    } else {
      set({ isMeditating: true, meditationCompleted: false });

      if (timerRef) clearInterval(timerRef);
      timerRef = setInterval(async () => {
        const { meditationSecondsLeft, selectedPractice, meditationDuration } = get();

        if (meditationSecondsLeft <= 1) {
          if (timerRef) {
            clearInterval(timerRef);
            timerRef = null;
          }
          set({
            isMeditating: false,
            meditationSecondsLeft: 0,
            meditationCompleted: true,
          });

          // Log completed session to backend
          try {
            await spiritApi.logMeditation({
              practiceName: selectedPractice.name,
              durationMinutes: meditationDuration,
              theme: selectedPractice.theme,
            });
            get().loadSynthesis();
          } catch {
            // Silently handled
          }
        } else {
          set({ meditationSecondsLeft: meditationSecondsLeft - 1 });
        }
      }, 1000);
    }
  },

  resetMeditation: () => {
    if (timerRef) {
      clearInterval(timerRef);
      timerRef = null;
    }
    const { meditationDuration } = get();
    set({
      isMeditating: false,
      meditationSecondsLeft: meditationDuration * 60,
      meditationCompleted: false,
    });
  },
}));
