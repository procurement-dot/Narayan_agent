import {
  validateAndParseEmailCredit,
  deriveBankName,
  deriveAccountMask,
  extractNearestAmount,
  extractRefOrUtr,
} from './features/finance/finance.service.js';

console.log('=================================================================');
console.log('🧪 RUNNING EMAIL CREDIT SYNC & PARSING UNIT TESTS');
console.log('=================================================================\n');

let passCount = 0;
let failCount = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`  ✅ PASS: ${testName}`);
    passCount++;
  } else {
    console.error(`  ❌ FAIL: ${testName}${detail ? ` -> ${detail}` : ''}`);
    failCount++;
  }
}

// -------------------------------------------------------------
// Sample A: Indeed job alert with "₹25,000 - ₹40,000 a month"
// MUST BE REJECTED
// -------------------------------------------------------------
console.log('\n--- Test Case A: Indeed job alert with salary range ---');
const sampleA = {
  id: 'indeed-job-alert-1',
  subject: 'Full Stack Developer at Tech Corp: ₹25,000 - ₹40,000 a month',
  preview: 'Apply now for Full Stack Developer. Salary: ₹25,000 - ₹40,000 a month. 20 more jobs available.',
  content:
    'Job Description: Looking for agile Full Stack Developer. Expected salary range is ₹25,000 - ₹40,000 a month. Urgent openings.',
  from_name: 'Indeed Job Alert',
  from_email: 'donotreply@jobalert.indeed.com',
  received_at: '2026-11-20T10:00:00Z',
};

const resultA = validateAndParseEmailCredit(sampleA);
assert(resultA.valid === false, 'Sample A must be REJECTED');
assert(
  resultA.reason !== undefined && resultA.reason.length > 0,
  `Rejection reason provided: "${resultA.reason}"`
);

// -------------------------------------------------------------
// Sample B: Naukri/LinkedIn job email mentioning "salary" / "CTC 6 LPA"
// MUST BE REJECTED
// -------------------------------------------------------------
console.log('\n--- Test Case B: Naukri/LinkedIn job email with CTC / LPA ---');
const sampleB1 = {
  id: 'naukri-job-alert-1',
  subject: 'Job Opening: Senior Software Engineer (Salary / CTC 6 LPA)',
  preview: 'Top recruiters looking for software engineers with CTC 6 LPA in Bangalore.',
  content:
    'Dear Candidate, we have urgent job openings. Your profile matches hiring criteria. Fixed salary CTC 6 LPA. Apply today.',
  from_name: 'Naukri FastForward',
  from_email: 'jobalerts@naukri.com',
  received_at: '2026-11-21T10:00:00Z',
};

const resultB1 = validateAndParseEmailCredit(sampleB1);
assert(resultB1.valid === false, 'Sample B1 (Naukri CTC 6 LPA) must be REJECTED');

const sampleB2 = {
  id: 'linkedin-job-alert-2',
  subject: 'Namrata, see recommended jobs matching your salary preferences',
  preview: 'New jobs at Google, Microsoft. Expected salary 12 LPA. Apply now.',
  content: 'Job Alert: 15 new openings posted this week for Senior Developer. Apply on LinkedIn.',
  from_name: 'LinkedIn Job Alerts',
  from_email: 'jobs-listings@linkedin.com',
  received_at: '2026-11-22T10:00:00Z',
};

const resultB2 = validateAndParseEmailCredit(sampleB2);
assert(resultB2.valid === false, 'Sample B2 (LinkedIn recommended jobs) must be REJECTED');

// -------------------------------------------------------------
// Sample C: Real SBI email
// "Your A/c XX3098 has been credited with Rs 45,000.00 on 01-Nov-26 by NEFT – SALARY"
// MUST BE ACCEPTED as credit 45000, category salary
// -------------------------------------------------------------
console.log('\n--- Test Case C: Genuine SBI Salary Credit Email ---');
const sampleC = {
  id: 'sbi-salary-credit-001',
  subject: 'Credit Alert: Your A/c XX3098 has been credited',
  preview: 'Your A/c XX3098 has been credited with Rs 45,000.00 on 01-Nov-26 by NEFT – SALARY',
  content:
    'Dear Customer, Your A/c XX3098 has been credited with Rs 45,000.00 on 01-Nov-26 by NEFT – SALARY. Available Bal: Rs 1,45,230.50. UTR No: SBIN9876543210. State Bank of India.',
  from_name: 'SBI Alerts',
  from_email: 'alerts@sbi.co.in',
  received_at: '2026-11-01T09:30:00Z',
};

const resultC = validateAndParseEmailCredit(sampleC);
assert(resultC.valid === true, 'Sample C must be ACCEPTED');
assert(resultC.data?.amount === 45000, `Amount must be exactly 45000 (got ${resultC.data?.amount})`);
assert(
  resultC.data?.category === 'salary',
  `Category must be 'salary' (got '${resultC.data?.category}')`
);
assert(
  resultC.data?.bankName === 'State Bank of India',
  `Bank must be 'State Bank of India' (got '${resultC.data?.bankName}')`
);
assert(
  resultC.data?.accountMask === '•••• 3098',
  `Account mask must be '•••• 3098' (got '${resultC.data?.accountMask}')`
);
assert(
  resultC.data?.refId === 'SBIN9876543210',
  `Ref / UTR must be extracted as 'SBIN9876543210' (got '${resultC.data?.refId}')`
);

// -------------------------------------------------------------
// Sample D: Bank promo "pre-approved loan of Rs 5,00,000"
// MUST BE REJECTED
// -------------------------------------------------------------
console.log('\n--- Test Case D: Bank Marketing Promo / Pre-approved Loan ---');
const sampleD = {
  id: 'sbi-promo-loan-1',
  subject: 'Pre-approved Personal Loan Offer up to Rs 5,00,000',
  preview: 'Congratulations! You are eligible for pre-approved loan of Rs 5,00,000 at 10.5% interest rate.',
  content:
    'Dear Customer, Avail your pre-approved loan of Rs 5,00,000 instantly in your account. Zero documentation required. Apply now.',
  from_name: 'State Bank of India',
  from_email: 'alerts@sbi.co.in',
  received_at: '2026-11-15T14:00:00Z',
};

const resultD = validateAndParseEmailCredit(sampleD);
assert(resultD.valid === false, 'Sample D (Pre-approved loan promo) must be REJECTED');
assert(
  Boolean(
    resultD.reason?.includes('promo') ||
      resultD.reason?.includes('phrasing') ||
      resultD.reason?.includes('mask')
  ),
  `Reason indicates promo rejection: "${resultD.reason}"`
);

// -------------------------------------------------------------
// Additional Tests: Proximity Amount & Account Mask Derivation
// -------------------------------------------------------------
console.log('\n--- Test Case E: Proximity Amount Extraction ---');
const textWithMultipleNumbers =
  'Get flat Rs 500 off on shopping! Notice: Your A/c XX7890 has been credited with Rs 12,500.00 via IMPS. Call 18001234567 for help.';
const creditMatch = textWithMultipleNumbers.match(/has\s+been\s+credited/);
const creditIndex = creditMatch && creditMatch.index !== undefined ? creditMatch.index : 0;
const nearestAmt = extractNearestAmount(textWithMultipleNumbers, creditIndex);
assert(
  nearestAmt !== null && nearestAmt.amount === 12500,
  `Nearest amount correctly extracted as 12500 instead of 500 coupon or phone number (got ${nearestAmt ? nearestAmt.amount : 'none'})`
);

console.log('\n--- Test Case F: Account Mask Derivation & Skip when Underivable ---');
assert(
  deriveAccountMask('Your A/c XX1234 credited') === '•••• 1234',
  'Account mask derived from A/c XX1234'
);
assert(
  deriveAccountMask('Account ending in 5678') === '•••• 5678',
  'Account mask derived from Account ending in 5678'
);
assert(
  deriveAccountMask('Generic announcement without account number') === null,
  'Account mask returns null when no account present'
);

const emailWithoutAccount = {
  id: 'no-account-credit',
  subject: 'Rs 1,000 credited to wallet',
  preview: 'Rs 1,000 has been credited to your wallet balance',
  content: 'Rs 1,000 has been credited to your wallet balance.',
  from_name: 'SBI Alerts',
  from_email: 'alerts@sbi.co.in',
};
const resultNoAccount = validateAndParseEmailCredit(emailWithoutAccount);
assert(
  resultNoAccount.valid === false,
  'Email without account mask must be SKIPPED instead of guessing'
);

// -------------------------------------------------------------
// Summary
// -------------------------------------------------------------
console.log('\n=================================================================');
console.log(`TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
console.log('=================================================================\n');

if (failCount > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
