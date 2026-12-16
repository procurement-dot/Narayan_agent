import {
  financeRepository,
  KNOWN_BANK_DOMAINS,
  EXCLUDED_JOB_DOMAINS,
  DOMAIN_TO_BANK_NAME,
} from './finance.repository.js';

export const PROMO_DROP_REGEX =
  /\b(?:pre-?approved|loan offer|apply now|avail loan|congratulations you are eligible|credit card offer|flat \d+% off|limited period offer|instant loan|apply for loan|upgrade your card)\b/i;

export const OTP_DROP_REGEX =
  /(?:is your otp|otp is|use otp|valid for \d+ min|one-time password)/i;

export const JOB_OFFER_REGEX =
  /\b(?:job|jobs|hiring|apply|vacancy|vacancies|per month|a month|per annum|lpa|ctc|salary range|expected salary|openings|recommended jobs|job alert|resume|recruiter|interview|internship|urgent hiring|application status)\b/i;

export const AMOUNT_RANGE_REGEX =
  /(?:rs\.?|inr|₹|रु\.?)\s*[\d,]+(?:\.\d{1,2})?\s*(?:-|–|—|to)\s*(?:rs\.?|inr|₹|रु\.?)?\s*[\d,]+(?:\.\d{1,2})?/i;

export const CREDIT_TRANSACTION_PATTERNS = [
  /credited\s+to\s+(?:your\s+)?(?:a\/c|account)/i,
  /has\s+been\s+credited/i,
  /(?:a\/c|account)\s*(?:no\.?)?\s*[*xX\d]*\s*credited/i,
  /(?:neft|imps|upi|rtgs)\s*(?:credit|cr\b|inward)/i,
  /salary\s+(?:has\s+been\s+)?credited/i,
  /credited\s+with\s+(?:rs\.?|inr|₹)?\s*[\d,]+/i,
  /deposit\s+of\s+(?:rs\.?|inr|₹)?\s*[\d,]+(?:\.\d{1,2})?\s+(?:has\s+been\s+)?credited/i,
];

export function deriveBankName(fromEmail?: string, _fullText?: string): string | null {
  const emailLower = (fromEmail || '').toLowerCase();
  for (const [domain, name] of Object.entries(DOMAIN_TO_BANK_NAME)) {
    if (emailLower.endsWith(`@${domain}`) || emailLower.endsWith(`.${domain}`)) {
      return name;
    }
  }
  return null;
}

export function deriveAccountMask(fullText: string): string | null {
  const match = fullText.match(
    /(?:a\/c|account|acct)\s*(?:no\.?|number)?\s*(?:ending\s+(?:in|with)\s+)?[:\s-]*[*xX\.\s]*(\d{3,4})\b/i
  );
  if (match && match[1]) {
    return `•••• ${match[1]}`;
  }
  const secondary = fullText.match(/\b[*xX]{2,}(\d{3,4})\b/);
  if (secondary && secondary[1]) {
    return `•••• ${secondary[1]}`;
  }
  return null;
}

export function extractNearestAmount(
  fullText: string,
  creditPhraseIndex: number
): { amount: number; index: number } | null {
  const amountRegex =
    /(?:rs\.?|inr|₹|रु\.?)\s*([\d,]+(?:\.\d{1,2})?)|([\d,]+(?:\.\d{1,2})?)\s*(?:rs\.?|inr|₹|रु\.?)/gi;
  let match: RegExpExecArray | null;
  let bestCandidate: { amount: number; distance: number; index: number } | null = null;

  while ((match = amountRegex.exec(fullText)) !== null) {
    const rawStr = (match[1] || match[2] || '').replace(/,/g, '');
    const num = parseFloat(rawStr);
    if (!isNaN(num) && num >= 50 && num <= 10000000) {
      const matchIndex = match.index;
      const distance = Math.abs(matchIndex - creditPhraseIndex);
      if (!bestCandidate || distance < bestCandidate.distance) {
        bestCandidate = { amount: num, distance, index: matchIndex };
      }
    }
  }

  if (!bestCandidate) {
    const directRegex =
      /(?:credited\s+(?:with|by|of)?\s*|credit\s+of\s*)([\d,]+(?:\.\d{1,2})?)/gi;
    while ((match = directRegex.exec(fullText)) !== null) {
      const rawStr = (match[1] || '').replace(/,/g, '');
      const num = parseFloat(rawStr);
      if (!isNaN(num) && num >= 50 && num <= 10000000) {
        const matchIndex = match.index;
        const distance = Math.abs(matchIndex - creditPhraseIndex);
        if (!bestCandidate || distance < bestCandidate.distance) {
          bestCandidate = { amount: num, distance, index: matchIndex };
        }
      }
    }
  }

  return bestCandidate ? { amount: bestCandidate.amount, index: bestCandidate.index } : null;
}

export function extractRefOrUtr(fullText: string): string | null {
  const refMatch = fullText.match(
    /\b(?:ref(?:\.|erence)?\s*(?:no\.?|id|num)?|utr(?:\s*no\.?)?|rrn|txn(?:\s*id)?|transaction\s*id)\s*[:\s-]*([A-Za-z0-9]{8,25})\b/i
  );
  if (refMatch && refMatch[1]) {
    return refMatch[1].trim();
  }
  return null;
}

export interface ParsedEmailCreditResult {
  valid: boolean;
  reason?: string;
  data?: {
    id: string;
    amount: number;
    amountPaise: number;
    type: 'credit';
    direction: 'credit';
    isExpense: false;
    bankName: string;
    accountMask: string;
    merchant: string;
    category: 'salary' | 'income';
    rawBody: string;
    date: number;
    refId: string;
    source: 'email';
    emailId?: string;
  };
}

export function validateAndParseEmailCredit(em: {
  id?: string;
  subject?: string;
  preview?: string;
  content?: string;
  from_name?: string;
  from_email?: string;
  received_at?: string | number | Date;
}): ParsedEmailCreditResult {
  const fullText = `${em.subject || ''} ${em.preview || ''} ${em.content || ''}`;
  const fromEmail = (em.from_email || '').toLowerCase();
  const fromName = (em.from_name || '').toLowerCase();

  // 1. Exclude job portal domains and senders
  if (EXCLUDED_JOB_DOMAINS.some((p) => fromEmail.includes(p) || fromName.includes(p))) {
    return { valid: false, reason: 'Sender is a known job portal / career platform' };
  }

  // 2. Reject promotional loan / card offers and OTPs
  if (PROMO_DROP_REGEX.test(fullText)) {
    return { valid: false, reason: 'Marketing promo / loan offer detected' };
  }
  if (OTP_DROP_REGEX.test(fullText)) {
    return { valid: false, reason: 'OTP / security verification email' };
  }

  // 3. Reject job / hiring / recruiter keywords
  if (JOB_OFFER_REGEX.test(fullText)) {
    return { valid: false, reason: 'Contains job/offer or hiring terminology' };
  }

  // 4. Reject salary / amount ranges (₹X – ₹Y)
  if (AMOUNT_RANGE_REGEX.test(fullText)) {
    return { valid: false, reason: 'Contains amount range (not a discrete transaction)' };
  }

  // 5. Require bank sender domain
  const bankName = deriveBankName(fromEmail, fullText);
  if (!bankName) {
    return { valid: false, reason: 'Sender domain is not a recognized bank domain' };
  }

  // 6. Require genuine credit transaction phrasing
  let creditPhraseMatch: RegExpExecArray | null = null;
  for (const pattern of CREDIT_TRANSACTION_PATTERNS) {
    const m = pattern.exec(fullText);
    if (m) {
      creditPhraseMatch = m;
      break;
    }
  }
  if (!creditPhraseMatch) {
    return { valid: false, reason: 'Lacks verified credit transaction wording' };
  }

  // 7. Derive account mask (do not guess or hardcode)
  const accountMask = deriveAccountMask(fullText);
  if (!accountMask) {
    return { valid: false, reason: 'Could not derive account mask from email' };
  }

  // 8. Extract nearest amount to credit phrase
  const extracted = extractNearestAmount(fullText, creditPhraseMatch.index);
  if (!extracted) {
    return { valid: false, reason: 'Could not extract valid transaction amount near credit phrase' };
  }

  const numVal = extracted.amount;
  const amountPaise = Math.round(numVal * 100);

  // 9. Direction & Category
  const isSalary = /\b(?:salary|payroll|stipend|pension)\b/i.test(fullText);
  const category: 'salary' | 'income' = isSalary ? 'salary' : 'income';

  // 10. Date
  const dateMs = em.received_at ? new Date(em.received_at).getTime() : Date.now();

  // 11. Ref / UTR
  const refUtr = extractRefOrUtr(fullText);
  const emailId = em.id || `gen-${Date.now()}`;

  let merchant = em.from_name || `${bankName} Credit`;
  if (merchant.includes('<')) {
    merchant = merchant.split('<')[0].trim();
  }
  if (isSalary && !merchant.toLowerCase().includes('salary')) {
    merchant = `${merchant} (Salary)`;
  }

  return {
    valid: true,
    data: {
      id: `email-credit-${emailId}`,
      amount: numVal,
      amountPaise,
      type: 'credit',
      direction: 'credit',
      isExpense: false,
      bankName,
      accountMask,
      merchant,
      category,
      rawBody: `[Email Inflow Alert] ${em.subject || ''}: ${em.preview || em.content || ''}`.slice(0, 300),
      date: dateMs,
      refId: refUtr || emailId,
      source: 'email',
      emailId,
    },
  };
}

export const financeService = {
  async getOverview(userId?: string) {
    await financeRepository.seedInitialIfEmpty(userId);

    const [assets, loans, transactions, retirement] = await Promise.all([
      financeRepository.getAllAssets(userId),
      financeRepository.getAllLoans(userId),
      financeRepository.getTransactions(userId, 'all', 100),
      financeRepository.getRetirementParams(userId),
    ]);

    const totalAssets = assets.reduce((sum, a) => sum + Number(a.value || 0), 0);
    const totalLoans = loans.reduce((sum, l) => sum + Number(l.principal || 0), 0);
    const netWorth = totalAssets + totalLoans;

    const propertyLandTotal = assets
      .filter((x) => /property|real estate|land/i.test(x.type))
      .reduce((sum, a) => sum + Number(a.value || 0), 0);

    const investmentsTotal = assets
      .filter((x) => !/property|real estate|land/i.test(x.type))
      .reduce((sum, a) => sum + Number(a.value || 0), 0);

    const monthlyRentExpected = assets.reduce((sum, a) => sum + Number(a.expected_rent || 0), 0);
    const monthlyRentReceived = assets.reduce((sum, a) => sum + Number(a.received_rent || 0), 0);
    const monthlyRentGap = Math.max(0, monthlyRentExpected - monthlyRentReceived);

    // Build 7-day cash flow trend from real SMS transactions (or fallback sample)
    let cashFlowSeries = [38, 44, 42, 55, 52, 65, 63];
    if (transactions.length >= 7) {
      cashFlowSeries = transactions
        .slice(0, 7)
        .reverse()
        .map((t) => Math.min(100, Math.max(15, Math.round((Number(t.amount) / 1000) * 1.5))));
    }

    return {
      netWorth,
      stats: {
        propertyLandTotal,
        investmentsTotal,
        lendingTotal: totalLoans,
        monthlyRentGap,
        monthlyRentExpected,
        monthlyRentReceived,
      },
      cashFlowSeries,
      assetsCount: assets.length,
      loansCount: loans.length,
      transactionsCount: transactions.length,
      retirement,
    };
  },

  async getAllAssets(userId?: string) {
    await financeRepository.seedInitialIfEmpty(userId);
    const raw = await financeRepository.getAllAssets(userId);
    return raw.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      value: Number(a.value),
      cost: Number(a.cost),
      expectedRent: Number(a.expected_rent),
      receivedRent: Number(a.received_rent),
      area: a.area || '',
      status: a.status || 'Active',
    }));
  },

  async createAsset(userId: string | undefined, data: any) {
    const raw = await financeRepository.createAsset(userId, data);
    return {
      id: raw.id,
      name: raw.name,
      type: raw.type,
      value: Number(raw.value),
      cost: Number(raw.cost),
      expectedRent: Number(raw.expected_rent),
      receivedRent: Number(raw.received_rent),
      area: raw.area,
      status: raw.status,
    };
  },

  async updateAssetRentStatus(id: string, userId: string | undefined, status: string, receivedRent?: number) {
    const raw = await financeRepository.updateAssetRentStatus(id, userId, status, receivedRent);
    if (!raw) return null;
    return {
      id: raw.id,
      name: raw.name,
      status: raw.status,
      receivedRent: Number(raw.received_rent),
    };
  },

  async deleteAsset(id: string, userId?: string) {
    return financeRepository.deleteAsset(id, userId);
  },

  async getAllLoans(userId?: string) {
    await financeRepository.seedInitialIfEmpty(userId);
    const raw = await financeRepository.getAllLoans(userId);
    return raw.map((l) => ({
      id: l.id,
      name: l.name,
      principal: Number(l.principal),
      rate: Number(l.rate),
      frequency: l.frequency,
      due: l.due,
      paid: Boolean(l.paid),
    }));
  },

  async createLoan(userId: string | undefined, data: any) {
    const raw = await financeRepository.createLoan(userId, data);
    return {
      id: raw.id,
      name: raw.name,
      principal: Number(raw.principal),
      rate: Number(raw.rate),
      frequency: raw.frequency,
      due: raw.due,
      paid: Boolean(raw.paid),
    };
  },

  async toggleLoanPaid(id: string, userId?: string) {
    const raw = await financeRepository.toggleLoanPaid(id, userId);
    if (!raw) return null;
    return {
      id: raw.id,
      paid: Boolean(raw.paid),
    };
  },

  async deleteLoan(id: string, userId?: string) {
    return financeRepository.deleteLoan(id, userId);
  },

  async syncSmsTransactions(userId: string | undefined, transactions: any[]) {
    await financeRepository.clearTransactions(userId);
    const syncedCount = await financeRepository.upsertTransactionsBatch(userId, transactions);

    // If transactions include rent credits, mark rent collected on assets
    for (const tx of transactions) {
      if (tx.type === 'credit' && /rent/i.test(tx.merchant || tx.rawBody || '')) {
        const assets = await financeRepository.getAllAssets(userId);
        for (const asset of assets) {
          if (asset.expected_rent > 0) {
            await financeRepository.updateAssetRentStatus(
              asset.id,
              userId,
              'Tenant occupied · Rent received',
              Number(asset.expected_rent)
            );
          }
        }
      }

      // If new account found in SMS, add to records vault
      if (tx.accountMask) {
        const records = await financeRepository.getAllRecords(userId);
        const exists = records.some((r) => r.masked_identifier.includes(tx.accountMask));
        if (!exists) {
          await financeRepository.createRecord(userId, {
            category: 'Accounts',
            title: `${tx.bankName} Account`,
            maskedIdentifier: tx.accountMask,
            detail: tx.balance && Number(tx.balance) <= 10000000 ? `Verified via SMS · Avl Bal ₹${Number(tx.balance).toLocaleString('en-IN')}` : 'Verified via SMS',
            documentName: 'None',
          });
        }
      }
    }

    return {
      syncedCount,
      totalReceived: transactions.length,
      syncedAt: new Date().toISOString(),
    };
  },

  async getTransactions(userId: string | undefined, type?: string, limit = 1000) {
    const raw = await financeRepository.getTransactions(userId, type, limit);
    return raw.map((t) => ({
      id: t.id,
      amount: Number(t.amount),
      amountPaise: t.amount_paise !== null && t.amount_paise !== undefined ? Number(t.amount_paise) : Math.round(Number(t.amount) * 100),
      type: t.type,
      direction: t.direction || t.type,
      isExpense: t.is_expense !== null && t.is_expense !== undefined ? Boolean(t.is_expense) : t.type === 'debit',
      bankName: t.bank_name,
      accountMask: t.account_mask,
      merchant: t.merchant,
      balance: t.balance !== null && Number(t.balance) <= 10000000 ? Number(t.balance) : undefined,
      balancePaise: t.balance_paise !== null && t.balance_paise !== undefined && Number(t.balance_paise) <= 1000000000 ? Number(t.balance_paise) : (t.balance !== null && Number(t.balance) <= 10000000 ? Math.round(Number(t.balance) * 100) : undefined),
      dueDate: t.due_date,
      category: t.category,
      rawBody: t.raw_body,
      date: Number(t.date),
      refId: t.ref_id,
      source: (t.source as any) || 'sms',
      emailId: t.email_id || undefined,
    }));
  },

  async getTransactionSummary(userId?: string, days?: number) {
    return financeRepository.getTransactionSummary(userId, days);
  },

  async syncEmailCredits(userId: string | undefined) {
    const rawEmails = await financeRepository.getPotentialCreditEmails(userId);
    const existingTxs = await financeRepository.getTransactions(userId, undefined, 2000);

    const emailCredits: any[] = [];

    for (const em of rawEmails) {
      const parsed = validateAndParseEmailCredit(em);
      if (!parsed.valid || !parsed.data) {
        continue;
      }

      const tx = parsed.data;

      // 1. Check if email credit ID already recorded
      if (existingTxs.some((et) => et.id === tx.id)) {
        continue;
      }

      // 2. Stronger dedup: dedup by ref/UTR number when present
      if (
        tx.refId &&
        tx.refId !== em.id &&
        existingTxs.some((et) => et.ref_id && et.ref_id.toLowerCase() === tx.refId.toLowerCase())
      ) {
        continue;
      }

      // 3. Close amount & date dedup against SMS transactions (within 24h)
      const isAlreadyInSms = existingTxs.some((et) => {
        const sameAmount =
          (et.amount_paise && Number(et.amount_paise) === tx.amountPaise) ||
          Math.abs(Number(et.amount) - tx.amount) < 0.01;
        const closeDate = Math.abs(Number(et.date) - tx.date) <= 24 * 60 * 60 * 1000;
        return sameAmount && closeDate;
      });

      if (isAlreadyInSms) {
        continue;
      }

      emailCredits.push(tx);
    }

    if (emailCredits.length > 0) {
      await financeRepository.upsertTransactionsBatch(userId, emailCredits);
    }

    return {
      syncedCount: emailCredits.length,
      credits: emailCredits,
    };
  },

  async getRetirementParams(userId?: string) {
    const raw = await financeRepository.getRetirementParams(userId);
    return {
      age: Number(raw.age),
      retire: Number(raw.retire_age),
      corpus: Number(raw.target_corpus),
      sip: Number(raw.current_sip),
      returnRate: Number(raw.return_rate),
      inflation: Number(raw.inflation_rate),
    };
  },

  async updateRetirementParams(userId: string | undefined, params: any) {
    const raw = await financeRepository.upsertRetirementParams(userId, params);
    return {
      age: Number(raw.age),
      retire: Number(raw.retire_age),
      corpus: Number(raw.target_corpus),
      sip: Number(raw.current_sip),
      returnRate: Number(raw.return_rate),
      inflation: Number(raw.inflation_rate),
    };
  },

  async getAllRecords(userId?: string) {
    await financeRepository.seedInitialIfEmpty(userId);
    const raw = await financeRepository.getAllRecords(userId);
    
    // Group records by category tuple [title, masked, detail, docName]
    const grouped: Record<string, [string, string, string, string][]> = {
      Accounts: [],
      'Credit cards': [],
      Insurance: [],
      Loans: [],
      Lockers: [],
      Credentials: [],
    };

    for (const r of raw) {
      if (!grouped[r.category]) {
        grouped[r.category] = [];
      }
      grouped[r.category].push([
        r.title,
        r.masked_identifier,
        r.detail,
        r.document_name,
      ]);
    }

    return grouped;
  },

  async createRecord(userId: string | undefined, data: any) {
    return financeRepository.createRecord(userId, data);
  },

  async attachDocumentToRecord(id: string, userId: string | undefined, docName: string, docUrl?: string) {
    return financeRepository.attachDocumentToRecord(id, userId, docName, docUrl);
  },

  async deleteRecord(id: string, userId?: string) {
    return financeRepository.deleteRecord(id, userId);
  },
};
