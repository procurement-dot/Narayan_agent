import { workRepository } from './work.repository.js';
import { notesRepository } from '../notes/notes.repository.js';
import { sipsService, SipsMetrics } from './sips.service.js';
import {
  WorkOverviewData,
  WorkProject,
  WorkInvoice,
  WorkDeal,
  WorkTeamOps,
  WorkEASignal,
  WorkExternalApp,
  WorkVerticalMetric,
} from './work.types.js';
import {
  CreateProjectInput,
  UpdateProjectInput,
  AddTaskInput,
  CreateInvoiceInput,
  UpdateInvoiceInput,
  CreateDealInput,
  LogAttendanceInput,
  CreateHRTicketInput,
  UpdateExternalAppUrlInput,
} from './work.dto.js';

function mergeSipsMilestones(
  sipsProjects: WorkProject[],
  milestoneMap: Record<string, Array<{ id: string; title: string; is_completed: boolean; due_date?: string }>>
): WorkProject[] {
  return sipsProjects.map((p) => {
    const localMilestones = milestoneMap[p.id] || [];
    return localMilestones.length > 0
      ? { ...p, tasks: [...p.tasks, ...localMilestones] }
      : p;
  });
}

function formatInrCompact(amount: number): string {
  if (!amount || amount <= 0) return '₹0';
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)} L`;
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

async function synthesizeLiveSignals(
  dbSignals: WorkEASignal[],
  invoices: WorkInvoice[],
  sipsMetrics: SipsMetrics | null
): Promise<WorkEASignal[]> {
  const resolvedSynthetic = new Set(workRepository.getResolvedSyntheticIds());
  const unresolved: WorkEASignal[] = [...dbSignals.filter((s) => !s.is_resolved)];

  // 1. Overdue invoices -> live financial follow-up alerts
  for (const inv of invoices.filter((i) => i.status === 'overdue')) {
    const sigId = `sig-inv-${inv.id}`;
    if (!resolvedSynthetic.has(sigId)) {
      unresolved.push({
        id: sigId,
        title: `Overdue invoice ${inv.invoice_number} · ${inv.client_name}`,
        description: `${inv.amount} overdue since ${String(inv.due_date).slice(0, 10)} (${inv.vertical}).`,
        source: 'System',
        category: 'review',
        priority: 'high',
        is_resolved: false,
      });
    }
  }

  // 2. Delayed SIPS infra sites -> live operational alert
  if (sipsMetrics && sipsMetrics.delayedProjects > 0) {
    const sigId = 'sig-sips-delayed-sites';
    if (!resolvedSynthetic.has(sigId)) {
      unresolved.push({
        id: sigId,
        title: `${sipsMetrics.delayedProjects} SIPS infra site${sipsMetrics.delayedProjects === 1 ? '' : 's'} past schedule`,
        description: `${sipsMetrics.activeProjects} active sites on SIPS tracker require contractor milestone review.`,
        source: 'System',
        category: 'incident',
        priority: 'high',
        is_resolved: false,
      });
    }
  }

  // 3. Work meeting notes (MoM) -> live extracted action items
  try {
    const workNotes = await notesRepository.getNotes({ area: 'Work' });
    for (const n of (workNotes || []).slice(0, 5)) {
      if (n.mom_data && Array.isArray(n.mom_data.actions)) {
        for (const act of n.mom_data.actions) {
          const sigId = `sig-note-${n.id}-${encodeURIComponent(act.task.slice(0, 15))}`;
          if (!resolvedSynthetic.has(sigId) && !unresolved.some((s) => s.title === act.task)) {
            unresolved.push({
              id: sigId,
              title: act.task,
              description: `Action item from note: "${n.title}". Assigned to ${act.assignee || 'Narayan'}, due ${act.due || 'ASAP'}.`,
              source: 'System',
              category: 'decision',
              priority: 'high',
              is_resolved: false,
            });
          }
        }
      }
    }
  } catch {
    // Non-blocking note signal synthesis
  }

  return unresolved;
}

export const workService = {
  async getOverview(): Promise<WorkOverviewData> {
    const [localProjects, invoices, deals, teamOps, eaSignals, externalApps, rawSipsProjects, sipsMetrics, sipsMilestones] = await Promise.all([
      workRepository.getProjects(),
      workRepository.getInvoices(),
      workRepository.getDeals(),
      workRepository.getTeamOps(),
      workRepository.getEASignals(),
      workRepository.getExternalApps(),
      sipsService.getProjects(),
      sipsService.getSummaryMetrics(),
      workRepository.getSipsMilestones(),
    ]);

    const sipsProjects = mergeSipsMilestones(rawSipsProjects, sipsMilestones);
    const allProjects: WorkProject[] = [...sipsProjects, ...localProjects];

    const paidInvoices = invoices.filter((i) => i.status === 'paid');
    const overdueInvoices = invoices.filter((i) => i.status === 'overdue');
    const pendingInvoices = invoices.filter((i) => i.status === 'pending');

    const paidTotalNumeric = paidInvoices.reduce((sum, i) => sum + (Number(i.amount_numeric) || 0), 0);
    const overdueNumeric = overdueInvoices.reduce((sum, i) => sum + (Number(i.amount_numeric) || 0), 0);
    const pendingNumeric = pendingInvoices.reduce((sum, i) => sum + (Number(i.amount_numeric) || 0), 0);
    const openReceivablesNumeric = overdueNumeric + pendingNumeric;
    const allInvoicesNumeric = paidTotalNumeric + openReceivablesNumeric;

    const sipsTotalNumeric = sipsMetrics?.totalValue || 0;
    const activeProjectsCount = allProjects.filter((p) => p.status === 'active').length;

    const activeDeals = deals.filter((d) => d.stage !== 'lost');
    const pipelineTotalNumeric = activeDeals.reduce((sum, d) => sum + (Number(d.deal_value_numeric) || 0), 0);

    const attendanceRate = teamOps.total_staff > 0
      ? Math.round((teamOps.present_count / teamOps.total_staff) * 100)
      : 0;

    const totalOperatingPortfolio = allInvoicesNumeric + sipsTotalNumeric;
    const heroPulse = {
      kicker: 'KinderSports · live operating pulse',
      headlineValue: formatInrCompact(totalOperatingPortfolio),
      subtitle: `${formatInrCompact(paidTotalNumeric)} collected · ${formatInrCompact(sipsTotalNumeric)} SIPS infra · ${activeProjectsCount} active projects`,
    };

    const kpis = [
      {
        label: 'Collected Revenue',
        value: formatInrCompact(paidTotalNumeric),
        detail: `${paidInvoices.length} paid invoice${paidInvoices.length === 1 ? '' : 's'}`,
        targetTab: 'finance' as const,
      },
      {
        label: 'Receivables',
        value: formatInrCompact(openReceivablesNumeric),
        detail: openReceivablesNumeric > 0
          ? `${overdueInvoices.length} overdue · ${pendingInvoices.length} pending`
          : 'All receivables cleared',
        targetTab: 'finance' as const,
      },
      {
        label: 'Active Pipeline',
        value: formatInrCompact(pipelineTotalNumeric),
        detail: activeDeals.length > 0 ? `${activeDeals.length} active deals` : 'No open pipeline',
        targetTab: 'sales' as const,
      },
      {
        label: 'Team Attendance',
        value: teamOps.total_staff > 0 ? `${teamOps.present_count} / ${teamOps.total_staff}` : '0 / 0',
        detail: teamOps.total_staff > 0 ? `${attendanceRate}% present today` : 'No attendance logged today',
        targetTab: 'hr' as const,
      },
    ];

    // Live Vertical Breakdown from Invoices + SIPS Infra Contracts
    const verticalMap = new Map<string, number>();
    for (const inv of invoices) {
      const v = inv.vertical || 'Commercial';
      verticalMap.set(v, (verticalMap.get(v) || 0) + (Number(inv.amount_numeric) || 0));
    }
    if (sipsTotalNumeric > 0) {
      verticalMap.set('Infra', (verticalMap.get('Infra') || 0) + sipsTotalNumeric);
    }
    const maxVerticalAmount = Math.max(0, ...Array.from(verticalMap.values()));
    const verticalBreakdown: WorkVerticalMetric[] = Array.from(verticalMap.entries())
      .map(([name, amountNumeric]) => ({
        name,
        amountNumeric,
        amountDisplay: formatInrCompact(amountNumeric),
        pct: maxVerticalAmount > 0 ? Math.max(8, Math.round((amountNumeric / maxVerticalAmount) * 100)) : 0,
      }))
      .sort((a, b) => b.amountNumeric - a.amountNumeric);

    const unresolvedSignals = await synthesizeLiveSignals(eaSignals, invoices, sipsMetrics);

    // Live updated external apps (deduplicated by URL, only active/configured apps shown cleanly)
    const seenUrls = new Set<string>();
    const updatedApps: WorkExternalApp[] = [];
    for (const app of externalApps) {
      const isSips = app.app_key === 'infra_tracker' || app.deploy_url.includes('sips') || app.name.includes('SIPS');
      const resolvedUrl = isSips
        ? (app.deploy_url.includes('sips') ? app.deploy_url : 'https://sips-sports.vercel.app/')
        : app.deploy_url;
      if (!resolvedUrl) continue;
      if (seenUrls.has(resolvedUrl)) continue;
      seenUrls.add(resolvedUrl);

      if (isSips && sipsMetrics) {
        updatedApps.push({
          ...app,
          name: app.name.includes('SIPS') ? app.name : 'SIPS (Infra Project Tracker)',
          status: 'connected' as const,
          deploy_url: resolvedUrl,
          summary_metrics: {
            activeProjects: sipsMetrics.activeProjects,
            onTrack: Math.max(0, sipsMetrics.activeProjects - sipsMetrics.delayedProjects),
            delayed: sipsMetrics.delayedProjects,
            latestUpdate: sipsMetrics.latestUpdate,
          },
        });
      } else {
        updatedApps.push({ ...app, deploy_url: resolvedUrl });
      }
    }

    return {
      heroPulse,
      kpis,
      verticalBreakdown,
      eaSignals: unresolvedSignals,
      projects: allProjects.slice(0, 6),
      externalApps: updatedApps,
    };
  },

  // Projects
  async getProjects(): Promise<WorkProject[]> {
    const [rawSipsProjects, localProjects, sipsMilestones] = await Promise.all([
      sipsService.getProjects(),
      workRepository.getProjects(),
      workRepository.getSipsMilestones(),
    ]);
    const sipsProjects = mergeSipsMilestones(rawSipsProjects, sipsMilestones);
    return [...sipsProjects, ...localProjects];
  },

  async getProject(id: string): Promise<WorkProject | null> {
    if (id.startsWith('sips-')) {
      const [rawSipsProjects, sipsMilestones] = await Promise.all([
        sipsService.getProjects(),
        workRepository.getSipsMilestones(id),
      ]);
      const found = rawSipsProjects.find((p) => p.id === id);
      if (!found) return null;
      return mergeSipsMilestones([found], sipsMilestones)[0];
    }
    return workRepository.getProjectById(id);
  },

  async createProject(input: CreateProjectInput): Promise<WorkProject> {
    return workRepository.createProject(input);
  },

  async updateProject(id: string, input: UpdateProjectInput): Promise<WorkProject | null> {
    return workRepository.updateProject(id, input);
  },

  async addTask(projectId: string, input: AddTaskInput): Promise<WorkProject | null> {
    if (projectId.startsWith('sips-')) {
      await workRepository.addTaskToProject(projectId, input);
      return this.getProject(projectId);
    }
    return workRepository.addTaskToProject(projectId, input);
  },

  async toggleTask(projectId: string, taskId: string): Promise<WorkProject | null> {
    if (projectId.startsWith('sips-')) {
      await workRepository.toggleProjectTask(projectId, taskId);
      return this.getProject(projectId);
    }
    return workRepository.toggleProjectTask(projectId, taskId);
  },

  // Finance & Invoices
  async getFinanceSummary() {
    const invoices = await workRepository.getInvoices();
    const paidInvoices = invoices.filter((i) => i.status === 'paid');
    const overdueInvoices = invoices.filter((i) => i.status === 'overdue');
    const totalCollected = paidInvoices.reduce((sum, i) => sum + (Number(i.amount_numeric) || 0), 0);
    const totalOverdue = overdueInvoices.reduce((sum, i) => sum + (Number(i.amount_numeric) || 0), 0);

    return {
      revenue: totalCollected > 0 ? `₹${(totalCollected / 100000).toFixed(2)} L` : '₹0',
      grossMargin: '₹0',
      monthlyPayroll: '₹0',
      collectionRisk: totalOverdue > 0 ? `₹${(totalOverdue / 100000).toFixed(2)} L` : '₹0',
      invoices,
    };
  },

  async createInvoice(input: CreateInvoiceInput): Promise<WorkInvoice> {
    return workRepository.createInvoice(input);
  },

  async updateInvoice(invoiceId: string, input: UpdateInvoiceInput): Promise<WorkInvoice | null> {
    return workRepository.updateInvoice(invoiceId, input);
  },

  async deleteInvoice(invoiceId: string): Promise<boolean> {
    return workRepository.deleteInvoice(invoiceId);
  },

  async updateInvoiceStatus(invoiceId: string, status: WorkInvoice['status']): Promise<WorkInvoice | null> {
    return workRepository.updateInvoiceStatus(invoiceId, status);
  },

  async sendPaymentReminder(invoiceId: string) {
    const invoice = await workRepository.markReminderSent(invoiceId);
    if (!invoice) throw new Error('Invoice not found');

    const rawDue: any = invoice.due_date;
    const dueStr = rawDue instanceof Date ? rawDue.toISOString().slice(0, 10) : String(rawDue || '').slice(0, 10);
    const messageDraft = `Dear ${invoice.client_name} Team,\n\nThis is a gentle reminder regarding invoice *${invoice.invoice_number}* of *${invoice.amount}* due on ${dueStr}.\n\nKindly share payment status or remittance details at your earliest convenience.\n\nWarm regards,\nKinderSports Management`;

    return {
      invoice,
      messageDraft,
      status: 'Reminder prepared for WhatsApp / Email',
    };
  },

  // Sales
  async getSalesPipeline() {
    const deals = await workRepository.getDeals();
    const activeDeals = deals.filter((d) => d.stage !== 'lost');
    const pipelineTotal = activeDeals.reduce((sum, d) => sum + (Number(d.deal_value_numeric) || 0), 0);

    return {
      pipelineTotal: formatInrCompact(pipelineTotal),
      activeDealsCount: activeDeals.length,
      deals,
    };
  },

  async createDeal(input: CreateDealInput): Promise<WorkDeal> {
    return workRepository.createDeal(input);
  },

  async updateDealStage(id: string, stage: WorkDeal['stage']): Promise<WorkDeal | null> {
    return workRepository.updateDealStage(id, stage);
  },

  // Team & HR
  async getTeamOps(): Promise<WorkTeamOps> {
    return workRepository.getTeamOps();
  },

  async logAttendance(input: LogAttendanceInput): Promise<WorkTeamOps> {
    return workRepository.logAttendance(input);
  },

  async createHRTicket(input: CreateHRTicketInput): Promise<WorkTeamOps> {
    return workRepository.createHRTicket(input);
  },

  async resolveHRTicket(ticketId: string): Promise<WorkTeamOps> {
    return workRepository.resolveHRTicket(ticketId);
  },

  // EA
  async getEASignals(): Promise<WorkEASignal[]> {
    const [dbSignals, invoices, sipsMetrics] = await Promise.all([
      workRepository.getEASignals(),
      workRepository.getInvoices(),
      sipsService.getSummaryMetrics(),
    ]);
    return synthesizeLiveSignals(dbSignals, invoices, sipsMetrics);
  },

  async resolveEASignal(id: string): Promise<WorkEASignal | null> {
    return workRepository.resolveEASignal(id);
  },

  // Connected External Apps (Infra Tracker & Second Software)
  async getExternalApps(): Promise<WorkExternalApp[]> {
    return workRepository.getExternalApps();
  },

  async updateExternalAppUrl(appKey: string, input: UpdateExternalAppUrlInput): Promise<WorkExternalApp | null> {
    return workRepository.updateExternalAppUrl(appKey, input);
  },
};
