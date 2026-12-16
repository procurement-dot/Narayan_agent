import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useCalendarStore } from './calendar.store';
import {
  useNavigationStore,
  STANDALONE_NOTES_MODE,
  STANDALONE_WORK_MODE,
} from '../navigation/navigation.store';
import { CalendarEvent } from './calendar.types';
import { useToast } from '../../shared/components/Toast';
import { lockScreenService } from './lockScreen.service';
import { NotificationsSheet } from './components/NotificationsSheet';

const UNIT = 86; // 86px per hour (exact match to HTML prototype)
const START_HOUR = 5;
const LAST_HOUR = 25;

interface CriticalApprovalItem {
  id: string;
  category: 'workout_safety' | 'new_supplement' | 'schedule_clash' | 'family_checkup';
  badge: string;
  badgeColor: string;
  badgeBg: string;
  title: string;
  subtitle: string;
  detail: string;
  actionLabel: string;
  actionColor: string;
  impactNote: string;
}

const INITIAL_CRITICAL_APPROVALS: CriticalApprovalItem[] = [
  {
    id: 'appr-recovery-safety',
    category: 'workout_safety',
    badge: 'Workout Safety',
    badgeColor: '#c2410c',
    badgeBg: '#ffedd5',
    title: 'Low Recovery Alert · Shift Hard Run to Recovery Walk?',
    subtitle: 'Sleep was 4h 45m · Resting HR 58 bpm (+6 bpm elevated)',
    detail: "Today's scheduled 6 km Interval repeats carries elevated soft-tissue strain risk. Clinical engine recommends downgrading to a 30-min gentle restorative walk.",
    impactNote: 'Replaces 07:00 AM Interval Run with 30-min Recovery Walk in Calendar',
    actionLabel: '✓ Switch to Recovery Walk',
    actionColor: '#15803d',
  },
  {
    id: 'appr-vitd3-new',
    category: 'new_supplement',
    badge: 'New Prescription ℞',
    badgeColor: '#7c3aed',
    badgeBg: '#f3e8ff',
    title: 'Low Vitamin D3 Detected · Schedule Weekly Dose?',
    subtitle: 'Lab Diagnostic Audit: 24 ng/mL (Optimal is 40–70)',
    detail: 'Weekly Cholecalciferol (60,000 IU) supplementation recommended with Sunday breakfast for optimal bone density and muscular recovery.',
    impactNote: 'Adds recurring Sunday 09:30 AM Vitamin D3 dose to Calendar',
    actionLabel: '✓ Approve & Schedule D3',
    actionColor: '#7c3aed',
  },
  {
    id: 'appr-lunch-clash',
    category: 'schedule_clash',
    badge: 'Schedule Conflict',
    badgeColor: '#b45309',
    badgeBg: '#fef3c7',
    title: 'Client Meeting Conflicts with Lunch · Shift to 02:00 PM?',
    subtitle: 'Client Negotiation Call synced at 01:00 PM',
    detail: 'Your 01:00 PM Balanced Lunch overlaps with an incoming executive meeting. Shifting lunch by 1 hour preserves digestive health without missing the call.',
    impactNote: 'Shifts Balanced Lunch from 01:00 PM to 02:00 PM in Calendar',
    actionLabel: '✓ Shift Lunch to 2:00 PM',
    actionColor: '#b45309',
  },
  {
    id: 'appr-mother-checkup',
    category: 'family_checkup',
    badge: 'Senior Care Checkup',
    badgeColor: '#0369a1',
    badgeBg: '#e0f2fe',
    title: "Mother's Glucose Review Due · Confirm Dec 05 Lab Slot?",
    subtitle: 'Sulbha (62y) · 30-Day Follow-up Protocol',
    detail: 'Previous HbA1c was slightly elevated at 6.2%. Preventive care cadence recommends fasting blood glucose and blood pressure review on Dec 05 at 09:00 AM.',
    impactNote: "Books Dec 05 (09:00 AM) Lab Checkup in Calendar",
    actionLabel: "✓ Confirm Mother's Checkup",
    actionColor: '#0369a1',
  },
];

const NOTES_CRITICAL_APPROVALS: CriticalApprovalItem[] = [];

export const CalendarScreen: React.FC = () => {
  const {
    events,
    mode,
    setMode,
    selectedDate,
    setSelectedDate,
    monthOverview,
    monthViewDate,
    setMonthViewDate,
    isAddTaskOpen,
    openAddTask,
    closeAddTask,
    addEvent,
    deleteEvent,
    updateEvent,
    selectedEvent,
    selectEvent,
    fetchDayEvents,
    fetchMonthOverview,
    syncGoogleCalendar,
    isSyncing,
    openNotifications,
    unreadNotificationsCount,
    fetchNotifications,
    fetchNotificationsCount,
  } = useCalendarStore();

  const { openDock } = useNavigationStore();
  const { showToast } = useToast();

  const scrollRef = useRef<ScrollView>(null);

  const [isPhoneLocked, setIsPhoneLocked] = useState(false);

  // Fetch initial day events and month overview, notifications & initialize Lock Screen Calendar Service
  useEffect(() => {
    fetchDayEvents();
    fetchMonthOverview();
    fetchNotifications();
    fetchNotificationsCount();

    // Start Lock Screen Calendar Service
    lockScreenService.startLockScreenService().catch(() => {});
    lockScreenService.isKeyguardLocked().then(setIsPhoneLocked).catch(() => {});

    const lockInterval = setInterval(() => {
      lockScreenService.isKeyguardLocked().then(setIsPhoneLocked).catch(() => {});
    }, 4000);

    return () => clearInterval(lockInterval);
  }, []);

  // Today string
  const todayStr = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }, []);

  const isSelectedToday = selectedDate === todayStr;

  // Current clock time calculation
  const [nowTime, setNowTime] = useState(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });

  useEffect(() => {
    const timer = setInterval(() => {
      const d = new Date();
      setNowTime(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  const nowMinutes = (() => {
    const [h, m] = nowTime.split(':').map(Number);
    return h * 60 + m;
  })();

  const currentHour = Math.floor(nowMinutes / 60);

  // Reliable cross-platform scroll helper (supports React Native Web DOM node and Native)
  const scrollToY = (targetY: number) => {
    try {
      const node = (scrollRef.current as any)?.getScrollableNode?.() || (scrollRef.current as any);
      if (node && typeof node.scrollTo === 'function') {
        node.scrollTo({ top: targetY, behavior: 'smooth' });
      } else if (node && typeof node.scrollTop !== 'undefined') {
        node.scrollTop = targetY;
      } else if (scrollRef.current?.scrollTo) {
        scrollRef.current.scrollTo({ y: targetY, animated: true });
      }
    } catch (_) {}
  };

  const scrollToNow = () => {
    const targetY = Math.max(0, (nowMinutes - START_HOUR * 60) * (UNIT / 60) - 180);
    scrollToY(targetY);
  };

  // Auto-scroll to current time on mount in timeline mode
  useEffect(() => {
    if (mode === 'timeline') {
      const t1 = setTimeout(scrollToNow, 100);
      const t2 = setTimeout(scrollToNow, 400);
      const t3 = setTimeout(scrollToNow, 900);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
        clearTimeout(t3);
      };
    }
  }, [mode, events.length]);

  // Add Task Form state
  const [newTitle, setNewTitle] = useState('');
  const [newDetail, setNewDetail] = useState('');
  const [newStart, setNewStart] = useState('14:00');
  const [newEnd, setNewEnd] = useState('15:00');
  const [newCat, setNewCat] = useState<'peach' | 'green' | 'purple' | 'gray'>('peach');
  const [syncToGoogle, setSyncToGoogle] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleSaveTask = async () => {
    if (!newTitle.trim()) {
      showToast('Please enter a task title', 'warning');
      return;
    }
    try {
      setIsSaving(true);
      await addEvent({
        title: newTitle.trim(),
        subtitle: 'Scheduled rhythm',
        detail: newDetail.trim() || undefined,
        start: newStart,
        end: newEnd,
        cat: newCat,
        kind: 'work',
        date: selectedDate,
        syncToGoogle,
      });
      setNewTitle('');
      setNewDetail('');
      setSyncToGoogle(false);
      closeAddTask();
      showToast('Added to Calendar', 'success');
    } catch (err: any) {
      showToast('Could not save task', 'warning');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSelected = async () => {
    if (!selectedEvent) return;
    try {
      const eventId = selectedEvent.id;
      selectEvent(null);
      await deleteEvent(eventId);
      showToast('Task removed', 'info');
    } catch (err) {
      showToast('Failed to delete task', 'warning');
    }
  };

  const handleConfirmToCalendar = async (item: CalendarEvent) => {
    try {
      await addEvent({
        title: item.title,
        subtitle: item.subtitle,
        detail: item.detail,
        start: item.start,
        end: item.end,
        cat: item.cat,
        kind: item.kind,
        date: item.date || selectedDate,
      });
      selectEvent(null);
      showToast('Confirmed & Added to Calendar Rhythm', 'success');
    } catch {
      showToast('Could not save to Calendar', 'warning');
    }
  };

  // Critical Health & Rhythm Approvals State
  const [isApprovalsOpen, setIsApprovalsOpen] = useState(false);
  const [pendingApprovals, setPendingApprovals] = useState<CriticalApprovalItem[]>(
    STANDALONE_NOTES_MODE || STANDALONE_WORK_MODE ? NOTES_CRITICAL_APPROVALS : INITIAL_CRITICAL_APPROVALS
  );

  const handleAcceptApproval = async (item: CriticalApprovalItem) => {
    try {
      if (item.id === 'appr-recovery-safety') {
        const workoutEvent = events.find(
          (e) => e.title.includes('Run') || e.title.includes('Cadence') || e.id.includes('workout')
        );
        if (workoutEvent) {
          await updateEvent(workoutEvent.id, {
            title: '🧘 Restorative Recovery Walk (30 min)',
            subtitle: 'Gentle aerobic walk · Low strain reset',
            start: '07:00',
            end: '07:30',
            detail: 'Downgraded from 6km interval repeats due to low sleep recovery score (4h 45m).',
            cat: 'green',
            kind: 'health',
          });
        } else {
          await addEvent({
            title: '🧘 Restorative Recovery Walk (30 min)',
            subtitle: 'Gentle aerobic walk · Low strain reset',
            start: '07:00',
            end: '07:30',
            cat: 'green',
            kind: 'health',
            detail: 'Downgraded from 6km interval repeats due to low sleep recovery score (4h 45m).',
          });
        }
        showToast('Switched 07:00 AM workout to 30-min Recovery Walk!', 'success');
      } else if (item.id === 'appr-vitd3-new') {
        await addEvent({
          title: '💊 Weekly Vitamin D3 (60,000 IU)',
          subtitle: 'Cholecalciferol · Take with Sunday breakfast fats',
          start: '09:30',
          end: '09:45',
          cat: 'purple',
          kind: 'health',
          detail: 'Weekly prescription supplementation recommended in Clinical Vitality Audit',
        });
        showToast('Scheduled weekly Vitamin D3 dose for Sundays at 09:30 AM!', 'success');
      } else if (item.id === 'appr-lunch-clash') {
        const lunchEvent = events.find((e) => e.title.includes('Lunch') || e.id.includes('lunch'));
        if (lunchEvent) {
          await updateEvent(lunchEvent.id, {
            start: '14:00',
            end: '14:45',
            subtitle: 'Shifted by 1 hr to accommodate 01:00 PM client meeting',
          });
        } else {
          await addEvent({
            title: '🥗 Balanced Lunch (Low Glycemic)',
            subtitle: 'Shifted by 1 hr to accommodate 01:00 PM client meeting',
            start: '14:00',
            end: '14:45',
            cat: 'peach',
            kind: 'health',
          });
        }
        showToast('Shifted Balanced Lunch to 02:00 PM!', 'success');
      } else if (item.id === 'appr-mother-checkup') {
        await addEvent({
          title: "🩺 Mother's Fasting Glucose & BP Checkup",
          subtitle: 'Sulbha (62y) · Senior Care Cadence Review',
          start: '09:00',
          end: '10:15',
          date: '2026-12-05',
          cat: 'purple',
          kind: 'health',
          detail: 'Fasting Glucose, HbA1c, Blood Pressure follow-up with Dr. NRYN AI Preventive Care',
        });
        showToast("Confirmed Mother's Dec 05 checkup in Calendar!", 'success');
      }

      setPendingApprovals((prev) => prev.filter((p) => p.id !== item.id));
    } catch {
      showToast('Could not process approval', 'warning');
    }
  };

  const handleDismissApproval = (itemId: string) => {
    setPendingApprovals((prev) => prev.filter((p) => p.id !== itemId));
    showToast('Approval dismissed', 'info');
  };

  const crossModuleCounts = useMemo(() => {
    let meetings = 0;
    let emailTasks = 0;
    let notesItems = 0;
    let healthItems = 0;
    let workItems = 0;
    let googleItems = 0;

    for (const e of events) {
      if (e.source === 'email_meeting') meetings++;
      else if (e.source === 'email_proposal') emailTasks++;
      else if (e.source === 'notes_mom' || e.source === 'notes_action') notesItems++;
      else if (e.source === 'health_event') healthItems++;
      else if (e.source === 'work_task') workItems++;
      else if (e.source === 'google_calendar') googleItems++;
    }

    return {
      meetings,
      emailTasks,
      notesItems,
      healthItems,
      workItems,
      googleItems,
      total: meetings + emailTasks + notesItems + healthItems + workItems + googleItems,
    };
  }, [events]);

  // Collision-aware layout positions for overlapping events
  const layoutEvents = useMemo(() => {
    const mapped = events.map((e) => {
      const [sh, sm] = (e.start || '09:00').split(':').map(Number);
      const [eh, em] = (e.end || '10:00').split(':').map(Number);
      const startM = (sh || 0) * 60 + (sm || 0);
      const endM = (eh || 0) * 60 + (em || 0);
      return {
        ...e,
        startM,
        endM: Math.max(startM + 25, endM),
      };
    }).sort((a, b) => a.startM - b.startM);

    const clusters: Array<typeof mapped> = [];
    let currentCluster: typeof mapped = [];
    let clusterEnd = -1;

    for (const ev of mapped) {
      if (currentCluster.length === 0) {
        currentCluster.push(ev);
        clusterEnd = ev.endM;
      } else if (ev.startM < clusterEnd) {
        currentCluster.push(ev);
        clusterEnd = Math.max(clusterEnd, ev.endM);
      } else {
        clusters.push(currentCluster);
        currentCluster = [ev];
        clusterEnd = ev.endM;
      }
    }
    if (currentCluster.length > 0) clusters.push(currentCluster);

    const result: Array<typeof mapped[0] & { colIndex: number; totalCols: number }> = [];

    for (const cluster of clusters) {
      const totalCols = Math.min(cluster.length, 2);
      cluster.forEach((ev, idx) => {
        result.push({
          ...ev,
          colIndex: idx % totalCols,
          totalCols,
        });
      });
    }

    return result;
  }, [events]);

  const handleManualSync = async () => {
    try {
      showToast('Syncing with Google Calendar...', 'info');
      const res = await syncGoogleCalendar();
      if (res?.result?.warning === 'GOOGLE_CALENDAR_DISABLED') {
        showToast('Google Calendar API not enabled in Google Cloud Console', 'warning');
        console.warn('To enable Google Calendar API, open: https://console.developers.google.com/apis/api/calendar-json.googleapis.com/overview?project=336166526092');
      } else if (res && res.result && res.result.synced > 0) {
        showToast(`Synced ${res.result.synced} events from Google Calendar`, 'success');
      } else {
        showToast('Calendar is up to date', 'info');
      }
    } catch (err: any) {
      showToast('Could not sync calendar', 'warning');
    }
  };

  // Month navigation helpers
  const handlePrevMonth = () => {
    const prevM = monthViewDate.month === 1 ? 12 : monthViewDate.month - 1;
    const prevY = monthViewDate.month === 1 ? monthViewDate.year - 1 : monthViewDate.year;
    setMonthViewDate(prevY, prevM);
  };

  const handleNextMonth = () => {
    const nextM = monthViewDate.month === 12 ? 1 : monthViewDate.month + 1;
    const nextY = monthViewDate.month === 12 ? monthViewDate.year + 1 : monthViewDate.year;
    setMonthViewDate(nextY, nextM);
  };

  const monthTitleStr = useMemo(() => {
    const d = new Date(monthViewDate.year, monthViewDate.month - 1, 1);
    return d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  }, [monthViewDate.year, monthViewDate.month]);

  // Calendar Grid generation
  const monthGridDays = useMemo(() => {
    // 0 = Sunday, 1 = Monday ... 6 = Saturday -> convert to Monday=0
    const rawFirst = new Date(monthViewDate.year, monthViewDate.month - 1, 1).getDay();
    const blankCount = (rawFirst + 6) % 7;
    const totalDays = new Date(monthViewDate.year, monthViewDate.month, 0).getDate();

    const blanks = Array.from({ length: blankCount }).map((_, i) => ({
      key: `blank-${i}`,
      isBlank: true,
      dayNum: 0,
      dateStr: '',
    }));

    const days = Array.from({ length: totalDays }).map((_, i) => {
      const dayNum = i + 1;
      const padM = String(monthViewDate.month).padStart(2, '0');
      const padD = String(dayNum).padStart(2, '0');
      const dateStr = `${monthViewDate.year}-${padM}-${padD}`;
      return {
        key: `day-${dayNum}`,
        isBlank: false,
        dayNum,
        dateStr,
      };
    });

    return [...blanks, ...days];
  }, [monthViewDate.year, monthViewDate.month]);

  const getCatStyles = (cat: CalendarEvent['cat']) => {
    switch (cat) {
      case 'green':
        return { bg: '#ecf3ee', border: '#89aa94' };
      case 'peach':
        return { bg: '#fcf1ec', border: '#d4805c' };
      case 'purple':
        return { bg: '#f1eff7', border: '#a69bbe' };
      case 'gray':
      default:
        return { bg: '#f1f2ef', border: '#afb4ae' };
    }
  };

  const nowLineY = (nowMinutes - START_HOUR * 60) * (UNIT / 60);

  // Formatted date string for top header
  const displayHeaderDate = useMemo(() => {
    const parts = selectedDate.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).toUpperCase();
  }, [selectedDate]);

  return (
    <View style={styles.container}>
      {/* Top Bar with Brand & Day Stamp */}
      <View style={styles.topHeader}>
        <View style={styles.brandRow}>
          <TouchableOpacity onPress={openDock} style={styles.menuBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={styles.menuIcon}>☰</Text>
          </TouchableOpacity>
          <View style={styles.brandContainer}>
            <Text style={styles.brandText}>NRYN</Text>
            <View style={styles.brandSun} />
          </View>
        </View>

        <View style={styles.dayStamp}>
          <View style={styles.dayStampTopRow}>
            <Text style={styles.dayStampText}>{displayHeaderDate}</Text>
            {!isSelectedToday && (
              <TouchableOpacity
                onPress={() => setSelectedDate(todayStr)}
                style={styles.jumpTodayBtn}
              >
                <Text style={styles.jumpTodayText}>Today</Text>
              </TouchableOpacity>
            )}
          </View>
          <Text style={styles.dayStampSub}>
            {isSelectedToday ? 'Today · Live time' : 'Selected day'}
          </Text>

          {/* Day / Calendar toggle & Sync */}
          <View style={styles.controlsRow}>
            <View style={styles.dayToggle}>
              <TouchableOpacity
                style={[styles.toggleBtn, mode === 'timeline' && styles.toggleBtnActive]}
                onPress={() => setMode('timeline')}
              >
                <Text style={[styles.toggleText, mode === 'timeline' && styles.toggleTextActive]}>
                  Day
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.toggleBtn, mode === 'month' && styles.toggleBtnActive]}
                onPress={() => setMode('month')}
              >
                <Text style={[styles.toggleText, mode === 'month' && styles.toggleTextActive]}>
                  Calendar
                </Text>
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <TouchableOpacity
                style={[styles.syncHeaderBtn, isSyncing && styles.syncHeaderBtnDisabled]}
                onPress={handleManualSync}
                disabled={isSyncing}
                activeOpacity={0.7}
              >
                {isSyncing ? (
                  <ActivityIndicator size="small" color="#27382d" />
                ) : (
                  <Text style={styles.syncHeaderBtnText}>Sync ↻</Text>
                )}
              </TouchableOpacity>

              {/* Critical Approvals Bell Button (Health mode only) */}
              {!STANDALONE_WORK_MODE && !STANDALONE_NOTES_MODE && (
                <TouchableOpacity
                  style={styles.bellHeaderBtn}
                  onPress={() => setIsApprovalsOpen(true)}
                  activeOpacity={0.7}
                  accessibilityLabel="Critical Health & Rhythm Approvals"
                >
                  <Text style={styles.bellIconText}>🔔</Text>
                  {pendingApprovals.length > 0 && (
                    <View style={styles.bellBadge}>
                      <Text style={styles.bellBadgeText}>{pendingApprovals.length}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              )}

              {/* Cross-module notifications */}
            <TouchableOpacity
              style={styles.bellHeaderBtn}
              onPress={openNotifications}
              activeOpacity={0.7}
              accessibilityLabel="Calendar notifications"
            >
              <Text style={styles.bellIconText}>🔔</Text>
              {unreadNotificationsCount > 0 && (
                <View style={styles.bellBadge}>
                  <Text style={styles.bellBadgeText}>
                    {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>

      {/* Cross-Module Signals Bar */}
      {crossModuleCounts.total > 0 && (
        <View style={styles.crossModuleBar}>
          <Text style={styles.crossModuleKicker}>SIGNALS</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.crossModulePills}>
            {crossModuleCounts.meetings > 0 && (
              <View style={[styles.moduleSignalPill, { backgroundColor: '#fcf1ec', borderColor: '#d4805c' }]}>
                <Text style={[styles.moduleSignalText, { color: '#b35d38' }]}>
                  ✉ {crossModuleCounts.meetings} {crossModuleCounts.meetings === 1 ? 'Meeting' : 'Meetings'}
                </Text>
              </View>
            )}
            {crossModuleCounts.emailTasks > 0 && (
              <View style={[styles.moduleSignalPill, { backgroundColor: '#f1eff7', borderColor: '#a69bbe' }]}>
                <Text style={[styles.moduleSignalText, { color: '#6548a8' }]}>
                  ✉ {crossModuleCounts.emailTasks} Email {crossModuleCounts.emailTasks === 1 ? 'Task' : 'Tasks'}
                </Text>
              </View>
            )}
            {crossModuleCounts.notesItems > 0 && (
              <View style={[styles.moduleSignalPill, { backgroundColor: '#eef6f3', borderColor: '#84b8a2' }]}>
                <Text style={[styles.moduleSignalText, { color: '#27694f' }]}>
                  📝 {crossModuleCounts.notesItems} Notes MoM
                </Text>
              </View>
            )}
            {crossModuleCounts.healthItems > 0 && (
              <View style={[styles.moduleSignalPill, { backgroundColor: '#ecf3ee', borderColor: '#89aa94' }]}>
                <Text style={[styles.moduleSignalText, { color: '#386345' }]}>
                  🏃 {crossModuleCounts.healthItems} Health
                </Text>
              </View>
            )}
            {crossModuleCounts.workItems > 0 && (
              <View style={[styles.moduleSignalPill, { backgroundColor: '#fcf1ec', borderColor: '#d4805c' }]}>
                <Text style={[styles.moduleSignalText, { color: '#b35d38' }]}>
                  💼 {crossModuleCounts.workItems} Work Synced
                </Text>
              </View>
            )}
            {crossModuleCounts.googleItems > 0 && (
              <View style={[styles.moduleSignalPill, { backgroundColor: '#ecf3ee', borderColor: '#89aa94' }]}>
                <Text style={[styles.moduleSignalText, { color: '#2d6a4f' }]}>
                  📅 {crossModuleCounts.googleItems} Google
                </Text>
              </View>
            )}
          </ScrollView>
        </View>
      )}

      {/* Main Content: 24-Hour Rolling Clock or Month View */}
      {mode === 'timeline' ? (
        <ScrollView
          ref={scrollRef}
          style={styles.timelineScroll}
          contentContainerStyle={styles.timelineContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.clockTrack}>
            {/* Hour digits and horizontal lines */}
            {Array.from({ length: LAST_HOUR - START_HOUR + 1 }).map((_, i) => {
              const hour = START_HOUR + i;
              const isNear = hour === currentHour && isSelectedToday;
              const topPos = i * UNIT;
              return (
                <View
                  key={hour}
                  pointerEvents="none"
                  style={[styles.hourRow, { top: topPos }]}
                >
                  <View style={styles.hourDigitBox}>
                    <Text
                      style={[styles.hourDigit, isNear && styles.hourDigitNear]}
                      allowFontScaling={false}
                    >
                      {String(hour % 24).padStart(2, '0')}
                    </Text>
                  </View>
                  <View style={styles.hourRule} />
                </View>
              );
            })}

            {/* Vertical timeline track line at left 82px */}
            <View style={styles.verticalTrack} />

            {/* Plus buttons between hours to add tasks */}
            {Array.from({ length: LAST_HOUR - START_HOUR }).map((_, i) => {
              const hour = START_HOUR + i;
              const topPos = i * UNIT + 12;
              return (
                <TouchableOpacity
                  key={`slot-${hour}`}
                  style={[styles.slotBtn, { top: topPos }]}
                  onPress={() => {
                    setNewStart(`${String(hour % 24).padStart(2, '0')}:00`);
                    setNewEnd(`${String((hour + 1) % 24).padStart(2, '0')}:00`);
                    openAddTask();
                  }}
                  activeOpacity={0.6}
                >
                  <Text style={styles.slotBtnText}>＋</Text>
                </TouchableOpacity>
              );
            })}

            {/* Live Terracotta NOW Line (only shown when viewing today) */}
            {isSelectedToday && nowMinutes >= START_HOUR * 60 && nowMinutes <= LAST_HOUR * 60 && (
              <View style={[styles.nowLine, { top: nowLineY }]}>
                <View style={styles.nowBadge}>
                  <Text style={styles.nowBadgeText}>{nowTime}</Text>
                </View>
                <View style={styles.nowDot} />
                <View style={styles.nowRule} />
              </View>
            )}

            {/* Intention Event Cards */}
            {layoutEvents.map((e) => {
              const [sh, sm] = (e.start || '09:00').split(':').map(Number);
              const [eh, em] = (e.end || '10:00').split(':').map(Number);
              const startM = (sh || 0) * 60 + (sm || 0);
              const endM = (eh || 0) * 60 + (em || 0);
              const top = (startM - START_HOUR * 60) * (UNIT / 60) + 14;
              const durationM = Math.max(20, endM - startM);
              const span = (durationM * UNIT) / 60;
              const height = Math.max(42, Math.min(110, span - 8));

              if (top < 0) return null;

              const isMultiCol = e.totalCols > 1;
              const colStyle = isMultiCol
                ? e.colIndex === 0
                  ? { left: 104, width: '42%' as any }
                  : { left: '54%' as any, right: 10 }
                : { left: 104, right: 12, maxWidth: 520 };

              const borderCol =
                e.cat === 'green'
                  ? '#89aa94'
                  : e.cat === 'purple'
                  ? '#a69bbe'
                  : e.cat === 'gray'
                  ? '#afb4ae'
                  : '#d4805c';

              return (
                <TouchableOpacity
                  key={e.id}
                  style={[
                    styles.intentionCard,
                    colStyle,
                    {
                      top,
                      minHeight: height,
                      borderLeftColor: borderCol,
                    },
                  ]}
                  onPress={() => selectEvent(e)}
                  activeOpacity={0.7}
                >
                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.intentionTime}>
                      {e.start} – {e.end}
                    </Text>
                    {e.source === 'google_calendar' && (
                      <View style={styles.tagGoogle}>
                        <Text style={styles.tagGoogleText}>Google</Text>
                      </View>
                    )}
                    {e.source === 'email_meeting' && (
                      <View style={styles.tagMeeting}>
                        <Text style={styles.tagMeetingText}>✉ Meeting</Text>
                      </View>
                    )}
                    {e.source === 'email_proposal' && (
                      <View style={styles.tagAction}>
                        <Text style={styles.tagActionText}>✉ Task</Text>
                      </View>
                    )}
                    {e.source === 'notes_mom' && (
                      <View style={styles.tagMom}>
                        <Text style={styles.tagMomText}>📝 MoM</Text>
                      </View>
                    )}
                    {e.source === 'notes_action' && (
                      <View style={styles.tagNoteAction}>
                        <Text style={styles.tagNoteActionText}>📝 Action</Text>
                      </View>
                    )}
                    {e.source === 'health_event' && (
                      <View style={styles.tagHealth}>
                        <Text style={styles.tagHealthText}>🏃 Health</Text>
                      </View>
                    )}
                    {e.source === 'work_task' && (
                      <View style={styles.tagHealth}>
                        <Text style={styles.tagHealthText}>💼 Work</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.intentionName} numberOfLines={2}>
                    {e.title}
                  </Text>
                  {e.subtitle ? (
                    <Text style={styles.intentionSub} numberOfLines={1}>
                      {e.subtitle}
                    </Text>
                  ) : null}
                </TouchableOpacity>
              );
            })}

            {/* Empty state when no events scheduled */}
            {events.length === 0 && (
              <View
                style={[
                  styles.emptyStateCard,
                  {
                    top: isSelectedToday
                      ? Math.min(Math.max(nowLineY + 24, 200), (LAST_HOUR - START_HOUR - 3) * UNIT)
                      : (10 - START_HOUR) * UNIT,
                  },
                ]}
              >
                <Text style={styles.emptyStateTitle}>Clear day ahead</Text>
                <Text style={styles.emptyStateText}>
                  No scheduled events for this day. Tap ＋ next to any hour to add a task, or sync Google Calendar.
                </Text>
                <TouchableOpacity
                  style={styles.emptyStateBtn}
                  onPress={handleManualSync}
                  disabled={isSyncing}
                  activeOpacity={0.8}
                >
                  <Text style={styles.emptyStateBtnText}>
                    {isSyncing ? 'Syncing...' : 'Sync Google Calendar ↻'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </ScrollView>
      ) : (
        /* Month View */
        <ScrollView style={styles.monthScroll} showsVerticalScrollIndicator={false}>
          <View style={styles.monthCard}>
            <View style={styles.monthNavRow}>
              <TouchableOpacity onPress={handlePrevMonth} style={styles.monthNavBtn}>
                <Text style={styles.monthNavBtnText}>‹</Text>
              </TouchableOpacity>
              <Text style={styles.monthTitle}>{monthTitleStr}</Text>
              <TouchableOpacity onPress={handleNextMonth} style={styles.monthNavBtn}>
                <Text style={styles.monthNavBtnText}>›</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.weekdaysRow}>
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, i) => (
                <Text key={i} style={styles.weekdayText}>
                  {day}
                </Text>
              ))}
            </View>

            {/* Dynamic Calendar Grid */}
            <View style={styles.daysGrid}>
              {monthGridDays.map((item) => {
                if (item.isBlank) {
                  return <View key={item.key} style={styles.dayCellBlank} />;
                }

                const isCellSelected = item.dateStr === selectedDate;
                const isCellToday = item.dateStr === todayStr;
                const hasDot = Boolean(
                  monthOverview?.dots && monthOverview.dots[item.dateStr] && monthOverview.dots[item.dateStr] > 0
                );

                return (
                  <TouchableOpacity
                    key={item.key}
                    style={[
                      styles.dayCell,
                      isCellSelected && styles.dayCellSelected,
                      isCellToday && !isCellSelected && styles.dayCellToday,
                    ]}
                    onPress={() => setSelectedDate(item.dateStr)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.dayCellText,
                        (isCellSelected || isCellToday) && styles.dayCellTextHighlight,
                      ]}
                    >
                      {item.dayNum}
                    </Text>
                    {hasDot && (
                      <View
                        style={[
                          styles.cellDot,
                          (isCellSelected || isCellToday) && styles.cellDotHighlight,
                        ]}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Agenda for Selected Day */}
            <View style={styles.agendaBox}>
              <View style={styles.agendaHeaderRow}>
                <Text style={styles.agendaDate}>
                  {isSelectedToday ? `TODAY · ${displayHeaderDate}` : `AGENDA · ${displayHeaderDate}`}
                </Text>
                <TouchableOpacity onPress={() => setMode('timeline')} style={styles.viewTimelineLink}>
                  <Text style={styles.viewTimelineLinkText}>View timeline →</Text>
                </TouchableOpacity>
              </View>

              {events.length > 0 ? (
                events.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.agendaItem}
                    onPress={() => selectEvent(item)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.agendaTime}>{item.start}</Text>
                    <View style={styles.agendaInfo}>
                      <Text style={styles.agendaTitle}>{item.title}</Text>
                      {item.subtitle ? <Text style={styles.agendaSub}>{item.subtitle}</Text> : null}
                    </View>
                    {item.source === 'google_calendar' && (
                      <View style={styles.tagGoogleMini}>
                        <Text style={styles.tagGoogleMiniText}>Google</Text>
                      </View>
                    )}
                    {item.source === 'email_meeting' && (
                      <View style={[styles.tagGoogleMini, { backgroundColor: '#fcf1ec', borderColor: '#d4805c' }]}>
                        <Text style={[styles.tagGoogleMiniText, { color: '#b35d38' }]}>✉ Meeting</Text>
                      </View>
                    )}
                    {item.source === 'email_proposal' && (
                      <View style={[styles.tagGoogleMini, { backgroundColor: '#f1eff7', borderColor: '#a69bbe' }]}>
                        <Text style={[styles.tagGoogleMiniText, { color: '#6548a8' }]}>✉ Task</Text>
                      </View>
                    )}
                    {item.source === 'notes_mom' && (
                      <View style={[styles.tagGoogleMini, { backgroundColor: '#eef6f3', borderColor: '#84b8a2' }]}>
                        <Text style={[styles.tagGoogleMiniText, { color: '#27694f' }]}>📝 MoM</Text>
                      </View>
                    )}
                    {item.source === 'notes_action' && (
                      <View style={[styles.tagGoogleMini, { backgroundColor: '#f1eff7', borderColor: '#a69bbe' }]}>
                        <Text style={[styles.tagGoogleMiniText, { color: '#6548a8' }]}>📝 Action</Text>
                      </View>
                    )}
                    {item.source === 'health_event' && (
                      <View style={[styles.tagGoogleMini, { backgroundColor: '#ecf3ee', borderColor: '#89aa94' }]}>
                        <Text style={[styles.tagGoogleMiniText, { color: '#386345' }]}>🏃 Health</Text>
                      </View>
                    )}
                    {item.source === 'work_task' && (
                      <View style={[styles.tagGoogleMini, { backgroundColor: '#ecf3ee', borderColor: '#89aa94' }]}>
                        <Text style={[styles.tagGoogleMiniText, { color: '#386345' }]}>💼 Work</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                ))
              ) : (
                <Text style={styles.emptyAgendaText}>No events for this date. Switch to Day view to add.</Text>
              )}
            </View>
          </View>
        </ScrollView>
      )}

      {/* Add Task Modal */}
      <Modal visible={isAddTaskOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Add to your rhythm</Text>

            <Text style={styles.fieldLabel}>Task Name</Text>
            <TextInput
              style={styles.input}
              placeholder="What needs to happen?"
              value={newTitle}
              onChangeText={setNewTitle}
              placeholderTextColor="#9ca39c"
            />

            <View style={styles.timeRow}>
              <View style={styles.halfField}>
                <Text style={styles.fieldLabel}>From</Text>
                <TextInput style={styles.input} value={newStart} onChangeText={setNewStart} />
              </View>
              <View style={styles.halfField}>
                <Text style={styles.fieldLabel}>To</Text>
                <TextInput style={styles.input} value={newEnd} onChangeText={setNewEnd} />
              </View>
            </View>

            <Text style={styles.fieldLabel}>Category</Text>
            <View style={styles.colorPills}>
              {(['peach', 'green', 'purple', 'gray'] as const).map((c) => {
                const s = getCatStyles(c);
                return (
                  <TouchableOpacity
                    key={c}
                    style={[
                      styles.colorPill,
                      { backgroundColor: s.bg, borderColor: s.border },
                      newCat === c && styles.selectedColorPill,
                    ]}
                    onPress={() => setNewCat(c)}
                  >
                    <Text style={styles.colorPillText}>{c}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>Optional Notes</Text>
            <TextInput
              style={[styles.input, styles.detailInput]}
              placeholder="Context or notes..."
              value={newDetail}
              onChangeText={setNewDetail}
              multiline
              numberOfLines={2}
              placeholderTextColor="#9ca39c"
            />

            {/* Sync to Google toggle */}
            <TouchableOpacity
              style={styles.checkboxRow}
              onPress={() => setSyncToGoogle(!syncToGoogle)}
              activeOpacity={0.8}
            >
              <View style={[styles.checkbox, syncToGoogle && styles.checkboxActive]}>
                {syncToGoogle && <Text style={styles.checkmark}>✓</Text>}
              </View>
              <Text style={styles.checkboxLabel}>Also add to Google Calendar</Text>
            </TouchableOpacity>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={closeAddTask} disabled={isSaving}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveTask} disabled={isSaving}>
                {isSaving ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.saveBtnText}>Save Task</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Event Detail Modal */}
      <Modal visible={!!selectedEvent} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>{selectedEvent?.title}</Text>
            <Text style={styles.eventTimeSpan}>
              {selectedEvent?.start} – {selectedEvent?.end}
            </Text>

            {/* Source Tag */}
            {selectedEvent && (
              <View style={styles.sourceTagPill}>
                <Text style={styles.sourceTagText}>
                  {selectedEvent.source === 'google_calendar'
                    ? '📅 Google Calendar event'
                    : selectedEvent.source === 'email_meeting'
                    ? '✉ Inbound Meeting from Email'
                    : selectedEvent.source === 'email_proposal'
                    ? '✉ Action item from Email'
                    : selectedEvent.source === 'notes_mom'
                    ? '📝 Meeting MoM from Notes'
                    : selectedEvent.source === 'notes_action'
                    ? '📝 Action item from Meeting MoM'
                    : selectedEvent.source === 'health_event'
                    ? '🏃 Sports event from Health module'
                    : selectedEvent.source === 'work_task'
                    ? '💼 Auto-synced from Work'
                    : '🌿 Rhythm item'}
                </Text>
              </View>
            )}

            {selectedEvent?.subtitle ? (
              <Text style={styles.eventModalDesc}>{selectedEvent.subtitle}</Text>
            ) : null}

            {selectedEvent?.detail ? (
              <Text style={styles.eventDetailText}>{selectedEvent.detail}</Text>
            ) : null}

            <View style={styles.detailActionsRow}>
              {(selectedEvent?.source?.startsWith('email_') || selectedEvent?.source?.startsWith('notes_')) && (
                <TouchableOpacity
                  style={styles.confirmRhythmBtn}
                  onPress={() => selectedEvent && handleConfirmToCalendar(selectedEvent)}
                >
                  <Text style={styles.confirmRhythmBtnText}>Confirm to Day ✓</Text>
                </TouchableOpacity>
              )}

              {selectedEvent?.source !== 'work_task' && (
                <TouchableOpacity style={styles.deleteBtn} onPress={handleDeleteSelected}>
                  <Text style={styles.deleteBtnText}>
                    {selectedEvent?.source?.startsWith('email_') || selectedEvent?.source?.startsWith('notes_')
                      ? 'Dismiss'
                      : 'Delete task'}
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity style={styles.doneBtn} onPress={() => selectEvent(null)}>
                <Text style={styles.doneBtnText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Cross-Module Notifications Sheet */}
      <NotificationsSheet />

      {/* Critical Health & Rhythm Approvals Modal Sheet */}
      <Modal visible={isApprovalsOpen} transparent animationType="slide">
        <View style={styles.approvalsOverlay}>
          <View style={styles.approvalsSheet}>
            <View style={styles.approvalsHandle} />

            {/* Header */}
            <View style={styles.approvalsHeaderRow}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.approvalsHeaderKicker}>APPROVAL-FIRST GOVERNANCE</Text>
                <Text style={styles.approvalsHeaderTitle}>Critical Approvals & Smart Shifts</Text>
                <Text style={styles.approvalsHeaderSub}>
                  Routine meals & runs auto-sync. Only critical safety & doctor items require sign-off.
                </Text>
              </View>
              <TouchableOpacity
                style={styles.approvalsCloseBtn}
                onPress={() => setIsApprovalsOpen(false)}
                activeOpacity={0.7}
              >
                <Text style={styles.approvalsCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Content List */}
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
              {pendingApprovals.length === 0 ? (
                <View style={styles.approvalsEmptyBox}>
                  <Text style={{ fontSize: 32 }}>✨</Text>
                  <Text style={styles.approvalsEmptyTitle}>All Caught Up</Text>
                  <Text style={styles.approvalsEmptySub}>
                    Zero pending exceptions. Routine workouts, 3 meals, and daily vitamins are auto-running on your calendar.
                  </Text>
                </View>
              ) : (
                pendingApprovals.map((item) => (
                  <View key={item.id} style={styles.approvalCard}>
                    {/* Badge Pill */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View style={[styles.approvalBadgePill, { backgroundColor: item.badgeBg }]}>
                        <Text style={[styles.approvalBadgeText, { color: item.badgeColor }]}>
                          {item.badge}
                        </Text>
                      </View>
                      <Text style={styles.approvalPendingStatus}>Requires Sign-off</Text>
                    </View>

                    {/* Titles */}
                    <Text style={styles.approvalCardTitle}>{item.title}</Text>
                    <Text style={styles.approvalCardSub}>{item.subtitle}</Text>

                    {/* Clinical Detail Box */}
                    <View style={styles.approvalDetailBox}>
                      <Text style={styles.approvalDetailText}>{item.detail}</Text>
                    </View>

                    {/* Impact Note */}
                    <View style={styles.approvalImpactRow}>
                      <Text style={{ fontSize: 11 }}>⚡</Text>
                      <Text style={styles.approvalImpactText}>{item.impactNote}</Text>
                    </View>

                    {/* Action Buttons */}
                    <View style={styles.approvalBtnRow}>
                      <TouchableOpacity
                        style={styles.approvalDismissBtn}
                        onPress={() => handleDismissApproval(item.id)}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.approvalDismissText}>Dismiss</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.approvalAcceptBtn, { backgroundColor: item.actionColor }]}
                        onPress={() => handleAcceptApproval(item)}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.approvalAcceptText}>{item.actionLabel}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              )}
            </ScrollView>

            <Text style={styles.approvalsFooterNote}>
              Protected by NRYN Approval-First Protocol · No unsolicited calendar overwrites
            </Text>
          </View>
        </View>
      </Modal>

      {/* Floating Unlock Button when phone is locked */}
      {isPhoneLocked && (
        <TouchableOpacity
          style={styles.floatingUnlockBar}
          onPress={() => lockScreenService.dismissKeyguard()}
          activeOpacity={0.85}
        >
          <Text style={styles.floatingUnlockText}>🔓 Tap to Unlock Phone</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fcfbf8',
  },
  floatingUnlockBar: {
    position: 'absolute',
    bottom: 24,
    left: '12%',
    right: '12%',
    backgroundColor: '#27382d',
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 9999,
  },
  floatingUnlockText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 8,
    backgroundColor: '#fcfbf8',
    zIndex: 10,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuBtn: {
    padding: 4,
  },
  menuIcon: {
    fontSize: 20,
    color: '#343c36',
  },
  brandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  brandText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 4,
    color: '#292e29',
  },
  brandSun: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#d18c70',
    marginLeft: 3,
    marginBottom: 6,
  },
  dayStamp: {
    alignItems: 'flex-end',
  },
  dayStampTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dayStampText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: '#7d877f',
  },
  jumpTodayBtn: {
    backgroundColor: '#f0ece3',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  jumpTodayText: {
    fontSize: 9,
    fontWeight: '600',
    color: '#6e7a70',
  },
  dayStampSub: {
    fontSize: 10,
    color: '#a6aca4',
    marginTop: 1,
    marginBottom: 6,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  syncHeaderBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 999,
    backgroundColor: '#f1f2ee',
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncHeaderBtnDisabled: {
    opacity: 0.5,
  },
  syncHeaderBtnText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#49544b',
  },
  bellHeaderBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 999,
    backgroundColor: '#f1f2ee',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    position: 'relative',
  },
  bellIconText: {
    fontSize: 12,
  },
  bellBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#d4805c',
    borderRadius: 9,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#fcfbf8',
  },
  bellBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#ffffff',
  },
  approvalsOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  approvalsSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
    maxHeight: '85%',
  },
  approvalsHandle: {
    width: 40,
    height: 4,
    backgroundColor: '#e2e8f0',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 12,
  },
  approvalsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  approvalsHeaderKicker: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  approvalsHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 2,
  },
  approvalsHeaderSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  approvalsCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  approvalsCloseText: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '700',
  },
  approvalCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    marginBottom: 12,
    gap: 8,
  },
  approvalBadgePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  approvalBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  approvalPendingStatus: {
    fontSize: 9.5,
    color: '#94a3b8',
    fontWeight: '600',
  },
  approvalCardTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0f172a',
  },
  approvalCardSub: {
    fontSize: 11,
    color: '#475569',
  },
  approvalDetailBox: {
    backgroundColor: '#ffffff',
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  approvalDetailText: {
    fontSize: 11,
    color: '#334155',
    lineHeight: 16,
  },
  approvalImpactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  approvalImpactText: {
    fontSize: 10,
    color: '#64748b',
    fontStyle: 'italic',
  },
  approvalBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 4,
  },
  approvalDismissBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  approvalDismissText: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  approvalAcceptBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
  },
  approvalAcceptText: {
    fontSize: 11,
    color: '#ffffff',
    fontWeight: '700',
  },
  approvalsEmptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
    gap: 8,
  },
  approvalsEmptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  approvalsEmptySub: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 18,
  },
  approvalsFooterNote: {
    fontSize: 10,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 8,
  },
  dayToggle: {
    flexDirection: 'row',
    backgroundColor: '#f1f2ee',
    borderRadius: 999,
    padding: 2,
  },
  toggleBtn: {
    paddingVertical: 3,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  toggleBtnActive: {
    backgroundColor: '#27382d',
  },
  toggleText: {
    fontSize: 11,
    color: '#828d84',
    fontWeight: '500',
  },
  toggleTextActive: {
    color: '#ffffff',
    fontWeight: '600',
  },
  timelineScroll: {
    flex: 1,
  },
  timelineContent: {
    height: (LAST_HOUR - START_HOUR + 1) * UNIT,
    position: 'relative',
  },
  clockTrack: {
    flex: 1,
    position: 'relative',
  },
  hourRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: UNIT,
    flexDirection: 'row',
    alignItems: 'flex-start',
    zIndex: 1,
  },
  hourDigitBox: {
    width: 82,
    height: UNIT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hourDigit: {
    fontSize: 48,
    fontFamily: Platform.OS === 'android' ? 'sans-serif-light' : undefined,
    fontWeight: '300',
    color: '#bbbeb7',
    letterSpacing: -2,
    textAlign: 'center',
    includeFontPadding: false,
  },
  hourDigitNear: {
    color: '#bd745b',
    fontFamily: Platform.OS === 'android' ? 'sans-serif-medium' : undefined,
    fontWeight: '600',
  },
  hourRule: {
    flex: 1,
    height: 1,
    backgroundColor: '#ebece6',
  },
  verticalTrack: {
    position: 'absolute',
    left: 82,
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: '#ebece6',
  },
  slotBtn: {
    position: 'absolute',
    left: 82,
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  slotBtnText: {
    fontSize: 14,
    color: '#c0c6be',
  },
  nowLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 20,
    marginTop: -10,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 5,
  },
  nowBadge: {
    width: 76,
    backgroundColor: '#fcfbf8',
    paddingVertical: 2,
    alignItems: 'flex-end',
    paddingRight: 6,
  },
  nowBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ca8268',
    letterSpacing: -0.3,
    includeFontPadding: false,
    textAlign: 'right',
  },
  nowDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ca8268',
    borderWidth: 2,
    borderColor: '#fcfbf8',
    position: 'absolute',
    left: 78,
  },
  nowRule: {
    flex: 1,
    height: 1.5,
    backgroundColor: '#ce9378',
    marginLeft: 14,
  },
  intentionCard: {
    position: 'absolute',
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderLeftWidth: 3.5,
    borderWidth: 1,
    borderColor: '#edf0e9',
    paddingVertical: 6,
    paddingHorizontal: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    justifyContent: 'flex-start',
    zIndex: 3,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  intentionTime: {
    fontSize: 10,
    color: '#b37b63',
    letterSpacing: 0.4,
    fontWeight: '600',
  },
  tagGoogle: {
    backgroundColor: '#eaf1fb',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  tagGoogleText: {
    fontSize: 8,
    fontWeight: '700',
    color: '#3367d6',
  },
  tagAction: {
    backgroundColor: '#f1eef8',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  tagActionText: {
    fontSize: 8,
    fontWeight: '700',
    color: '#6548a8',
  },
  tagMeeting: {
    backgroundColor: '#fcf1ec',
    borderWidth: 1,
    borderColor: '#d4805c',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  tagMeetingText: {
    fontSize: 8,
    fontWeight: '700',
    color: '#b35d38',
  },
  tagMom: {
    backgroundColor: '#eef6f3',
    borderWidth: 1,
    borderColor: '#84b8a2',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  tagMomText: {
    fontSize: 8,
    fontWeight: '700',
    color: '#27694f',
  },
  tagNoteAction: {
    backgroundColor: '#f1eef8',
    borderWidth: 1,
    borderColor: '#a69bbe',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  tagNoteActionText: {
    fontSize: 8,
    fontWeight: '700',
    color: '#6548a8',
  },
  tagHealth: {
    backgroundColor: '#ecf3ee',
    borderWidth: 1,
    borderColor: '#89aa94',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  tagHealthText: {
    fontSize: 8,
    fontWeight: '700',
    color: '#386345',
  },
  intentionName: {
    fontSize: 15,
    fontWeight: '500',
    color: '#303934',
    letterSpacing: -0.3,
    lineHeight: 20,
  },
  intentionSub: {
    fontSize: 11,
    color: '#969d96',
    lineHeight: 16,
    marginTop: 2,
  },
  emptyStateCard: {
    position: 'absolute',
    left: 104,
    right: 18,
    maxWidth: 420,
    paddingVertical: 16,
    paddingHorizontal: 16,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e8ece5',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    zIndex: 4,
  },
  emptyStateTitle: {
    fontFamily: 'serif',
    fontSize: 15,
    fontWeight: '600',
    color: '#2a342d',
    marginBottom: 4,
  },
  emptyStateText: {
    fontSize: 12,
    color: '#7a857b',
    lineHeight: 18,
    marginBottom: 12,
  },
  emptyStateBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 7,
    paddingHorizontal: 14,
    backgroundColor: '#27382d',
    borderRadius: 999,
  },
  emptyStateBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '600',
  },
  monthScroll: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  monthCard: {
    backgroundColor: '#ffffff',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#e8ebe6',
    padding: 18,
    marginBottom: 40,
  },
  monthNavRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  monthNavBtn: {
    padding: 8,
  },
  monthNavBtnText: {
    fontSize: 22,
    color: '#657367',
  },
  monthTitle: {
    fontSize: 17,
    fontFamily: 'Georgia',
    color: '#292e29',
  },
  weekdaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  weekdayText: {
    fontSize: 11,
    color: '#9ca49c',
    width: 38,
    textAlign: 'center',
    fontWeight: '600',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  dayCellBlank: {
    width: '13%',
    height: 40,
  },
  dayCell: {
    width: '13%',
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  dayCellToday: {
    borderWidth: 1,
    borderColor: '#27382d',
  },
  dayCellSelected: {
    backgroundColor: '#27382d',
  },
  dayCellText: {
    fontSize: 13,
    color: '#303934',
    fontWeight: '500',
  },
  dayCellTextHighlight: {
    color: '#ffffff',
    fontWeight: '700',
  },
  cellDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#d4805c',
    marginTop: 2,
  },
  cellDotHighlight: {
    backgroundColor: '#ffffff',
  },
  agendaBox: {
    marginTop: 20,
    borderTopWidth: 1,
    borderTopColor: '#f0f2ee',
    paddingTop: 14,
  },
  agendaHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  agendaDate: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: '#9ba39c',
  },
  viewTimelineLink: {
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  viewTimelineLinkText: {
    fontSize: 11,
    color: '#27382d',
    fontWeight: '600',
  },
  agendaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f7f8f6',
    gap: 10,
  },
  agendaTime: {
    fontSize: 12,
    fontWeight: '600',
    color: '#b37b63',
    width: 45,
  },
  agendaInfo: {
    flex: 1,
  },
  agendaTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#292e29',
  },
  agendaSub: {
    fontSize: 11,
    color: '#8b948b',
    marginTop: 1,
  },
  emptyAgendaText: {
    fontSize: 12,
    color: '#9aa29a',
    paddingVertical: 12,
    fontStyle: 'italic',
  },
  tagGoogleMini: {
    backgroundColor: '#eaf1fb',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  tagGoogleMiniText: {
    fontSize: 9,
    fontWeight: '600',
    color: '#3367d6',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    maxHeight: '85%',
  },
  modalHandle: {
    width: 38,
    height: 4,
    backgroundColor: '#d8ded6',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#292e29',
    marginBottom: 16,
    fontFamily: 'Georgia',
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: '#879188',
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#f8faf7',
    borderWidth: 1,
    borderColor: '#e4e7e1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: '#292e29',
    marginBottom: 12,
  },
  detailInput: {
    height: 60,
    textAlignVertical: 'top',
  },
  timeRow: {
    flexDirection: 'row',
    gap: 12,
  },
  halfField: {
    flex: 1,
  },
  colorPills: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
    marginBottom: 14,
  },
  colorPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  selectedColorPill: {
    borderWidth: 2,
    borderColor: '#292e29',
  },
  colorPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#292e29',
    textTransform: 'capitalize',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: 10,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#a4b0a5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: '#27382d',
    borderColor: '#27382d',
  },
  checkmark: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  checkboxLabel: {
    fontSize: 12,
    color: '#49524a',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 14,
  },
  cancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  cancelBtnText: {
    color: '#738075',
    fontSize: 13,
  },
  saveBtn: {
    backgroundColor: '#27382d',
    paddingVertical: 10,
    paddingHorizontal: 22,
    borderRadius: 999,
    minWidth: 90,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  eventTimeSpan: {
    fontSize: 13,
    color: '#cd8167',
    marginBottom: 8,
  },
  sourceTagPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#f1f3ed',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 10,
  },
  sourceTagText: {
    fontSize: 10,
    color: '#5b695d',
    fontWeight: '600',
  },
  eventModalDesc: {
    fontSize: 14,
    color: '#525a52',
    lineHeight: 20,
    marginBottom: 8,
  },
  eventDetailText: {
    fontSize: 12,
    color: '#747f75',
    lineHeight: 18,
    marginBottom: 18,
    backgroundColor: '#f7f8f5',
    padding: 10,
    borderRadius: 8,
  },
  detailActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  deleteBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#eed6d6',
    backgroundColor: '#fbf5f5',
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 999,
  },
  deleteBtnText: {
    color: '#9e3b3b',
    fontWeight: '600',
    fontSize: 13,
  },
  confirmRhythmBtn: {
    flex: 1.2,
    backgroundColor: '#27382d',
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 999,
  },
  confirmRhythmBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13,
  },
  crossModuleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingVertical: 6,
    backgroundColor: '#f7f8f4',
    borderBottomWidth: 1,
    borderBottomColor: '#ebece4',
    gap: 8,
  },
  crossModuleKicker: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.2,
    color: '#8b948a',
  },
  crossModulePills: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  moduleSignalPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  moduleSignalText: {
    fontSize: 10,
    fontWeight: '700',
  },
  doneBtn: {
    flex: 1,
    backgroundColor: '#27382d',
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 999,
  },
  doneBtnText: {
    color: '#ffffff',
    fontWeight: '600',
    fontSize: 13,
  },
});
