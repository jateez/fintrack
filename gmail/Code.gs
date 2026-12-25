/**
 * Sends new bank emails from this Gmail account to Fintrack.
 * Set FINTRACK_URL and FINTRACK_TOKEN in Project Settings > Script properties, then run `setUp` once.
 */

const BANK_DOMAINS = ['bca.co.id', 'bri.co.id', 'jago.com'];
const FIRST_RUN_DAYS = 31;
const OVERLAP_MS = 60 * 60 * 1000;
const PAGE_SIZE = 50;
const MAX_BODY_CHARS = 150000;

function setUp() {
  ScriptApp.getProjectTriggers().forEach((trigger) => ScriptApp.deleteTrigger(trigger));
  ScriptApp.newTrigger('sendBankEmails').timeBased().everyMinutes(5).create();
  sendBankEmails();
}

function sendBankEmails() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(0)) return;

  try {
    const properties = PropertiesService.getScriptProperties();
    const baseUrl = (properties.getProperty('FINTRACK_URL') || '').trim().replace(/\/+$/, '');
    const token = (properties.getProperty('FINTRACK_TOKEN') || '').trim();
    if (!baseUrl || !token) {
      throw new Error('Set FINTRACK_URL and FINTRACK_TOKEN in Project Settings > Script properties.');
    }

    const runStartedAt = Date.now();
    const firstRun = runStartedAt - FIRST_RUN_DAYS * 24 * 60 * 60 * 1000;
    const lastChecked = Number(properties.getProperty('LAST_SENT_AT')) || firstRun;
    let watermark = lastChecked;

    // Fintrack deduplicates by Gmail message ID, so a short overlap safely catches late arrivals.
    const emails = findBankEmails(lastChecked - OVERLAP_MS);
    for (const email of emails) {
      send(email, baseUrl, token);
      watermark = Math.max(watermark, email.getDate().getTime());
      properties.setProperty('LAST_SENT_AT', String(watermark));
    }

    // Advance the watermark when the scan succeeds so idle days do not re-send old mail every 5 min.
    properties.setProperty('LAST_SENT_AT', String(Math.max(watermark, runStartedAt)));
  } finally {
    lock.releaseLock();
  }
}

function findBankEmails(since) {
  const query = `from:(${BANK_DOMAINS.join(' OR ')}) after:${Math.floor(since / 1000)}`;
  const threads = [];
  let page;
  do {
    page = GmailApp.search(query, threads.length, PAGE_SIZE);
    threads.push(...page);
  } while (page.length === PAGE_SIZE);

  return GmailApp.getMessagesForThreads(threads)
    .flat()
    .filter((email) => email.getDate().getTime() >= since && isFromBank(email.getFrom()))
    .sort((a, b) => a.getDate() - b.getDate());
}

function isFromBank(sender) {
  const raw = String(sender || '').trim();
  const bracketed = /<([^<>\s]+@[^<>\s]+)>/.exec(raw);
  const address = (bracketed ? bracketed[1] : raw).trim().toLowerCase();
  if (!/^[^\s@<>]+@[^\s@<>]+$/.test(address)) return false;
  const domain = address.split('@')[1];
  return BANK_DOMAINS.some((bank) => domain === bank || domain.endsWith(`.${bank}`));
}

function extractBody(email) {
  const plain = (email.getPlainBody() || '').trim();
  if (plain) return plain.slice(0, MAX_BODY_CHARS);
  const html = (email.getBody() || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return html.slice(0, MAX_BODY_CHARS);
}

function send(email, baseUrl, token) {
  const body = extractBody(email);
  if (!body) {
    console.warn(`Skipping empty email ${email.getId()}`);
    return;
  }

  const response = UrlFetchApp.fetch(`${baseUrl}/api/ingest`, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: `Bearer ${token}` },
    payload: JSON.stringify({
      channel: 'email',
      externalId: email.getId(),
      sender: email.getFrom(),
      subject: email.getSubject(),
      body,
      receivedAt: email.getDate().toISOString(),
    }),
    muteHttpExceptions: true,
  });

  const status = response.getResponseCode();
  if (status === 200) return;
  // Permanent client errors (malformed/oversized single email) should not halt all future mail.
  if (status === 400 || status === 413) {
    console.warn(`Skipping email ${email.getId()} after HTTP ${status}`);
    return;
  }
  throw new Error(`Fintrack answered ${status}: ${response.getContentText()}`);
}
