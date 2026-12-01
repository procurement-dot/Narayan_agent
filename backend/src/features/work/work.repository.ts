import fs from 'fs';
import path from 'path';
import { db } from '../../db/db.js';
import {
  WorkProject,
  WorkInvoice,
  WorkDeal,
  WorkTeamOps,
  WorkEASignal,
  WorkExternalApp,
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

function parseInrAmount(raw: string): number {
  const clean = String(raw || '').trim();
  const base = parseFloat(clean.replace(/[^0-9.]/g, '')) || 0;
  if (/cr/i.test(clean)) return Math.round(base * 10000000);
  if (/\bl\b|lakh|lac/i.test(clean)) return Math.round(base * 100000);
  if (/k\b/i.test(clean)) return Math.round(base * 1000);
  return base;
}

let schemaReadyPromise: Promise<void> | null = null;
async function ensureWorkExtensions(): Promise<void> {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      try {
        await db.query(`
          CREATE TABLE IF NOT EXISTS work_sips_milestones (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            sips_project_id TEXT NOT NULL,
            title TEXT NOT NULL,
            is_completed BOOLEAN DEFAULT FALSE,
            due_date DATE,
            created_at TIMESTAMPTZ DEFAULT NOW()
          )
        `);
        await db.query(`
          ALTER TABLE work_team_ops
          ADD COLUMN IF NOT EXISTS departments JSONB DEFAULT '[]'::jsonb
        `);
      } catch (err) {
        console.warn('[WorkRepo] ensureWorkExtensions skipped:', err);
      }
    })();
  }
  return schemaReadyPromise;
}

const ROOT_DIR = fs.existsSync(path.resolve(process.cwd(), 'backend'))
  ? path.resolve(process.cwd(), 'backend')
  : process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const DATA_FILE = path.join(DATA_DIR, 'work.json');

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

interface WorkDataStructure {
  projects: WorkProject[];
  invoices: WorkInvoice[];
  deals: WorkDeal[];
  team_ops: WorkTeamOps;
  ea_signals: WorkEASignal[];
  external_apps: WorkExternalApp[];
  resolved_synthetic_signals?: string[];
  sips_milestones?: Record<string, Array<{ id: string; title: string; is_completed: boolean; due_date?: string }>>;
}

function loadData(): WorkDataStructure {
  ensureDataFile();
  if (fs.existsSync(DATA_FILE)) {
    try {
      const content = fs.readFileSync(DATA_FILE, 'utf-8');
      return JSON.parse(content);
    } catch (e) {
      console.warn('Could not read work.json, returning empty structure:', e);
    }
  }
  return {
    projects: [],
    invoices: [],
    deals: [],
    team_ops: { total_staff: 0, present_count: 0, departments: [], tickets: [] },
    ea_signals: [],
    external_apps: [],
  };
}

function saveData(data: WorkDataStructure) {
  ensureDataFile();
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (e) {
    console.error('Failed to write work.json:', e);
  }
}

export const workRepository = {
  // Projects
  async getProjects(): Promise<WorkProject[]> {
    try {
      const rows = await db.query(`
        SELECT p.*, COALESCE(
          (SELECT json_agg(t.* ORDER BY t.sort_order ASC) FROM work_project_tasks t WHERE t.project_id = p.id),
          '[]'::json
        ) as tasks
        FROM work_projects p
        ORDER BY p.created_at DESC
      `);
      if (rows) return rows as WorkProject[];
    } catch (err) {
      console.warn('DB getProjects failed, falling back to local store:', err);
    }
    const store = loadData();
    return store.projects;
  },

  async getProjectById(id: string): Promise<WorkProject | null> {
    try {
      const project = await db.queryOne(`
        SELECT p.*, COALESCE(
          (SELECT json_agg(t.* ORDER BY t.sort_order ASC) FROM work_project_tasks t WHERE t.project_id = p.id),
          '[]'::json
        ) as tasks
        FROM work_projects p
        WHERE p.id = $1
      `, [id]);
      if (project) return project as WorkProject;
    } catch (err) {}
    const projects = await this.getProjects();
    return projects.find((p) => p.id === id) || null;
  },

  async createProject(input: CreateProjectInput): Promise<WorkProject> {
    try {
      const p = await db.queryOne(
        `INSERT INTO work_projects (user_id, name, subtitle, tag, progress, next_action, owner, budget, status)
         VALUES ('00000000-0000-0000-0000-000000000001', $1, $2, $3, $4, $5, $6, $7, 'active')
         RETURNING *`,
        [input.name, input.subtitle || '', input.tag || 'General', input.progress || 0, input.next_action || 'Review milestones', input.owner || 'Narayan', input.budget || '₹10 L']
      );
      if (p) {
        if (input.tasks && input.tasks.length > 0) {
          for (let i = 0; i < input.tasks.length; i++) {
            await db.query(
              `INSERT INTO work_project_tasks (project_id, title, is_completed, sort_order) VALUES ($1, $2, false, $3)`,
              [p.id, input.tasks[i], i + 1]
            );
          }
        }
        return (await this.getProjectById(p.id)) || p;
      }
    } catch (err) {
      console.warn('DB createProject failed, saving locally:', err);
    }

    const store = loadData();
    const newProject: WorkProject = {
      id: `proj-${Date.now()}`,
      name: input.name,
      subtitle: input.subtitle || '',
      tag: input.tag || 'General',
      progress: input.progress || 0,
      next_action: input.next_action || 'Review milestones',
      owner: input.owner || 'Narayan',
      budget: input.budget || '₹10 L',
      status: 'active',
      tasks: (input.tasks || []).map((t, idx) => ({
        id: `t-${Date.now()}-${idx}`,
        title: t,
        is_completed: false,
      })),
    };
    store.projects.unshift(newProject);
    saveData(store);
    return newProject;
  },

  async updateProject(id: string, input: UpdateProjectInput): Promise<WorkProject | null> {
    try {
      await db.query(
        `UPDATE work_projects SET name = COALESCE($2, name), subtitle = COALESCE($3, subtitle), progress = COALESCE($4, progress), updated_at = NOW() WHERE id = $1`,
        [id, input.name, input.subtitle, input.progress]
      );
      return await this.getProjectById(id);
    } catch (err) {}

    const store = loadData();
    const idx = store.projects.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    store.projects[idx] = { ...store.projects[idx], ...input };
    saveData(store);
    return store.projects[idx];
  },

  async getSipsMilestones(sipsProjectId?: string): Promise<Record<string, Array<{ id: string; title: string; is_completed: boolean; due_date?: string }>>> {
    await ensureWorkExtensions();
    const map: Record<string, Array<{ id: string; title: string; is_completed: boolean; due_date?: string }>> = {};
    try {
      const rows = sipsProjectId
        ? await db.query(
            `SELECT id, sips_project_id, title, is_completed, due_date::text as due_date
             FROM work_sips_milestones
             WHERE sips_project_id = $1
             ORDER BY created_at ASC`,
            [sipsProjectId]
          )
        : await db.query(
            `SELECT id, sips_project_id, title, is_completed, due_date::text as due_date
             FROM work_sips_milestones
             ORDER BY created_at ASC`
          );
      if (rows) {
        for (const r of rows) {
          if (!map[r.sips_project_id]) map[r.sips_project_id] = [];
          map[r.sips_project_id].push({
            id: r.id,
            title: r.title,
            is_completed: Boolean(r.is_completed),
            due_date: r.due_date ? String(r.due_date).slice(0, 10) : undefined,
          });
        }
        return map;
      }
    } catch (err) {}

    const store = loadData();
    const local = store.sips_milestones || {};
    if (sipsProjectId) {
      return { [sipsProjectId]: local[sipsProjectId] || [] };
    }
    return local;
  },

  async getAllDueSipsMilestones(dateStr: string): Promise<Array<{ id: string; sips_project_id: string; title: string; due_date: string }>> {
    await ensureWorkExtensions();
    try {
      const rows = await db.query(
        `SELECT id, sips_project_id, title, due_date::text as due_date
         FROM work_sips_milestones
         WHERE is_completed = false AND due_date IS NOT NULL AND due_date::date = $1::date`,
        [dateStr]
      );
      if (rows) return rows;
    } catch (err) {}
    return [];
  },

  async addTaskToProject(projectId: string, input: AddTaskInput): Promise<WorkProject | null> {
    if (projectId.startsWith('sips-')) {
      await ensureWorkExtensions();
      const dueDateVal = input.due_date?.trim() ? input.due_date.trim() : null;
      try {
        await db.query(
          `INSERT INTO work_sips_milestones (sips_project_id, title, is_completed, due_date) VALUES ($1, $2, false, $3)`,
          [projectId, input.title, dueDateVal]
        );
        return null;
      } catch (err) {
        const store = loadData();
        store.sips_milestones = store.sips_milestones || {};
        store.sips_milestones[projectId] = store.sips_milestones[projectId] || [];
        store.sips_milestones[projectId].push({
          id: `sips-m-${Date.now()}`,
          title: input.title,
          is_completed: false,
          due_date: dueDateVal || undefined,
        });
        saveData(store);
        return null;
      }
    }

    try {
      await db.query(
        `INSERT INTO work_project_tasks (project_id, title, is_completed, due_date) VALUES ($1, $2, false, $3)`,
        [projectId, input.title, input.due_date?.trim() || null]
      );
      return await this.getProjectById(projectId);
    } catch (err) {}

    const store = loadData();
    const project = store.projects.find((p) => p.id === projectId);
    if (!project) return null;
    project.tasks.push({ id: `t-${Date.now()}`, title: input.title, is_completed: false, due_date: input.due_date });
    saveData(store);
    return project;
  },

  async toggleProjectTask(projectId: string, taskId: string): Promise<WorkProject | null> {
    if (projectId.startsWith('sips-')) {
      await ensureWorkExtensions();
      if (taskId.startsWith('sips-t-')) {
        return null;
      }
      try {
        await db.query(
          `UPDATE work_sips_milestones SET is_completed = NOT is_completed WHERE id = $1 AND sips_project_id = $2`,
          [taskId, projectId]
        );
        return null;
      } catch (err) {
        const store = loadData();
        const list = store.sips_milestones?.[projectId] || [];
        const t = list.find((m) => m.id === taskId);
        if (t) {
          t.is_completed = !t.is_completed;
          saveData(store);
        }
        return null;
      }
    }

    try {
      await db.query(
        `UPDATE work_project_tasks SET is_completed = NOT is_completed WHERE id = $1 AND project_id = $2`,
        [taskId, projectId]
      );
      return await this.getProjectById(projectId);
    } catch (err) {}

    const store = loadData();
    const project = store.projects.find((p) => p.id === projectId);
    if (!project) return null;
    const task = project.tasks.find((t) => t.id === taskId);
    if (task) {
      task.is_completed = !task.is_completed;
      const completed = project.tasks.filter((t) => t.is_completed).length;
      project.progress = Math.round((completed / project.tasks.length) * 100);
      saveData(store);
    }
    return project;
  },

  // Invoices & Receivables
  async getInvoices(): Promise<WorkInvoice[]> {
    try {
      const rows = await db.query('SELECT * FROM work_invoices ORDER BY due_date ASC');
      if (rows) return rows as WorkInvoice[];
    } catch (err) {}
    const store = loadData();
    return store.invoices;
  },

  async createInvoice(input: CreateInvoiceInput): Promise<WorkInvoice> {
    const num = parseInrAmount(input.amount);
    try {
      const row = await db.queryOne(
        `INSERT INTO work_invoices (user_id, invoice_number, client_name, vertical, amount, amount_numeric, due_date, status)
         VALUES ('00000000-0000-0000-0000-000000000001', $1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [input.invoice_number, input.client_name, input.vertical, input.amount, num, input.due_date, input.status || 'pending']
      );
      if (row) return row as WorkInvoice;
    } catch (err) {}

    const store = loadData();
    const newInvoice: WorkInvoice = {
      id: `inv-${Date.now()}`,
      invoice_number: input.invoice_number,
      client_name: input.client_name,
      vertical: input.vertical,
      amount: input.amount,
      amount_numeric: num,
      due_date: input.due_date,
      status: input.status || 'pending',
      reminder_sent_at: null,
    };
    store.invoices.unshift(newInvoice);
    saveData(store);
    return newInvoice;
  },

  async updateInvoice(invoiceId: string, input: UpdateInvoiceInput): Promise<WorkInvoice | null> {
    const amountNumeric = input.amount !== undefined ? parseInrAmount(input.amount) : null;
    try {
      const row = await db.queryOne(
        `UPDATE work_invoices
         SET invoice_number = COALESCE($2, invoice_number),
             client_name = COALESCE($3, client_name),
             vertical = COALESCE($4, vertical),
             amount = COALESCE($5, amount),
             amount_numeric = COALESCE($6, amount_numeric),
             due_date = COALESCE($7::date, due_date),
             status = COALESCE($8, status)
         WHERE id = $1
         RETURNING *`,
        [
          invoiceId,
          input.invoice_number ?? null,
          input.client_name ?? null,
          input.vertical ?? null,
          input.amount ?? null,
          amountNumeric,
          input.due_date ?? null,
          input.status ?? null,
        ]
      );
      if (row) return row as WorkInvoice;
    } catch (err) {}

    const store = loadData();
    const idx = store.invoices.findIndex((i) => i.id === invoiceId);
    if (idx === -1) return null;
    store.invoices[idx] = {
      ...store.invoices[idx],
      ...input,
      amount_numeric: amountNumeric !== null ? amountNumeric : store.invoices[idx].amount_numeric,
    };
    saveData(store);
    return store.invoices[idx];
  },

  async deleteInvoice(invoiceId: string): Promise<boolean> {
    try {
      const row = await db.queryOne(
        `DELETE FROM work_invoices WHERE id = $1 RETURNING id`,
        [invoiceId]
      );
      if (row) return true;
    } catch (err) {}

    const store = loadData();
    const before = store.invoices.length;
    store.invoices = store.invoices.filter((i) => i.id !== invoiceId);
    if (store.invoices.length !== before) {
      saveData(store);
      return true;
    }
    return false;
  },

  async updateInvoiceStatus(invoiceId: string, status: WorkInvoice['status']): Promise<WorkInvoice | null> {
    try {
      const row = await db.queryOne(
        `UPDATE work_invoices SET status = $2 WHERE id = $1 RETURNING *`,
        [invoiceId, status]
      );
      if (row) return row as WorkInvoice;
    } catch (err) {}

    const store = loadData();
    const inv = store.invoices.find((i) => i.id === invoiceId);
    if (inv) {
      inv.status = status;
      saveData(store);
    }
    return inv || null;
  },

  async markReminderSent(invoiceId: string): Promise<WorkInvoice | null> {
    try {
      const row = await db.queryOne(
        `UPDATE work_invoices SET reminder_sent_at = NOW() WHERE id = $1 RETURNING *`,
        [invoiceId]
      );
      if (row) return row as WorkInvoice;
    } catch (err) {}

    const store = loadData();
    const inv = store.invoices.find((i) => i.id === invoiceId);
    if (inv) {
      inv.reminder_sent_at = new Date().toISOString();
      saveData(store);
    }
    return inv || null;
  },

  // Sales Deals
  async getDeals(): Promise<WorkDeal[]> {
    try {
      const rows = await db.query('SELECT * FROM work_deals ORDER BY created_at DESC');
      if (rows) return rows as WorkDeal[];
    } catch (err) {}
    const store = loadData();
    return store.deals;
  },

  async createDeal(input: CreateDealInput): Promise<WorkDeal> {
    const num = parseInrAmount(input.deal_value);
    try {
      const row = await db.queryOne(
        `INSERT INTO work_deals (user_id, client_name, deal_value, deal_value_numeric, stage, contact_person, notes, next_action)
         VALUES ('00000000-0000-0000-0000-000000000001', $1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [input.client_name, input.deal_value, num, input.stage || 'demo', input.contact_person || null, input.notes || null, input.next_action || null]
      );
      if (row) return row as WorkDeal;
    } catch (err) {}

    const store = loadData();
    const newDeal: WorkDeal = {
      id: `deal-${Date.now()}`,
      client_name: input.client_name,
      deal_value: input.deal_value,
      deal_value_numeric: num,
      stage: input.stage || 'demo',
      contact_person: input.contact_person,
      notes: input.notes,
      next_action: input.next_action,
    };
    store.deals.unshift(newDeal);
    saveData(store);
    return newDeal;
  },

  async updateDealStage(id: string, stage: WorkDeal['stage']): Promise<WorkDeal | null> {
    try {
      const row = await db.queryOne(
        `UPDATE work_deals SET stage = $2, updated_at = NOW() WHERE id = $1 RETURNING *`,
        [id, stage]
      );
      if (row) return row as WorkDeal;
    } catch (err) {}

    const store = loadData();
    const deal = store.deals.find((d) => d.id === id);
    if (deal) {
      deal.stage = stage;
      saveData(store);
    }
    return deal || null;
  },

  // Team & HR
  async getTeamOps(): Promise<WorkTeamOps> {
    await ensureWorkExtensions();
    try {
      const row = await db.queryOne('SELECT * FROM work_team_ops ORDER BY log_date DESC, created_at DESC LIMIT 1');
      if (row) {
        return {
          total_staff: Number(row.total_staff || 0),
          present_count: Number(row.present_count || 0),
          departments: Array.isArray(row.departments) ? row.departments : [],
          tickets: Array.isArray(row.tickets) ? row.tickets : [],
        };
      }
    } catch (err) {}
    const store = loadData();
    return store.team_ops;
  },

  async logAttendance(input: LogAttendanceInput): Promise<WorkTeamOps> {
    await ensureWorkExtensions();
    const baseTotal = Math.max(input.total_staff, input.present_count, 1);
    const formattedDepts = (input.departments || []).map((d) => ({
      name: d.name.trim(),
      count: d.count,
      percent: Math.min(100, Math.round((d.count / baseTotal) * 100)),
    }));

    try {
      const todayRow = await db.queryOne('SELECT * FROM work_team_ops WHERE log_date = CURRENT_DATE ORDER BY created_at DESC LIMIT 1');
      if (todayRow) {
        const updated = await db.queryOne(
          `UPDATE work_team_ops
           SET total_staff = $2, present_count = $3, departments = $4::jsonb
           WHERE id = $1
           RETURNING *`,
          [todayRow.id, input.total_staff, input.present_count, JSON.stringify(formattedDepts)]
        );
        if (updated) {
          return {
            total_staff: Number(updated.total_staff || 0),
            present_count: Number(updated.present_count || 0),
            departments: Array.isArray(updated.departments) ? updated.departments : [],
            tickets: Array.isArray(updated.tickets) ? updated.tickets : [],
          };
        }
      } else {
        const prevRow = await db.queryOne('SELECT tickets FROM work_team_ops ORDER BY log_date DESC, created_at DESC LIMIT 1');
        const carriedTickets = Array.isArray(prevRow?.tickets) ? prevRow.tickets : [];
        const inserted = await db.queryOne(
          `INSERT INTO work_team_ops (user_id, log_date, total_staff, present_count, open_vacancies, training_due, departments, tickets)
           VALUES ('00000000-0000-0000-0000-000000000001', CURRENT_DATE, $1, $2, 0, 0, $3::jsonb, $4::jsonb)
           RETURNING *`,
          [input.total_staff, input.present_count, JSON.stringify(formattedDepts), JSON.stringify(carriedTickets)]
        );
        if (inserted) {
          return {
            total_staff: Number(inserted.total_staff || 0),
            present_count: Number(inserted.present_count || 0),
            departments: Array.isArray(inserted.departments) ? inserted.departments : [],
            tickets: Array.isArray(inserted.tickets) ? inserted.tickets : [],
          };
        }
      }
    } catch (err) {
      console.warn('DB logAttendance failed, saving locally:', err);
    }

    const store = loadData();
    store.team_ops = {
      ...store.team_ops,
      total_staff: input.total_staff,
      present_count: input.present_count,
      departments: formattedDepts,
    };
    saveData(store);
    return store.team_ops;
  },

  async createHRTicket(input: CreateHRTicketInput): Promise<WorkTeamOps> {
    await ensureWorkExtensions();
    const newTicket = {
      id: `hr-${Date.now()}`,
      title: input.title.trim(),
      detail: (input.detail || '').trim(),
      tag: (input.tag || 'HR').trim(),
      status: 'pending' as const,
    };

    try {
      let latest = await db.queryOne('SELECT * FROM work_team_ops ORDER BY log_date DESC, created_at DESC LIMIT 1');
      if (!latest) {
        latest = await db.queryOne(
          `INSERT INTO work_team_ops (user_id, log_date, total_staff, present_count, open_vacancies, training_due, departments, tickets)
           VALUES ('00000000-0000-0000-0000-000000000001', CURRENT_DATE, 0, 0, 0, 0, '[]'::jsonb, $1::jsonb)
           RETURNING *`,
          [JSON.stringify([newTicket])]
        );
        if (latest) {
          return {
            total_staff: Number(latest.total_staff || 0),
            present_count: Number(latest.present_count || 0),
            departments: Array.isArray(latest.departments) ? latest.departments : [],
            tickets: Array.isArray(latest.tickets) ? latest.tickets : [],
          };
        }
      } else {
        const tickets = Array.isArray(latest.tickets) ? [newTicket, ...latest.tickets] : [newTicket];
        await db.query('UPDATE work_team_ops SET tickets = $2::jsonb WHERE id = $1', [
          latest.id,
          JSON.stringify(tickets),
        ]);
        return {
          total_staff: Number(latest.total_staff || 0),
          present_count: Number(latest.present_count || 0),
          departments: Array.isArray(latest.departments) ? latest.departments : [],
          tickets,
        };
      }
    } catch (err) {
      console.warn('DB createHRTicket failed, saving locally:', err);
    }

    const store = loadData();
    store.team_ops.tickets = [newTicket, ...(store.team_ops.tickets || [])];
    saveData(store);
    return store.team_ops;
  },

  async resolveHRTicket(ticketId: string): Promise<WorkTeamOps> {
    await ensureWorkExtensions();
    try {
      const row = await db.queryOne('SELECT * FROM work_team_ops ORDER BY log_date DESC, created_at DESC LIMIT 1');
      if (row) {
        const tickets: any[] = Array.isArray(row.tickets) ? row.tickets : [];
        const updatedTickets = tickets.map((t: any) =>
          t.id === ticketId ? { ...t, status: 'resolved' } : t
        );
        await db.query(
          'UPDATE work_team_ops SET tickets = $2::jsonb WHERE id = $1',
          [row.id, JSON.stringify(updatedTickets)]
        );
        return {
          total_staff: Number(row.total_staff || 0),
          present_count: Number(row.present_count || 0),
          departments: Array.isArray(row.departments) ? row.departments : [],
          tickets: updatedTickets,
        };
      }
    } catch (err) {}

    const store = loadData();
    const ticket = store.team_ops.tickets.find((t) => t.id === ticketId);
    if (ticket) {
      ticket.status = 'resolved';
      saveData(store);
    }
    return store.team_ops;
  },

  // EA Signals
  getResolvedSyntheticIds(): string[] {
    const store = loadData();
    return store.resolved_synthetic_signals || [];
  },

  async getEASignals(): Promise<WorkEASignal[]> {
    try {
      const rows = await db.query('SELECT * FROM work_ea_signals WHERE is_resolved = false ORDER BY created_at DESC');
      if (rows) return rows as WorkEASignal[];
    } catch (err) {}
    const store = loadData();
    return store.ea_signals;
  },

  async resolveEASignal(id: string): Promise<WorkEASignal | null> {
    if (id.startsWith('sig-')) {
      const store = loadData();
      const set = new Set(store.resolved_synthetic_signals || []);
      set.add(id);
      store.resolved_synthetic_signals = Array.from(set);
      saveData(store);
      return {
        id,
        title: 'Resolved action',
        description: '',
        source: 'System',
        category: 'decision',
        priority: 'medium',
        is_resolved: true,
      };
    }

    try {
      const row = await db.queryOne(
        `UPDATE work_ea_signals SET is_resolved = true, resolved_at = NOW() WHERE id = $1 RETURNING *`,
        [id]
      );
      if (row) return row as WorkEASignal;
    } catch (err) {}

    const store = loadData();
    const sig = store.ea_signals.find((s) => s.id === id);
    if (sig) {
      sig.is_resolved = true;
      saveData(store);
    }
    return sig || null;
  },

  // Connected External Apps
  async getExternalApps(): Promise<WorkExternalApp[]> {
    try {
      const rows = await db.query('SELECT * FROM work_external_apps WHERE is_active = true ORDER BY name ASC');
      if (rows) return rows as WorkExternalApp[];
    } catch (err) {}
    const store = loadData();
    return store.external_apps;
  },

  async updateExternalAppUrl(appKey: string, input: UpdateExternalAppUrlInput): Promise<WorkExternalApp | null> {
    try {
      const row = await db.queryOne(
        `UPDATE work_external_apps SET deploy_url = $2, name = COALESCE($3, name), updated_at = NOW() WHERE app_key = $1 RETURNING *`,
        [appKey, input.deploy_url, input.name || null]
      );
      if (row) return row as WorkExternalApp;
    } catch (err) {}

    const store = loadData();
    const app = store.external_apps.find((a) => a.app_key === appKey);
    if (app) {
      app.deploy_url = input.deploy_url;
      if (input.name) app.name = input.name;
      saveData(store);
    }
    return app || null;
  },
};
