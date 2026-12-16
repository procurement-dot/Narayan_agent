import { Router, Request } from 'express';
import { z } from 'zod';
import { db } from '../../db/db.js';
import { calendarRepository } from '../calendar/calendar.repository.js';

export const spiritRouter = Router();

const userIdFor = (req: Request) =>
  (req as Request & { userId?: string }).userId || '00000000-0000-0000-0000-000000000001';

const reflectionSchema = z.object({
  thought: z.string().trim().min(1).max(4000),
  category: z.enum(['spiritual', 'astro']),
  traditionId: z.string().trim().min(1).max(80),
});

const meditationSchema = z.object({
  practiceName: z.string().trim().min(1).max(160),
  durationMinutes: z.number().int().min(1).max(240),
  theme: z.string().trim().max(80).optional(),
});

const intentionSchema = z.object({
  intentionText: z.string().trim().min(1).max(1000),
  traditionTitle: z.string().trim().max(160).optional(),
  syncToCalendar: z.boolean().default(false),
});

const traditionNames: Record<string, string> = {
  krishnamurti: 'J. Krishnamurti',
  osho: 'Osho',
  ashtavakra: 'Sage Ashtavakra',
  buddha: 'Gautam Buddha',
  patanjali: 'Maharishi Patanjali',
  rumi: 'Mawlana Rumi',
  parashara: 'Maharishi Parashara',
  bhrigu: 'Maharishi Bhrigu',
  jaimini: 'Maharishi Jaimini',
  prashna: 'Prashna Marga',
};

const todayLesson = {
  title: 'Pause before the next response',
  body: 'A brief pause can make room to notice what you are feeling before choosing what to do.',
  prompt: 'What changes when you listen to the feeling without immediately acting on it?',
  tradition: 'Reflective practice',
  source: 'Original daily reflection',
};

function localDateString() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

spiritRouter.post('/reflect', (req, res) => {
  const parsed = reflectionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid reflection request.' });
    return;
  }

  const { category, traditionId } = parsed.data;
  const authorOrSage = traditionNames[traditionId];
  if (!authorOrSage) {
    res.status(400).json({ error: 'Unknown tradition.' });
    return;
  }

  res.json({
    category,
    traditionId,
    sourceTitle: category === 'astro' ? 'A reflective astrology perspective' : 'A reflective practice',
    authorOrSage,
    sutraOrVerse:
      category === 'astro'
        ? 'Use symbolic traditions as prompts for reflection, not as certainty.'
        : 'Notice the thought before deciding whether to follow it.',
    insight:
      category === 'astro'
        ? 'Treat this tradition as a lens for reflection; your choices remain your own.'
        : 'Observe the thought with curiosity, without judging yourself for having it.',
    practiceOrRemedy:
      category === 'astro'
        ? 'Take a quiet moment to consider what is within your control today.'
        : 'Take two comfortable breaths and notice what is present.',
    contemplationPrompt: 'What do you notice when you pause before reacting?',
  });
});

spiritRouter.get('/today', async (req, res) => {
  try {
    const userId = userIdFor(req);
    const logs = await db.query<{
      id: string;
      practice_name: string;
      duration_minutes: number;
      theme: string | null;
      completed_at: string;
    }>(
      `SELECT id, practice_name, duration_minutes, theme, completed_at
       FROM spirit_meditation_logs
       WHERE user_id = $1 AND completed_at::date = CURRENT_DATE
       ORDER BY completed_at DESC`,
      [userId]
    );
    const recentDays = await db.query<{ day: string }>(
      `SELECT DISTINCT completed_at::date::text AS day
       FROM spirit_meditation_logs
       WHERE user_id = $1 AND completed_at::date <= CURRENT_DATE
       ORDER BY day DESC
       LIMIT 365`,
      [userId]
    );

    let streakDays = 0;
    let expectedDay = localDateString();
    for (const row of recentDays) {
      if (row.day !== expectedDay) break;
      streakDays += 1;
      const previous = new Date(`${expectedDay}T00:00:00`);
      previous.setDate(previous.getDate() - 1);
      expectedDay = localDateStringFor(previous);
    }

    res.json({
      todayLesson: { ...todayLesson },
      totalMinutesMeditated: logs.reduce((sum, log) => sum + Number(log.duration_minutes), 0),
      totalSessions: logs.length,
      streakDays,
      recentSessions: logs.slice(0, 5).map((log) => ({
        id: log.id,
        userId,
        practiceName: log.practice_name,
        durationMinutes: Number(log.duration_minutes),
        theme: log.theme || undefined,
        completedAt: new Date(log.completed_at).toISOString(),
      })),
    });
  } catch (error) {
    console.error("[Spirit] Failed to load today's synthesis:", error);
    res.status(500).json({ error: "Today's synthesis could not be loaded." });
  }
});

spiritRouter.post('/meditation', async (req, res) => {
  const parsed = meditationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid meditation log.' });
    return;
  }

  try {
    const { practiceName, durationMinutes, theme } = parsed.data;
    const row = await db.queryOne<{
      id: string;
      practice_name: string;
      duration_minutes: number;
      theme: string | null;
      completed_at: string;
    }>(
      `INSERT INTO spirit_meditation_logs (user_id, practice_name, duration_minutes, theme)
       VALUES ($1, $2, $3, $4)
       RETURNING id, practice_name, duration_minutes, theme, completed_at`,
      [userIdFor(req), practiceName, durationMinutes, theme || null]
    );

    if (!row) {
      res.status(500).json({ error: 'Meditation log was not saved.' });
      return;
    }

    res.status(201).json({
      id: row.id,
      userId: userIdFor(req),
      practiceName: row.practice_name,
      durationMinutes: Number(row.duration_minutes),
      theme: row.theme || undefined,
      completedAt: new Date(row.completed_at).toISOString(),
    });
  } catch (error) {
    console.error('[Spirit] Failed to save meditation log:', error);
    res.status(500).json({ error: 'Meditation log could not be saved.' });
  }
});

spiritRouter.post('/intention', async (req, res) => {
  const parsed = intentionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid intention.' });
    return;
  }

  const userId = userIdFor(req);
  const { intentionText, traditionTitle, syncToCalendar } = parsed.data;

  try {
    let calendarEventId: string | null = null;
    if (syncToCalendar) {
      const event = await calendarRepository.createEvent(
        userId,
        {
          title: intentionText,
          subtitle: traditionTitle ? `Contemplation · ${traditionTitle}` : 'Daily contemplation',
          start: '20:00',
          end: '20:15',
          date: localDateString(),
          cat: 'green',
          kind: 'spirit',
          detail: intentionText,
        },
        { source: 'spirit_intention' }
      );
      if (!event) {
        throw new Error('Calendar event was not created.');
      }
      calendarEventId = event.id;
    }

    const saved = await db.queryOne<{ id: string }>(
      `INSERT INTO spirit_intentions (user_id, intention_text, tradition_title, calendar_event_id)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [userId, intentionText, traditionTitle || null, calendarEventId]
    );

    if (!saved) {
      res.status(500).json({ error: 'Intention was not saved.' });
      return;
    }

    res.status(201).json({
      id: saved.id,
      intentionText,
      syncedToCalendar: Boolean(calendarEventId),
    });
  } catch (error) {
    console.error('[Spirit] Failed to save intention:', error);
    res.status(500).json({ error: 'Intention could not be saved.' });
  }
});

function localDateStringFor(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}
