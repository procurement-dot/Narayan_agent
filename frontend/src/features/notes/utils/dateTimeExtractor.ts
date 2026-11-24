export interface ExtractedSchedule {
  date: string; // 'YYYY-MM-DD'
  startTime: string; // 'HH:MM'
  endTime: string; // 'HH:MM'
  cleanTitle: string;
  isSpecificTimeFound: boolean;
  rawTimeText?: string;
}

/**
 * Normalizes Marathi numerals (०-९) to ASCII digits (0-9)
 */
function normalizeNumerals(text: string): string {
  const devanagariDigits = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
  let res = text;
  for (let i = 0; i < 10; i++) {
    res = res.split(devanagariDigits[i]).join(String(i));
  }
  return res;
}

/**
 * Normalizes Marathi spoken number words into standard digits
 */
function normalizeMarathiWordNumbers(text: string): string {
  let res = text.toLowerCase();
  
  // Compound times
  res = res.replace(/\b(साडे\s*चार|sade\s*char)\b/g, '4:30 pm');
  res = res.replace(/\b(साडे\s*तीन|sade\s*tin|sade\s*teen)\b/g, '3:30 pm');
  res = res.replace(/\b(साडे\s*पाच|sade\s*pach)\b/g, '5:30 pm');
  res = res.replace(/\b(सव्वा\s*चार|savva\s*char)\b/g, '4:15 pm');
  res = res.replace(/\b(पावणे\s*चार|pavne\s*char)\b/g, '3:45 pm');
  res = res.replace(/\b(साडे\s*दोन|sade\s*don)\b/g, '2:30 pm');

  // Single word numbers
  res = res.replace(/\b(चार|char)\s*(वाजता|pm|la|ला)?\b/g, '4 pm ');
  res = res.replace(/\b(तीन|tin|teen)\s*(वाजता|pm|la|ला)?\b/g, '3 pm ');
  res = res.replace(/\b(पाच|pach)\s*(वाजता|pm|la|ला)?\b/g, '5 pm ');
  res = res.replace(/\b(दोन|don)\s*(वाजता|pm|la|ला)?\b/g, '2 pm ');
  res = res.replace(/\b(एक|ek)\s*(वाजता|pm|la|ला)?\b/g, '1 pm ');
  res = res.replace(/\b(सहा|saha)\s*(वाजता|pm|la|ला)?\b/g, '6 pm ');
  res = res.replace(/\b(सात|saat)\s*(वाजता|pm|la|ला)?\b/g, '7 pm ');
  res = res.replace(/\b(दहा|daha)\s*(वाजता|am|la|ला)?\b/g, '10 am ');
  res = res.replace(/\b(अकरा|akara)\s*(वाजता|am|la|ला)?\b/g, '11 am ');
  res = res.replace(/\b(बारा|bara)\s*(वाजता|pm|la|ला)?\b/g, '12 pm ');

  return res;
}

/**
 * Intelligently extracts scheduled date, start time, end time and meeting title
 * from spoken natural language (Marathi, English, Hindi, Hinglish).
 */
export function extractScheduleFromText(rawText: string, referenceDate: Date = new Date()): ExtractedSchedule {
  let norm = normalizeNumerals(rawText || '');
  norm = normalizeMarathiWordNumbers(norm);
  norm = norm.toLowerCase().trim();

  // 1. Determine Date (Default is Today)
  const targetDate = new Date(referenceDate);
  const isTomorrow = /\b(tomorrow|udya|उद्या|next day)\b/i.test(norm);
  const isDayAfter = /\b(day after tomorrow|parwa|parva|परवा)\b/i.test(norm);

  if (isTomorrow) {
    targetDate.setDate(targetDate.getDate() + 1);
  } else if (isDayAfter) {
    targetDate.setDate(targetDate.getDate() + 2);
  }

  const y = targetDate.getFullYear();
  const m = String(targetDate.getMonth() + 1).padStart(2, '0');
  const d = String(targetDate.getDate()).padStart(2, '0');
  const dateStr = `${y}-${m}-${d}`;

  // 2. Determine Time
  let hour = -1;
  let minute = 0;
  let rawTimeMatch = '';
  let isPmExplicit = false;
  let isAmExplicit = false;

  // Check explicit AM/PM context in the text
  if (/\b(pm|p\.m\.|संध्याकाळी|दुपारी|रात्री|afternoon|evening|night)\b/i.test(norm)) {
    isPmExplicit = true;
  }
  if (/\b(am|a\.m\.|सकाळी|morning)\b/i.test(norm)) {
    isAmExplicit = true;
  }

  // Regex 1: "3.50 pm", "3:50 pm", "4.00 pm", "4:00", "3.50"
  const timeWithMinRegex = /(?:at\s+|around\s+|@\s*)?(\d{1,2})[:.](\d{2})\s*(am|pm|a\.m\.|p\.m\.)?/i;
  const match1 = norm.match(timeWithMinRegex);

  if (match1) {
    hour = parseInt(match1[1], 10);
    minute = parseInt(match1[2], 10);
    rawTimeMatch = match1[0];
    if (match1[3]) {
      if (/pm/i.test(match1[3])) isPmExplicit = true;
      if (/am/i.test(match1[3])) isAmExplicit = true;
    }
  } else {
    // Regex 2: "4 pm", "4pm", "3 pm", "11 am"
    const hourOnlyRegex = /(?:at\s+|around\s+|@\s*)?(\d{1,2})\s*(am|pm|a\.m\.|p\.m\.)/i;
    const match2 = norm.match(hourOnlyRegex);
    if (match2) {
      hour = parseInt(match2[1], 10);
      minute = 0;
      rawTimeMatch = match2[0];
      if (/pm/i.test(match2[2])) isPmExplicit = true;
      if (/am/i.test(match2[2])) isAmExplicit = true;
    } else {
      // Regex 3: Marathi "4 वाजता", "3 वाजता", "दुपारी 4"
      const marathiTimeRegex = /(?:दुपारी|संध्याकाळी|सकाळी|रात्री)?\s*(\d{1,2})(?:[:.](\d{2}))?\s*(?:वाजता|la|ला)/i;
      const match3 = norm.match(marathiTimeRegex);
      if (match3) {
        hour = parseInt(match3[1], 10);
        minute = match3[2] ? parseInt(match3[2], 10) : 0;
        rawTimeMatch = match3[0];
      }
    }
  }

  const isSpecificTimeFound = hour >= 0 && hour <= 24 && minute >= 0 && minute < 60;

  if (isSpecificTimeFound) {
    // Convert to 24-hour format
    if (isPmExplicit && hour < 12) {
      hour += 12;
    } else if (isAmExplicit && hour === 12) {
      hour = 0;
    } else if (!isPmExplicit && !isAmExplicit) {
      // Default heuristics for typical work meetings: 1 to 7 without AM is usually PM (13:00 to 19:00)
      if (hour >= 1 && hour <= 7) {
        hour += 12;
      }
    }
  } else {
    // Fallback: Current time + 5 mins
    const now = new Date();
    hour = now.getHours();
    minute = now.getMinutes();
  }

  // Ensure bounds
  hour = Math.min(23, Math.max(0, hour));
  minute = Math.min(59, Math.max(0, minute));

  const startStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

  // End time: +40 minutes
  const totalEndMin = hour * 60 + minute + 40;
  const endH = Math.min(23, Math.floor(totalEndMin / 60));
  const endM = totalEndMin % 60;
  const endStr = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;

  // 3. Extract Clean Title from Transcript
  // Remove time phrases like "today", "tomorrow", "4 pm", "3.50 pm", "are", "aahe", "ahe", "वाजता"
  let cleaned = rawText
    .replace(/\b(today|tomorrow|udya|parwa|aaj|आहे|aahe|ahe|are|at|around|वाजता|ला|pm|am)\b/gi, ' ')
    .replace(/\d{1,2}[:.]\d{2}/g, ' ')
    .replace(/\b\d{1,2}\s*(pm|am)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // If words remain, capitalize them nicely
  let cleanTitle = '🎙️ Meeting';
  if (cleaned.length >= 3) {
    const titleWords = cleaned
      .split(' ')
      .filter((w) => w.length > 0)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
    cleanTitle = `🎙️ ${titleWords}`;
  }

  // Clean title without repeating time stamp inside title
  if (!cleanTitle || cleanTitle.trim() === '🎙️') {
    cleanTitle = '🎙️ Meeting Discussion';
  }

  return {
    date: dateStr,
    startTime: startStr,
    endTime: endStr,
    cleanTitle,
    isSpecificTimeFound,
    rawTimeText: rawTimeMatch,
  };
}
