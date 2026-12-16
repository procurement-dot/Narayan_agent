import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { Pool } from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    process.env.DIRECT_URL ||
    'postgresql://postgres:postgres@localhost:5432/nryn_db',
});

const EXCLUDED_JOB_KEYWORDS = [
  'indeed',
  'naukri',
  'linkedin',
  'foundit',
  'monster',
  'shine',
  'glassdoor',
  'internshala',
  'apna',
  'instahyre',
  'hirist',
  'cutshort',
  'wellfound',
  'job',
  'jobs',
  'hiring',
  'apply',
  'vacancy',
  'vacancies',
  'per month',
  'a month',
  'per annum',
  'lpa',
  'ctc',
  'salary range',
  'expected salary',
  'openings',
  'recommended jobs',
  'job alert',
];

const JOB_PATTERN = new RegExp(
  `\\b(${EXCLUDED_JOB_KEYWORDS.map((k) => k.replace(/\s+/g, '\\s+')).join('|')})\\b`,
  'i'
);

async function main() {
  const isDryRun = process.argv.includes('--dry-run');

  console.log('====================================================');
  console.log('🧹 FINANCE MODULE: BAD EMAIL CREDIT TRANSACTIONS CLEANUP');
  console.log(`Mode: ${isDryRun ? 'DRY RUN (--dry-run)' : 'LIVE DELETE'}`);
  console.log('====================================================\n');

  try {
    const { rows } = await pool.query(`
      SELECT id, amount, type, bank_name, account_mask, merchant, date, raw_body, source, ref_id
      FROM finance_transactions
      WHERE source = 'email'
      ORDER BY date DESC
    `);

    console.log(`Found total ${rows.length} email-sourced transaction(s) in database.\n`);

    const badRows: any[] = [];

    for (const r of rows) {
      const textToScan = `${r.merchant || ''} ${r.raw_body || ''}`.toLowerCase();
      let isBad = false;
      let reason = '';

      if (JOB_PATTERN.test(textToScan)) {
        isBad = true;
        const matched = textToScan.match(JOB_PATTERN);
        reason = `Matches job portal keyword: "${matched ? matched[0] : 'job/portal'}"`;
      } else if (
        !/(?:has been credited|credited to|credited with|credited by|credited for|deposited|salary credited)/i.test(
          r.raw_body || ''
        )
      ) {
        isBad = true;
        reason = 'Missing verified credit transaction phrasing';
      }

      if (isBad) {
        badRows.push({ ...r, reason });
      }
    }

    if (badRows.length === 0) {
      console.log('✅ No invalid or job-portal email credit transactions found.');
      return;
    }

    console.log(`⚠️  Identified ${badRows.length} bad email credit transaction(s) to be removed:\n`);
    for (let i = 0; i < badRows.length; i++) {
      const b = badRows[i];
      console.log(`--- [${i + 1}] ID: ${b.id} ---`);
      console.log(`  Amount   : ₹${Number(b.amount).toLocaleString('en-IN')}`);
      console.log(`  Bank     : ${b.bank_name} (${b.account_mask || 'no mask'})`);
      console.log(`  Merchant : ${b.merchant}`);
      console.log(`  Date     : ${new Date(Number(b.date)).toISOString().slice(0, 10)}`);
      console.log(`  Reason   : ${b.reason}`);
      console.log(`  Raw Text : ${(b.raw_body || '').slice(0, 140)}...\n`);
    }

    if (isDryRun) {
      console.log('====================================================');
      console.log(`🔎 [DRY RUN] Would delete ${badRows.length} transaction(s).`);
      console.log('   No changes were made to the database.');
      console.log('   Run without --dry-run to perform actual deletion.');
      console.log('====================================================');
    } else {
      const idsToDelete = badRows.map((b) => b.id);
      const deleteResult = await pool.query(
        `DELETE FROM finance_transactions WHERE id = ANY($1::text[])`,
        [idsToDelete]
      );
      console.log('====================================================');
      console.log(`🗑️  [DELETED] Successfully removed ${deleteResult.rowCount} bad transaction(s) from database.`);
      console.log('====================================================');
    }
  } catch (err: any) {
    console.error('❌ Cleanup failed:', err?.message || err);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
