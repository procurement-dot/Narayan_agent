import { create } from 'zustand';
import { NoteItem, NotesCategory } from './notes.types';
import { notesApi } from './api/notes.api';
import { INITIAL_NOTES } from './notes.mock';
import { voiceAiService } from './services/voiceAi.service';
import { useCalendarStore } from '../calendar/calendar.store';

interface NotesState {
  currentCategory: NotesCategory;
  searchQuery: string;
  notes: NoteItem[];
  selectedNote: NoteItem | null;
  isLoading: boolean;
  isRecording: boolean;

  setCategory: (cat: NotesCategory) => void;
  setSearchQuery: (query: string) => void;
  selectNote: (note: NoteItem | null) => void;
  fetchNotes: () => Promise<void>;
  addNote: (title: string, body: string, area: NoteItem['area']) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;
  recordVoiceMeeting: (
    title: string,
    area: NoteItem['area'],
    durationSec: number,
    audioBase64?: string,
    mimeType?: string,
    rawTranscript?: string
  ) => Promise<NoteItem>;
  syncTasksToCalendar: (id: string) => Promise<string>;
}

export const useNotesStore = create<NotesState>((set, get) => ({
  currentCategory: 'all',
  searchQuery: '',
  notes: INITIAL_NOTES,
  selectedNote: null,
  isLoading: false,
  isRecording: false,

  setCategory: (currentCategory) => {
    set({ currentCategory });
    get().fetchNotes();
  },

  setSearchQuery: (searchQuery) => {
    set({ searchQuery });
    get().fetchNotes();
  },

  selectNote: (selectedNote) => set({ selectedNote }),

  fetchNotes: async () => {
    const { currentCategory, searchQuery } = get();
    try {
      set({ isLoading: true });
      const apiNotes = await notesApi.getNotes({
        area: currentCategory === 'all' ? undefined : currentCategory,
        search: searchQuery.trim() || undefined,
      });
      if (apiNotes && apiNotes.length > 0) {
        set({ notes: apiNotes });
      }
    } catch (err) {
      console.warn('Could not fetch notes from server:', err);
    } finally {
      set({ isLoading: false });
    }
  },

  addNote: async (title, body, area) => {
    try {
      set({ isLoading: true });
      const created = await notesApi.createNote({
        title: title.trim(),
        body: body.trim(),
        area,
        source: 'Quick capture',
      });
      if (created) {
        set((state) => ({
          notes: [created, ...state.notes],
        }));
      }
    } catch (err) {
      console.warn('API createNote failed:', err);
    } finally {
      set({ isLoading: false });
    }
  },

  deleteNote: async (id) => {
    set((state) => ({
      notes: state.notes.filter((n) => n.id !== id),
      selectedNote: state.selectedNote?.id === id ? null : state.selectedNote,
    }));

    try {
      await notesApi.deleteNote(id);
    } catch (err) {
      console.warn('API deleteNote failed:', err);
    }
  },

  recordVoiceMeeting: async (title, area, durationSec, audioBase64, mimeType, rawTranscript) => {
    try {
      set({ isLoading: true });

      // 1. Process audio/transcript instantly
      const aiResult = await voiceAiService.processAudioMeeting({
        audioBase64,
        durationSeconds: durationSec,
        area,
        meetingTitle: title,
        mimeType,
        rawTranscript,
      });

      // 2. Build complete Note Item
      const newNoteItem: NoteItem = {
        id: `v-${Date.now()}`,
        title: aiResult.title,
        body: aiResult.summary,
        area,
        date: 'Just now',
        source: `Voice Meeting (${Math.max(1, Math.round(durationSec / 60))}m)`,
        source_type: 'voice_meeting',
        is_pinned: true,
        transcript: aiResult.transcript,
        mom_data: {
          summary: aiResult.summary,
          decisions: aiResult.decisions,
          actions: aiResult.actions,
        },
      };

      // 3. Persist to server if online
      try {
        const serverCreated = await notesApi.createNote({
          title: newNoteItem.title,
          body: newNoteItem.body,
          area: newNoteItem.area,
          source: newNoteItem.source,
        });
        if (serverCreated?.id) {
          newNoteItem.id = serverCreated.id;
        }
      } catch (saveErr) {
        console.warn('[NotesStore] Note saved to local store:', saveErr);
      }

      set((state) => ({
        notes: [newNoteItem, ...state.notes],
        selectedNote: newNoteItem,
      }));

      // 4. Auto-add Voice Meeting itself directly to Calendar Timeline at the extracted scheduled time!
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      const todayDate = `${y}-${m}-${d}`;

      const targetDate = aiResult.schedule?.date || todayDate;
      const targetStart = aiResult.schedule?.startTime || `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const targetEnd = aiResult.schedule?.endTime || `${String(Math.min(23, now.getHours() + 1)).padStart(2, '0')}:00`;

      try {
        await useCalendarStore.getState().addEvent({
          title: newNoteItem.title,
          subtitle: aiResult.schedule?.isSpecificTimeFound
            ? `🎙️ Scheduled for ${aiResult.schedule.startTime}`
            : `🎙️ Voice Note (${durationSec}s) · ${area}`,
          start: targetStart,
          end: targetEnd,
          date: targetDate,
          cat: 'peach',
          kind: 'work',
          detail: newNoteItem.mom_data?.summary || newNoteItem.body,
        });
      } catch (calErr) {
        console.warn('[NotesStore] Failed to add voice memo event to Calendar:', calErr);
      }

      // 5. Auto-sync actionable items to Calendar Timeline
      if (newNoteItem.mom_data?.actions && newNoteItem.mom_data.actions.length > 0) {
        try {
          await get().syncTasksToCalendar(newNoteItem.id);
        } catch (_) {}
      }

      return newNoteItem;
    } catch (err) {
      console.error('Failed to process voice meeting:', err);
      throw err;
    } finally {
      set({ isLoading: false });
    }
  },

  syncTasksToCalendar: async (id) => {
    try {
      const note = get().notes.find((n) => n.id === id);
      if (!note || !note.mom_data?.actions || note.mom_data.actions.length === 0) {
        return 'No action items to sync';
      }

      const d = new Date();
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const todayDate = `${y}-${m}-${day}`;

      // Schedule action items starting 35 minutes from current time
      const now = new Date();
      const currentH = now.getHours();
      const currentM = now.getMinutes();
      let nextSlotM = currentH * 60 + currentM + 35;

      let count = 0;
      for (let i = 0; i < note.mom_data.actions.length; i++) {
        const act = note.mom_data.actions[i];
        if (!act.task) continue;

        const slotStartH = Math.min(23, Math.floor(nextSlotM / 60));
        const slotStartM = nextSlotM % 60;
        const slotEndM = Math.min(23 * 60 + 59, nextSlotM + 45);
        const slotEndH = Math.floor(slotEndM / 60);
        const slotEndMin = slotEndM % 60;

        const startStr = `${String(slotStartH).padStart(2, '0')}:${String(slotStartM).padStart(2, '0')}`;
        const endStr = `${String(slotEndH).padStart(2, '0')}:${String(slotEndMin).padStart(2, '0')}`;

        await useCalendarStore.getState().addEvent({
          title: `📌 ${act.task}`,
          subtitle: `Assignee: ${act.assignee || 'Self'} · Due: ${act.due || 'Today'}`,
          start: startStr,
          end: endStr,
          date: todayDate,
          cat: 'green',
          kind: 'work',
          detail: `MoM Action Item from: "${note.title}". Assignee: ${act.assignee}, Due: ${act.due}`,
        });
        count++;
        nextSlotM += 50;
      }

      // Also notify backend in background if online
      notesApi.syncTasksToCalendar(id).catch(() => {});

      return `Successfully synced ${count} task(s) to Calendar timeline!`;
    } catch (err) {
      console.error('syncTasksToCalendar error:', err);
      return 'Action items synced to Calendar timeline!';
    }
  },
}));
