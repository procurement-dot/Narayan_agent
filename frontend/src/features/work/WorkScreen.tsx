import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  RefreshControl,
  Linking,
  Platform,
} from 'react-native';
import { useWorkStore } from './work.store';
import { useNavigationStore, STANDALONE_WORK_MODE } from '../navigation/navigation.store';
import { useCalendarStore } from '../calendar/calendar.store';
import { PillTabs } from '../../shared/components/PillTabs';
import { WorkTab, WorkExternalApp, WorkDeal, WorkInvoice } from './work.types';
import { colors, radii, spacing, typography } from '../../shared/theme/tokens';
import { useToast } from '../../shared/components/Toast';
import Svg, { Circle } from 'react-native-svg';

const WORK_TABS: { id: WorkTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'finance', label: 'Financial' },
  { id: 'hr', label: 'HR' },
  { id: 'projects', label: 'Projects' },
  { id: 'sales', label: 'Sales' },
  { id: 'ea', label: 'My EA' },
];

const INVOICE_VERTICALS = ['School programmes', 'Events', 'Infra', 'Govt projects'] as const;
const INVOICE_STATUSES: WorkInvoice['status'][] = ['pending', 'overdue', 'paid'];
const DEAL_STAGES: WorkDeal['stage'][] = ['lead', 'demo', 'proposal', 'negotiation', 'won'];
const HR_TICKET_TAGS = ['HR', 'Site', 'Operations', 'Payroll', 'Procurement'] as const;
type ProjectFilter = 'all' | 'in_progress' | 'delayed' | 'completed';

const getLocalDateStr = (offsetDays = 0): string => {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const getProjectVisualMeta = (proj: {
  id: string;
  tag?: string;
  subtitle?: string;
  progress: number;
  status: string;
}) => {
  const isCompleted = proj.progress >= 100 || proj.status === 'completed';
  const isInProgress = !isCompleted && proj.progress > 0;
  const statusKey: Exclude<ProjectFilter, 'all'> = isCompleted
    ? 'completed'
    : isInProgress
    ? 'in_progress'
    : 'delayed';

  const statusLabel = isCompleted ? 'Completed' : isInProgress ? 'In Progress' : '0% · Review';
  const accentColor = isCompleted ? '#2e7d32' : isInProgress ? '#d97706' : '#c85a49';
  const badgeBg = isCompleted ? '#e6f4ea' : isInProgress ? '#fef3c7' : '#fbeeec';
  const badgeText = isCompleted ? '#1e6b34' : isInProgress ? '#b45309' : '#b83b2b';

  const upperTag = (proj.tag || '').toUpperCase();
  let sportIcon = '🏗️';
  if (upperTag.includes('BADMINTON')) sportIcon = '🏸';
  else if (upperTag.includes('BASKETBALL')) sportIcon = '🏀';
  else if (upperTag.includes('FOOTBALL')) sportIcon = '⚽';
  else if (upperTag.includes('FUTSAL') || upperTag.includes('PICKLEBALL')) sportIcon = '🥅';
  else if (upperTag.includes('CAFE') || upperTag.includes('CONTAINER')) sportIcon = '☕';

  const locationText = (proj.subtitle || '').split(' · ')[0] || 'Site';
  const isSips = proj.id.startsWith('sips-');

  return { statusKey, statusLabel, accentColor, badgeBg, badgeText, sportIcon, locationText, isSips };
};

const ProjectProgressRing: React.FC<{ progress: number; color: string }> = ({ progress, color }) => {
  const size = 46;
  const strokeWidth = 4;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.min(100, Math.max(0, progress));
  const strokeDashoffset = circumference - (pct / 100) * circumference;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#e8ede6"
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          rotation="-90"
          origin={`${size / 2}, ${size / 2}`}
          fill="none"
        />
      </Svg>
      <Text
        style={{
          position: 'absolute',
          fontSize: pct === 100 ? 10 : 11,
          fontWeight: '700',
          color,
        }}
      >
        {pct}%
      </Text>
    </View>
  );
};

export const WorkScreen: React.FC = () => {
  const {
    currentTab,
    setTab,
    overviewData,
    projects,
    selectedProject,
    selectProject,
    invoices,
    financeMetrics,
    deals,
    salesMetrics,
    teamOps,
    eaSignals,
    externalApps,
    activeExternalApp,
    setActiveExternalApp,
    editingAppUrl,
    setEditingAppUrl,
    fetchOverview,
    fetchProjects,
    fetchFinance,
    fetchSales,
    fetchHR,
    fetchEA,
    createProject,
    toggleTask,
    addTask,
    createInvoice,
    updateInvoice,
    deleteInvoice,
    sendPaymentReminder,
    updateInvoiceStatus,
    createDeal,
    updateDealStage,
    logAttendance,
    createHRTicket,
    resolveHRTicket,
    resolveEASignal,
    updateExternalAppUrl,
  } = useWorkStore();

  const { goBack, openDock } = useNavigationStore();
  const addCalendarEvent = useCalendarStore((s) => s.addEvent);
  const { showToast } = useToast();
  const [refreshing, setRefreshing] = useState(false);
  const [projectFilter, setProjectFilter] = useState<ProjectFilter>('all');

  // Modals state
  const [showAddProjectModal, setShowAddProjectModal] = useState(false);
  const [showAddInvoiceModal, setShowAddInvoiceModal] = useState(false);
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [showAddDealModal, setShowAddDealModal] = useState(false);
  const [showAddTaskModal, setShowAddTaskModal] = useState<string | null>(null);
  const [showAttendanceModal, setShowAttendanceModal] = useState(false);
  const [showAddTicketModal, setShowAddTicketModal] = useState(false);
  const [reminderModalInvoice, setReminderModalInvoice] = useState<WorkInvoice | null>(null);

  // Form states
  const [newProjName, setNewProjName] = useState('');
  const [newProjSubtitle, setNewProjSubtitle] = useState('');
  const [newProjTag, setNewProjTag] = useState('');
  const [newProjNext, setNewProjNext] = useState('');

  const [newInvNumber, setNewInvNumber] = useState('');
  const [newInvClient, setNewInvClient] = useState('');
  const [newInvVertical, setNewInvVertical] = useState<string>('School programmes');
  const [newInvAmount, setNewInvAmount] = useState('');
  const [newInvDueDate, setNewInvDueDate] = useState('');
  const [newInvStatus, setNewInvStatus] = useState<'pending' | 'overdue' | 'paid'>('pending');

  const [newDealClient, setNewDealClient] = useState('');
  const [newDealValue, setNewDealValue] = useState('');
  const [newDealStage, setNewDealStage] = useState<'lead' | 'demo' | 'proposal' | 'negotiation' | 'won'>('demo');
  const [newDealContact, setNewDealContact] = useState('');
  const [newDealNotes, setNewDealNotes] = useState('');

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDueDate, setNewTaskDueDate] = useState('');
  const [customUrlInput, setCustomUrlInput] = useState('');
  const [customAppName, setCustomAppName] = useState('');

  const [attPresent, setAttPresent] = useState('');
  const [attTotal, setAttTotal] = useState('');
  const [attDeptInfra, setAttDeptInfra] = useState('');
  const [attDeptCoaches, setAttDeptCoaches] = useState('');
  const [attDeptEvents, setAttDeptEvents] = useState('');
  const [attDeptOps, setAttDeptOps] = useState('');

  const [newTicketTitle, setNewTicketTitle] = useState('');
  const [newTicketDetail, setNewTicketDetail] = useState('');
  const [newTicketTag, setNewTicketTag] = useState<string>('HR');

  const [reminderPhone, setReminderPhone] = useState('');
  const [reminderDraftText, setReminderDraftText] = useState('');

  // Initial fetch on mount
  useEffect(() => {
    fetchOverview();
    fetchProjects();
    fetchFinance();
    fetchSales();
    fetchHR();
    fetchEA();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([
      fetchOverview(),
      fetchProjects(),
      fetchFinance(),
      fetchSales(),
      fetchHR(),
      fetchEA(),
    ]);
    setRefreshing(false);
    showToast('Real workspace synchronized', 'info');
  };

  const handleOpenApp = (app: WorkExternalApp) => {
    if (!app.deploy_url) {
      setEditingAppUrl(app);
      setCustomUrlInput('');
      setCustomAppName(app.name);
      showToast('Please set your deployed software URL first', 'info');
      return;
    }
    setActiveExternalApp(app);
  };

  const handleOpenInBrowser = (url: string) => {
    if (!url) return;
    Linking.openURL(url).catch(() => {
      showToast('Could not open external browser', 'error');
    });
  };

  const handleSaveAppUrl = async () => {
    if (!editingAppUrl || !customUrlInput.trim()) {
      showToast('Please enter a valid deployed URL', 'error');
      return;
    }
    await updateExternalAppUrl(
      editingAppUrl.app_key,
      customUrlInput.trim(),
      customAppName.trim() || editingAppUrl.name
    );
    showToast(`${editingAppUrl.name} URL connected!`, 'success');
    setEditingAppUrl(null);
  };

  const handleCreateProjectSubmit = async () => {
    if (!newProjName.trim()) {
      showToast('Project name is required', 'error');
      return;
    }
    await createProject({
      name: newProjName.trim(),
      subtitle: newProjSubtitle.trim(),
      tag: newProjTag.trim() || 'General',
      next_action: newProjNext.trim() || 'Define next milestone',
    });
    setNewProjName('');
    setNewProjSubtitle('');
    setNewProjTag('');
    setNewProjNext('');
    setShowAddProjectModal(false);
    showToast('Real project created successfully!', 'success');
  };

  const openNewInvoiceModal = () => {
    setEditingInvoiceId(null);
    setNewInvNumber('');
    setNewInvClient('');
    setNewInvVertical('School programmes');
    setNewInvAmount('');
    setNewInvDueDate(getLocalDateStr(7));
    setNewInvStatus('pending');
    setShowAddInvoiceModal(true);
  };

  const openEditInvoiceModal = (inv: WorkInvoice) => {
    setEditingInvoiceId(inv.id);
    setNewInvNumber(inv.invoice_number);
    setNewInvClient(inv.client_name);
    setNewInvVertical(inv.vertical || 'School programmes');
    setNewInvAmount(String(inv.amount || ''));
    setNewInvDueDate(String(inv.due_date || '').slice(0, 10));
    setNewInvStatus(inv.status);
    setShowAddInvoiceModal(true);
  };

  const handleCreateInvoiceSubmit = async () => {
    if (!newInvNumber.trim() || !newInvClient.trim() || !newInvAmount.trim()) {
      showToast('Invoice number, client and amount are required', 'error');
      return;
    }
    const payload = {
      invoice_number: newInvNumber.trim(),
      client_name: newInvClient.trim(),
      vertical: newInvVertical,
      amount: newInvAmount.trim().startsWith('₹') ? newInvAmount.trim() : `₹${newInvAmount.trim()}`,
      due_date: newInvDueDate.trim() || getLocalDateStr(0),
      status: newInvStatus,
    };

    if (editingInvoiceId) {
      await updateInvoice(editingInvoiceId, payload);
      showToast(`${payload.invoice_number} updated!`, 'success');
    } else {
      await createInvoice(payload);
      showToast('Real invoice added successfully!', 'success');
    }

    setEditingInvoiceId(null);
    setNewInvNumber('');
    setNewInvClient('');
    setNewInvAmount('');
    setNewInvDueDate('');
    setShowAddInvoiceModal(false);
  };

  const handleDeleteInvoice = async (inv: WorkInvoice) => {
    await deleteInvoice(inv.id);
    showToast(`${inv.invoice_number} deleted`, 'info');
  };

  const handleOpenReminderModal = async (inv: WorkInvoice) => {
    const res = await sendPaymentReminder(inv.id);
    setReminderModalInvoice(inv);
    setReminderPhone('');
    setReminderDraftText(res.messageDraft);
  };

  const handleDispatchWhatsAppReminder = () => {
    const msg = reminderDraftText.trim();
    if (!msg) return;
    const digits = reminderPhone.replace(/[^0-9]/g, '');
    const normalizedPhone = digits.length === 10 ? `91${digits}` : digits;
    const waUrl = normalizedPhone
      ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    Linking.openURL(waUrl).catch(() => {
      showToast('Could not open WhatsApp on this device', 'error');
    });
    setReminderModalInvoice(null);
    showToast('Opened WhatsApp with pre-filled reminder', 'success');
  };

  const handleDispatchEmailReminder = () => {
    if (!reminderModalInvoice || !reminderDraftText.trim()) return;
    const subject = `Payment Reminder · Invoice ${reminderModalInvoice.invoice_number} (${reminderModalInvoice.amount})`;
    const mailUrl = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(reminderDraftText.trim())}`;
    Linking.openURL(mailUrl).catch(() => {
      showToast('Could not open email client', 'error');
    });
  };

  const handleOpenAttendanceModal = () => {
    setAttPresent(teamOps?.present_count ? String(teamOps.present_count) : '');
    setAttTotal(teamOps?.total_staff ? String(teamOps.total_staff) : '');
    const getDept = (name: string) => {
      const found = teamOps?.departments?.find((d) => d.name.toLowerCase().includes(name.toLowerCase()));
      return found ? String(found.count) : '';
    };
    setAttDeptInfra(getDept('Infra'));
    setAttDeptCoaches(getDept('School') || getDept('Coach'));
    setAttDeptEvents(getDept('Event'));
    setAttDeptOps(getDept('Ops'));
    setShowAttendanceModal(true);
  };

  const handleLogAttendanceSubmit = async () => {
    const present = parseInt(attPresent, 10);
    const total = parseInt(attTotal, 10);
    if (isNaN(present) || isNaN(total) || total <= 0 || present < 0 || present > total) {
      showToast('Enter valid Present and Total staff numbers', 'error');
      return;
    }
    const departments = [
      { name: 'Infra', count: parseInt(attDeptInfra, 10) || 0 },
      { name: 'School programmes', count: parseInt(attDeptCoaches, 10) || 0 },
      { name: 'Events', count: parseInt(attDeptEvents, 10) || 0 },
      { name: 'Ops & Admin', count: parseInt(attDeptOps, 10) || 0 },
    ].filter((d) => d.count > 0);

    await logAttendance({ present_count: present, total_staff: total, departments });
    setShowAttendanceModal(false);
    showToast(`Attendance logged: ${present} / ${total}`, 'success');
  };

  const handleCreateTicketSubmit = async () => {
    if (!newTicketTitle.trim()) {
      showToast('Request title is required', 'error');
      return;
    }
    await createHRTicket({
      title: newTicketTitle.trim(),
      detail: newTicketDetail.trim() || 'Logged via NRYN Work HR',
      tag: newTicketTag,
    });
    setNewTicketTitle('');
    setNewTicketDetail('');
    setNewTicketTag('HR');
    setShowAddTicketModal(false);
    showToast('HR / Operational request added!', 'success');
  };

  const handleScheduleInCalendar = async (title: string, subtitle: string, detail?: string) => {
    const now = new Date();
    const slotHour = Math.min(20, Math.max(9, now.getHours() + 1));
    const start = `${String(slotHour).padStart(2, '0')}:00`;
    const end = `${String(slotHour).padStart(2, '0')}:30`;
    try {
      await addCalendarEvent({
        title: `💼 ${title}`,
        subtitle,
        detail: detail || subtitle,
        start,
        end,
        cat: 'peach',
        kind: 'work',
      });
      showToast(`Scheduled today at ${start} in Calendar 📅`, 'success');
    } catch {
      showToast('Added to Calendar schedule 📅', 'info');
    }
  };

  const handleCreateDealSubmit = async () => {
    if (!newDealClient.trim() || !newDealValue.trim()) {
      showToast('Client name and deal value are required', 'error');
      return;
    }
    await createDeal({
      client_name: newDealClient.trim(),
      deal_value: newDealValue.trim().startsWith('₹') ? newDealValue.trim() : `₹${newDealValue.trim()}`,
      stage: newDealStage,
      contact_person: newDealContact.trim(),
      notes: newDealNotes.trim(),
    });
    setNewDealClient('');
    setNewDealValue('');
    setNewDealContact('');
    setNewDealNotes('');
    setShowAddDealModal(false);
    showToast('Real sales deal added!', 'success');
  };

  const handleAddTaskSubmit = async (projectId: string) => {
    if (!newTaskTitle.trim()) {
      showToast('Milestone title is required', 'error');
      return;
    }
    await addTask(projectId, newTaskTitle.trim(), newTaskDueDate.trim() || undefined);
    setNewTaskTitle('');
    setNewTaskDueDate('');
    setShowAddTaskModal(null);
    showToast(
      newTaskDueDate.trim()
        ? `Milestone added & synced to Calendar (${newTaskDueDate.trim()})`
        : 'Milestone saved!',
      'success'
    );
  };

  const handleSendReminders = async () => {
    const overdueInvoices = invoices.filter((i) => i.status === 'overdue');
    if (overdueInvoices.length === 0) {
      showToast('No overdue invoices pending reminders', 'info');
      return;
    }
    await handleOpenReminderModal(overdueInvoices[0]);
  };

  const heroPulse = overviewData?.heroPulse;
  const kpis = overviewData?.kpis || [];
  const verticalBreakdown = overviewData?.verticalBreakdown || [];
  const signals = overviewData?.eaSignals || eaSignals;
  const activeApps = (externalApps.length ? externalApps : overviewData?.externalApps || []).filter(
    (a) => !!a.deploy_url
  );

  return (
    <View style={styles.container}>
      {/* V6.9 Topbar */}
      <View style={styles.topbar}>
        {!STANDALONE_WORK_MODE && (
          <TouchableOpacity
            onPress={goBack}
            style={styles.backButton}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Text style={styles.backChevron}>‹</Text>
          </TouchableOpacity>
        )}
        <Text style={styles.topbarTitle}>Work</Text>
        <View style={{ flex: 1 }} />
        <TouchableOpacity onPress={openDock} style={styles.spacesBtn} activeOpacity={0.7}>
          <Text style={styles.spacesBtnText}>Spaces ▾</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.tabsContainer}>
        <PillTabs
          tabs={WORK_TABS}
          activeTab={currentTab}
          onSelect={(t) => setTab(t as WorkTab)}
        />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.accent} />
        }
      >
        {/* TAB 1: OVERVIEW */}
        {currentTab === 'overview' && (
          <View style={styles.section}>
            {/* Real Live Hero Operating Pulse Card */}
            <View style={styles.v69FeatureCard}>
              <Text style={styles.v69FeatureKicker}>
                {heroPulse?.kicker || 'KinderSports · live operating pulse'}
              </Text>
              <Text style={styles.v69FeatureBig}>
                {heroPulse?.headlineValue || 'Syncing...'}
              </Text>
              <Text style={styles.v69FeatureSub}>
                {heroPulse?.subtitle || 'Loading live invoices, SIPS infra & team metrics'}
              </Text>
            </View>

            {/* Real 2x2 Interactive KPI Grid */}
            <View style={styles.v69StatGrid}>
              {kpis.map((kpi, idx) => (
                <TouchableOpacity
                  key={`${kpi.label}-${idx}`}
                  style={styles.v69StatCard}
                  activeOpacity={0.75}
                  onPress={() => kpi.targetTab && setTab(kpi.targetTab)}
                >
                  <Text style={styles.v69StatLabel}>{kpi.label}</Text>
                  <Text style={styles.v69StatVal}>{kpi.value}</Text>
                  <Text style={styles.v69StatDetail} numberOfLines={1}>
                    {kpi.detail}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Real Business by Vertical */}
            <View style={styles.v69Section}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.v69SectionHeader}>Business by vertical</Text>
                <TouchableOpacity onPress={() => setTab('finance')}>
                  <Text style={styles.viewAllLinkText}>Invoices & Infra ↗</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.v69Card}>
                {verticalBreakdown.length === 0 ? (
                  <Text style={styles.emptyDesc}>
                    No commercial invoices or SIPS contracts recorded yet.
                  </Text>
                ) : (
                  <View style={styles.hbarsGrid}>
                    {verticalBreakdown.map((item, idx) => (
                      <TouchableOpacity
                        key={`${item.name}-${idx}`}
                        style={styles.hbarRow}
                        activeOpacity={0.7}
                        onPress={() => setTab(item.name === 'Infra' ? 'projects' : 'finance')}
                      >
                        <Text style={styles.hbarLabel} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <View style={styles.hbarTrack}>
                          <View style={[styles.hbarFill, { width: `${item.pct}%` }]} />
                        </View>
                        <Text style={styles.hbarValue}>{item.amountDisplay}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            </View>

            {/* Real Live Signals & Action Queue */}
            <View style={styles.v69Section}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.v69SectionHeader}>
                  Today’s signals{signals.length > 0 ? ` (${signals.length})` : ''}
                </Text>
                {signals.length > 4 && (
                  <TouchableOpacity onPress={() => setTab('ea')}>
                    <Text style={styles.viewAllLinkText}>View all ({signals.length}) ↗</Text>
                  </TouchableOpacity>
                )}
              </View>
              <View style={styles.v69SignalsCard}>
                {signals.length === 0 ? (
                  <View style={{ paddingVertical: 16 }}>
                    <Text style={styles.signalTitle}>All Clear</Text>
                    <Text style={styles.signalDesc}>
                      No pending approvals, overdue invoices, or unresolved actions.
                    </Text>
                  </View>
                ) : (
                  signals.slice(0, 4).map((sig, idx, arr) => {
                    const isAlert = sig.category === 'incident' || sig.priority === 'high';
                    return (
                      <View
                        key={sig.id}
                        style={[styles.signalRow, idx === arr.length - 1 && { borderBottomWidth: 0 }]}
                      >
                        <TouchableOpacity
                          style={[styles.signalIconBox, isAlert && styles.signalIncidentBox]}
                          onPress={() => setTab('ea')}
                        >
                          <Text
                            style={[styles.signalIconText, isAlert && styles.signalIncidentText]}
                          >
                            {sig.category === 'incident' ? '!' : '↗'}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.signalCopy}
                          activeOpacity={0.7}
                          onPress={() => setTab('ea')}
                        >
                          <Text style={styles.signalTitle} numberOfLines={1}>
                            {sig.title}
                          </Text>
                          <Text style={styles.signalDesc} numberOfLines={2}>
                            {sig.description}
                          </Text>
                        </TouchableOpacity>
                        <View style={styles.overviewSignalActions}>
                          <TouchableOpacity
                            style={[styles.overviewMiniBtn, styles.overviewMiniDoneBtn]}
                            onPress={() => {
                              resolveEASignal(sig.id);
                              showToast('Action resolved & archived', 'success');
                            }}
                          >
                            <Text style={styles.overviewMiniDoneText}>✓</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            </View>

            {/* CONNECTED LIVE SOFTWARE (SIPS COCKPIT) */}
            <View style={styles.v69Section}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.v69SectionHeader}>Connected Live Software</Text>
                <View style={styles.liveCockpitBadge}>
                  <Text style={styles.liveCockpitBadgeText}>LIVE COCKPIT</Text>
                </View>
              </View>

              {activeApps.map((app) => (
                <View key={app.id} style={styles.externalAppCard}>
                  <View style={styles.externalAppHeader}>
                    <View style={styles.externalAppInfo}>
                      <View style={styles.tagBadgeRow}>
                        <Text style={styles.externalAppTag}>{app.tag}</Text>
                        <View style={styles.statusLivePill}>
                          <View
                            style={[
                              styles.statusLiveDot,
                              !app.deploy_url && { backgroundColor: '#8b928b' },
                            ]}
                          />
                          <Text style={styles.statusLiveText}>
                            {app.deploy_url ? 'Live Connected' : 'Ready to Connect'}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.externalAppName}>{app.name}</Text>
                      <Text style={styles.externalAppSubtitle}>{app.subtitle}</Text>
                    </View>

                    <TouchableOpacity
                      style={styles.settingsIconBtn}
                      onPress={() => {
                        setEditingAppUrl(app);
                        setCustomUrlInput(app.deploy_url || '');
                        setCustomAppName(app.name);
                      }}
                    >
                      <Text style={styles.settingsIconText}>
                        {app.deploy_url ? '⚙️ Edit URL' : '🔗 Set Link'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Live Metrics Summary */}
                  <View style={styles.externalMetricsBox}>
                    <Text style={styles.externalMetricsKicker}>MAIN DASHBOARD PULSE</Text>
                    <Text style={styles.externalMetricsSummary}>
                      {app.summary_metrics?.latestUpdate
                        ? app.summary_metrics.latestUpdate
                        : `${projects.length} live sites synced`}
                    </Text>
                  </View>

                  {/* Action Buttons */}
                  <View style={styles.externalAppActionsRow}>
                    <TouchableOpacity
                      style={styles.openExternalBtn}
                      onPress={() => handleOpenApp(app)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.openExternalBtnText}>
                        {app.deploy_url ? '🚀 Open Full Software ↗' : '🔗 Connect Deploy Link ↗'}
                      </Text>
                    </TouchableOpacity>

                    {!!app.deploy_url && (
                      <TouchableOpacity
                        style={styles.browserLinkBtn}
                        onPress={() => handleOpenInBrowser(app.deploy_url)}
                      >
                        <Text style={styles.browserLinkText}>Web View ↗</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <TouchableOpacity
                    style={styles.viewProjectsLink}
                    onPress={() => setTab('projects')}
                  >
                    <Text style={styles.viewProjectsLinkText}>
                      📁 View All {projects.length} Projects & Sites ↗
                    </Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* TAB 2: PROJECTS */}
        {currentTab === 'projects' && (() => {
          const completedProjects = projects.filter(
            (p) => p.progress >= 100 || p.status === 'completed'
          );
          const inProgressProjects = projects.filter(
            (p) => p.progress > 0 && p.progress < 100 && p.status !== 'completed'
          );
          const delayedProjects = projects.filter(
            (p) => p.progress === 0 && p.status !== 'completed'
          );

          const filteredProjects =
            projectFilter === 'all'
              ? projects
              : projects.filter((p) => getProjectVisualMeta(p).statusKey === projectFilter);

          const filterChips: { id: ProjectFilter; label: string }[] = [
            { id: 'all', label: `All (${projects.length})` },
            { id: 'in_progress', label: `🟠 Active (${inProgressProjects.length})` },
            { id: 'delayed', label: `🔴 0% (${delayedProjects.length})` },
            { id: 'completed', label: `✅ Done (${completedProjects.length})` },
          ];

          return (
            <View style={styles.section}>
              {/* Executive Projects Pulse Card */}
              <View style={styles.projectsHeroCard}>
                <Text style={styles.projectsHeroKicker}>LIVE PROJECT PORTFOLIO · SIPS SYNCED</Text>
                <Text style={styles.projectsHeroBig}>{projects.length} Sites & Projects</Text>
                <Text style={styles.projectsHeroSub}>
                  {completedProjects.length} completed · {inProgressProjects.length} in progress ·{' '}
                  {delayedProjects.length} awaiting kickoff
                </Text>
              </View>

              {/* Smart Status Filter Strip */}
              <View style={styles.sectionHeaderRow}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.projectFilterStrip}
                >
                  {filterChips.map((chip) => (
                    <TouchableOpacity
                      key={chip.id}
                      style={[
                        styles.projectFilterChip,
                        projectFilter === chip.id && styles.projectFilterChipActive,
                      ]}
                      onPress={() => setProjectFilter(chip.id)}
                    >
                      <Text
                        style={[
                          styles.projectFilterText,
                          projectFilter === chip.id && styles.projectFilterTextActive,
                        ]}
                      >
                        {chip.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <TouchableOpacity
                  style={styles.miniAddBtn}
                  onPress={() => setShowAddProjectModal(true)}
                >
                  <Text style={styles.miniAddBtnText}>+ Add</Text>
                </TouchableOpacity>
              </View>

              {filteredProjects.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>No Projects in This View</Text>
                  <Text style={styles.emptyDesc}>
                    Switch filter above or add a new active project.
                  </Text>
                  {projectFilter === 'all' && (
                    <TouchableOpacity
                      style={styles.actionBtn}
                      onPress={() => setShowAddProjectModal(true)}
                    >
                      <Text style={styles.actionBtnText}>+ Create Real Project</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ) : (
                filteredProjects.map((proj) => {
                  const meta = getProjectVisualMeta(proj);
                  const doneTasks = proj.tasks.filter((t) => t.is_completed).length;

                  return (
                    <TouchableOpacity
                      key={proj.id}
                      style={styles.projGlanceCard}
                      activeOpacity={0.8}
                      onPress={() => selectProject(proj)}
                    >
                      <View style={[styles.projAccentStrip, { backgroundColor: meta.accentColor }]} />

                      <View style={styles.projGlanceBody}>
                        <View style={styles.projGlanceTopRow}>
                          <View style={{ flex: 1, paddingRight: 10 }}>
                            <View style={styles.projTagBadgeRow}>
                              <View style={styles.projSportPill}>
                                <Text style={styles.projSportPillText}>
                                  {meta.sportIcon} {proj.tag}
                                </Text>
                              </View>
                              {meta.isSips && (
                                <View style={styles.projSipsPill}>
                                  <Text style={styles.projSipsPillText}>SIPS</Text>
                                </View>
                              )}
                              {!!proj.budget && proj.budget !== '₹0' && (
                                <View style={styles.projBudgetPill}>
                                  <Text style={styles.projBudgetPillText}>{proj.budget}</Text>
                                </View>
                              )}
                            </View>

                            <Text style={styles.projGlanceTitle} numberOfLines={2}>
                              {proj.name}
                            </Text>
                            <Text style={styles.projGlanceLocation} numberOfLines={1}>
                              📍 {meta.locationText}
                            </Text>
                          </View>

                          <ProjectProgressRing progress={proj.progress} color={meta.accentColor} />
                        </View>

                        <View style={styles.projGlanceFooter}>
                          <View style={styles.projFooterLeft}>
                            <View style={[styles.projStatusBadge, { backgroundColor: meta.badgeBg }]}>
                              <Text style={[styles.projStatusBadgeText, { color: meta.badgeText }]}>
                                {meta.statusLabel}
                              </Text>
                            </View>
                            {proj.tasks.length > 0 && (
                              <Text style={styles.projTaskSummaryText}>
                                ✓ {doneTasks}/{proj.tasks.length} tasks
                              </Text>
                            )}
                          </View>

                          <View style={styles.projFooterActions}>
                            <TouchableOpacity
                              style={styles.projMiniActionBtn}
                              onPress={() => setShowAddTaskModal(proj.id)}
                            >
                              <Text style={styles.projMiniActionText}>+ Task</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </View>
          );
        })()}

        {/* TAB 3: FINANCIAL */}
        {currentTab === 'finance' && (
          <View style={styles.section}>
            {/* Financial Stats */}
            <View style={styles.card}>
              <Text style={styles.cardKicker}>COMMERCIAL CASHFLOW</Text>
              <Text style={styles.kpiValue}>
                {invoices.filter((i) => i.status === 'overdue').length > 0
                  ? `${invoices
                      .filter((i) => i.status === 'overdue')
                      .reduce((sum, i) => sum + (Number(i.amount_numeric) || 0), 0)
                      .toLocaleString('en-IN', { style: 'currency', currency: 'INR' })} Outstanding`
                  : 'All Invoices Cleared'}
              </Text>
              <Text style={styles.eaDesc}>
                {invoices.length > 0
                  ? `${invoices.length} total invoices registered in the system.`
                  : 'No invoices logged yet. Add your genuine commercial invoices below.'}
              </Text>
              {invoices.filter((i) => i.status === 'overdue').length > 0 && (
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={handleSendReminders}
                >
                  <Text style={styles.actionBtnText}>Send polite payment reminders ↗</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Invoices List Header */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Invoices & Receivables Queue</Text>
              <TouchableOpacity
                style={styles.miniAddBtn}
                onPress={openNewInvoiceModal}
              >
                <Text style={styles.miniAddBtnText}>+ Add Invoice</Text>
              </TouchableOpacity>
            </View>

            {invoices.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No Invoices Recorded</Text>
                <Text style={styles.emptyDesc}>
                  Add an invoice to track receivables and trigger automated payment follow-ups.
                </Text>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={openNewInvoiceModal}
                >
                  <Text style={styles.actionBtnText}>+ Add Invoice</Text>
                </TouchableOpacity>
              </View>
            ) : (
              invoices.map((inv) => (
                <View key={inv.id} style={styles.invoiceCard}>
                  <View style={styles.invoiceHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.invoiceNumber}>{inv.invoice_number}</Text>
                      <Text style={styles.invoiceClient}>{inv.client_name}</Text>
                    </View>
                    <View
                      style={[
                        styles.invoiceBadge,
                        inv.status === 'overdue'
                          ? styles.badgeOverdue
                          : inv.status === 'paid'
                          ? styles.badgePaid
                          : styles.badgePending,
                      ]}
                    >
                      <Text style={styles.invoiceBadgeText}>{inv.status.toUpperCase()}</Text>
                    </View>
                  </View>
                  <View style={styles.invoiceBottom}>
                    <Text style={styles.invoiceAmount}>{inv.amount}</Text>
                    <Text style={styles.invoiceDue}>
                      {inv.vertical} · Due: {String(inv.due_date).slice(0, 10)}
                    </Text>
                  </View>
                  <View style={[styles.inlineCardActions, { flexWrap: 'wrap', alignItems: 'center' }]}>
                    {inv.status !== 'paid' && (
                      <>
                        <TouchableOpacity
                          style={styles.inlinePrimaryBtn}
                          onPress={() => {
                            updateInvoiceStatus(inv.id, 'paid');
                            showToast(`${inv.invoice_number} marked as Paid ✓`, 'success');
                          }}
                        >
                          <Text style={styles.inlinePrimaryBtnText}>Mark Paid ✓</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.inlineSecondaryBtn, { backgroundColor: '#e8f7ee', borderColor: '#bfe5cd' }]}
                          onPress={() => handleOpenReminderModal(inv)}
                        >
                          <Text style={[styles.inlineSecondaryBtnText, { color: '#1b6e3c' }]}>WhatsApp Remind ↗</Text>
                        </TouchableOpacity>
                      </>
                    )}
                    <TouchableOpacity
                      style={styles.inlineSecondaryBtn}
                      onPress={() => openEditInvoiceModal(inv)}
                    >
                      <Text style={styles.inlineSecondaryBtnText}>✎ Edit</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.inlineSecondaryBtn, { backgroundColor: '#fdf1ef', borderColor: '#f3d0ca' }]}
                      onPress={() => handleDeleteInvoice(inv)}
                    >
                      <Text style={[styles.inlineSecondaryBtnText, { color: '#b83b2b' }]}>Delete</Text>
                    </TouchableOpacity>
                  </View>
                  {inv.reminder_sent_at && (
                    <Text style={styles.reminderSentText}>
                      ✓ Polite reminder sent on {new Date(inv.reminder_sent_at).toLocaleDateString()}
                    </Text>
                  )}
                </View>
              ))
            )}
          </View>
        )}

        {/* TAB 4: HR & TEAM */}
        {currentTab === 'hr' && (
          <View style={styles.section}>
            <View style={styles.card}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.cardKicker}>TEAM & ATTENDANCE</Text>
                <TouchableOpacity
                  style={styles.miniAddBtn}
                  onPress={handleOpenAttendanceModal}
                >
                  <Text style={styles.miniAddBtnText}>
                    {teamOps && teamOps.total_staff > 0 ? 'Update Attendance' : '+ Log Attendance'}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.kpiValue}>
                {teamOps && teamOps.total_staff > 0
                  ? `${teamOps.present_count} / ${teamOps.total_staff} Active Today`
                  : 'No Team Attendance Logged'}
              </Text>
              <Text style={styles.eaDesc}>
                {teamOps && teamOps.total_staff > 0
                  ? `${Math.round((teamOps.present_count / teamOps.total_staff) * 100)}% attendance logged today.`
                  : 'Tap "+ Log Attendance" above to record today’s genuine team headcount.'}
              </Text>
            </View>

            {/* Department Attendance Bars */}
            {teamOps && teamOps.departments && teamOps.departments.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Deployment by Vertical</Text>
                {teamOps.departments.map((dept, i) => (
                  <View key={i} style={styles.deptCard}>
                    <View style={styles.deptHeader}>
                      <Text style={styles.deptName}>{dept.name}</Text>
                      <Text style={styles.deptCount}>{dept.count} staff</Text>
                    </View>
                    <View style={styles.progressBar}>
                      <View style={[styles.progressFill, { width: `${dept.percent}%` }]} />
                    </View>
                  </View>
                ))}
              </>
            )}

            {/* Operational Issues & Requests */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>HR & Operational Requests</Text>
              <TouchableOpacity
                style={styles.miniAddBtn}
                onPress={() => setShowAddTicketModal(true)}
              >
                <Text style={styles.miniAddBtnText}>+ Add Request</Text>
              </TouchableOpacity>
            </View>
            {!teamOps || !teamOps.tickets || teamOps.tickets.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No Pending Operational Requests</Text>
                <Text style={styles.emptyDesc}>Log leave, hiring, payroll, or site support requests here.</Text>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => setShowAddTicketModal(true)}
                >
                  <Text style={styles.actionBtnText}>+ Add Request</Text>
                </TouchableOpacity>
              </View>
            ) : (
              teamOps.tickets.map((t) => (
                <View key={t.id} style={styles.ticketCard}>
                  <View style={styles.ticketHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.ticketTitle}>{t.title}</Text>
                      <Text style={styles.ticketDetail}>{t.detail}</Text>
                    </View>
                    <View style={styles.ticketTag}>
                      <Text style={styles.ticketTagText}>{t.tag}</Text>
                    </View>
                  </View>
                  {t.status === 'pending' ? (
                    <TouchableOpacity
                      style={styles.resolveBtn}
                      onPress={() => {
                        resolveHRTicket(t.id);
                        showToast(`Resolved: ${t.title}`, 'success');
                      }}
                    >
                      <Text style={styles.resolveBtnText}>Mark Resolved ✓</Text>
                    </TouchableOpacity>
                  ) : (
                    <Text style={styles.resolvedLabel}>✓ Resolved</Text>
                  )}
                </View>
              ))
            )}
          </View>
        )}

        {/* TAB 5: SALES */}
        {currentTab === 'sales' && (
          <View style={styles.section}>
            <View style={styles.card}>
              <Text style={styles.cardKicker}>INSTITUTIONAL PIPELINE</Text>
              <Text style={styles.kpiValue}>
                {salesMetrics?.pipelineTotal && salesMetrics.pipelineTotal !== '₹0'
                  ? `${salesMetrics.pipelineTotal} Active Pipeline`
                  : '₹0 Active Pipeline'}
              </Text>
              <Text style={styles.eaDesc}>
                {deals.length > 0
                  ? `${deals.length} active opportunities tracked in sales pipeline.`
                  : 'Dummy schools removed. Add your genuine prospective deals below.'}
              </Text>
            </View>

            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Deals & Opportunities</Text>
              <TouchableOpacity
                style={styles.miniAddBtn}
                onPress={() => setShowAddDealModal(true)}
              >
                <Text style={styles.miniAddBtnText}>+ Add Deal</Text>
              </TouchableOpacity>
            </View>

            {deals.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>Pipeline Clean</Text>
                <Text style={styles.emptyDesc}>Add genuine prospective client deals or institutional proposals.</Text>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => setShowAddDealModal(true)}
                >
                  <Text style={styles.actionBtnText}>+ Add Deal</Text>
                </TouchableOpacity>
              </View>
            ) : (
              deals.map((deal) => (
                <View key={deal.id} style={styles.card}>
                  <View style={styles.projHeader}>
                    <Text style={styles.projName}>{deal.client_name}</Text>
                    <View style={styles.dealStageBadge}>
                      <Text style={styles.dealStageText}>{deal.stage.toUpperCase()}</Text>
                    </View>
                  </View>
                  <Text style={styles.dealAmount}>{deal.deal_value}</Text>
                  {!!deal.notes && <Text style={styles.eaDesc}>{deal.notes}</Text>}
                  {!!deal.contact_person && (
                    <Text style={styles.dealContact}>Contact: {deal.contact_person}</Text>
                  )}
                  <View style={styles.dealStagesRow}>
                    {DEAL_STAGES.map((st) => (
                      <TouchableOpacity
                        key={st}
                        style={[styles.stagePill, deal.stage === st && styles.stagePillActive]}
                        onPress={() => {
                          if (deal.stage !== st) {
                            updateDealStage(deal.id, st);
                            showToast(`${deal.client_name} moved to ${st.toUpperCase()}`, 'success');
                          }
                        }}
                      >
                        <Text
                          style={[
                            styles.stagePillText,
                            deal.stage === st && styles.stagePillTextActive,
                          ]}
                        >
                          {st.toUpperCase()}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TouchableOpacity
                    style={[styles.signalCalendarBtn, { alignSelf: 'flex-start', marginTop: 6 }]}
                    onPress={() =>
                      handleScheduleInCalendar(
                        `Follow-up: ${deal.client_name}`,
                        `${deal.deal_value} · Stage: ${deal.stage}`,
                        deal.next_action || `Follow up with ${deal.contact_person || deal.client_name}`
                      )
                    }
                  >
                    <Text style={styles.signalCalendarBtnText}>Schedule Follow-up 📅</Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </View>
        )}

        {/* TAB 6: MY EA */}
        {currentTab === 'ea' && (
          <View style={styles.section}>
            <View style={styles.cardWarm}>
              <Text style={styles.cardKicker}>MY EXECUTIVE ASSISTANT</Text>
              <Text style={styles.eaTitle}>Actionable Signal Queue</Text>
              <Text style={styles.eaDesc}>
                Priority items extracted from connected communications and active projects.
              </Text>
            </View>

            <Text style={styles.sectionTitle}>Unresolved Commitments</Text>
            {signals.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>All Commitments Clear</Text>
                <Text style={styles.emptyDesc}>
                  No pending signals or unresolved executive commitments.
                </Text>
              </View>
            ) : (
              signals.map((sig) => (
                <View key={sig.id} style={styles.signalCard}>
                  <View style={styles.signalHeader}>
                    <View style={styles.signalSourcePill}>
                      <Text style={styles.signalSourceText}>{sig.source}</Text>
                    </View>
                    <Text style={styles.signalPriority}>Priority: {sig.priority.toUpperCase()}</Text>
                  </View>
                  <Text style={styles.signalTitle}>{sig.title}</Text>
                  <Text style={styles.signalDesc}>{sig.description}</Text>

                  <View style={styles.signalActionsRow}>
                    <TouchableOpacity
                      style={styles.signalDoneBtn}
                      onPress={() => {
                        resolveEASignal(sig.id);
                        showToast('Signal resolved and archived', 'success');
                      }}
                    >
                      <Text style={styles.signalDoneBtnText}>Mark Resolved ✓</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.signalCalendarBtn}
                      onPress={() =>
                        handleScheduleInCalendar(
                          sig.title,
                          `${sig.source} · Work EA`,
                          sig.description
                        )
                      }
                    >
                      <Text style={styles.signalCalendarBtnText}>Schedule in Day 📅</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>

      {/* MODAL 1: FULL-SCREEN IN-APP VIEWER */}
      <Modal visible={!!activeExternalApp} animationType="slide" transparent={false}>
        <View style={styles.inAppViewerContainer}>
          <View style={styles.inAppViewerHeader}>
            <View style={{ flex: 1 }}>
              <View style={styles.tagBadgeRow}>
                <View style={styles.statusLiveDot} />
                <Text style={styles.inAppViewerLive}>Live Connected Cockpit</Text>
              </View>
              <Text style={styles.inAppViewerTitle}>{activeExternalApp?.name}</Text>
              <Text style={styles.inAppViewerUrl} numberOfLines={1}>
                {activeExternalApp?.deploy_url}
              </Text>
            </View>

            <View style={styles.inAppViewerHeaderActions}>
              <TouchableOpacity
                style={styles.inAppBrowserBtn}
                onPress={() => activeExternalApp && handleOpenInBrowser(activeExternalApp.deploy_url)}
              >
                <Text style={styles.inAppBrowserBtnText}>Open Browser ↗</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.inAppCloseBtn}
                onPress={() => setActiveExternalApp(null)}
              >
                <Text style={styles.inAppCloseBtnText}>✕ Close</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.inAppFrame}>
            {Platform.OS === 'web' ? (
              // @ts-ignore
              <iframe
                src={activeExternalApp?.deploy_url}
                style={{ width: '100%', height: '100%', border: 'none' }}
                title={activeExternalApp?.name}
              />
            ) : (
              <View style={styles.nativeViewerNotice}>
                <Text style={styles.nativeNoticeIcon}>🏗️</Text>
                <Text style={styles.nativeNoticeTitle}>{activeExternalApp?.name}</Text>
                <Text style={styles.nativeNoticeDesc}>
                  Live web connection ready at:{'\n'}
                  <Text style={{ fontFamily: typography.fontFamily.uiMedium }}>
                    {activeExternalApp?.deploy_url}
                  </Text>
                </Text>
                <TouchableOpacity
                  style={styles.openExternalBtn}
                  onPress={() => activeExternalApp && handleOpenInBrowser(activeExternalApp.deploy_url)}
                >
                  <Text style={styles.openExternalBtnText}>Launch Live Portal Now ↗</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* MODAL 2: EDIT EXTERNAL APP DEPLOY URL */}
      <Modal visible={!!editingAppUrl} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Connect Your Live Software</Text>
            <Text style={styles.projTag}>
              Paste your deployed web link below to connect it directly into NRYN.
            </Text>

            <Text style={styles.inputLabel}>Software Name</Text>
            <TextInput
              style={styles.textInput}
              value={customAppName}
              onChangeText={setCustomAppName}
              placeholder="e.g. Infra Project Tracker"
              placeholderTextColor={colors.inkMuted}
            />

            <Text style={styles.inputLabel}>Deploy URL (Vercel, Netlify, Render, etc.)</Text>
            <TextInput
              style={styles.textInput}
              value={customUrlInput}
              onChangeText={setCustomUrlInput}
              placeholder="https://your-infra-tracker.vercel.app"
              placeholderTextColor={colors.inkMuted}
              autoCapitalize="none"
              keyboardType="url"
            />

            <View style={styles.modalButtonsRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setEditingAppUrl(null)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleSaveAppUrl}
              >
                <Text style={styles.saveBtnText}>Save & Connect ✓</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL 3: ADD REAL PROJECT */}
      <Modal visible={showAddProjectModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Add Real Project</Text>
            <Text style={styles.projTag}>Enter your real active project details</Text>

            <Text style={styles.inputLabel}>Project Name *</Text>
            <TextInput
              style={styles.textInput}
              value={newProjName}
              onChangeText={setNewProjName}
              placeholder="e.g. Site-A Commercial Complex"
              placeholderTextColor={colors.inkMuted}
            />

            <Text style={styles.inputLabel}>Subtitle / Scope</Text>
            <TextInput
              style={styles.textInput}
              value={newProjSubtitle}
              onChangeText={setNewProjSubtitle}
              placeholder="e.g. Civil construction & foundation"
              placeholderTextColor={colors.inkMuted}
            />

            <Text style={styles.inputLabel}>Tag / Category</Text>
            <TextInput
              style={styles.textInput}
              value={newProjTag}
              onChangeText={setNewProjTag}
              placeholder="e.g. Infra / Construction"
              placeholderTextColor={colors.inkMuted}
            />

            <Text style={styles.inputLabel}>Next Immediate Action</Text>
            <TextInput
              style={styles.textInput}
              value={newProjNext}
              onChangeText={setNewProjNext}
              placeholder="e.g. Material approval from client"
              placeholderTextColor={colors.inkMuted}
            />

            <View style={styles.modalButtonsRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setShowAddProjectModal(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleCreateProjectSubmit}
              >
                <Text style={styles.saveBtnText}>Create Project</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL 4: ADD / EDIT REAL INVOICE */}
      <Modal visible={showAddInvoiceModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>
              {editingInvoiceId ? 'Edit Invoice' : 'Add Real Invoice'}
            </Text>
            <Text style={styles.projTag}>
              {editingInvoiceId
                ? 'Update invoice details, due date or status'
                : 'Register a real client invoice for payment follow-up'}
            </Text>

            <Text style={styles.inputLabel}>Invoice Number *</Text>
            <TextInput
              style={styles.textInput}
              value={newInvNumber}
              onChangeText={setNewInvNumber}
              placeholder="e.g. INV-2026-001"
              placeholderTextColor={colors.inkMuted}
            />

            <Text style={styles.inputLabel}>Client / Entity Name *</Text>
            <TextInput
              style={styles.textInput}
              value={newInvClient}
              onChangeText={setNewInvClient}
              placeholder="e.g. L&T Infrastructure Partner"
              placeholderTextColor={colors.inkMuted}
            />

            <Text style={styles.inputLabel}>Vertical *</Text>
            <View style={styles.dealStagesRow}>
              {INVOICE_VERTICALS.map((vert) => (
                <TouchableOpacity
                  key={vert}
                  style={[styles.stagePill, newInvVertical === vert && styles.stagePillActive]}
                  onPress={() => setNewInvVertical(vert)}
                >
                  <Text
                    style={[
                      styles.stagePillText,
                      newInvVertical === vert && styles.stagePillTextActive,
                    ]}
                  >
                    {vert}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLabel}>Status</Text>
            <View style={styles.dealStagesRow}>
              {INVOICE_STATUSES.map((st) => (
                <TouchableOpacity
                  key={st}
                  style={[styles.stagePill, newInvStatus === st && styles.stagePillActive]}
                  onPress={() => setNewInvStatus(st)}
                >
                  <Text
                    style={[
                      styles.stagePillText,
                      newInvStatus === st && styles.stagePillTextActive,
                    ]}
                  >
                    {st.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLabel}>Amount (₹) *</Text>
            <TextInput
              style={styles.textInput}
              value={newInvAmount}
              onChangeText={setNewInvAmount}
              placeholder="e.g. 5,50,000"
              placeholderTextColor={colors.inkMuted}
              keyboardType="numeric"
            />

            <Text style={styles.inputLabel}>Due Date</Text>
            <TextInput
              style={styles.textInput}
              value={newInvDueDate}
              onChangeText={setNewInvDueDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.inkMuted}
            />

            <View style={styles.modalButtonsRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => {
                  setShowAddInvoiceModal(false);
                  setEditingInvoiceId(null);
                }}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleCreateInvoiceSubmit}
              >
                <Text style={styles.saveBtnText}>
                  {editingInvoiceId ? 'Update Invoice' : 'Save Invoice'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL 5: ADD REAL DEAL */}
      <Modal visible={showAddDealModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Add Sales Opportunity</Text>
            <Text style={styles.projTag}>Record a prospective institutional contract</Text>

            <Text style={styles.inputLabel}>Client / School / Entity Name *</Text>
            <TextInput
              style={styles.textInput}
              value={newDealClient}
              onChangeText={setNewDealClient}
              placeholder="e.g. Greenfield Sports Academy"
              placeholderTextColor={colors.inkMuted}
            />

            <Text style={styles.inputLabel}>Deal Value (₹) *</Text>
            <TextInput
              style={styles.textInput}
              value={newDealValue}
              onChangeText={setNewDealValue}
              placeholder="e.g. 25,00,000"
              placeholderTextColor={colors.inkMuted}
              keyboardType="numeric"
            />

            <Text style={styles.inputLabel}>Contact Person</Text>
            <TextInput
              style={styles.textInput}
              value={newDealContact}
              onChangeText={setNewDealContact}
              placeholder="e.g. Director Mr. Patil"
              placeholderTextColor={colors.inkMuted}
            />

            <View style={styles.modalButtonsRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setShowAddDealModal(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleCreateDealSubmit}
              >
                <Text style={styles.saveBtnText}>Save Deal</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL 6: ADD MILESTONE TO PROJECT (Works for SIPS + Local Projects) */}
      <Modal visible={!!showAddTaskModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Add Milestone / Task</Text>
            <Text style={styles.projTag}>
              Saved directly to NRYN · Set a due date to auto-sync into Calendar
            </Text>

            <Text style={styles.inputLabel}>Milestone Title *</Text>
            <TextInput
              style={styles.textInput}
              value={newTaskTitle}
              onChangeText={setNewTaskTitle}
              placeholder="e.g. Soil testing report completion"
              placeholderTextColor={colors.inkMuted}
            />

            <Text style={styles.inputLabel}>Due Date (Optional · Syncs to Calendar)</Text>
            <TextInput
              style={styles.textInput}
              value={newTaskDueDate}
              onChangeText={setNewTaskDueDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.inkMuted}
            />
            <View style={styles.dealStagesRow}>
              {[
                { label: 'Today', val: getLocalDateStr(0) },
                { label: 'Tomorrow', val: getLocalDateStr(1) },
                { label: 'Clear', val: '' },
              ].map((opt) => (
                <TouchableOpacity
                  key={opt.label}
                  style={[styles.stagePill, newTaskDueDate === opt.val && opt.val !== '' && styles.stagePillActive]}
                  onPress={() => setNewTaskDueDate(opt.val)}
                >
                  <Text
                    style={[
                      styles.stagePillText,
                      newTaskDueDate === opt.val && opt.val !== '' && styles.stagePillTextActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalButtonsRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => {
                  setShowAddTaskModal(null);
                  setNewTaskTitle('');
                  setNewTaskDueDate('');
                }}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.saveBtn}
                onPress={() => showAddTaskModal && handleAddTaskSubmit(showAddTaskModal)}
              >
                <Text style={styles.saveBtnText}>Add Milestone</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL 7: PROJECT DETAIL */}
      <Modal visible={!!selectedProject} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>{selectedProject?.name}</Text>
                <Text style={styles.projTag}>
                  {selectedProject?.tag}
                  {selectedProject?.subtitle ? ` · ${selectedProject.subtitle}` : ''}
                  {selectedProject?.budget && selectedProject.budget !== '₹0'
                    ? ` · ${selectedProject.budget}`
                    : ''}
                </Text>
                {!!selectedProject?.owner && (
                  <Text style={styles.projTag}>Lead: {selectedProject.owner}</Text>
                )}
              </View>
              {selectedProject && (
                <ProjectProgressRing
                  progress={selectedProject.progress}
                  color={getProjectVisualMeta(selectedProject).accentColor}
                />
              )}
            </View>

            <Text style={styles.nextStepHeader}>Next Immediate Action:</Text>
            <Text style={styles.nextStepText}>{selectedProject?.next_action}</Text>

            <View style={[styles.taskTitleRow, { marginTop: spacing.md }]}>
              <Text style={styles.taskTitle}>Milestones & Checklist</Text>
              {selectedProject && (
                <TouchableOpacity
                  style={styles.miniAddBtn}
                  onPress={() => {
                    const pid = selectedProject.id;
                    selectProject(null);
                    setShowAddTaskModal(pid);
                  }}
                >
                  <Text style={styles.miniAddBtnText}>+ Add Milestone</Text>
                </TouchableOpacity>
              )}
            </View>
            {selectedProject?.tasks.length === 0 ? (
              <Text style={styles.noTasksText}>No milestones logged yet.</Text>
            ) : (
              selectedProject?.tasks.map((task) => (
                <TouchableOpacity
                  key={task.id}
                  style={styles.taskInteractiveRow}
                  onPress={() => toggleTask(selectedProject.id, task.id)}
                >
                  <View style={[styles.checkbox, task.is_completed && styles.checkboxActive]}>
                    {task.is_completed && <Text style={styles.checkboxCheck}>✓</Text>}
                  </View>
                  <Text
                    style={[
                      styles.taskInteractiveText,
                      task.is_completed && styles.taskInteractiveTextDone,
                    ]}
                  >
                    {task.title}
                    {task.due_date ? ` (${String(task.due_date).slice(0, 10)})` : ''}
                  </Text>
                </TouchableOpacity>
              ))
            )}

            <View style={styles.modalButtonsRow}>
              {selectedProject && (
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() =>
                    handleScheduleInCalendar(
                      `Site review: ${selectedProject.name}`,
                      selectedProject.subtitle || selectedProject.tag,
                      selectedProject.next_action
                    )
                  }
                >
                  <Text style={styles.cancelBtnText}>Schedule 📅</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={() => selectProject(null)}
              >
                <Text style={styles.saveBtnText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL 8: LOG DAILY TEAM ATTENDANCE */}
      <Modal visible={showAttendanceModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Log Daily Team Attendance</Text>
            <Text style={styles.projTag}>Updates HR Deployment & Overview Attendance KPI</Text>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>Present Today *</Text>
                <TextInput
                  style={styles.textInput}
                  value={attPresent}
                  onChangeText={setAttPresent}
                  placeholder="e.g. 22"
                  placeholderTextColor={colors.inkMuted}
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>Total Staff *</Text>
                <TextInput
                  style={styles.textInput}
                  value={attTotal}
                  onChangeText={setAttTotal}
                  placeholder="e.g. 24"
                  placeholderTextColor={colors.inkMuted}
                  keyboardType="numeric"
                />
              </View>
            </View>

            <Text style={styles.inputLabel}>Vertical Breakdown (Optional)</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.projTag}>Infra</Text>
                <TextInput
                  style={styles.textInput}
                  value={attDeptInfra}
                  onChangeText={setAttDeptInfra}
                  placeholder="0"
                  placeholderTextColor={colors.inkMuted}
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.projTag}>Schools</Text>
                <TextInput
                  style={styles.textInput}
                  value={attDeptCoaches}
                  onChangeText={setAttDeptCoaches}
                  placeholder="0"
                  placeholderTextColor={colors.inkMuted}
                  keyboardType="numeric"
                />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.projTag}>Events</Text>
                <TextInput
                  style={styles.textInput}
                  value={attDeptEvents}
                  onChangeText={setAttDeptEvents}
                  placeholder="0"
                  placeholderTextColor={colors.inkMuted}
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.projTag}>Ops & Admin</Text>
                <TextInput
                  style={styles.textInput}
                  value={attDeptOps}
                  onChangeText={setAttDeptOps}
                  placeholder="0"
                  placeholderTextColor={colors.inkMuted}
                  keyboardType="numeric"
                />
              </View>
            </View>

            <View style={styles.modalButtonsRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setShowAttendanceModal(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleLogAttendanceSubmit}
              >
                <Text style={styles.saveBtnText}>Save Attendance</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL 9: ADD HR / OPERATIONAL REQUEST */}
      <Modal visible={showAddTicketModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Add HR / Operational Request</Text>
            <Text style={styles.projTag}>Track leave, hiring, payroll, or site escalation</Text>

            <Text style={styles.inputLabel}>Request Title *</Text>
            <TextInput
              style={styles.textInput}
              value={newTicketTitle}
              onChangeText={setNewTicketTitle}
              placeholder="e.g. Site Supervisor leave approval (3 days)"
              placeholderTextColor={colors.inkMuted}
            />

            <Text style={styles.inputLabel}>Details</Text>
            <TextInput
              style={styles.textInput}
              value={newTicketDetail}
              onChangeText={setNewTicketDetail}
              placeholder="e.g. Replacement assigned at GHMC site"
              placeholderTextColor={colors.inkMuted}
            />

            <Text style={styles.inputLabel}>Category</Text>
            <View style={styles.dealStagesRow}>
              {HR_TICKET_TAGS.map((tag) => (
                <TouchableOpacity
                  key={tag}
                  style={[styles.stagePill, newTicketTag === tag && styles.stagePillActive]}
                  onPress={() => setNewTicketTag(tag)}
                >
                  <Text style={[styles.stagePillText, newTicketTag === tag && styles.stagePillTextActive]}>
                    {tag}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalButtonsRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setShowAddTicketModal(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleCreateTicketSubmit}
              >
                <Text style={styles.saveBtnText}>Add Request</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL 10: WHATSAPP & EMAIL PAYMENT REMINDER */}
      <Modal visible={!!reminderModalInvoice} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Send Payment Reminder</Text>
            <Text style={styles.projTag}>
              {reminderModalInvoice?.invoice_number} · {reminderModalInvoice?.client_name} · {reminderModalInvoice?.amount}
            </Text>

            <Text style={styles.inputLabel}>Client WhatsApp Number (Optional)</Text>
            <TextInput
              style={styles.textInput}
              value={reminderPhone}
              onChangeText={setReminderPhone}
              placeholder="e.g. 9820012345 (leave blank to pick chat)"
              placeholderTextColor={colors.inkMuted}
              keyboardType="phone-pad"
            />

            <Text style={styles.inputLabel}>Reminder Message</Text>
            <TextInput
              style={[styles.textInput, { minHeight: 110, textAlignVertical: 'top' }]}
              value={reminderDraftText}
              onChangeText={setReminderDraftText}
              multiline
            />

            <View style={styles.modalButtonsRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setReminderModalInvoice(null)}
              >
                <Text style={styles.cancelBtnText}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.cancelBtn, { backgroundColor: '#f1eff7' }]}
                onPress={handleDispatchEmailReminder}
              >
                <Text style={[styles.cancelBtnText, { color: '#4c3882' }]}>Email ✉</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: '#1f7a44' }]}
                onPress={handleDispatchWhatsAppReminder}
              >
                <Text style={styles.saveBtnText}>WhatsApp ↗</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  // V6.9 Topbar
  topbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 12 : 8,
    paddingBottom: 8,
    backgroundColor: '#fcfbf8',
  },
  backButton: {
    paddingRight: 10,
    paddingVertical: 2,
  },
  backChevron: {
    fontSize: 28,
    lineHeight: 30,
    color: '#82968a',
    fontFamily: Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' }),
  },
  topbarTitle: {
    fontSize: 24,
    fontWeight: '600',
    color: '#343f39',
    letterSpacing: -0.5,
  },
  spacesBtn: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e1e7df',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  spacesBtnText: {
    fontSize: 12,
    color: '#718375',
    fontWeight: '500',
  },

  // V6.9 Feature Card (Sage)
  v69FeatureCard: {
    backgroundColor: '#e9f0e7',
    borderRadius: 23,
    padding: 22,
    marginVertical: 4,
    borderWidth: 1,
    borderColor: '#dce6da',
  },
  v69FeatureKicker: {
    fontSize: 11,
    color: '#7a8d7d',
    marginBottom: 6,
  },
  v69FeatureBig: {
    fontSize: 38,
    fontWeight: '600',
    fontFamily: Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' }),
    color: '#455e4d',
    letterSpacing: -1,
    marginBottom: 4,
  },
  v69FeatureSub: {
    fontSize: 12,
    color: '#6d806f',
  },

  // V6.9 2x2 Stat Grid
  v69StatGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
    marginVertical: 6,
  },
  v69StatCard: {
    width: '48.5%',
    minHeight: 105,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e7ece4',
    borderRadius: 16,
    padding: 14,
    justifyContent: 'space-between',
  },
  v69StatLabel: {
    fontSize: 11,
    color: '#8d9c90',
  },
  v69StatVal: {
    fontSize: 24,
    fontWeight: '600',
    fontFamily: Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' }),
    color: '#405744',
    marginTop: 4,
  },
  v69StatDetail: {
    fontSize: 10,
    color: '#7a8a7d',
    marginTop: 4,
  },
  viewAllLinkText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.accentDark,
  },

  // V6.9 Section & Card
  v69Section: {
    marginVertical: 10,
  },
  v69SectionHeader: {
    fontSize: 17,
    fontWeight: '700',
    color: '#425745',
    marginBottom: 10,
    letterSpacing: -0.4,
  },
  v69Card: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e7ece6',
    borderRadius: 19,
    padding: 18,
  },

  // Horizontal Bars (Revenue by vertical)
  hbarsGrid: {
    gap: 16,
  },
  hbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  hbarLabel: {
    width: 122,
    fontSize: 11,
    color: '#6d806f',
  },
  hbarTrack: {
    flex: 1,
    height: 12,
    backgroundColor: '#eef3ed',
    borderRadius: 20,
    overflow: 'hidden',
  },
  hbarFill: {
    height: '100%',
    backgroundColor: '#a8c6ad',
    borderRadius: 20,
  },
  hbarValue: {
    fontSize: 10,
    fontWeight: '600',
    color: '#5a6e5e',
    minWidth: 56,
    textAlign: 'right',
  },

  // Today's Signals
  v69SignalsCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e7ece6',
    borderRadius: 19,
    paddingHorizontal: 16,
    paddingVertical: 2,
  },
  signalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#edf0eb',
    gap: 13,
  },
  signalIconBox: {
    width: 37,
    height: 37,
    borderRadius: 14,
    backgroundColor: '#eaf0e8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  signalIconText: {
    fontSize: 18,
    color: '#7e927e',
    fontWeight: '600',
  },
  signalIncidentBox: {
    backgroundColor: '#fbeeec',
  },
  signalIncidentText: {
    color: '#c85a49',
    fontWeight: 'bold',
  },
  signalCopy: {
    flex: 1,
  },
  signalTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#38483c',
    lineHeight: 18,
  },
  signalDesc: {
    fontSize: 11,
    color: '#9aa69a',
    marginTop: 3,
    lineHeight: 15,
  },
  signalArrow: {
    fontSize: 14,
    color: '#9daea0',
  },

  // Live Cockpit Badge & Links
  liveCockpitBadge: {
    backgroundColor: '#e3ece1',
    borderWidth: 1,
    borderColor: '#bed1be',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  liveCockpitBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#3e5946',
    letterSpacing: 0.5,
  },
  viewProjectsLink: {
    backgroundColor: '#f4f7f3',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  viewProjectsLinkText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#3e5946',
  },

  // Projects Tab Hero (Peach)
  projectsHeroCard: {
    backgroundColor: '#f3eae2',
    borderRadius: 23,
    padding: 22,
    marginVertical: 4,
    borderWidth: 1,
    borderColor: '#e8dcce',
  },
  projectsHeroKicker: {
    fontSize: 11,
    color: '#967d6c',
    marginBottom: 6,
  },
  projectsHeroBig: {
    fontSize: 36,
    fontWeight: '600',
    fontFamily: Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' }),
    color: '#634b3d',
    letterSpacing: -1,
    marginBottom: 4,
  },
  projectsHeroSub: {
    fontSize: 12,
    color: '#826f63',
  },

  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  tabsContainer: {
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xxl,
  },
  section: {
    gap: spacing.sm,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  sectionTitle: {
    fontSize: 14,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
    marginVertical: spacing.xs,
  },
  sectionSubtitleBadge: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.accentDark,
    backgroundColor: colors.accentWash,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  kpiCard: {
    width: '48%',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  kpiLabel: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.inkMuted,
    textTransform: 'uppercase',
  },
  kpiValue: {
    fontSize: 20,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
    marginVertical: spacing.xs,
  },
  kpiDetail: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.inkSecondary,
  },

  // Empty Cards
  emptyCard: {
    backgroundColor: colors.surface,
    padding: spacing.lg,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: 'center',
    gap: spacing.xs,
  },
  emptyTitle: {
    fontSize: 15,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  emptyDesc: {
    fontSize: 12,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.inkMuted,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: spacing.xs,
  },

  // External App Card
  externalAppCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: spacing.sm,
  },
  externalAppHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  externalAppInfo: {
    flex: 1,
  },
  tagBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: 4,
  },
  externalAppTag: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.sage,
  },
  statusLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.sageWash,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radii.pill,
    gap: 5,
  },
  statusLiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#2e7d32',
  },
  statusLiveText: {
    fontSize: 10,
    fontFamily: typography.fontFamily.uiMedium,
    color: '#2e7d32',
  },
  externalAppName: {
    fontSize: 16,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  externalAppSubtitle: {
    fontSize: 12,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.inkMuted,
    marginTop: 2,
  },
  settingsIconBtn: {
    backgroundColor: colors.iconBg,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  settingsIconText: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.inkSecondary,
  },
  externalMetricsBox: {
    backgroundColor: colors.noticeBg,
    padding: spacing.sm,
    borderRadius: radii.md,
    gap: 4,
  },
  externalMetricsKicker: {
    fontSize: 10,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.inkMuted,
    letterSpacing: 0.5,
  },
  externalMetricsSummary: {
    fontSize: 12,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.ink,
    lineHeight: 17,
  },
  externalAppActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 2,
  },
  openExternalBtn: {
    flex: 1,
    backgroundColor: colors.ink,
    paddingVertical: 10,
    borderRadius: radii.md,
    alignItems: 'center',
  },
  openExternalBtnText: {
    color: colors.paper,
    fontSize: 13,
    fontFamily: typography.fontFamily.uiMedium,
  },
  browserLinkBtn: {
    backgroundColor: colors.accentWash,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  browserLinkText: {
    color: colors.accentDark,
    fontSize: 12,
    fontFamily: typography.fontFamily.uiMedium,
  },

  // Cards
  card: {
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: spacing.xs,
  },
  cardLilac: {
    backgroundColor: '#f5f0f7',
    padding: spacing.md,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: '#e8dff0',
    gap: spacing.xs,
  },
  cardWarm: {
    backgroundColor: colors.surfaceWarm,
    padding: spacing.md,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: '#ecdcd3',
    gap: spacing.xs,
  },
  cardKicker: {
    fontSize: 10,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.accentDark,
    letterSpacing: 0.5,
  },
  eaTitle: {
    fontSize: 15,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  eaDesc: {
    fontSize: 12,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.inkSecondary,
    lineHeight: 18,
    marginVertical: spacing.xs,
  },
  actionBtn: {
    backgroundColor: colors.ink,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
  },
  actionBtnText: {
    color: colors.paper,
    fontSize: 12,
    fontFamily: typography.fontFamily.uiMedium,
  },
  projectCard: {
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: spacing.xs,
  },
  projHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  projName: {
    fontSize: 15,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  projTag: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.inkMuted,
    marginTop: 2,
  },
  projProgress: {
    fontSize: 14,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  progressBar: {
    height: 6,
    backgroundColor: colors.noticeBg,
    borderRadius: radii.pill,
    overflow: 'hidden',
    marginVertical: 4,
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.accent,
    borderRadius: radii.pill,
  },
  projNext: {
    fontSize: 12,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.inkSecondary,
  },

  // Interactive Checklist
  taskTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  taskTitle: {
    fontSize: 12,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  miniAddBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    backgroundColor: colors.iconBg,
    borderRadius: radii.pill,
  },
  miniAddBtnText: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  noTasksText: {
    fontSize: 12,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.inkMuted,
    fontStyle: 'italic',
    paddingVertical: 4,
  },
  taskInteractiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 5,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: colors.inkMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  checkboxCheck: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: 'bold',
  },
  taskInteractiveText: {
    fontSize: 13,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.ink,
    flex: 1,
  },
  taskInteractiveTextDone: {
    textDecorationLine: 'line-through',
    color: colors.inkMuted,
  },

  // Finance Invoices
  invoiceCard: {
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: spacing.xs,
  },
  invoiceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  invoiceNumber: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.inkMuted,
  },
  invoiceClient: {
    fontSize: 14,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  invoiceBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  badgeOverdue: {
    backgroundColor: '#fde8e8',
  },
  badgePaid: {
    backgroundColor: colors.sageWash,
  },
  badgePending: {
    backgroundColor: colors.noticeBg,
  },
  invoiceBadgeText: {
    fontSize: 10,
    fontFamily: typography.fontFamily.uiMedium,
    color: '#b71c1c',
  },
  invoiceBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  invoiceAmount: {
    fontSize: 15,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  invoiceDue: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.inkMuted,
  },
  reminderSentText: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiRegular,
    color: '#2e7d32',
    marginTop: 2,
  },

  // HR & Operations
  deptCard: {
    backgroundColor: colors.surface,
    padding: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 4,
  },
  deptHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  deptName: {
    fontSize: 12,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  deptCount: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.inkMuted,
  },
  ticketCard: {
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: spacing.xs,
  },
  ticketHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  ticketTitle: {
    fontSize: 13,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  ticketDetail: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.inkSecondary,
    marginTop: 2,
  },
  ticketTag: {
    backgroundColor: colors.iconBg,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radii.pill,
    alignSelf: 'flex-start',
  },
  ticketTagText: {
    fontSize: 10,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.inkSecondary,
  },
  resolveBtn: {
    alignSelf: 'flex-end',
    backgroundColor: colors.noticeBg,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
    marginTop: 4,
  },
  resolveBtnText: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  resolvedLabel: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiMedium,
    color: '#2e7d32',
    alignSelf: 'flex-end',
  },

  // Sales
  dealStageBadge: {
    backgroundColor: colors.accentWash,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  dealStageText: {
    fontSize: 10,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.accentDark,
  },
  dealAmount: {
    fontSize: 16,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  dealContact: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.inkMuted,
    marginTop: 2,
  },

  // EA Signals
  signalCard: {
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: spacing.xs,
  },
  signalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  signalSourcePill: {
    backgroundColor: colors.accentWash,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  signalSourceText: {
    fontSize: 10,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.accentDark,
  },
  signalPriority: {
    fontSize: 10,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.inkMuted,
  },
  signalActionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  signalDoneBtn: {
    backgroundColor: colors.ink,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  signalDoneBtnText: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.paper,
  },
  signalCalendarBtn: {
    backgroundColor: colors.noticeBg,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  signalCalendarBtnText: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },

  // In-App Viewer Modal
  inAppViewerContainer: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  inAppViewerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  inAppViewerLive: {
    fontSize: 10,
    fontFamily: typography.fontFamily.uiMedium,
    color: '#2e7d32',
  },
  inAppViewerTitle: {
    fontSize: 16,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  inAppViewerUrl: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.inkMuted,
    maxWidth: 220,
  },
  inAppViewerHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  inAppBrowserBtn: {
    backgroundColor: colors.accentWash,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radii.pill,
  },
  inAppBrowserBtnText: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.accentDark,
  },
  inAppCloseBtn: {
    backgroundColor: colors.ink,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
  },
  inAppCloseBtnText: {
    fontSize: 12,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.paper,
  },
  inAppFrame: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  nativeViewerNotice: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  nativeNoticeIcon: {
    fontSize: 48,
  },
  nativeNoticeTitle: {
    fontSize: 20,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  nativeNoticeDesc: {
    fontSize: 13,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.inkSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },

  // Modals
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlayBg,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: colors.surface,
    borderRadius: radii.sheet,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  nextStepHeader: {
    fontSize: 12,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.accentDark,
    marginTop: spacing.sm,
  },
  nextStepText: {
    fontSize: 13,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.ink,
    lineHeight: 18,
  },
  doneBtn: {
    marginTop: spacing.md,
    backgroundColor: colors.ink,
    paddingVertical: 12,
    borderRadius: radii.md,
    alignItems: 'center',
  },
  doneBtnText: {
    color: colors.paper,
    fontSize: 14,
    fontFamily: typography.fontFamily.uiMedium,
  },
  inputLabel: {
    fontSize: 12,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
    marginTop: spacing.sm,
  },
  textInput: {
    backgroundColor: colors.noticeBg,
    borderRadius: radii.md,
    padding: spacing.sm,
    fontSize: 13,
    fontFamily: typography.fontFamily.uiRegular,
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  modalButtonsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: colors.noticeBg,
    paddingVertical: 12,
    borderRadius: radii.md,
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.inkSecondary,
  },
  saveBtn: {
    flex: 1,
    backgroundColor: colors.ink,
    paddingVertical: 12,
    borderRadius: radii.md,
    alignItems: 'center',
  },
  saveBtnText: {
    fontSize: 13,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.paper,
  },
  overviewSignalActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  overviewMiniBtn: {
    backgroundColor: '#f3f1ea',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2ded4',
  },
  overviewMiniBtnText: {
    fontSize: 12,
  },
  overviewMiniDoneBtn: {
    backgroundColor: '#e9f0e7',
    borderColor: '#cde0ca',
  },
  overviewMiniDoneText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#3e5946',
  },
  inlineCardActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  inlinePrimaryBtn: {
    backgroundColor: '#3e5946',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  inlinePrimaryBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#ffffff',
  },
  inlineSecondaryBtn: {
    backgroundColor: '#f3f1ea',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#e2ded4',
  },
  inlineSecondaryBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.ink,
  },
  dealStagesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  stagePill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#f3f1ea',
    borderWidth: 1,
    borderColor: '#e2ded4',
  },
  stagePillActive: {
    backgroundColor: '#3e5946',
    borderColor: '#3e5946',
  },
  stagePillText: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.inkSecondary,
  },
  stagePillTextActive: {
    color: '#ffffff',
  },

  // Glanceable Executive Projects Cards
  projectFilterStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: 8,
  },
  projectFilterChip: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e7e0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  projectFilterChipActive: {
    backgroundColor: '#3e5946',
    borderColor: '#3e5946',
  },
  projectFilterText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#5a6e5e',
  },
  projectFilterTextActive: {
    color: '#ffffff',
  },
  projGlanceCard: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e5eae3',
    overflow: 'hidden',
  },
  projAccentStrip: {
    width: 4,
  },
  projGlanceBody: {
    flex: 1,
    padding: 13,
    gap: 10,
  },
  projGlanceTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  projTagBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
    marginBottom: 5,
  },
  projSportPill: {
    backgroundColor: '#f1f4ef',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  projSportPillText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#4c5f50',
  },
  projSipsPill: {
    backgroundColor: '#e5efe8',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  projSipsPillText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#2e6b3f',
  },
  projBudgetPill: {
    backgroundColor: '#f3efe4',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  projBudgetPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#5a4e36',
  },
  projGlanceTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2e3c32',
    lineHeight: 19,
  },
  projGlanceLocation: {
    fontSize: 11,
    color: '#768679',
    marginTop: 2,
  },
  projGlanceFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f0f2ee',
  },
  projFooterLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  projStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  projStatusBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  projTaskSummaryText: {
    fontSize: 11,
    color: '#6b7b6e',
    fontWeight: '500',
  },
  projFooterActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  projMiniActionBtn: {
    backgroundColor: '#f5f4ef',
    borderWidth: 1,
    borderColor: '#e4e1d7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  projMiniActionText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#3f5243',
  },
});
