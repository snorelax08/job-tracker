// Adds jobs from your LinkedIn, Naukri, Indeed and Wellfound alert emails to the job tracker.
// It only reads those senders' emails. It builds clean job links and never sends an email's own links, which can sign people in.
// It also makes a Google Sheet called "Job openings inbox": every row that you or another AI agent adds there goes to the tracker too.
//
// Set-up at script.google.com: paste this file, add the script property TRACKER_KEY (the key in the tracker's Sources tab),
// choose the function "setup" and press Run. It then checks your mail and the sheet every 10 minutes.

var TRACKER = 'https://atharwa-job-tracker.vercel.app/api/jobs';
var SENDERS = ['jobalerts-noreply@linkedin.com', 'jobs-noreply@linkedin.com', 'recommendationnc@naukri.com',
  'donotreply@jobalert.indeed.com', 'donotreply@match.indeed.com', 'team@hi.wellfound.com'];
// LinkedIn ids only go up, by about a million a day. Lower ones are old jobs shown again.
var LINKEDIN_NEWEST = 4507000000, LINKEDIN_ID_GAP = 3000000;
var COLUMNS = ['Link', 'Role', 'Company', 'Date (YYYY-MM-DD)', 'Location', 'Experience', 'Pay', 'Status'];

var TOO_SENIOR = /\bsenior\b|\bsr\b|\bstaff\b|principal|\blead\b|director|\bhead\b|\bvp\b|vice president|architect|\bii+\b|\biv\b|\b(?:[1-9]|1\d)\s*(?:\+|(?:-|–|to)\s*\d+)\s*(?:years?|yrs?)|(?:engineering|general|sales|account|marketing|hr|operations|delivery) manager/i;
var WANTED = /\bai\b|\bml\b|\bllm|gen ?ai|machine learning|deep learning|computer vision|\bnlp\b|data (?:scien|analy|engineer)|software|\bsde\b|\bswe\b|developer|programmer|back.?end|front.?end|full.?stack|devops|\bcloud\b|\bqa\b|\bsdet\b|security|\bsoc\b|\bpython\b|\bjava\b|\breact\b|node\.?js|web develop|forward deployed|agent (?:dev|eng)|application engineer|graduate engineer|engineer trainee|product (?:manage|analy|intern|owner|associate|operation|specialist)|associate product|\bapm\b|program (?:manage|analy)|business (?:analy|intelligence)|junior analyst|tech(?:nology|nical)? (?:operation|analy|intern|associate)|\bit intern/i;
var UNWANTED = /trainer|\bsales\b|marketing|recruit|\bhr\b|account(?:s|ant|ing)\b|finance|audit|payroll|teacher|faculty|business development/i;

function setup() {
  key_();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'check') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('check').timeBased().everyMinutes(10).create();
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SHEET')) {
    var book = SpreadsheetApp.create('Job openings inbox'), sheet = book.getSheets()[0];
    sheet.getRange('A:H').setNumberFormat('@');
    sheet.appendRow(COLUMNS);
    sheet.setFrozenRows(1);
    props.setProperty('SHEET', book.getId());
  }
  check();
  console.log('All set. Your sheet for other agents: ' + SpreadsheetApp.openById(props.getProperty('SHEET')).getUrl());
}

function check() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // the last check is still running
  try { checkMail_(); checkSheet_(); } finally { lock.releaseLock(); }
}

function checkMail_() {
  var props = PropertiesService.getScriptProperties(), done = JSON.parse(props.getProperty('DONE') || '[]'), jobs = [], ids = [];
  var since = Date.now() - 2 * 864e5;
  LINKEDIN_NEWEST = Math.max(LINKEDIN_NEWEST, +props.getProperty('LINKEDIN_NEWEST') || 0);
  GmailApp.search('from:(' + SENDERS.join(' OR ') + ') newer_than:2d', 0, 100).forEach(function (thread) {
    thread.getMessages().forEach(function (m) {
      // A thread can also hold replies, so the sender is checked again.
      var from = (/<([^>]+)>/.exec(m.getFrom()) || [0, m.getFrom()])[1].trim().toLowerCase();
      if (SENDERS.indexOf(from) < 0 || done.indexOf(m.getId()) >= 0 || m.getDate().getTime() < since) return;
      jobs = jobs.concat(parseMail(from, m.getPlainBody(), m.getBody(), m.getDate()));
      ids.push(m.getId());
    });
  });
  if (!ids.length) return;
  send_(jobs);
  // Remembered only after the tracker took them, so a failed check is tried again.
  props.setProperties({ DONE: JSON.stringify(done.concat(ids).slice(-300)), LINKEDIN_NEWEST: String(LINKEDIN_NEWEST) });
  console.log(ids.length + ' new alert emails, ' + jobs.length + ' matching jobs sent.');
}

function checkSheet_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET');
  if (!id) return;
  var sheet = SpreadsheetApp.openById(id).getSheets()[0], last = sheet.getLastRow();
  if (last < 2) return;
  var rows = sheet.getRange(2, 1, last - 1, COLUMNS.length).getDisplayValues(), found = readRows(rows);
  send_(found.jobs);
  found.status.forEach(function (s, i) { if (s) sheet.getRange(i + 2, COLUMNS.length).setValue(s); });
}

function key_() {
  var key = PropertiesService.getScriptProperties().getProperty('TRACKER_KEY');
  if (!key) throw new Error('Add the script property TRACKER_KEY first (Project Settings, Script Properties). The key is in the tracker, under Sources.');
  return key.trim();
}

function send_(jobs) {
  for (; jobs.length > 200; jobs = jobs.slice(200)) send_(jobs.slice(0, 200));
  if (!jobs.length) return;
  var r = UrlFetchApp.fetch(TRACKER, { method: 'post', contentType: 'application/json', headers: { Authorization: 'Bearer ' + key_() }, payload: JSON.stringify({ jobs: jobs }), muteHttpExceptions: true });
  if (r.getResponseCode() === 401) throw new Error('The tracker did not accept the key. Copy it again from the Sources tab into TRACKER_KEY.');
  if (r.getResponseCode() !== 200) throw new Error('The tracker answered ' + r.getResponseCode() + '. The next check tries again.');
  console.log(r.getContentText());
}

// ---- Reading the emails. Nothing below uses Google services, so it can be tested anywhere. ----

function parseMail(from, plain, html, date) {
  var jobs = [];
  if (/@linkedin\.com/i.test(from)) jobs = linkedin(plain, date);
  else if (/@naukri\.com/i.test(from)) jobs = naukri(html);
  else if (/indeed\.com/i.test(from)) jobs = indeed(plain, date);
  else if (/wellfound\.com/i.test(from)) jobs = wellfound(plain, date);
  var seen = {};
  return jobs.filter(function (j) {
    if (seen[j.link] || !j.role || !j.company || TOO_SENIOR.test(j.role) || !WANTED.test(j.role + ' ' + (j.about || '')) || UNWANTED.test(j.role)) return false;
    delete j.about;
    return (seen[j.link] = true);
  });
}

// Rows with no status yet, as jobs, and the status to write beside each row.
function readRows(rows) {
  var jobs = [], oldest = day_(Date.now() - 2 * 864e5), today = day_(Date.now());
  var status = rows.map(function (r) {
    r = r.map(function (c) { return String(c).trim(); });
    if (r[7] || !r[0] && !r[1] && !r[2]) return '';
    if (!/^https:\/\/\S+$/i.test(r[0]) || !r[1] || !r[2]) return 'Not sent: needs an https link, a role and a company';
    if (!/^\d{4}-\d\d-\d\d$/.test(r[3]) || r[3] > today) return 'Not sent: the date must look like ' + today;
    if (r[3] < oldest) return 'Not sent: older than 2 days';
    var years = /\d+/.exec(r[5]);
    if (years && +years[0] > 0 && !/^(?:up to|less than|under|max)/i.test(r[5])) return 'Not sent: experience does not start at 0';
    jobs.push({ link: r[0], role: r[1], company: r[2], date: r[3], location: r[4], experience: r[5], pay: r[6], checkYears: !years && !/fresher|no experience|none/i.test(r[5]), note: 'From your sheet' });
    return 'Sent';
  });
  return { jobs: jobs, status: status };
}

function day_(t) { return new Date(+t + 5.5 * 36e5).toISOString().slice(0, 10); } // the date in India
function lines_(s) { return String(s || '').replace(/\r/g, '').split('\n').map(function (l) { return l.trim(); }); }

function linkedin(plain, date) {
  var jobs = [], block = [];
  lines_(plain).forEach(function (line) {
    var m = /^View job:.*?linkedin\.com\/(?:comm\/)?jobs\/view\/(?:[^\/?\s]*-)?(\d+)/i.exec(line);
    if (m) {
      // The job is the last group of three or more lines before its link: title, company, place.
      var b = block.filter(function (g) { return g.length >= 3; }).pop();
      if (b) jobs.push({ id: +m[1], link: 'https://www.linkedin.com/jobs/view/' + m[1] + '/', role: b[0], company: b[1], location: b[2], date: day_(date), checkYears: true, note: 'From a LinkedIn alert. The date is the email\'s, not the posting\'s.' });
      LINKEDIN_NEWEST = Math.max(LINKEDIN_NEWEST, +m[1]); block = [];
    } else if (/^-{5,}$/.test(line) || /https?:\/\//.test(line)) block = [];
    else if (!line) block.push([]);
    else { if (!block.length) block.push([]); block[block.length - 1].push(line); }
  });
  return jobs.filter(function (j) { var ok = j.id > LINKEDIN_NEWEST - LINKEDIN_ID_GAP; delete j.id; return ok; });
}

function text_(html) {
  return html.replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, '\n').replace(/&nbsp;|&#160;/g, ' ').replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(n); })
    .replace(/&quot;/g, '"').replace(/&#x27;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').split('\n').map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
}

function naukri(html) {
  // .../job-listings-<title>-<company>-<city>-0-to-1-years-DDMMYY<number>
  var jobs = [], re = /<a\b[^>]*href=["'](https:\/\/www\.naukri\.com\/(?:jd\/)?job-listings-[^"'?#\s]*?-(\d+)-to-(\d+)-years-(\d\d)(\d\d)(\d\d)\d+)[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi, m;
  while ((m = re.exec(html || ''))) {
    var role = text_(m[7])[0], after = text_(html.slice(re.lastIndex, re.lastIndex + 4000));
    if (+m[2] !== 0 || !role || /nucot/i.test(m[1])) continue; // Nucot sells training
    jobs.push({ link: m[1], role: role, company: after[0], date: '20' + m[6] + '-' + m[5] + '-' + m[4], experience: '0 to ' + m[3] + ' years', note: 'From a Naukri alert' });
  }
  return jobs;
}

function indeed(plain, date) {
  var jobs = [], block = [];
  lines_(plain).forEach(function (line) {
    var m = /indeed\.com\/\S*[?&]jk=([0-9a-f]{16})/i.exec(line);
    if (!m) { if (/https?:\/\//.test(line)) block = []; else if (line) block.push(line); return; }
    var b = block; block = [];
    var at = b.length > 1 ? b[1].lastIndexOf(' - ') : -1, age = b[b.length - 1] || '', days = /^(\d+)\+? days? ago$/i.exec(age);
    if (at < 0 || !(days || /^(just posted|today|active today|\d+ (?:hours?|minutes?) ago)$/i.test(age))) return;
    var body = b.slice(2).join(' '), asked = /(\d+)\s*(\+|(?:-|–|to)\s*\d+)?\s*(?:years?|yrs?)/i.exec(body);
    if (asked && +asked[1] > 0 || days && +days[1] > 2) return;
    // A bare "Intern" says nothing, so its description decides.
    jobs.push({ about: /^intern(?:ship)?$/i.test(b[0]) ? body : '', link: 'https://in.indeed.com/viewjob?jk=' + m[1].toLowerCase(), role: b[0], company: b[1].slice(0, at), location: b[1].slice(at + 3), date: day_(+date - (days ? +days[1] : 0) * 864e5),
      pay: b.filter(function (l) { return /^(?:from |up to )?₹/i.test(l); })[0] || '', experience: asked ? asked[0] : '', checkYears: !asked, note: 'From an Indeed alert' });
  });
  return jobs;
}

function wellfound(plain, date) {
  var jobs = [], text = lines_(plain).filter(Boolean);
  text.forEach(function (line, i) {
    var m = /^(.+?) \/ [\d,+-]+ Employees\s*(.*)$/.exec(line);
    if (!m) return;
    // The title is before the company, with its link between them in some emails and after the job in others.
    var before = /^<https/.test(text[i - 1] || '') ? text[i - 2] : text[i - 1], details = m[2], id = null;
    var near = (/^<https/.test(text[i - 1] || '') ? [text[i - 1]] : []).concat(text.slice(i + 1));
    for (var k = 0; k < near.length && !id; k++) {
      if (/ \/ [\d,+-]+ Employees/.test(near[k])) break;
      id = /wellfound\.com\/jobs(?:\/|\?\S*job_listing_slug=)(\d+-[\w-]+)/.exec(near[k]);
    }
    // The details can run over several lines.
    for (k = i + 1; k < i + 4 && text[k] && !/^<https|^Actively|^Learn More/.test(text[k]) && !/ of exp|no experience/i.test(details); k++) details += ' ' + text[k];
    var years = /(\d+)\+? years? of exp/i.exec(details);
    if (!id || !before || years && +years[1] > 0) return;
    var parts = details.split('|').map(function (s) { return s.trim(); }), none = years || /no experience/i.test(details);
    jobs.push({ link: 'https://wellfound.com/jobs/' + id[1], role: before, company: m[1], location: (parts[1] || '').replace(/^In office,\s*/i, ''), pay: /[₹$€£]/.test(parts[0]) ? parts[0] : '', date: day_(date),
      experience: none ? 'No experience required' : '', checkYears: !none, note: 'From a Wellfound alert. The date is the email\'s, not the posting\'s.' });
  });
  return jobs;
}
