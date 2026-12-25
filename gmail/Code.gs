/**
 * Sends new bank emails from this Gmail account to Fintrack.
 * Set FINTRACK_URL and FINTRACK_TOKEN in Project Settings > Script properties, then run `setUp` once.
 */

const BANK_DOMAINS = ['bca.co.id', 'bri.co.id', 'jago.com'];
const FIRST_RUN_DAYS = 31;
const OVERLAP_MS = 60 * 60 * 1000;
const PAGE_SIZE = 50;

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
    const firstRun = Date.now() - FIRST_RUN_DAYS * 24 * 60 * 60 * 1000;
    const lastSent = Number(properties.getProperty('LAST_SENT_AT')) || firstRun;

    // Fintrack skips emails it already has, so an overlap is safe and catches late arrivals.
    findBankEmails(lastSent - OVERLAP_MS).forEach((email) => {
      send(email, properties);
      const sentAt = Math.max(lastSent, email.getDate().getTime());
      properties.setProperty('LAST_SENT_AT', String(sentAt));
    });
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
  const domain = sender.replace(/>$/, '').split('@').pop().toLowerCase();
  return BANK_DOMAINS.some((bank) => domain === bank || domain.endsWith(`.${bank}`));
}

function send(email, properties) {
  const response = UrlFetchApp.fetch(`${properties.getProperty('FINTRACK_URL')}/api/ingest`, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: `Bearer ${properties.getProperty('FINTRACK_TOKEN')}` },
    payload: JSON.stringify({
      channel: 'email',
      externalId: email.getId(),
      sender: email.getFrom(),
      subject: email.getSubject(),
      body: email.getPlainBody(),
      receivedAt: email.getDate().toISOString(),
    }),
    muteHttpExceptions: true,
  });

  const status = response.getResponseCode();
  if (status !== 200) throw new Error(`Fintrack answered ${status}: ${response.getContentText()}`);
}
