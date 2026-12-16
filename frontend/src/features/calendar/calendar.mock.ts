import { CalendarEvent, CalendarNotificationItem, MonthOverview } from './calendar.types';
import { STANDALONE_NOTES_MODE, STANDALONE_WORK_MODE } from '../navigation/navigation.store';

const getNotesEventsForDate = (dateStr: string): CalendarEvent[] => [
  {
    id: `notes-meeting-${dateStr}`,
    title: '🎙️ Meeting Discussion',
    subtitle: 'Voice Note · Work Space',
    start: '16:00',
    end: '16:40',
    date: dateStr,
    cat: 'peach',
    kind: 'work',
    detail: 'Meeting scheduled via voice note: "today 4 pm meeting"',
    source: 'notes_mom',
    status: 'active',
  },
  {
    id: `notes-action-${dateStr}`,
    title: '📌 Follow-up Action: Review Next Steps',
    subtitle: 'Assignee: Self · Due: Today',
    start: '16:45',
    end: '17:15',
    date: dateStr,
    cat: 'green',
    kind: 'work',
    detail: 'Follow-up action item from voice meeting',
    source: 'notes_action',
    status: 'active',
  },
];

export const INITIAL_CALENDAR_NOTIFICATIONS: CalendarNotificationItem[] = [
  {
    id: 'notif-akc',
    source: 'email_meeting',
    module: 'email',
    type: 'meeting',
    title: 'AKC season planning',
    subtitle: 'KinderSports · focus session',
    detail: 'Meeting to plan the upcoming AKC sports season, budget, and scheduling.\n\nEvidence: "Let us schedule a sync on season planning next week."',
    date: new Date().toISOString().split('T')[0],
    startTime: '10:00',
    endTime: '10:50',
    sender: 'KinderSports <team@kindersports.in>',
    status: 'pending',
  },
  {
    id: 'notif-hdfc',
    source: 'finance_bill',
    module: 'finance',
    type: 'bill',
    title: 'Reminder · HDFC credit card',
    subtitle: '₹28,450 scheduled payment reminder',
    detail: 'HDFC Bank Credit card statement payment due date reminder for ₹28,450.',
    date: new Date().toISOString().split('T')[0],
    startTime: '09:30',
    endTime: '10:00',
    status: 'pending',
    amount: 28450,
  },
];

export function getEventsForDate(dateStr: string): CalendarEvent[] {
  // If running in Standalone Notes App Mode, return meeting & task events
  if (STANDALONE_NOTES_MODE) {
    return getNotesEventsForDate(dateStr);
  }
  // If running in Standalone Work App Mode, never fall back to Health mock routines
  if (STANDALONE_WORK_MODE) {
    return [];
  }

  let dayOfWeek = 1; // Default Monday
  try {
    const parts = dateStr.split('-').map(Number);
    if (parts.length === 3) {
      const d = new Date(parts[0], parts[1] - 1, parts[2]);
      if (!isNaN(d.getTime())) {
        dayOfWeek = d.getDay();
      }
    }
  } catch {
    dayOfWeek = 1;
  }

  const isSunday = dayOfWeek === 0;
  const isSaturday = dayOfWeek === 6;

  // 1. Specific Target Milestone Dates (Race Day, Expo, Preventive Checkups)
  if (dateStr === '2026-10-18') {
    return [
      {
        id: `race-day-${dateStr}`,
        title: '🏁 Race Day: Vedanta Delhi Half Marathon (21.1 km)',
        subtitle: 'AIMS Gold Label · JLN Stadium, New Delhi',
        start: '05:30',
        end: '08:30',
        date: dateStr,
        cat: 'peach',
        kind: 'health',
        detail: 'Target: Sub 1:55 hrs · Start Line Gate 4 · Fuel gel at 7 km & 14 km · Pace: 5:25 min/km',
        status: 'active',
      },
      {
        id: `post-race-meal-${dateStr}`,
        title: '🍳 Post-Marathon Carb & Protein Feast',
        subtitle: 'Electrolytes + 35g Protein + Fast Carbs',
        start: '09:30',
        end: '10:30',
        date: dateStr,
        cat: 'peach',
        kind: 'health',
        detail: 'Immediate glycogen reloading within 60 mins of finishing 21.1 km',
        status: 'active',
      },
      {
        id: `post-race-recovery-${dateStr}`,
        title: '🧘 Ice Bath & Cryo Leg Compression',
        subtitle: 'Legs elevated · Muscle inflammation reduction',
        start: '12:00',
        end: '13:00',
        date: dateStr,
        cat: 'green',
        kind: 'spirit',
        detail: 'Cold plunge & active recovery massage',
        status: 'active',
      },
    ];
  }

  if (dateStr === '2026-10-16') {
    return [
      {
        id: `expo-${dateStr}`,
        title: '🎫 JLN Stadium Expo · Bib & Kit Collection',
        subtitle: 'Vedanta Delhi Half Marathon Expo',
        start: '11:00',
        end: '12:30',
        date: dateStr,
        cat: 'purple',
        kind: 'health',
        detail: 'Collect running bib, timing chip, official event jersey and energy gel pack',
        status: 'active',
      },
      {
        id: `expo-carb-lunch-${dateStr}`,
        title: '🥗 Pre-Race Carbo-Loading Lunch',
        subtitle: 'Brown rice, steamed lentils & roasted sweet potato',
        start: '01:00',
        end: '01:45',
        date: dateStr,
        cat: 'peach',
        kind: 'health',
        detail: 'High complex carbs, low fiber to prepare digestive system for race morning',
        status: 'active',
      },
    ];
  }

  if (dateStr === '2026-12-05') {
    return [
      {
        id: `sulbha-checkup-${dateStr}`,
        title: "🩺 Mother's Fasting Glucose & BP Checkup",
        subtitle: 'Sulbha (62y) · Senior Care Cadence Review',
        start: '09:00',
        end: '10:15',
        date: dateStr,
        cat: 'purple',
        kind: 'health',
        detail: 'Fasting Glucose, HbA1c, Blood Pressure follow-up with Dr. NRYN AI Preventive Care',
        status: 'active',
      },
      {
        id: `sulbha-lunch-${dateStr}`,
        title: '🥗 Post-Test Senior Nutrition Lunch',
        subtitle: 'Diabetic-friendly millet roti & fresh dal',
        start: '01:00',
        end: '01:45',
        date: dateStr,
        cat: 'peach',
        kind: 'health',
        detail: 'Balanced electrolytes & light hydration',
        status: 'active',
      },
    ];
  }

  if (dateStr === '2027-09-21') {
    return [
      {
        id: `annual-cadence-${dateStr}`,
        title: '🩺 Annual Full Metabolic Diagnostic Review',
        subtitle: 'Nikhil (34y) · Comprehensive Lab Blood Panel',
        start: '09:00',
        end: '10:30',
        date: dateStr,
        cat: 'green',
        kind: 'health',
        detail: 'Comprehensive Metabolic Panel · Vitamin D3 & B12 · CBC · Lipid Panel · Auto-synced with NRYN Calendar',
        status: 'active',
      },
      {
        id: `post-checkup-fuel-${dateStr}`,
        title: '🍳 Post-Fasting Vitality Breakfast',
        subtitle: 'Fresh juice, eggs/avocado toast & hydration',
        start: '10:45',
        end: '11:30',
        date: dateStr,
        cat: 'peach',
        kind: 'health',
        detail: 'Electrolytes & healthy fats replenishment',
        status: 'active',
      },
    ];
  }

  // 2. Sunday Special: Long Run + Weekly Vitamin D3 + Family Day
  if (isSunday) {
    return [
      {
        id: `sun-hydration-${dateStr}`,
        title: '💧 Pre-Run Hydration & Electrolytes',
        subtitle: '350 ml water + pinch of pink salt',
        start: '05:30',
        end: '05:50',
        date: dateStr,
        cat: 'green',
        kind: 'health',
        detail: 'Prep for 14 km long aerobic run',
        status: 'active',
      },
      {
        id: `sun-long-run-${dateStr}`,
        title: '🏃 14 km Endurance Build Long Run',
        subtitle: 'Aerobic Zone 2 · Cadence 176+ spm',
        start: '06:00',
        end: '07:45',
        date: dateStr,
        cat: 'green',
        kind: 'health',
        detail: 'Conversational pace · Target HR 135–148 bpm · Hydrate every 3 km',
        status: 'active',
      },
      {
        id: `sun-breakfast-${dateStr}`,
        title: '🍳 Post-Run Recovery Fuel: 28g Protein',
        subtitle: 'Sprouted Moong Salad + Eggs/Tofu + Coconut Water',
        start: '08:30',
        end: '09:15',
        date: dateStr,
        cat: 'peach',
        kind: 'health',
        detail: 'Essential 30-min metabolic recovery window (420 kcal, 28g protein)',
        status: 'active',
      },
      {
        id: `sun-vitd3-${dateStr}`,
        title: '💊 Weekly Vitamin D3 (60,000 IU)',
        subtitle: 'Cholecalciferol · Take with healthy breakfast fats',
        start: '09:30',
        end: '09:45',
        date: dateStr,
        cat: 'purple',
        kind: 'health',
        detail: 'Weekly prescription supplementation recommended in Clinical Vitality Audit',
        status: 'active',
      },
      {
        id: `sun-lunch-${dateStr}`,
        title: '🥗 Balanced Sunday Family Lunch',
        subtitle: 'Multigrain Roti, Dal Tadka, Spinach Palak & Cucumber Raita',
        start: '01:00',
        end: '01:45',
        date: dateStr,
        cat: 'peach',
        kind: 'health',
        detail: 'Low Glycemic Index · High fiber & sustained cellular energy',
        status: 'active',
      },
      {
        id: `sun-mobility-${dateStr}`,
        title: '🧘 Legs-Up-The-Wall & Foam Rolling',
        subtitle: 'Hamstring, calf & IT-band reset (15 min)',
        start: '05:30',
        end: '06:00',
        date: dateStr,
        cat: 'green',
        kind: 'spirit',
        detail: 'Accelerates blood flow back to heart, flushing lactate',
        status: 'active',
      },
      {
        id: `sun-dinner-${dateStr}`,
        title: '🍲 Light Gut-Friendly Dinner',
        subtitle: 'Warm vegetable soup & steamed lentils · Sleep prep',
        start: '08:00',
        end: '08:45',
        date: dateStr,
        cat: 'peach',
        kind: 'health',
        detail: 'Finished 3 hours before sleep to ensure deep REM & restorative sleep',
        status: 'active',
      },
    ];
  }

  // 3. Weekday / Saturday Rhythm: Complete 5 Pillars (Workout, Diet, Meds, Checkups, Work)
  return [
    {
      id: `morn-water-${dateStr}`,
      title: '💧 Morning Gut Hydration & Thyroid / Meds',
      subtitle: '500 ml warm water on empty stomach',
      start: '06:30',
      end: '06:45',
      date: dateStr,
      cat: 'green',
      kind: 'health',
      detail: 'Drink 500 ml warm water on empty stomach for gut activation and metabolism reset',
      status: 'active',
    },
    {
      id: `workout-${dateStr}`,
      title: isSaturday ? '🧘 Active Recovery & Mobility Yoga' : '🏃 Interval Cadence Run (6 km)',
      subtitle: isSaturday ? '15 min joint mobility & breathwork' : 'Target HR 142–155 bpm · 6x800m repeats',
      start: '07:00',
      end: '08:00',
      date: dateStr,
      cat: 'green',
      kind: 'health',
      detail: isSaturday
        ? 'Rest Day from heavy running. Foam roll and spine mobility'
        : '6x800m repeats with 90s float recovery · Target HR 142–155 bpm · 176+ SPM cadence',
      status: 'active',
    },
    {
      id: `breakfast-${dateStr}`,
      title: '🍳 Post-Workout Breakfast (28g Protein)',
      subtitle: '420 kcal · Moong Salad + 2 Boiled Eggs/Tofu + Coconut Water',
      start: '08:30',
      end: '09:15',
      date: dateStr,
      cat: 'peach',
      kind: 'health',
      detail: 'High protein post-workout fuel window. Replaces glycogen and repairs muscle tissue',
      status: 'active',
    },
    {
      id: `vitamins-${dateStr}`,
      title: '💊 Daily Multivitamin & Omega-3',
      subtitle: 'Essential micronutrients & joint recovery',
      start: '09:15',
      end: '09:30',
      date: dateStr,
      cat: 'purple',
      kind: 'health',
      detail: 'Prescription ℞ Daily Vitamin & Joint Mobility formulation',
      status: 'active',
    },
    {
      id: `deep-work-${dateStr}`,
      title: '💼 AKC Season Planning & Executive Focus',
      subtitle: 'KinderSports · Deep work block',
      start: '10:00',
      end: '11:00',
      date: dateStr,
      cat: 'gray',
      kind: 'work',
      detail: 'Key milestones, school schedules & coach alignment',
      status: 'active',
    },
    {
      id: `clinical-check-${dateStr}`,
      title: '🩺 Dr. NRYN AI Diagnostic Review',
      subtitle: 'Cardiovascular & Vitals trend check',
      start: '11:30',
      end: '12:00',
      date: dateStr,
      cat: 'purple',
      kind: 'health',
      detail: 'Clinical health status audit review & training readiness check',
      status: 'active',
    },
    {
      id: `lunch-${dateStr}`,
      title: '🥗 Balanced Lunch (Low Glycemic)',
      subtitle: 'Multigrain Roti, Dal Tadka, Spinach Palak & Cucumber Raita',
      start: '01:00',
      end: '01:45',
      date: dateStr,
      cat: 'peach',
      kind: 'health',
      detail: 'Low glycemic index meal prevents afternoon glucose crashes and optimizes focus',
      status: 'active',
    },
    {
      id: `afternoon-tea-${dateStr}`,
      title: '🍵 Afternoon Hydration & Green Tea',
      subtitle: '750 ml water / Lemon Green Tea & roasted chana',
      start: '03:30',
      end: '03:50',
      date: dateStr,
      cat: 'green',
      kind: 'health',
      detail: 'Electrolyte rehydration and antioxidant boost',
      status: 'active',
    },
    {
      id: `evening-yoga-${dateStr}`,
      title: '🧘 Restorative Yoga & Pranayama',
      subtitle: 'Supta Baddha Konasana + Anulom Vilom (15 min)',
      start: '06:30',
      end: '07:15',
      date: dateStr,
      cat: 'green',
      kind: 'spirit',
      detail: 'Post-desk spinal decompression and autonomic nervous system downshift',
      status: 'active',
    },
    {
      id: `dinner-${dateStr}`,
      title: '🍲 Light Recovery Dinner (Sleep Prep)',
      subtitle: 'Steamed vegetables, lentils & warm turmeric soup',
      start: '08:00',
      end: '08:45',
      date: dateStr,
      cat: 'peach',
      kind: 'health',
      detail: 'Finished 3 hours before sleep to maximize deep sleep and morning resting HR recovery',
      status: 'active',
    },
    {
      id: `sleep-prep-${dateStr}`,
      title: '🌙 Digital Sunset & Sleep Wind-down',
      subtitle: 'Screen-free relaxation · 7h+ Sleep Target',
      start: '09:30',
      end: '10:00',
      date: dateStr,
      cat: 'gray',
      kind: 'spirit',
      detail: 'Room temperature 20°C, zero blue light, preparing for 7h 06m optimal recovery sleep',
      status: 'active',
    },
  ];
}

export function getInitialMonthOverview(year: number, month: number): MonthOverview {
  const dots: Record<string, number> = {};
  const daysInMonth = new Date(year, month, 0).getDate();

  for (let day = 1; day <= daysInMonth; day++) {
    const dayStr = String(day).padStart(2, '0');
    const monthStr = String(month).padStart(2, '0');
    const fullDate = `${year}-${monthStr}-${dayStr}`;

    // Sunday has 7 events, weekday has 11 events
    const d = new Date(year, month - 1, day);
    const dayOfWeek = d.getDay();
    dots[fullDate] = dayOfWeek === 0 ? 7 : 11;
  }

  const totalEvents = Object.values(dots).reduce((a, b) => a + b, 0);

  return {
    year,
    month,
    dots,
    totalEvents,
  };
}

// Default export of initial events for today
export const INITIAL_CALENDAR_EVENTS: CalendarEvent[] = (() => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return getEventsForDate(`${y}-${m}-${day}`);
})();
