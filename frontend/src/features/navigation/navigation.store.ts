import { create } from 'zustand';
import {
  SpaceId,
  ACTIVE_APP_MODE,
  STANDALONE_HEALTH_MODE,
  STANDALONE_NOTES_MODE,
  STANDALONE_WORK_MODE,
} from './navigation.types';

export { ACTIVE_APP_MODE, STANDALONE_HEALTH_MODE, STANDALONE_NOTES_MODE, STANDALONE_WORK_MODE };

const HOME_SPACE: SpaceId =
  ACTIVE_APP_MODE === 'notes'
    ? 'notes'
    : ACTIVE_APP_MODE === 'health'
    ? 'health'
    : ACTIVE_APP_MODE === 'work'
    ? 'work'
    : 'today';

interface NavigationState {
  currentSpace: SpaceId;
  previousSpace: SpaceId | null;
  isDockOpen: boolean;
  isChatOpen: boolean;
  navigate: (space: SpaceId) => void;
  goBack: () => void;
  openDock: () => void;
  closeDock: () => void;
  toggleDock: () => void;
  openChat: () => void;
  closeChat: () => void;
}

export const useNavigationStore = create<NavigationState>((set, get) => ({
  currentSpace: HOME_SPACE,
  previousSpace: null,
  isDockOpen: false,
  isChatOpen: false,

  navigate: (space) =>
    set((state) => ({
      previousSpace: state.currentSpace,
      currentSpace: space,
      isDockOpen: false,
    })),

  goBack: () =>
    set((state) => ({
      currentSpace: state.previousSpace || HOME_SPACE,
      previousSpace: null,
      isDockOpen: false,
    })),

  openDock: () => set({ isDockOpen: true }),
  closeDock: () => set({ isDockOpen: false }),
  toggleDock: () => set((state) => ({ isDockOpen: !state.isDockOpen })),

  openChat: () => set({ isChatOpen: true }),
  closeChat: () => set({ isChatOpen: false }),
}));
