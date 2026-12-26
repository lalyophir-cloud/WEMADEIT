import { AREAS, SCHEDULE, USERS } from './questions.js';

// ---------- שמירה ----------
const KEY = 'wemadeit-v1';
const VERSION = '27.12 · הגינה';
const fresh = () => ({ user: null, answers: {}, qDone: false, goals: [], tasks: [], weeks: {}, planWeeks: null, seq: 1, frozen: [], blocks: [], seriesEnd: {}, garden: { led: {}, seen: {}, init: false } });
let S = load();
if (!S.garden) S.garden = { led: {}, seen: {}, init: false }; // הגינה: כל משימה שבוצעה מוסיפה עלה, ולא יורדת גם אם המשימה נמחקה
if (!S.seriesEnd) S.seriesEnd = {}; // משימות חוזרות שבחרתי שייגמרו, כדי שלא יוצע להאריך שוב
if (!S.blocks) S.blocks = []; // בלוקים ביום (למשל "פסיכולוגית"): לא משימות ולא נספרים באחוזים
if (!S.frozen) S.frozen = []; // משימות שהוקפאו ל-2027. שמורות בצד, כדי שלא יופיעו בשום מקום אחר
function load() {
  try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY)) }; } catch (e) { return fresh(); }
}
// פנקס ההצלחות של הגינה. כל משימה שסומנה כבוצעה נרשמת, ונשארת גם אם נמחקה אחר כך.
// רק ביטול סימון של משימה שעוד קיימת מוריד אותה (סימון בטעות)
function syncGarden() {
  const g = S.garden, all = [...S.tasks, ...S.frozen], byId = {};
  all.forEach((x) => { byId[x.id] = x; });
  all.forEach((x) => {
    if (x.status === 'done') g.led[x.id] = { a: x.area, d: g.led[x.id] ? g.led[x.id].d : (g.init ? today() : (x.date || today())) };
  });
  Object.keys(g.led).forEach((id) => {
    const x = byId[id];
    if (x && x.status !== 'done') delete g.led[id];
  });
  if (!g.init) { g.seen = gardenCounts(); g.init = true; } // בפעם הראשונה לא חוגגים הכל בבת אחת
}
function gardenCounts() {
  const c = {};
  Object.values(S.garden.led).forEach((e) => { c[e.a] = (c[e.a] || 0) + 1; });
  return c;
}
function save() {
  try { syncGarden(); } catch (e) { /* הגינה לא תשבור שמירה */ }
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* אין מקום או גלישה פרטית */ }
}
const uid = (p) => p + S.seq++;
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// ---------- עזרים ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// {נקבה|זכר} לפי המשתמש
const t = (s) => String(s).replace(/\{([^|{}]*)\|([^|{}]*)\}/g, (_, f, m) => (S.user && S.user.g === 'm' ? m : f));
const me = () => USERS[S.user.id] || S.user;

const pad = (n) => String(n).padStart(2, '0');
const ds = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => ds(new Date());
const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d); };
const weekOf = (s) => addDays(s, -pd(s).getDay());
const REPEAT_DAYS = 90; // ברירת מחדל לאורך של משימה חוזרת
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const DAY_LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const short = (s) => { const d = pd(s); return `${d.getDate()}.${d.getMonth() + 1}`; };
const fmtDay = (s) => { const d = pd(s); return `יום ${DAYS[d.getDay()]}, ${d.getDate()} ב${MONTHS[d.getMonth()]}`; };
const weekRange = (w) => `${short(w)} - ${short(addDays(w, 6))}`;

function planWeeks() {
  const out = [];
  const first = weekOf(today());
  for (let i = 0; i < 12; i++) out.push(addDays(first, i * 7)); // 12 שבועות (כשלושה חודשים) מהשבוע הזה
  return out;
}

const area = (id) => AREAS.find((a) => a.id === id) || AREAS[AREAS.length - 1];
const areaId = (name) => {
  const n = String(name || '').trim();
  const a = AREAS.find((x) => x.name === n) || AREAS.find((x) => n && (n.includes(x.name) || x.name.includes(n)));
  return a ? a.id : 'other';
};
const goal = (id) => S.goals.find((g) => g.id === id);
const task = (id) => S.tasks.find((x) => x.id === id);
const isLate = (x) => x.status !== 'done' && ((x.date && x.date < today()) || (!x.date && addDays(x.week, 6) < today()));
// סדר משימות של יום: מה שבוצע יורד לסוף, משימות מאותו תחום (אותו צבע) אחת ליד השנייה, ובתוך תחום לפי שעה
const areaIdx = (x) => AREAS.findIndex((a) => a.id === x.area);
// סדר שנקבע בגרירה נשמר לתאריך מסוים; אם המשימה עברה ליום אחר, הוא לא חל שם
const dragOrd = (x) => (x.ord && x.ord.d === x.date ? x.ord.i : 1e9);
// כל מה שיושב ביום: משימות ובלוקים, בסדר שנקבע בגרירה
const dayItems = (d) => [...S.tasks.filter((x) => x.date === d), ...S.blocks.filter((b) => b.date === d)].sort(byDay);
const byDay = (a, b) => Number(a.status === 'done') - Number(b.status === 'done') || dragOrd(a) - dragOrd(b) || areaIdx(a) - areaIdx(b) || (a.time || '99').localeCompare(b.time || '99');
const pct = (list) => (list.length ? Math.round((list.filter((x) => x.status === 'done').length / list.length) * 100) : 0);
const isStandalone = () => window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;

// ---------- הודעות לקלוד ----------
const fence = '```';
function answersText(a) {
  const ans = S.answers[a.id] || {};
  const lines = [`## ${a.name}`];
  if (a.score) lines.push(`ציון היום: ${ans.score ? ans.score + '/10' : 'לא ענו'}`);
  a.q.forEach((q, i) => lines.push(`- ${t(q)}\n  תשובה: ${(ans.a && ans.a[i] && ans.a[i].trim()) || '(לא ענו)'}`));
  return lines.join('\n');
}

function planPrompt() {
  const weeks = planWeeks();
  S.planWeeks = weeks; save();
  const u = me();
  return t(`היי Claude 💛
אני ${u.name}, {עצמאית|עצמאי}. {פנה אליי בלשון נקבה|פנה אליי בלשון זכר}, בעברית פשוטה, חמה וקצרה.

## מה זה
אני ו${u.partner} ({בן הזוג שלי, גם הוא עצמאי|בת הזוג שלי, גם היא עצמאית}) משתמשים באפליקציה אישית בשם WEMADEIT. המטרה שלה: להזיז קדימה בפועל את הדברים שקל לדחות, בכל תחומי החיים, מהיום (${fmtDay(today())}) ולתקופה של ${weeks.length} השבועות הקרובים.
מילאתי שאלון על איפה אני {עומדת|עומד} בכל תחום. התשובות שלי מופיעות בסוף ההודעה.

## מה אני {צריכה|צריך} ממך
תוכנית עבודה אישית ומדויקת: לכל תחום, מטרה אחת או שתיים לתקופה הזו, וכל מטרה מפורקת למשימות קטנות שמשובצות לשבועות. את התוכנית אדביק בחזרה באפליקציה, והיא תציג לי מה לעשות בכל שבוע.

## איך עובדים: 4 שלבים, ובסוף כל שלב עוצרים ומחכים לתשובה שלי
**שלב 1: תמונת מצב.** בכמה שורות לכל תחום: איפה אני {עומדת|עומד} היום ומה הכי תקוע, לפי התשובות שלי. ואחר כך עד 5 שאלות הבהרה, רק אם באמת חסר משהו. תחום שלא עניתי עליו, לדלג עליו.
**שלב 2: מטרות.** להציע 1-2 מטרות לכל תחום. מטרה טובה היא ספציפית ואפשר לבדוק אם הגעתי אליה בסוף התקופה (למשל "5 לקוחות חדשים" ולא "להשתפר בשיווק"). ליד כל מטרה, משפט קצר: למה היא חשובה לי.
**שלב 3: פירוק למשימות.** להציג את התוכנית שבוע אחרי שבוע, כרשימה רגילה שקל לקרוא (לא קוד). לשאול אותי אם זה מציאותי.
**שלב 4: תוכנית סופית.** רק אחרי שאכתוב "{מאשרת|מאשר}", להוציא את התוכנית בפורמט שבסוף ההודעה. לא לפני.

## איך נראית משימה טובה
- מתחילה בפעולה, ואומרת בדיוק מה עושים: "לשלוח הצעת מחיר ל-3 לקוחות ישנים", ולא "לעבוד על לקוחות".
- אפשר לעשות אותה בישיבה אחת, עד שעתיים. אם זה יותר גדול, לפרק לכמה משימות.
- ברור מתי היא "בוצעה".
- מובנת גם כשקוראים אותה לבד, בלי לראות את המטרה: "לכתוב רשימה של מה חסר באתר", ולא "רשימה של מה חסר".
- דברים שאני דוחה כבר הרבה זמן: לפרק לצעד ראשון קטן במיוחד, כדי שיהיה קל להתחיל.

## כללים לתוכנית
- **לא להעמיס.** לפי מה שכתבתי על הלו"ז שלי (כמה משימות ביום מרגיש לי נכון). שבוע 1 קל יותר, כדי להתחיל בהצלחה.
- לפזר את התחומים לאורך השבועות, לא הכל באותו שבוע.
- להשאיר את השבוע האחרון בתוכנית רגוע יחסית, לסיכום ולהשלמות.
- משימה שחוזרת כמה פעמים בשבוע (אימון, פוסט): לרשום אותה פעם אחת לכל שבוע, ולציין כמה פעמים.
- **לא לקבוע ימים ושעות.** רק שבועות. את הימים אקבע בעצמי בהמשך.

## מספרי השבועות (להשתמש בדיוק בהם)
${weeks.map((w, i) => `שבוע ${i + 1}: ${weekRange(w)}`).join('\n')}

## שמות התחומים (רק השמות האלה, בדיוק ככה)
${AREAS.map((a) => a.name).join(', ')}

## הפורמט הסופי (רק בשלב 4)
בלוק קוד אחד בלבד, עם JSON תקין, בלי הערות ובלי טקסט נוסף בתוך הבלוק.
- goals: המטרות. id קצר (g1, g2...), area הוא שם תחום מהרשימה, title המטרה, why למה זה חשוב לי.
- tasks: המשימות. goal הוא ה-id של המטרה, title המשימה, week מספר השבוע (1-${weeks.length}), times כמה פעמים באותו שבוע (בדרך כלל 1).
דוגמה למבנה:
${fence}json
{
  "type": "wemadeit-plan",
  "goals": [
    { "id": "g1", "area": "בריאות", "title": "להתאמן באופן קבוע", "why": "כדי שיהיה לי כוח לעסק" }
  ],
  "tasks": [
    { "goal": "g1", "title": "אימון 30 דקות", "week": 1, "times": 3 }
  ]
}
${fence}

התשובות שלי לשאלון:

${AREAS.map(answersText).join('\n\n')}

${answersText(SCHEDULE)}`);
}

function parseBlock(txt) {
  const m = String(txt).match(/```(?:json)?\s*([\s\S]*?)```/);
  const s = m ? m[1] : String(txt);
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('no json');
  return JSON.parse(s.slice(a, b + 1).replace(/[“”]/g, '"'));
}

function importPlan(p) {
  const weeks = S.planWeeks || planWeeks();
  S.goals = S.goals.filter((g) => g.manual);
  S.tasks = S.tasks.filter((x) => x.manual);
  const map = {};
  (p.goals || []).forEach((g) => {
    const id = uid('g');
    map[g.id] = id;
    S.goals.push({ id, area: areaId(g.area), title: String(g.title || ''), why: String(g.why || '') });
  });
  (p.tasks || []).forEach((x) => {
    const g = goal(map[x.goal]);
    const n = Math.max(1, Math.min(7, parseInt(x.times, 10) || 1));
    const wi = Math.max(1, Math.min(weeks.length, parseInt(x.week, 10) || 1));
    for (let i = 1; i <= n; i++) {
      S.tasks.push({
        id: uid('t'), goalId: g ? g.id : null, area: g ? g.area : areaId(x.area),
        title: n > 1 ? `${x.title} (${i}/${n})` : String(x.title || ''),
        week: weeks[wi - 1], date: null, time: null, status: 'todo', subs: [],
      });
    }
  });
  save();
}

// ---------- העתקה ושליחה ----------
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { /* נשאר false */ }
    ta.remove();
    return ok;
  }
}

// ---------- מצב תצוגה ----------
const app = document.getElementById('app');
let V = { name: 'home' };
const bankView = { by: 'area', a: 'all' }; // נשמר כשחוזרים ממשימה
let ui = {};
// כשחוזרים ממשימה (או מהוספה) לרשימה, חוזרים לאותו מקום בדף ולא לראש הדף
const scrollMemo = {};
const viewKey = (v) => `${v.name}|${v.w || ''}|${v.m || ''}`;
const DETAIL_VIEWS = ['task', 'add', 'paste'];
function go(name, params = {}) {
  scrollMemo[viewKey(V)] = window.scrollY;
  const from = V.name;
  V = { name, ...params }; ui = { toast: ui.toast }; render();
  const back = DETAIL_VIEWS.includes(from) && !DETAIL_VIEWS.includes(name);
  window.scrollTo(0, back ? scrollMemo[viewKey(V)] || 0 : 0);
}
let toastTimer;
// הודעה ועדכון של "מתי" בלי לרענן את המסך, כדי שבחירת התאריך או השעה לא תיסגר
function movedQuietly(x) {
  const w = document.querySelector('.when');
  if (w) w.textContent = `📅 ${whenText(x)}`;
  const old = document.querySelector('.toast');
  if (old) old.remove();
  const el = document.createElement('div');
  el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = `הוזז: ${whenText(x)}`;
  app.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 2600);
}
function toast(msg) {
  ui.toast = msg; keepScroll();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { ui.toast = null; const el = document.querySelector('.toast'); if (el) el.remove(); }, 2600);
}

function render() {
  if (!S.user) { app.innerHTML = viewWelcome(); return; }
  const views = { home: viewHome, week: viewWeek, month: viewMonth, bank: viewBank, boost: viewBoost, chat: viewChat, me: viewMe, quest: viewQuest, plan: viewPlan, task: viewTask, add: viewAdd, backup: viewBackup, paste: viewPaste, goal27: viewGoal27 };
  const tabs = ['home', 'week', 'month', 'bank', 'me'];
  const v = views[V.name] ? V.name : 'home';
  app.innerHTML = `<main class="screen${tabs.includes(v) ? ' has-nav' : ''}">${views[v]()}</main>${tabs.includes(v) ? nav(v) : ''}${ui.toast ? `<div class="toast" role="status">${esc(ui.toast)}</div>` : ''}`;
  const f = app.querySelector('[data-autofocus]');
  if (f) f.focus();
}

// ---------- רכיבים ----------
const I = {
  home: '<path d="M4 11l8-7 8 7v9h-5v-6h-6v6H4z"/>',
  week: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  month: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M7 14h2M11 14h2M15 14h2M7 17h2M11 17h2"/>',
  me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  bank: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01" stroke-width="3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="M9 5l7 7-7 7"/>',
  next: '<path d="M15 5l-7 7 7 7"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  out: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
};
const icon = (n, size = 22) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

function nav(v) {
  // החודש יושב בתוך הלשונית של לוח הזמנים
  const b = (id, label) => `<button class="nav-btn${v === id || (id === 'week' && v === 'month') ? ' on' : ''}" data-act="go" data-v="${id}" aria-label="${label}">${icon(id, 24)}<span>${label}</span></button>`;
  return `<nav class="nav">${b('home', 'היום')}${b('week', 'לו"ז')}<button class="nav-plus" data-act="go" data-v="add" aria-label="משימה חדשה">${icon('plus', 26)}</button>${b('bank', 'בנק')}${b('me', 'אני')}</nav>`;
}

const calSwitch = (v) => `<div class="seg"><button class="${v === 'week' ? 'on' : ''}" data-act="go" data-v="week">שבוע</button><button class="${v === 'month' ? 'on' : ''}" data-act="go" data-v="month">חודש</button></div>`;

const topBack = (label = 'חזרה', to = 'home', w) => `<div class="top"><button class="round dashed" data-act="go" data-v="${to}"${w ? ` data-w="${w}"` : ''} aria-label="${label}">${icon('back', 20)}</button></div>`;

// צמח SVG: גובה, עלים ופרחים לפי כמות המשימות שבוצעו בתחום. גדל בלבד.
function plantSvg(n, color) {
  const stemTop = 98 - Math.min(66, 12 + n * 3.6);
  const leaves = Math.min(n, 10), flowers = Math.min(Math.floor(n / 5), 5);
  const parts = [];
  parts.push(`<path d="M30 118 L36 98 H64 L70 118 Z" fill="#D9C3A0"/><ellipse cx="50" cy="98" rx="14" ry="3.5" fill="#8A6B4A"/>`);
  if (n === 0) {
    parts.push(`<circle cx="50" cy="96" r="2.6" fill="#5E4630"/>`);
    return `<svg viewBox="0 0 100 124" aria-hidden="true">${parts.join('')}</svg>`;
  }
  parts.push(`<path d="M50 98 C48 ${(98 + stemTop) / 2} 52 ${(98 + stemTop) / 2} 50 ${stemTop}" stroke="#7FA05A" stroke-width="4" stroke-linecap="round" fill="none"/>`);
  for (let i = 0; i < leaves; i++) {
    const t = (i + 1) / (leaves + 1), y = 98 - (98 - stemTop) * t, side = i % 2 ? 1 : -1, sz = 7 + Math.min(5, n / 4);
    parts.push(`<ellipse cx="${50 + side * (sz + 1)}" cy="${y}" rx="${sz}" ry="${sz / 2.3}" transform="rotate(${side * -28} ${50 + side * 2} ${y})" fill="#9DBB74"/>`);
  }
  const offs = [[0, 0], [-17, 15], [17, 13], [-10, -13], [12, -15]];
  for (let f = 0; f < flowers; f++) {
    const cx = 50 + offs[f][0], cy = stemTop + offs[f][1] - (f ? 0 : 3);
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      parts.push(`<circle cx="${(cx + Math.cos(a) * 7.5).toFixed(1)}" cy="${(cy + Math.sin(a) * 7.5).toFixed(1)}" r="5.4" fill="${color}"/>`);
    }
    parts.push(`<circle cx="${cx}" cy="${cy}" r="4.6" fill="#F6DE7A"/>`);
  }
  if (!flowers && n >= 3) parts.push(`<circle cx="50" cy="${stemTop - 3}" r="4" fill="${color}" opacity=".55"/>`); // ניצן
  return `<svg viewBox="0 0 100 124" aria-hidden="true">${parts.join('')}</svg>`;
}

function gardenHtml() {
  try { syncGarden(); } catch (e) { /* ממשיכים בלי */ }
  const c = gardenCounts(), total = Object.values(c).reduce((a, b) => a + b, 0), seen = { ...(S.garden.seen || {}) };
  // מסמנים שהצמחים הוצגו, כדי שהאנימציה תקפוץ פעם אחת בלבד
  if (JSON.stringify(S.garden.seen) !== JSON.stringify(c)) { S.garden.seen = c; save(); }
  const cells = AREAS.map((a) => {
    const n = c[a.id] || 0, grew = n > (seen[a.id] || 0);
    return `<button class="plant${grew ? ' grew' : ''}" data-act="gardenArea" data-a="${a.id}" aria-label="${esc(a.name)}: ${n}">
      ${plantSvg(n, a.color)}<span class="pname">${esc(a.id === 'money' ? 'כסף ותפעול' : a.name)}</span><span class="pcount">${n}</span></button>`;
  }).join('');
  return `<section class="card garden"><div class="garden-h"><b>🌱 הגינה שלי</b><span class="muted small">${total ? `${total} משימות הפכו לעלים` : 'כל משימה שתסמני תצמיח כאן משהו'}</span></div>
    <div class="garden-grid">${cells}</div></section>`;
}

function itemRow(x, opts = {}) {
  if (!x.block) return taskRow(x, opts);
  return `<div class="trow block-row"><button class="drag" data-drag="${x.id}" aria-label="גרירה לשינוי הסדר">⋮⋮</button>
    <button class="tbody" data-act="blockEdit" data-id="${x.id}"><span class="ttl">${esc(x.title)}</span></button>
    <button class="x" data-act="blockDel" data-id="${x.id}" aria-label="מחיקת הבלוק">×</button></div>`;
}
const addBlockLink = (d) => `<button class="link-row tight add-block" data-act="blockAdd" data-d="${d}">+ בלוק</button>`;

function taskRow(x, opts = {}) {
  const a = area(x.area);
  const late = isLate(x);
  const g = goal(x.goalId);
  const meta = [g ? `${a.name}: ${g.title}` : a.name];
  if (opts.showDate && x.date) meta.push(short(x.date));
  if (x.time) meta.push(x.time);
  if (opts.showWeek) meta.push(x.date ? `${DAYS[pd(x.date).getDay()]} ${short(x.date)}` : `שבוע ${weekNum(x.week)} · עוד לא שובץ`);
  if (x.subs.length) meta.push(`${x.subs.filter((s) => s.done).length}/${x.subs.length} צעדים קטנים`);
  if (opts.extra) meta.push(opts.extra);
  return `<div class="trow${x.status === 'done' ? ' done' : ''}${late ? ' late' : ''}">
    ${opts.drag ? `<button class="drag" data-drag="${x.id}" aria-label="גרירה לשינוי הסדר">⋮⋮</button>` : ''}
    <span class="dot" style="background:${a.color}"></span>
    <button class="tbody" data-act="open" data-id="${x.id}">
      <span class="ttl">${esc(x.title)}</span>
      <span class="meta">${late ? '<em>נדחה</em> · ' : ''}${esc(meta.join(' · '))}</span>
    </button>
    <button class="check s-${x.status}" data-act="toggle" data-id="${x.id}" aria-label="${x.status === 'done' ? 'לבטל סימון' : 'סימון כבוצע'}">${x.status === 'done' ? icon('check', 16) : ''}</button>
  </div>`;
}

function nextStep() {
  if (!S.qDone) return { n: 1, title: 'למלא את השאלון', text: t('{עני|ענה} על כמה שאלות בכל תחום, כדי להבין איפה {את עומדת|אתה עומד} היום. אפשר לעצור באמצע ולהמשיך אחר כך, הכל נשמר.'), btn: t('{בואי|בוא} נתחיל'), v: 'quest' };
  if (!S.goals.length && !S.tasks.length) return { n: 2, title: 'לבנות תוכנית עם Claude', text: t('האפליקציה הכינה הודעה עם כל התשובות שלך. {תשלחי|תשלח} אותה ל-Claude, תבנו ביחד תוכנית, ו{תדביקי|תדביק} אותה בחזרה כאן. אני {אסביר לך|אסביר לך} כל צעד.'), btn: 'לשלב הבא', v: 'plan' };
  return null;
}

// ---------- מסכים ----------
function viewWelcome() {
  return `<main class="screen welcome">
    <div class="brand">WEMADEIT</div>
    <h1 class="serif">היי 💛</h1>
    <p class="lead">מי נכנס עכשיו?</p>
    <div class="who">
      <button class="big" style="background:#F4B6D2" data-act="pickUser" data-u="lali">ללי</button>
      <button class="big" style="background:#B9CDEB" data-act="pickUser" data-u="omri">עמרי</button>
    </div>
    <p class="muted small">כל אחד משתמש בטלפון שלו, והמידע נשמר אצלו.</p>
  </main>`;
}

function viewHome() {
  const u = me();
  const td = today();
  const step = nextStep();
  const late = S.tasks.filter(isLate);
  const todays = dayItems(td);
  const todayTasks = todays.filter((x) => !x.block);
  const wk = S.weeks[weekOf(td)] || {};
  const unscheduled = S.tasks.filter((x) => !x.date && x.week === weekOf(td) && x.status !== 'done');
  return `
  <header class="hello">
    <div><span class="muted small">${fmtDay(td)}</span><h1 class="serif">היי ${esc(u.name)}</h1></div>
    <div class="hello-btns">
      ${S.tasks.some((x) => x.status !== 'done') ? `<button class="mini-boost" data-act="go" data-v="boost">⚡ יש לי זמן</button>` : ''}
      <button class="avatar" data-act="go" data-v="me" aria-label="הדף שלי">${esc(u.name[0])}</button>
    </div>
  </header>
  ${gardenHtml()}
  ${endingSeries().length ? `<section class="card ending"><b>🔁 משימות חוזרות שנגמרות</b>
    ${endingSeries().map((e) => `<div class="end-row"><div class="end-txt"><span class="ttl">${esc(cleanBase(e.tpl))}</span><span class="meta">${esc(e.tpl.rep)} · ${e.last < today() ? 'נגמרה' : 'נגמרת'} ב-${short(e.last)}</span></div>
      <div class="end-btns"><button class="add" data-act="seriesExtend" data-id="${e.id}">להמשיך ${REPEAT_DAYS} יום</button><button data-act="seriesEndOk" data-id="${e.id}">שתיגמר</button></div></div>`).join('')}
    ${endingSeries().length > 1 ? `<button class="pill dark wide" data-act="seriesExtendAll">להמשיך את כולן ${REPEAT_DAYS} יום</button>` : ''}
  </section>` : ''}
  ${!isStandalone() ? `<div class="card hint"><b>טיפ חשוב:</b> ${t('{תוסיפי|תוסיף}')} את האפליקציה למסך הבית, ו${t('{תפתחי|תפתח}')} אותה רק משם, כדי שהכל יישמר. בספארי: כפתור השיתוף ${icon('share', 16)} ואז "הוספה למסך הבית".</div>` : ''}
  ${S.tasks.length ? `<button class="pill light wide" data-act="go" data-v="chat">💬 לדבר עם Claude על המשימות</button>` : ''}
  ${step ? `<section class="card next">
    <span class="label">הצעד הבא · שלב ${step.n}</span>
    <h2>${esc(step.title)}</h2>
    <p>${esc(step.text)}</p>
    <button class="pill dark" data-act="go" data-v="${step.v}">${esc(step.btn)}</button>
  </section>` : ''}
  ${late.length ? `<section class="card late-card">
    <span class="label">נדחה קצת</span>
    <p class="big-text">"${esc(late[0].title)}" עבר את הזמן שלו. ${t('{בואי|בוא}')} נפרק אותו לצעד קטן יותר?</p>
    ${late.length > 1 ? `<p class="small">ועוד ${late.length - 1} משימות שנדחו</p>` : ''}
    <button class="pill dark" data-act="open" data-id="${late[0].id}" data-split="1">${t('{בואי|בוא}')} נפרק</button>
  </section>` : ''}
  <div class="sec-head"><h2 class="serif">מה הצעד הבא?</h2><span class="muted small">${todayTasks.length ? `${todayTasks.filter((x) => x.status === 'done').length}/${todayTasks.length} היום` : ''}</span></div>
  ${todays.length ? `<div class="list" data-day="${td}">${todays.map((x) => itemRow(x, { drag: true })).join('')}</div>${addBlockLink(td)}` : `<p class="empty">${S.tasks.length ? 'אין משימות להיום. יום חופשי, או זמן טוב לקדם משהו מהשבוע 🙂' : 'כשתהיה תוכנית, המשימות של היום יופיעו כאן.'}</p>`}
  ${unscheduled.length ? `<button class="link-row" data-act="go" data-v="week">עוד ${unscheduled.length} משימות השבוע שעוד לא שובצו ←</button>` : ''}`;
}

// משימה חוזרת (או אחת שתוכננה לכמה ימים) שפוספסה כמה פעמים מופיעה פעם אחת, האחרונה, עם מספר הפעמים
function lateGroups(late) {
  const seen = {};
  late.forEach((x) => { const k = x.series || x.group || x.id; (seen[k] = seen[k] || []).push(x); });
  return Object.values(seen);
}
// ליד כל אחת: ✕ לוותר (כבר לא יכולה לקרות), או לתזמן מחדש
function lateRows(groups) {
  return groups.map((g) => {
    const x = g[g.length - 1], ids = g.map((y) => y.id).join(',');
    const open = ui.lateRe === x.id;
    return `<div class="late-item">${taskRow(x, { showDate: true, extra: g.length > 1 ? `פוספס ${g.length} פעמים` : '' })}
      <div class="late-acts"><button data-act="lateSkip" data-ids="${ids}">✕ לוותר</button><button class="${open ? 'on' : ''}" data-act="lateRe" data-id="${x.id}">🗓️ לתזמן מחדש</button></div>
      ${open ? `<div class="quick">${[['today', 'היום'], ['tomorrow', 'מחר'], ['after', 'מחרתיים'], ['nextweek', 'לשבוע הבא']].map(([k, l]) => `<button data-act="lateMove" data-ids="${ids}" data-to="${k}">${l}</button>`).join('')}
        <button data-act="open" data-id="${x.id}">תאריך אחר</button></div>` : ''}
    </div>`;
  }).join('');
}

function viewWeek() {
  const w = V.w || weekOf(today());
  const wk = S.weeks[w] || {};
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(w, i));
  const uns = S.tasks.filter((x) => !x.date && x.week === w && x.status !== 'done');
  // בשבוע הנוכחי מתחילים מהיום, ומעל הלו"ז מה שלא הושלם בזמן
  const past = w === weekOf(today()) ? days.filter((d) => d < today()) : [];
  const late = w === weekOf(today()) ? S.tasks.filter(isLate).sort((a, b) => (a.date || a.week).localeCompare(b.date || b.week)) : [];
  const dayBlock = (d) => {
    const list = dayItems(d);
    return `<div class="day${d === today() ? ' is-today' : ''}"><div class="day-h"><b>${DAYS[pd(d).getDay()]}</b> <span>${short(d)}</span>${addBlockLink(d)}</div>
    ${list.length ? `<div class="list" data-day="${d}">${list.map((x) => itemRow(x, { drag: true })).join('')}</div>` : '<p class="muted small pad">-</p>'}</div>`;
  };
  const inWeek = S.tasks.filter((x) => x.date && x.date >= w && x.date <= addDays(w, 6));
  return `
  <div class="sec-head"><h1 class="serif">לוח זמנים</h1></div>
  ${calSwitch('week')}
  <div class="stepper">
    <button class="round" data-act="week" data-w="${addDays(w, -7)}" aria-label="שבוע קודם">${icon('back', 20)}</button>
    <span><b>${weekRange(w)}</b>${w === weekOf(today()) ? '<small>השבוע</small>' : ''}</span>
    <button class="round" data-act="week" data-w="${addDays(w, 7)}" aria-label="שבוע הבא">${icon('next', 20)}</button>
  </div>
  ${late.length ? `<section class="late-sec"><div class="day-h"><b>לא הושלמו בזמן</b> <span>${lateGroups(late).length}</span></div><div class="list">${lateRows(lateGroups(late))}</div></section>` : ''}
  ${days.filter((d) => !past.includes(d)).map(dayBlock).join('')}
  ${uns.length ? `<div class="day"><div class="day-h"><b>עוד לא שובץ</b></div><div class="list">${uns.map((x) => taskRow(x)).join('')}</div></div>` : ''}`;
}

function viewMonth() {
  const m = V.m || today().slice(0, 7);
  const [y, mo] = m.split('-').map(Number);
  const first = `${m}-01`;
  const daysIn = new Date(y, mo, 0).getDate();
  const sel = V.d && V.d.startsWith(m) ? V.d : (today().startsWith(m) ? today() : first);
  const prev = ds(new Date(y, mo - 2, 1)).slice(0, 7), next = ds(new Date(y, mo, 1)).slice(0, 7);
  const cells = [];
  for (let i = 0; i < pd(first).getDay(); i++) cells.push('<span></span>');
  const monthTasks = S.tasks.filter((x) => x.date && x.date.startsWith(m));
  for (let d = 1; d <= daysIn; d++) {
    const day = `${m}-${pad(d)}`;
    const list = monthTasks.filter((x) => x.date === day);
    cells.push(`<button class="cell${day === sel ? ' sel' : ''}${day === today() ? ' tdy' : ''}" data-act="day" data-d="${day}"><span>${d}</span><i>${list.slice(0, 3).map((x) => `<s style="background:${x.status === 'done' ? '#1C1B19' : area(x.area).color}"></s>`).join('')}</i></button>`);
  }
  const selList = dayItems(sel);
  const monthAll = S.tasks.filter((x) => (x.date || x.week).startsWith(m));
  return `
  <div class="sec-head"><h1 class="serif">לוח זמנים</h1></div>
  ${calSwitch('month')}
  <div class="stepper">
    <button class="round" data-act="month" data-m="${prev}" aria-label="חודש קודם">${icon('back', 20)}</button>
    <span><b>${MONTHS[mo - 1]} ${y}</b>${monthAll.length ? `<small>${pct(monthAll)}% בוצע</small>` : ''}</span>
    <button class="round" data-act="month" data-m="${next}" aria-label="חודש הבא">${icon('next', 20)}</button>
  </div>
  <div class="cal">${DAY_LETTERS.map((d) => `<span class="dow">${d}'</span>`).join('')}${cells.join('')}</div>
  <h2 class="serif sm">${fmtDay(sel)}</h2>
  ${selList.length ? `<div class="list" data-day="${sel}">${selList.map((x) => itemRow(x, { drag: true })).join('')}</div>` : '<p class="empty">אין משימות ביום הזה.</p>'}
  ${addBlockLink(sel)}`;
}

// מספר השבוע בתוכנית (שבוע 1 = השבוע שבו נבנתה התוכנית)
function weekNum(w) {
  const first = (S.planWeeks && S.planWeeks[0]) || weekOf(today());
  return Math.round((pd(w) - pd(first)) / (7 * 864e5)) + 1;
}

// אילו חלקים מקופלים פתוחים, כדי שלא ייסגרו כשהמסך מתרענן
const openState = {};
const openAttr = (key, def) => `data-key="${key}"${(key in openState ? openState[key] : def) ? ' open' : ''}`;

let boostArea = 'all';
let boostSeed = 1;

const TIMES = [['short', '⏱️', '10 דקות'], ['mid', '☕', 'חצי שעה'], ['long', '🔥', 'שעה ומעלה']];

// מה כדאי לעשות עכשיו: משימות וצעדים קטנים, מדורגים לפי דחיפות והזמן שיש
function suggestions(time) {
  const td = today(), cw = weekOf(td);
  const hash = (str) => { let h = boostSeed; for (const c of str) h = (h * 31 + c.charCodeAt(0)) % 9973; return h % 10; };
  const items = [];
  // אימונים לא מציעים כאן: הם קורים לפי הלו"ז, לא כשיש רגע פנוי
  const workout = (x) => /אימון|הליכה|ריצה|פילאטיס|יוגה|כושר|ספורט|שחייה|אופניים|תנועה/.test(`${x.title} ${(goal(x.goalId) || {}).title || ''}`);
  S.tasks.filter((x) => x.status !== 'done' && !workout(x) && (boostArea === 'all' || x.area === boostArea)).forEach((x) => {
    const w = weekOf(x.date || x.week);
    let base, why;
    if (isLate(x)) { base = 50; why = t('נדחה קצת. {בואי|בוא} נסגור את זה, זה ישחרר 💪'); }
    else if (x.date === td) { base = 40; why = 'מתוכנן להיום'; }
    else if (w === cw) { base = 25; why = 'מהשבוע הזה'; }
    else { base = 5 - Math.min(4, Math.round((pd(w) - pd(cw)) / (7 * 864e5))); why = `להקדים משבוע ${weekNum(w)}, וככה השבוע ההוא יהיה רגוע יותר`; }
    const subs = x.subs.filter((y) => !y.done);
    subs.forEach((y, k) => items.push({ x, s: y, score: base + (time === 'short' ? 30 : time === 'mid' ? 10 : -5) - k * 3 + hash(y.id),
      why: `${why}. צעד קטן, ${time === 'short' ? 'בדיוק ל-10 דקות' : 'אפשר להתחיל ממנו'}` }));
    if (time === 'short' && subs.length) return; // בזמן קצר מציעים את הצעד הקטן ולא את כל המשימה
    // משימה שכתוב בה כמה דקות היא לוקחת, ולא נכנסת בזמן שיש
    const mins = Number((x.title.match(/(\d+)\s*דקות/) || [])[1] || 0);
    const tooLong = (time === 'short' && mins > 10) || (time === 'mid' && mins > 30);
    items.push({ x, score: base + (time === 'long' ? 15 : time === 'short' ? -10 : 0) + hash(x.id) - (tooLong ? 60 : 0), why });
  });
  return items.sort((a, b) => b.score - a.score);
}

function viewBoost() {
  const chips = `<div class="chips">
    <button class="${boostArea === 'all' ? 'on' : ''}" data-act="boostArea" data-a="all">הכל</button>
    ${AREAS.map((a) => `<button class="${boostArea === a.id ? 'on' : ''}" data-act="boostArea" data-a="${a.id}"><span class="cdot" style="background:${a.color}"></span>${a.name}</button>`).join('')}
  </div>`;
  if (!V.time) {
    return `${topBack()}
    <h1 class="serif">⚡ יאללה, מתקדמים!</h1>
    <p class="lead">${t('כמה זמן יש לך עכשיו? אני {אציע לך|אציע לך} משהו שמתאים בדיוק.')}</p>
    <div class="times">${TIMES.map(([k, e, l]) => `<button data-act="boostTime" data-time="${k}"><span>${e}</span>${l}</button>`).join('')}</div>
    <p class="muted small">${t('רוצה להתמקד בתחום מסוים? (לא חובה)')}</p>
    ${chips}`;
  }
  const list = suggestions(V.time);
  const i = list.length ? (V.i || 0) % list.length : 0;
  const cur = list[i];
  const label = TIMES.find((x) => x[0] === V.time);
  if (!cur) {
    return `${topBack()}<h1 class="serif">⚡ יאללה, מתקדמים!</h1>
    <p class="empty">${boostArea === 'all' ? 'אין משימות פתוחות. וואו! 🎉' : 'אין משימות פתוחות בתחום הזה 🎉'}</p>${chips}`;
  }
  const a = area(cur.x.area);
  const next = [1, 2, 3].map((k) => list[(i + k) % list.length]).filter((y, k, arr) => list.length > k + 1 && y !== cur && arr.indexOf(y) === k);
  return `${topBack()}
  <h1 class="serif">⚡ הצעה בשבילך</h1>
  <button class="link-row tight" data-act="boostReset">יש לי ${label[2]} ${label[1]} · לשנות</button>
  <div class="card suggest" style="border-color:${a.color}">
    <span class="chip" style="background:${a.color}">${a.icon} ${a.name}</span>
    ${goal(cur.x.goalId) ? `<span class="goal-line">🎯 ${esc(goal(cur.x.goalId).title)}</span>` : ''}
    ${cur.s ? `<span class="muted small">צעד קטן מתוך: ${esc(cur.x.title)}</span><h2 class="serif">${esc(cur.s.title)}</h2>` : `<h2 class="serif">${esc(cur.x.title)}</h2>`}
    <p class="why-line">💡 ${esc(cur.why)}</p>
    ${!cur.s && cur.x.subs.some((y) => !y.done) ? `<p class="small muted">יש בה ${cur.x.subs.filter((y) => !y.done).length} צעדים קטנים</p>` : ''}
    <button class="pill dark wide" data-act="boostGo" data-id="${cur.x.id}">${t('יאללה, {עושה|עושה} את זה עכשיו')} ⚡</button>
    <div class="row-btns">
      <button class="pill light" data-act="boostDone" data-id="${cur.x.id}" data-sid="${cur.s ? cur.s.id : ''}">✓ כבר ${t('{עשיתי|עשיתי}')}</button>
      <button class="pill light" data-act="boostNext" data-i="${i + 1}">משהו אחר ←</button>
    </div>
  </div>
  ${next.length ? `<h3 class="sm-head">עוד רעיונות</h3><div class="list">${next.map((y) => `<button class="idea" data-act="boostNext" data-i="${list.indexOf(y)}"><span class="dot" style="background:${area(y.x.area).color}"></span><span>${esc(y.s ? y.s.title : y.x.title)}<small>${y.s ? `צעד קטן מתוך: ${esc(y.x.title)}` : esc((goal(y.x.goalId) || {}).title || area(y.x.area).name)}</small></span></button>`).join('')}</div>` : ''}
  ${chips}`;
}

// חיפוש בכל המשימות: פתוחות, שבוצעו ומוקפאות. מחפשים בשם, בצעדים הקטנים, במטרה ובתחום
const norm = (str) => String(str || '').toLowerCase().replace(/["'״׳`\-–—]/g, '').replace(/\s+/g, ' ').trim();
function findTasks(q) {
  const words = norm(q).split(' ').filter(Boolean);
  if (!words.length) return [];
  const hay = (x) => norm([x.title, x.base, area(x.area).name, (goal(x.goalId) || {}).title, ...(x.subs || []).map((y) => y.title)].join(' '));
  const hits = [...S.tasks, ...S.frozen].filter((x) => { const h = hay(x); return words.every((w) => h.includes(w)); });
  // משימה חוזרת או של כמה ימים: שורה אחת, עם המופע הפתוח הבא (או שנדחה, אם אין הבא)
  const groups = {};
  hits.forEach((x) => { const k = x.series || x.group || x.id; (groups[k] = groups[k] || []).push(x); });
  return Object.values(groups).map((g) => {
    const open = g.filter((x) => x.status !== 'done').sort((a, b) => (a.date || a.week).localeCompare(b.date || b.week));
    const next = open.find((x) => (x.date || addDays(x.week, 6)) >= today());
    return { x: next || open[0] || g[g.length - 1], n: g.length };
  });
}
function resultRow({ x, n }) {
  if (x.frozen) {
    return `<div class="trow"><span class="dot" style="background:${area(x.area).color}"></span><div class="tbody"><span class="ttl">❄️ ${esc(x.title)}</span>
      <span class="meta">מוקפא ל-2027 · ${esc(area(x.area).name)}</span></div></div>`;
  }
  return taskRow(x, { showWeek: true, extra: n > 1 ? `${n} פעמים` : '' });
}
function searchHtml(q) {
  if (norm(q).length < 2) return '';
  const res = findTasks(q);
  const add = `<button class="pill light" data-act="go" data-v="add" data-title="${esc(q.trim())}">+ להוסיף "${esc(q.trim())}" כמשימה חדשה</button>`;
  if (!res.length) return `<div class="card search-empty"><b>לא נמצאה משימה כזו</b><p class="muted small">${t('כנראה עוד לא {הכנסת|הכנסת} אותה.')}</p>${add}</div>`;
  return `<p class="muted small">נמצאו ${res.length}</p><div class="list">${res.map(resultRow).join('')}</div>`;
}
// כשמקלידים שם של משימה חדשה: יש כבר משהו דומה?
function dupHtml(title) {
  if (norm(title).length < 3) return '';
  const res = findTasks(title).slice(0, 3);
  if (!res.length) return '';
  const when = (x) => (x.frozen ? 'מוקפא ל-2027' : x.status === 'done' ? 'בוצע' : x.date ? fmtDay(x.date) : `שבוע ${weekRange(x.week)}`);
  return `<div class="dup"><b>🔎 כבר יש משימות דומות:</b>${res.map(({ x }) => `<span>${esc(x.title)} <em>· ${esc(when(x))}</em></span>`).join('')}</div>`;
}

function viewBank() {
  const { by, a: f } = bankView;
  const shown = AREAS.filter((a) => f === 'all' || a.id === f);
  const tasks = S.tasks.filter((x) => f === 'all' || x.area === f);
  const sortT = (a, b) => (a.date || a.week).localeCompare(b.date || b.week) || a.id.localeCompare(b.id, undefined, { numeric: true });
  const chips = `<div class="chips">
    <button class="${f === 'all' ? 'on' : ''}" data-act="bank" data-by="${by}" data-a="all">הכל</button>
    ${AREAS.map((a) => `<button class="${f === a.id ? 'on' : ''}" data-act="bank" data-by="${by}" data-a="${a.id}"><span class="cdot" style="background:${a.color}"></span>${a.name}</button>`).join('')}
  </div>`;
  let body = '';
  if (!S.tasks.length) {
    body = `<p class="empty">${t('כאן יופיע כל הפירוק: כל תחום, כל מטרה וכל המשימות. זה יתמלא אחרי ש{תבני|תבנה} את התוכנית עם Claude.')}</p>
      ${S.qDone ? `<button class="pill dark" data-act="go" data-v="plan">לבנות תוכנית</button>` : `<button class="pill dark" data-act="go" data-v="quest">${t('{בואי|בוא} נתחיל מהשאלון')}</button>`}`;
  } else if (by === 'area') {
    body = shown.map((a) => {
      const at = tasks.filter((x) => x.area === a.id);
      if (!at.length) return '';
      const goals = S.goals.filter((g) => g.area === a.id);
      const loose = at.filter((x) => !goal(x.goalId));
      const block = (title, why, list, id) => `<details class="goal" ${openAttr(`g-${a.id}-${id || 'x'}`, f !== 'all')}>
        <summary><div class="gs"><b>${esc(title)}</b><span class="muted small">${list.filter((x) => x.status === 'done').length} מתוך ${list.length} משימות</span>
        <div class="bar"><div style="width:${pct(list)}%;background:${a.color}"></div></div></div></summary>
        ${why ? `<p class="why">למה: ${esc(why)}</p>` : ''}
        <div class="list">${list.sort(sortT).map((x) => taskRow(x, { showWeek: true })).join('')}</div>
        ${id ? `<div class="goal-actions"><button class="link-row" data-act="addTo" data-g="${id}">+ משימה</button><button class="link-row" data-act="go" data-v="goal27" data-g="${id}">+ כמה משימות</button><button class="link-row" data-act="freezeGoal" data-g="${id}">❄️ להקפיא ל-2027</button></div>` : ''}
      </details>`;
      return `<section class="abank"><div class="ahead"><span class="adot" style="background:${a.color}">${a.icon}</span><h2>${a.name}</h2><span class="apct">${pct(at)}%</span></div>
        ${goals.filter((g) => at.some((x) => x.goalId === g.id)).map((g) => block(g.title, g.why, at.filter((x) => x.goalId === g.id), g.id)).join('')}
        ${loose.length ? block('משימות נוספות', '', loose) : ''}
        <button class="link-row tight" data-act="freezeGoal" data-a="${a.id}">❄️ להקפיא את כל ${a.name} ל-2027</button></section>`;
    }).join('');
  } else {
    const weeks = [...new Set(tasks.map((x) => weekOf(x.date || x.week)))].sort();
    body = weeks.map((w) => {
      const list = tasks.filter((x) => weekOf(x.date || x.week) === w).sort(sortT);
      return `<details class="goal" ${openAttr(`w-${w}`, w === weekOf(today()))}><summary><div class="day-h"><b>שבוע ${weekNum(w)}</b> <span>${weekRange(w)}</span>${w === weekOf(today()) ? ' <span class="chip">השבוע</span>' : ''}<span class="muted small" style="margin-inline-start:auto">${list.filter((x) => x.status === 'done').length}/${list.length}</span></div></summary>
        <div class="list">${list.map((x) => taskRow(x, { showWeek: true })).join('')}</div></details>`;
    }).join('');
  }
  return `
  <div class="sec-head"><h1 class="serif">בנק משימות</h1><span class="muted small">${S.tasks.length ? `${S.tasks.filter((x) => x.status === 'done').length}/${S.tasks.length} בוצעו` : ''}</span></div>
  <p class="muted">כל מה שצריך לעשות, במקום אחד.</p>
  <input id="bankq" class="search" type="search" placeholder="🔍 חיפוש משימה" value="${esc(bankView.q || '')}" data-in="bankq" aria-label="חיפוש משימה">
  <div id="bank-results">${searchHtml(bankView.q)}</div>
  <button class="pill light wide" data-act="newProject">📁 + פרויקט חדש</button>
  <div id="bank-rest" class="stack"${(bankView.q || '').trim().length > 1 ? ' hidden' : ''}>
  <div class="seg"><button class="${by === 'area' ? 'on' : ''}" data-act="bank" data-by="area" data-a="${f}">לפי תחום ומטרה</button><button class="${by === 'week' ? 'on' : ''}" data-act="bank" data-by="week" data-a="${f}">לפי שבועות</button></div>
  ${S.tasks.length ? chips : ''}
  ${body}
  ${frozenSection()}
  </div>`;
}

function freezeTasks(list) {
  const ids = new Set(list.map((x) => x.id));
  S.tasks = S.tasks.filter((x) => !ids.has(x.id));
  list.forEach((x) => { x.frozen = true; S.frozen.push(x); });
  save();
}

// המקפיא: מה שנדחה ל-2027, מסודר לפי תחום ומטרה, עם אפשרות להפשיר
// 2027: מטרות לשנה הבאה, ומשימות שהוקפאו. הכל שמור בצד, לא נספר ולא מופיע בלו"ז
const is2027 = (g) => g && g.year === 2027;
function frozenSection() {
  const goals27 = S.goals.filter(is2027);
  const areasIn = AREAS.filter((a) => S.frozen.some((x) => x.area === a.id) || goals27.some((g) => g.area === a.id));
  const byArea = areasIn.map((a) => {
    const list = S.frozen.filter((x) => x.area === a.id);
    const keys = [...new Set([...goals27.filter((g) => g.area === a.id).map((g) => g.id), ...list.map((x) => x.goalId || '')])];
    return `<div class="fz-area"><div class="fz-head"><b>${a.icon} ${a.name}</b>${list.length ? `<button class="link-row tight" data-act="unfreeze" data-a="${a.id}">☀️ להפשיר הכל</button>` : ''}</div>
      ${keys.map((k) => {
        const g = goal(k), items = list.filter((x) => (x.goalId || '') === k);
        // משימה שחוזרת ("אימון (1/3)", או סדרה) מופיעה פעם אחת, עם מספר הפעמים
        const counts = {};
        items.forEach((x) => { const n = (x.series ? x.base || x.title : x.title).replace(/\s*\(\d+\/\d+\)$/, ''); counts[n] = (counts[n] || 0) + 1; });
        return `<div class="fz-goal">${g ? `<div class="fz-head"><span>🎯 ${esc(g.title)}</span>
            ${items.length ? `<button class="link-row tight" data-act="unfreeze" data-g="${g.id}">${is2027(g) ? '☀️ להתחיל כבר עכשיו' : 'להפשיר'}</button>` : ''}</div>${g.why ? `<p class="muted small">${esc(g.why)}</p>` : ''}` : ''}
          ${items.length ? `<ul>${Object.entries(counts).map(([n, c]) => `<li>${esc(n)}${c > 1 ? ` <span class="muted">×${c}</span>` : ''}</li>`).join('')}</ul>` : ''}
          ${g ? `<div class="goal-actions"><button class="link-row tight" data-act="go" data-v="goal27" data-g="${g.id}">+ משימות</button>${is2027(g) ? `<button class="link-row tight" data-act="delGoal27" data-g="${g.id}">🗑️ למחוק</button>` : ''}</div>` : ''}</div>`;
      }).join('')}</div>`;
  }).join('');
  const parts = [goals27.length ? `${goals27.length} מטרות` : '', S.frozen.length ? `${S.frozen.length} משימות מוקפאות` : ''].filter(Boolean).join(' · ');
  return `<details class="card frozen" ${openAttr('frozen', false)}><summary><b>🗓️ 2027</b><span class="muted small">${parts || 'מטרות לשנה הבאה, ומה שהקפאת. לא נספר באחוזים.'}</span></summary>
    ${byArea}<button class="pill light" data-act="go" data-v="goal27">+ מטרה חדשה ל-2027</button></details>`;
}

// הוספת מטרה ל-2027 (או משימות למטרה קיימת), עם משימות בשורות
// מטרה או פרויקט עם משימות: לשנה הזו (V.now), או ל-2027
function viewGoal27() {
  const g = goal(V.g);
  const now = V.now || (g && !is2027(g));
  return `${topBack('חזרה', 'bank')}
  <h1 class="serif">${g ? `🎯 ${esc(g.title)}` : now ? '📁 פרויקט חדש' : '🗓️ מטרה ל-2027'}</h1>
  <p class="lead">${now ? t('פרויקט הוא מטרה עם משימות. לכל משימה {תתני|תתן} יום משלה, והפרויקט יראה כמה {התקדמת|התקדמת}.') : t('נשמר בצד לשנה הבאה: לא מופיע בלו"ז ולא נספר באחוזים. {כשתרצי|כשתרצה}, {מפשירים|מפשירים} והמשימות חוזרות.')}</p>
  ${g ? '' : `<div class="field"><label for="g27title">${now ? 'שם הפרויקט' : 'מה המטרה?'}</label><input id="g27title" type="text" data-autofocus></div>
  <div class="field"><label for="g27area">תחום</label><select id="g27area">${AREAS.map((a) => `<option value="${a.id}">${a.icon} ${a.name}</option>`).join('')}</select></div>
  <div class="field"><label for="g27why">למה זה חשוב לי? (לא חובה)</label><input id="g27why" type="text"></div>`}
  <div class="field"><label for="g27tasks">משימות (שורה לכל משימה)</label><textarea id="g27tasks" rows="6" placeholder="לבחור נושא&#10;לכתוב תוכן&#10;לצלם&#10;להשיק"></textarea></div>
  ${now ? `<div class="field"><label for="g27week">לאיזה שבוע?</label><select id="g27week">${planWeeks().map((w) => `<option value="${w}">${w === weekOf(today()) ? 'השבוע' : `שבוע ${weekNum(w)}`} · ${weekRange(w)}</option>`).join('')}</select>
    <p class="muted small">אפשר לתת לכל משימה יום משלה אחר כך, בתוך המשימה.</p></div>` : ''}
  <button class="pill dark wide" data-act="saveGoal27"${g ? ` data-g="${g.id}"` : ''}${now ? ' data-now="1"' : ''}>שמירה</button>`;
}


function viewMe() {
  const u = me();
  return `
  <header class="hello"><div><h1 class="serif">${esc(u.name)}</h1><span class="muted small">איפה אני עומד${u.g === 'f' ? 'ת' : ''} בכל תחום</span></div></header>
  <div class="list areas">
  ${AREAS.map((a) => {
    const list = S.tasks.filter((x) => x.area === a.id);
    const p = pct(list);
    const sc = S.answers[a.id] && S.answers[a.id].score;
    const goals = S.goals.filter((g) => g.area === a.id && list.some((x) => x.goalId === g.id)); // מטרה מוקפאת לא נספרת
    return `<div class="arow"><span class="adot" style="background:${a.color}">${a.icon}</span><div class="agrow"><b>${a.name}</b>
      <div class="bar"><div style="width:${p}%;background:${a.color}"></div></div>
      <span class="muted small">${list.length ? `${list.filter((x) => x.status === 'done').length} מתוך ${list.length} משימות` : S.frozen.some((x) => x.area === a.id) ? '❄️ מוקפא ל-2027' : 'עוד אין משימות'}${sc ? ` · ציון בהתחלה: ${sc}/10` : ''}</span>
      ${goals.length ? `<ul class="goals">${goals.map((g) => `<li>${esc(g.title)} <span class="muted">(${pct(S.tasks.filter((x) => x.goalId === g.id))}%)</span></li>`).join('')}</ul>` : ''}
      </div><span class="apct">${p}%</span></div>`;
  }).join('')}
  </div>
  <div class="stack">
    <button class="pill light wide" data-act="go" data-v="quest">${S.qDone ? 'לעבור שוב על השאלון' : 'להמשיך את השאלון'}</button>
    ${S.qDone ? '<button class="pill light wide" data-act="go" data-v="plan">לבנות את התוכנית מחדש עם Claude</button>' : ''}
    <button class="pill light wide" data-act="go" data-v="backup">גיבוי ושחזור</button>
  </div>
  <p class="muted small center">גרסה: ${VERSION}</p>
  <button class="pill light wide" data-act="update">🔄 בדיקת עדכון</button>`;
}

function viewQuest() {
  const parts = [...AREAS, SCHEDULE];
  const i = Math.min(V.i || 0, parts.length - 1);
  const a = parts[i];
  const ans = S.answers[a.id] || {};
  return `
  ${topBack('יציאה מהשאלון')}
  <div class="qprog">${parts.map((_, k) => `<s class="${k < i ? 'done' : k === i ? 'on' : ''}"></s>`).join('')}</div>
  <span class="muted small">חלק ${i + 1} מתוך ${parts.length}</span>
  <h1 class="serif">${a.icon} ${a.name}</h1>
  ${a.score ? `<div class="field"><label>${t('כמה {את מרוצה|אתה מרוצה} מהמצב היום?')}</label>
    <div class="scores">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button class="sc${ans.score === n ? ' on' : ''}" data-act="score" data-a="${a.id}" data-n="${n}" aria-label="ציון ${n}">${n}</button>`).join('')}</div>
    <div class="scale muted small"><span>בכלל לא</span><span>מאוד</span></div></div>` : ''}
  ${a.q.map((q, k) => `<div class="field"><label for="q${k}">${esc(t(q))}</label><textarea id="q${k}" rows="3" data-in="ans" data-a="${a.id}" data-k="${k}">${esc((ans.a && ans.a[k]) || '')}</textarea></div>`).join('')}
  <div class="row-btns">
    ${i > 0 ? `<button class="pill light" data-act="quest" data-i="${i - 1}">הקודם</button>` : '<span></span>'}
    ${i < parts.length - 1 ? `<button class="pill dark" data-act="quest" data-i="${i + 1}">הבא</button>` : `<button class="pill dark" data-act="questDone">${t('סיימתי!')}</button>`}
  </div>`;
}

function handoff(steps) {
  return `<ol class="steps">${steps.map((s, i) => `<li class="card step"><span class="num">${i + 1}</span><div><h3>${s.title}</h3>${s.body}</div></li>`).join('')}</ol>`;
}
const sendButtons = (kind) => `<div class="btn-row">
  <button class="pill dark" data-act="copy" data-kind="${kind}">${icon('copy', 18)} העתקה</button>
  ${navigator.share ? `<button class="pill light" data-act="share" data-kind="${kind}">${icon('share', 18)} שליחה</button>` : ''}
</div>`;
const openClaude = `<a class="pill light" href="https://claude.ai/new" target="_blank" rel="noopener">${icon('out', 18)} לפתוח את Claude</a>`;

function viewPlan() {
  if (ui.plan) {
    const p = ui.plan;
    return `${topBack()}
    <h1 class="serif">כמעט שם!</h1>
    <p class="lead">${t('זו התוכנית ש-Claude הכין. {תעברי|תעבור} עליה, ואם הכל נכון {תאשרי|תאשר}.')}</p>
    ${AREAS.map((a) => {
      const gs = (p.goals || []).filter((g) => areaId(g.area) === a.id);
      if (!gs.length) return '';
      return `<div class="card"><h3>${a.icon} ${a.name}</h3><ul class="goals">${gs.map((g) => {
        const ts = (p.tasks || []).filter((x) => x.goal === g.id);
        return `<li><b>${esc(g.title)}</b><br><span class="muted small">${ts.length} משימות: ${esc(ts.slice(0, 3).map((x) => x.title).join(', '))}${ts.length > 3 ? '...' : ''}</span></li>`;
      }).join('')}</ul></div>`;
    }).join('')}
    ${S.tasks.some((x) => !x.manual) ? '<p class="warn">שימו לב: זה יחליף את התוכנית הקודמת.</p>' : ''}
    <div class="row-btns"><button class="pill light" data-act="planCancel">לא, לחזור</button><button class="pill dark" data-act="planOk">${t('{מאשרת|מאשר}, להכניס!')}</button></div>`;
  }
  return `${topBack()}
  <span class="label">הצעד הבא · שלב 2</span>
  <h1 class="serif">בונים תוכנית עם Claude</h1>
  <p class="lead">${t('זה לוקח בערך 15 דקות של שיחה. {תעשי|תעשה} את זה כש{יש לך|יש לך} רגע שקט.')}</p>
  ${handoff([
    { title: t('{תעתיקי|תעתיק} את ההודעה'), body: `<p>${t('בהודעה יש את כל התשובות שלך מהשאלון, והסבר ל-Claude מה לעשות.')}</p>${sendButtons('plan')}` },
    { title: t('{תפתחי|תפתח} את Claude ו{תדביקי|תדביק}'), body: `<p>${t('{פתחי|פתח} שיחה חדשה, {לחצי לחיצה ארוכה|לחץ לחיצה ארוכה} על שורת הכתיבה ו{בחרי|בחר} "הדבקה". Claude יעבוד איתך ב-4 שלבים: תמונת מצב, מטרות, פירוק למשימות ותוכנית סופית. אחרי כל שלב הוא יעצור ויחכה לך. אפשר לתקן אותו כמה שרוצים, ובסוף {תכתבי "מאשרת"|תכתוב "מאשר"}.')}</p>${openClaude}` },
    { title: t('{תעתיקי|תעתיק} את התוכנית בחזרה'), body: `<p>${t('בסוף Claude ייתן קוד בתוך מסגרת. {לחצי|לחץ} על כפתור ההעתקה שלו ({הדביקי|הדבק}) כאן:')}</p>
      <textarea rows="5" data-in="paste" placeholder="${t('{הדביקי|הדבק} כאן את מה ש-Claude נתן')}">${esc(ui.paste || '')}</textarea>
      ${ui.err ? `<p class="warn">${esc(ui.err)}</p>` : ''}
      <button class="pill dark" data-act="planCheck">לבדוק את התוכנית</button>` },
  ])}`;
}

function viewTask() {
  const x = task(V.id);
  if (!x) return `${topBack()}<p class="empty">המשימה לא נמצאה.</p>`;
  const a = area(x.area), g = goal(x.goalId);
  const late = isLate(x);
  const quick = [['today', 'היום'], ['tomorrow', 'מחר'], ['nextweek', 'לשבוע הבא'], ['none', 'בלי תאריך']];
  const weeks = [...new Set([...(S.planWeeks || []), ...planWeeks(), x.week])].filter((w) => w >= weekOf(today()) || w === x.week).sort();
  if (ui.edit) {
    return `${topBack('חזרה', V.from || 'home', V.fromW)}
    <h1 class="serif">עריכת המשימה</h1>
    <div class="field"><label for="etitle">מה עושים?</label><input id="etitle" type="text" value="${esc(x.series ? x.base : x.title)}"></div>
    <div class="field"><label for="earea">תחום</label><select id="earea">${AREAS.map((y) => `<option value="${y.id}"${y.id === x.area ? ' selected' : ''}>${y.icon} ${y.name}</option>`).join('')}</select></div>
    ${S.goals.length ? `<div class="field"><label for="egoal">מטרה</label><select id="egoal"><option value="">בלי</option>${S.goals.map((y) => `<option value="${y.id}"${y.id === x.goalId ? ' selected' : ''}>${esc(area(y.area).name)}: ${esc(y.title)}</option>`).join('')}</select></div>` : ''}
    ${x.series ? `<label class="toggle"><input id="eall" type="checkbox" checked> לשנות גם בכל החזרות הבאות 🔁</label>` : ''}
    <div class="row-btns"><button class="pill light" data-act="editCancel">ביטול</button><button class="pill dark" data-act="editSave">שמירה</button></div>
    <button class="pill light wide danger" data-act="delTask">${x.series ? 'למחוק רק את המשימה הזו' : 'מחיקת המשימה'}</button>
    ${x.series ? '<button class="pill light wide danger" data-act="delSeries">למחוק אותה ואת כל החזרות הבאות</button>' : ''}`;
  }
  return `${topBack('חזרה', V.from || 'home', V.fromW)}
  <div class="card hero" style="background:${a.color}">
    <span class="chip light">${a.icon} ${a.name}</span>
    <h1 class="serif task-title">${esc(x.title)}</h1>
    ${g ? `<span class="small">מטרה: ${esc(g.title)}</span>` : ''}
    <span class="when">📅 ${esc(whenText(x))}</span>
    ${x.rep ? `<span class="small">🔁 חוזרת: ${esc(x.rep)} · ${endsText(x)}</span>` : ''}
    <div class="btn-row"><button class="pill white" data-act="edit">✏️ עריכה</button></div>
  </div>
  ${late ? `<div class="card late-card"><b>המשימה הזו נדחתה, וזה בסדר.</b><p>${t('אפשר להזיז אותה למטה, או לפרק אותה: מה הצעד הכי קטן שאפשר לעשות כבר היום?')}</p></div>` : ''}
  <section class="card move">
    <h3>להזיז את המשימה</h3>
    <div class="quick">${quick.map(([k, l]) => `<button data-act="move" data-to="${k}">${l}</button>`).join('')}</div>
    <div class="two">
      <div class="field"><label for="tdate">תאריך אחר</label><input id="tdate" type="date" value="${x.date || ''}" data-ch="date"></div>
      <div class="field"><label for="ttm">שעה</label><input id="ttm" type="time" value="${x.time || ''}" data-ch="time"></div>
    </div>
    ${!x.date ? `<div class="field"><label for="tweek">או רק לבחור שבוע</label><select id="tweek" data-ch="week">${weeks.map((w) => `<option value="${w}"${w === x.week ? ' selected' : ''}>שבוע ${weekNum(w)} · ${weekRange(w)}${w === weekOf(today()) ? ' (השבוע)' : ''}</option>`).join('')}</select></div>` : ''}
  </section>
  <div class="field"><label>מצב</label><div class="seg">
    ${[['todo', 'לא התחיל'], ['doing', 'בתהליך'], ['done', 'בוצע']].map(([k, l]) => `<button class="${x.status === k ? 'on' : ''}" data-act="status" data-s="${k}">${l}</button>`).join('')}
  </div></div>
  <div class="field"><label>צעדים קטנים</label>
    <div class="subs">${x.subs.map((s) => `<div class="sub"><button class="check sm s-${s.done ? 'done' : 'todo'}" data-act="subToggle" data-sid="${s.id}" aria-label="סימון">${s.done ? icon('check', 13) : ''}</button><span class="${s.done ? 'strike' : ''}">${esc(s.title)}</span><button class="x" data-act="subDel" data-sid="${s.id}" aria-label="מחיקה">×</button></div>`).join('')}</div>
    <div class="add-sub"><input id="subin" type="text" placeholder="צעד קטן חדש" ${V.split ? 'data-autofocus' : ''}><button class="pill pink" data-act="subAdd">+ הוספה</button></div>
  </div>
  ${x.series && parseRep(x.rep) ? `<button class="pill light wide" data-act="seriesExtend" data-id="${x.series}">🔁 להמשיך את החזרה ${REPEAT_DAYS} יום</button>` : ''}
  <button class="pill light wide" data-act="freeze">❄️ להקפיא ל-2027</button>
  `;
}

// ---------- משימות חוזרות שנגמרות: להמשיך אותן ----------
const lastKey = (x) => x.date || addDays(x.week, 6);
const cleanBase = (x) => (x.base || x.title).replace(/\s*\(\d+\/\d+\)$/, '');

// מפענח את הכיתוב של החזרה ("כל יום", "כל 3 ימים", "כל יום שני ורביעי", "2 פעמים בשבוע", "פעם בחודש")
function parseRep(rep) {
  const r = String(rep || '').trim();
  if (r === 'כל יום') return { kind: 'every', g: 1 };
  if (r === 'כל שבוע') return { kind: 'every', g: 7 };
  if (r === 'פעם בחודש') return { kind: 'monthly' };
  let m = r.match(/^כל (\d+) ימים$/);
  if (m) return { kind: 'every', g: Number(m[1]) };
  m = r.match(/^(\d+) (?:פעם|פעמים) בשבוע$/);
  if (m) return { kind: 'weekly', n: Number(m[1]) };
  m = r.match(/^כל יום (.+)$/);
  if (m) {
    const days = DAYS.map((d, i) => (m[1].includes(d) ? i : -1)).filter((i) => i >= 0);
    if (days.length) return { kind: 'days', days };
  }
  return null;
}

// סדרות שהחזרה האחרונה שלהן קרובה (או הרגע עברה), ושעוד לא אמרתי שיגמרו
function endingSeries() {
  const td = today();
  const ids = [...new Set(S.tasks.filter((x) => x.series).map((x) => x.series))];
  return ids.filter((id) => !S.seriesEnd[id]).map((id) => {
    const list = S.tasks.filter((x) => x.series === id).sort((a, b) => lastKey(a).localeCompare(lastKey(b)));
    const tpl = list[list.length - 1];
    return { id, last: lastKey(tpl), tpl, n: list.length };
  }).filter((x) => x.last <= addDays(td, 7) && x.last >= addDays(td, -14) && parseRep(x.tpl.rep));
}

// ממשיכה סדרה ב-REPEAT_DAYS ימים נוספים, באותו דפוס. מחזירה כמה משימות נוספו
function extendSeries(id, days = REPEAT_DAYS) {
  const list = S.tasks.filter((x) => x.series === id).sort((a, b) => lastKey(a).localeCompare(lastKey(b)));
  if (!list.length) return 0;
  const tpl = list[list.length - 1], rec = parseRep(tpl.rep);
  if (!rec) return 0;
  const base = cleanBase(tpl);
  const out = [];
  const make = (o) => out.push({
    id: uid('t'), goalId: tpl.goalId || null, area: tpl.area, title: base + (o.suffix || ''), base, suffix: o.suffix || '',
    week: o.week, date: o.date, time: o.date ? tpl.time || null : null, status: 'todo',
    subs: (tpl.subs || []).map((y) => ({ id: uid('s'), title: y.title, done: false })), manual: tpl.manual, series: id, rep: tpl.rep,
  });
  const lastDate = list.map((x) => x.date).filter(Boolean).sort().pop();
  const lastWeek = weekOf(lastKey(tpl));
  if (rec.kind === 'weekly') {
    for (let w = addDays(lastWeek, 7); w <= addDays(lastWeek, days); w = addDays(w, 7)) {
      for (let i = 1; i <= rec.n; i++) make({ date: null, week: w, suffix: rec.n > 1 ? ` (${i}/${rec.n})` : '' });
    }
  } else if (lastDate) {
    const end = addDays(lastDate, days);
    if (rec.kind === 'every') {
      for (let d = addDays(lastDate, rec.g); d <= end && out.length < 400; d = addDays(d, rec.g)) make({ date: d, week: weekOf(d) });
    } else if (rec.kind === 'days') {
      for (let d = addDays(lastDate, 1); d <= end && out.length < 400; d = addDays(d, 1)) if (rec.days.includes(pd(d).getDay())) make({ date: d, week: weekOf(d) });
    } else if (rec.kind === 'monthly') {
      const dom = pd(lastDate).getDate();
      for (let k = 1; out.length < 400; k++) {
        const m = pd(lastDate); m.setDate(1); m.setMonth(m.getMonth() + k);
        m.setDate(Math.min(dom, new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()));
        const d = ds(m);
        if (d > end) break;
        make({ date: d, week: weekOf(d) });
      }
    }
  }
  S.tasks.push(...out);
  return out.length;
}

// המשימה הזו וכל החזרות שאחריה שעוד לא בוצעו
function seriesFrom(x) {
  const key = (y) => y.date || y.week;
  return S.tasks.filter((y) => y === x || (x.series && y.series === x.series && y.status !== 'done' && key(y) >= key(x)));
}

function endsText(x) {
  const last = S.tasks.filter((y) => y.series === x.series).map(lastKey).sort().pop();
  return last < today() ? `נגמרה ב-${short(last)}` : `נגמרת ב-${short(last)}`;
}

function whenText(x) {
  if (x.date) return `${fmtDay(x.date)}${x.time ? `, ${x.time}` : ''}`;
  return `שבוע ${weekNum(x.week)} (${weekRange(x.week)}), עוד לא נקבע יום`;
}

const REPS = [['once', 'פעם אחת'], ['daily', 'כל יום'], ['days', 'בימים קבועים'], ['weekly', 'כמה פעמים בשבוע'], ['monthly', 'פעם בחודש']];

function viewAdd() {
  const f = ui.add || (ui.add = { title: V.title || '', area: AREAS[0].id, goal: V.g || '', rep: 'once', date: V.date || '', time: '', days: [], n: 3, start: V.w && V.w > today() ? V.w : today(), end: addDays(V.w && V.w > today() ? V.w : today(), REPEAT_DAYS), week: V.w || null });
  return `${topBack('חזרה', V.back || 'home')}
  <h1 class="serif">משימה חדשה</h1>
  <button class="pill light wide" data-act="go" data-v="paste">📋 ${t('יש לי משימות מ-Claude? {הדביקי|הדבק} כאן')}</button>
  <div class="field"><label for="ntitle">מה עושים?</label><input id="ntitle" type="text" value="${esc(f.title)}" data-in="add" data-f="title" ${f.title ? '' : 'data-autofocus'}><div id="dup">${dupHtml(f.title)}</div></div>
  <div class="field"><label for="narea">תחום</label><select id="narea" data-in="add" data-f="area">${AREAS.map((a) => `<option value="${a.id}"${f.area === a.id ? ' selected' : ''}>${a.icon} ${a.name}</option>`).join('')}</select></div>
  ${S.goals.length ? `<div class="field"><label for="ngoal">מטרה (לא חובה)</label><select id="ngoal" data-in="add" data-f="goal"><option value="">בלי</option>${S.goals.map((g) => `<option value="${g.id}"${f.goal === g.id ? ' selected' : ''}>${esc(area(g.area).name)}: ${esc(g.title)}</option>`).join('')}</select></div>` : ''}
  <section class="card move">
    <h3>🔁 כל כמה זמן?</h3>
    <div class="quick">${REPS.map(([k, l]) => `<button class="${f.rep === k ? 'on' : ''}" data-act="addRep" data-r="${k}">${l}</button>`).join('')}</div>
    ${f.rep === 'once' ? `<div class="two">
      <div class="field"><label for="ndate">תאריך (לא חובה)</label><input id="ndate" type="date" value="${f.date}" data-in="add" data-f="date"></div>
      <div class="field"><label for="ntime">שעה</label><input id="ntime" type="time" value="${f.time}" data-in="add" data-f="time"></div></div>` : ''}
    ${f.rep === 'days' ? `<div class="field"><label>באילו ימים?</label><div class="daypick seven">${DAYS.map((d, i) => `<button class="${f.days.includes(i) ? 'on' : ''}" data-act="addDay" data-d="${i}" aria-label="יום ${d}"><b>${DAY_LETTERS[i]}'</b></button>`).join('')}</div></div>` : ''}
    ${f.rep === 'weekly' ? `<div class="field"><label>כמה פעמים בשבוע?</label><div class="quick">${[1, 2, 3, 4, 5].map((n) => `<button class="${f.n === n ? 'on' : ''}" data-act="addN" data-n="${n}">${n}</button>`).join('')}</div>
      <p class="muted small">את הימים עצמם בוחרים אחר כך, בתוך כל משימה.</p></div>` : ''}
    ${f.rep !== 'once' ? `<div class="two">
      <div class="field"><label for="nstart">מתחילים מ</label><input id="nstart" type="date" value="${f.start}" data-in="add" data-f="start"></div>
      <div class="field"><label for="nend">עד</label><input id="nend" type="date" value="${f.end}" data-in="add" data-f="end"></div></div>
      ${f.rep !== 'weekly' ? `<div class="field"><label for="ntime2">שעה (לא חובה)</label><input id="ntime2" type="time" value="${f.time}" data-in="add" data-f="time"></div>` : ''}
      <p class="count" id="addcount">${countText(f)}</p>` : ''}
  </section>
  <button class="pill dark wide" data-act="addTask">הוספה</button>`;
}

// כל המופעים של משימה חוזרת. מופע בלי תאריך מסומן עם week בלבד.
function repeatDates(f) {
  if (f.rep === 'once') return [{ date: f.date || null, week: weekOf(f.date || f.week || today()) }];
  const out = [];
  const start = f.start || today(), end = f.end || addDays(start, REPEAT_DAYS);
  if (end < start) return out;
  if (f.rep === 'weekly') {
    for (let w = weekOf(start); w <= end && out.length < 400; w = addDays(w, 7)) {
      for (let i = 1; i <= f.n; i++) out.push({ date: null, week: w, suffix: f.n > 1 ? ` (${i}/${f.n})` : '' });
    }
    return out;
  }
  if (f.rep === 'monthly') {
    const day = pd(start).getDate();
    for (let k = 0; out.length < 400; k++) {
      const m = pd(start); m.setDate(1); m.setMonth(m.getMonth() + k);
      const last = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
      m.setDate(Math.min(day, last));
      const d = ds(m);
      if (d > end) break;
      out.push({ date: d, week: weekOf(d) });
    }
    return out;
  }
  for (let d = start; d <= end && out.length < 400; d = addDays(d, 1)) {
    if (f.rep === 'daily' || f.days.includes(pd(d).getDay())) out.push({ date: d, week: weekOf(d) });
  }
  return out;
}

function countText(f) {
  const count = repeatDates(f).length;
  return count ? `ייווצרו ${count} משימות, ${esc(repText(f))}` : 'עוד לא נבחר מתי';
}

function repText(f) {
  if (f.rep === 'daily') return 'כל יום';
  if (f.rep === 'days') {
    const names = f.days.slice().sort().map((i) => DAYS[i]);
    return `כל יום ${names.length > 1 ? `${names.slice(0, -1).join(', ')} ו${names[names.length - 1]}` : names[0] || ''}`;
  }
  if (f.rep === 'weekly') return `${f.n} ${f.n === 1 ? 'פעם' : 'פעמים'} בשבוע`;
  if (f.rep === 'monthly') return 'פעם בחודש';
  return '';
}

// משימות שמגיעות מצ'אט עם Claude: {"type":"wemadeit-add","tasks":[{"title","area","goal","dates":[...],"week"}]}
function pasteTasks(p) {
  const out = [];
  (p.tasks || []).forEach((x) => {
    const title = String(x.title || '').trim();
    if (!title) return;
    const g = x.goal ? S.goals.find((y) => y.title === x.goal || y.title.includes(x.goal) || String(x.goal).includes(y.title)) : null;
    const isDate = (d) => /^\d{4}-\d\d-\d\d$/.test(d || '');
    let dates = (Array.isArray(x.dates) ? x.dates : x.date ? [x.date] : []).filter(isDate);
    // חזרה: "every" ימים, מ-"from" עד "until" (ברירת מחדל: מהיום, ל-REPEAT_DAYS ימים)
    const every = Math.max(0, parseInt(x.every, 10) || 0);
    let series, rep;
    if (every) {
      dates = [];
      const from = isDate(x.from) ? x.from : today(), until = isDate(x.until) ? x.until : addDays(from, REPEAT_DAYS);
      for (let d = from; d <= until && dates.length < 400; d = addDays(d, every)) dates.push(d);
      series = uid('r');
      rep = every === 1 ? 'כל יום' : every === 7 ? 'כל שבוע' : `כל ${every} ימים`;
    }
    const week = isDate(x.week) ? weekOf(x.week) : weekOf(today());
    const group = !series && dates.length > 1 ? uid('m') : undefined;
    (dates.length ? dates : [null]).forEach((d) => out.push({
      id: uid('t'), goalId: g ? g.id : null, area: g ? g.area : areaId(x.area), title, week: d ? weekOf(d) : week, date: d,
      time: null, status: 'todo', subs: (x.steps || []).map((st) => ({ id: uid('s'), title: String(st), done: false })), manual: true, group,
      series, rep, base: title, suffix: '',
    }));
  });
  return out;
}

// "כמעט צ'אט": שולחים ל-Claude את המשימות, מדברים איתו, ומדביקים בחזרה רשימת שינויים
function chatPrompt() {
  const u = me(), td = today();
  const when = (x) => (x.date ? `${x.date} (${DAYS[pd(x.date).getDay()]})` : `שבוע ${x.week}, בלי יום`);
  const line = (x) => {
    const g = goal(x.goalId);
    return `- [${x.id}] ${x.title} · ${area(x.area).name}${g ? ` · מטרה: ${g.title}` : ''} · ${when(x)}${x.status === 'doing' ? ' · בתהליך' : ''}${isLate(x) ? ' · נדחה' : ''}${x.subs.length ? ` · צעדים: ${x.subs.map((y) => `${y.done ? '✓' : '○'} ${y.title}`).join(', ')}` : ''}`;
  };
  const open = S.tasks.filter((x) => x.status !== 'done');
  const single = open.filter((x) => !x.series).sort((a, b) => (a.date || a.week).localeCompare(b.date || b.week));
  const series = [...new Set(open.filter((x) => x.series).map((x) => x.series))].map((id) => {
    // "כמה פעמים בשבוע" יוצרת חזרות בלי תאריך, אז ממיינים לפי תאריך או שבוע
    const all = open.filter((x) => x.series === id).sort((a, b) => (a.date || a.week).localeCompare(b.date || b.week));
    const soon = all.filter((x) => (x.date || x.week) <= addDays(td, 7));
    return `- סדרה [${id}] ${all[0].title} · ${area(all[0].area).name} · ${all[0].rep || 'חוזרת'} · עוד ${all.length} פעמים, הבאה ${all[0].date || `בשבוע ${all[0].week}`}${soon.length ? `\n  בשבוע הקרוב: ${soon.map((x) => `[${x.id}] ${x.date || `שבוע ${x.week}`}`).join(', ')}` : ''}`;
  });
  const SORT_SPEC = 'מפרט: דף "מסדרת את השבוע" (triage שבועי ל-WEMADEIT)\n\nמקור\n- Artifact פרטי: https://claude.ai/artifact/75Tv8TGZ3KC5oYmsoY56sf\n- slug: 31366505-ca34-42ac-8eda-f883696226fe\n- לקרוא עם read_artifact ולהשתמש בקוד שלו כתבנית, לא לבנות מאפס.\n\nמטרה\nליד כל משימה בכל יום: נשאר / להזיז (בחירת יום, ראשון עד ראשון) / למחוק. הפלט: JSON להדבקה ב-WEMADEIT. הדף לא מחובר לאפליקציה.\n\nתהליך\n1. קלט: רשימת המשימות שללי מדביקה מ-WEMADEIT, כולל ה-id.\n2. שליפת אירועי השבוע מ-Google Calendar (list_events, יומן ראשי, orderBy startTime).\n3. מיזוג לפי יום וכתיבת הנתונים ישירות בקוד.\n4. בדיקת הלוגיקה ב-Node עם DOM מדומה: תקינות ה-JSON, all_repeats, ספירה לפי יום. לא נבדק חזותית בדפדפן.\n5. העלאה עם publish_files כ-Artifact פרטי.\n\nטכני\n- קובץ index.html יחיד, vanilla JS, בלי framework ובלי build. lang=he, dir=rtl.\n- תלות חיצונית יחידה: Google Fonts.\n\nמבנה הנתונים\n- D: מערך של 8 ימים, [תאריך ISO, שם יום, תאריך קצר]\n- EV: מערך מקביל ל-D, אירועי היומן של כל יום כטקסט\n- T: משימות, [id, day, title, kind, repeats]\n  day: אינדקס ב-D, או -1 בלי יום\n  kind: 0 חד פעמית, 1 חוזרת, 2 קבועה יומית (מוצגת בנפרד ולא נספרת בעומס)\n  repeats: 1 אם שייכת לסדרה. ל-kind 1 זה אוטומטי\n- SUG: ההצעה של Claude, באותו מבנה כמו S\n- S: הבחירות, לפי id. {a:\'m\', to:אינדקס יום} הזזה, {a:\'d\', all:true} מחיקה. אין רשומה = נשאר\n\nלוגיקה\n- at(t): היום בפועל אחרי הבחירות, null אם נמחקה\n- actions(): ממירה את S לפעולות move / delete. "נשאר" לא מייצר פעולה, והזזה בלי יום לא נכנסת לקוד\n- draw(): רינדור מלא אחרי כל שינוי, כולל שחזור focus\n- event delegation על הרשימה, עם data-t, data-a, data-to, data-all\n- שמירה ב-localStorage, מפתח week-2026-12-27, ו-window.claude.hot לשמירת מצב בעדכון גרסה\n\nממשק\n- כותרת עם מונה לכל יום. מעל 3 משימות היום נצבע בוורוד. לחיצה גוללת ליום\n- כל יום: אירועי יומן, "עוברות לכאן", משימות, ואז הקבועות\n- משימה שהוזזה נשארת במקומה ברשימה, ומופיעה ביום היעד תחת "עוברות לכאן"\n- במחיקת משימה חוזרת: תיבת סימון "למחוק גם את כל החזרות הבאות"\n- "למלא לפי ההצעה של Claude" לא דורס בחירות קיימות\n- "להתחיל מחדש" דורש לחיצה שנייה, כי confirm חסום ב-Artifact\n- פס תחתון קבוע: סיכום וכפתור העתקה. אם ההעתקה נחסמת, הקוד מסומן להעתקה ידנית\n\nעיצוב\n- שזיף #4a1440, ורוד #ff7fb5, רקע #fdeaf0, מצב כהה #210d1c\n- כותרות Rubik 800, טקסט Assistant\n- כפתורים בגובה 44px לפחות, מותאם לנייד\n- טקסט בלשון נקבה, בלי em dash או en dash ובלי אימוג\'י\n\nפורמט הפלט\n{ "type": "wemadeit-changes", "actions": [\n  {"do":"move","id":"t1","date":"YYYY-MM-DD"},\n  {"do":"delete","id":"t2","all_repeats":true}\n] }\n\nלשבוע חדש\n- להחליף D, EV, T, SUG ואת KEY (חובה, אחרת ייטענו בחירות ישנות)\n- לא להמציא id. לוודא שכל תאריך תואם ליום בשבוע\n\nמגבלות ושיפור מתבקש\n- אין בדף הוספת משימה, עריכת שם או צעדים. בשבוע הראשון ללי הוסיפה משימות בצ\'אט והן צורפו לקוד ידנית\n- שיפור לגרסה הבאה: כפתור "להוסיף משימה" בכל יום, שמייצר פעולת add עם title, area ו-date או dates\n- הבחירות נשמרות רק בדפדפן שבו נעשו';
  return t(`היי Claude 💛 אני ${u.name}. {פנה אליי בלשון נקבה|פנה אליי בלשון זכר}, בעברית קצרה וחמה.
אני {משתמשת|משתמש} באפליקציית משימות אישית בשם WEMADEIT. למטה כל המשימות הפתוחות שלי. אני רוצה לסדר אותן: להזיז, להוסיף, למחוק, לפרק לצעדים, לסמן מה עשיתי. אל תציע רעיונות או עצות. תעשה רק מה שאבקש.

היום: ${fmtDay(td)} (${td}).
התחומים: ${AREAS.map((a) => a.name).join(', ')}
${S.goals.some((g) => !is2027(g)) ? `המטרות שלי: ${S.goals.filter((g) => !is2027(g)).map((g) => `${g.title} (${area(g.area).name})`).join(' · ')}\n` : ''}
מה לעשות עכשיו, מיד, לפני כל דבר אחר:
1. הכן לי רשימה של מה יש בכל יום בשבוע הקרוב, מהיום (${td}) ועד ${addDays(td, 7)}. לכל יום: קודם האירועים מ-Google Calendar (list_events, היומן הראשי), ואז המשימות שלי מהרשימה למטה. בסוף, המשימות שעוד אין להן יום. קצר, כרשימה, בלי הערות ובלי עצות. אם אין לך גישה ליומן, תגיד לי ואכתוב לך מה יש.
2. אחרי שהראית לי את הרשימה, שאל אותי רק דבר אחד: "רוצה שאבנה לך את דף הסידור?"
3. אם אענה כן, בנה אותו לפי המפרט "דף מסדרת את השבוע" למטה. אל תתחיל לבנות לפני שאמרתי כן. אם אענה לא, נדבר חופשי, כמו שמתואר כאן:

אם נדבר חופשי:
1. נדבר חופשי. אל תוציא קוד באמצע השיחה.
2. כשאכתוב "סיימנו" (או "תן קוד"), תסכם במשפט מה משתנה, ותוציא בלוק קוד אחד עם JSON תקין, בפורמט הזה בדיוק:

${fence}json
{ "type": "wemadeit-changes", "actions": [
  { "do": "move", "id": "t12", "date": "${addDays(td, 1)}" },
  { "do": "move", "id": "t13", "week": "${addDays(weekOf(td), 7)}" },
  { "do": "done", "id": "t14" },
  { "do": "delete", "id": "t15" },
  { "do": "delete", "id": "t16", "all_repeats": true },
  { "do": "edit", "id": "t17", "title": "שם חדש", "area": "שיווק" },
  { "do": "step", "id": "t18", "title": "צעד קטן חדש" },
  { "do": "add", "title": "משימה חדשה", "area": "עבודה", "date": "${addDays(td, 2)}" },
  { "do": "add", "title": "כמה ימים", "area": "שיווק", "dates": ["${addDays(td, 1)}", "${addDays(td, 3)}"] },
  { "do": "add", "title": "חוזרת", "area": "שיווק", "every": 2, "from": "${td}", "until": "${addDays(td, 30)}", "steps": ["צעד 1"] }
] }
${fence}

כללים לקוד:
- id: בדיוק כמו בסוגריים המרובעים ברשימה. אל תמציא id.
- תאריכים בפורמט YYYY-MM-DD. "date": null מוציא את המשימה מהיום (נשארת בשבוע שלה). "week" הוא תאריך יום ראשון של השבוע.
- "all_repeats": true מוחק את המשימה הזו וכל החזרות הבאות שלה.
- להוסיף משימה למטרה קיימת: "goal" עם שם המטרה.
- רק השינויים שסיכמנו, בלי שום טקסט בתוך הבלוק.

@@SPEC@@

המשימות הפתוחות שלי:
${single.map(line).join('\n') || '(אין)'}
${series.length ? `\nמשימות חוזרות:\n${series.join('\n')}` : ''}

תתחיל עכשיו בשלב 1.`).replace('@@SPEC@@', SORT_SPEC);
}

// מפרש רשימת שינויים ל"תוכנית" שאפשר להציג ואז להחיל
function readChanges(p) {
  const isDate = (d) => /^\d{4}-\d\d-\d\d$/.test(d || '');
  const ops = [];
  (p.actions || []).forEach((a) => {
    if (a.do === 'add') { const list = pasteTasks({ tasks: [a] }); if (list.length) ops.push({ kind: 'add', list }); return; }
    const id = String(a.id || '').replace(/[\[\]\s]/g, '');
    // מזהה של סדרה (r..) מצביע על החזרה הפתוחה הקרובה שלה
    const x = task(id) || S.tasks.filter((y) => y.series === id && y.status !== 'done').sort((m, n) => (m.date || m.week).localeCompare(n.date || n.week))[0];
    if (!x) { ops.skipped = (ops.skipped || 0) + 1; return; }
    if (a.do === 'move' && (isDate(a.date) || a.date === null || isDate(a.week))) ops.push({ kind: 'move', x, date: isDate(a.date) ? a.date : null, week: isDate(a.week) ? weekOf(a.week) : null });
    else if (a.do === 'done' || a.do === 'undone') ops.push({ kind: a.do, x });
    else if (a.do === 'delete') ops.push({ kind: 'delete', x, list: a.all_repeats && x.series ? seriesFrom(x) : [x] });
    else if (a.do === 'edit') ops.push({ kind: 'edit', x, title: a.title ? String(a.title) : null, area: a.area ? areaId(a.area) : null });
    else if (a.do === 'step' && a.title) ops.push({ kind: 'step', x, title: String(a.title) });
  });
  return ops;
}

function opText(o) {
  const n = (x) => `"${x.title}"`;
  if (o.kind === 'add') return `➕ הוספה: ${n(o.list[0])}${o.list.length > 1 ? ` (${o.list.length} ${o.list[0].series ? `פעמים, ${o.list[0].rep}` : 'ימים'})` : o.list[0].date ? `, ${fmtDay(o.list[0].date)}` : ''}`;
  if (o.kind === 'move') return `📅 הזזה: ${n(o.x)} ← ${o.date ? fmtDay(o.date) : `שבוע ${weekRange(o.week || o.x.week)}, בלי יום`}`;
  if (o.kind === 'done') return `✓ בוצע: ${n(o.x)}`;
  if (o.kind === 'undone') return `↩️ לא בוצע: ${n(o.x)}`;
  if (o.kind === 'delete') return `🗑️ מחיקה: ${n(o.x)}${o.list.length > 1 ? ` וכל ${o.list.length - 1} החזרות הבאות` : ''}`;
  if (o.kind === 'edit') return `✏️ עריכה: ${n(o.x)}${o.title ? ` ← "${o.title}"` : ''}${o.area ? ` · ${area(o.area).name}` : ''}`;
  if (o.kind === 'step') return `➕ צעד קטן ב-${n(o.x)}: ${o.title}`;
  return '';
}

function applyChanges(ops) {
  ops.forEach((o) => {
    if (o.kind === 'add') S.tasks.push(...o.list);
    else if (o.kind === 'move') { o.x.date = o.date; o.x.time = o.date ? o.x.time : null; o.x.week = o.date ? weekOf(o.date) : (o.week || o.x.week); }
    else if (o.kind === 'done') o.x.status = 'done';
    else if (o.kind === 'undone') o.x.status = 'todo';
    else if (o.kind === 'delete') { const ids = new Set(o.list.map((y) => y.id)); S.tasks = S.tasks.filter((y) => !ids.has(y.id)); }
    else if (o.kind === 'edit') { if (o.title) { o.x.title = o.title; o.x.base = o.title; } if (o.area && !o.x.goalId) o.x.area = o.area; }
    else if (o.kind === 'step') o.x.subs.push({ id: uid('s'), title: o.title, done: false });
  });
  save();
}

function viewChat() {
  if (ui.changes) {
    return `${topBack('חזרה', 'chat')}
    <h1 class="serif">אלה השינויים</h1>
    <p class="lead">${t('{תעברי|תעבור} עליהם. אם הכל נכון, {תאשרי|תאשר}.')}</p>
    <div class="card changes">${ui.changes.map((o) => `<p>${esc(opText(o))}</p>`).join('')}</div>
    ${ui.changes.skipped ? `<p class="warn">${ui.changes.skipped} שינויים לא זוהו (משימה שלא קיימת), אז הם לא ייכנסו.</p>` : ''}
    <div class="row-btns"><button class="pill light" data-act="chatCancel">ביטול</button><button class="pill dark" data-act="chatOk">${t('{מאשרת|מאשר}')} (${ui.changes.length})</button></div>`;
  }
  return `${topBack()}
  <h1 class="serif">💬 מדברים עם Claude</h1>
  <p class="lead">${t('Claude יקבל את כל המשימות הפתוחות שלך. {תגידי|תגיד} לו מה לסדר, במילים שלך: "תעביר את כל השיווק של היום למחר", "תפרק לי את החתונה לצעדים", "עשיתי את הפולואפים".')}</p>
  ${handoff([
    { title: t('{תעתיקי|תעתיק} את ההודעה'), body: `<p>${t('בהודעה יש את כל המשימות, ואיך לענות לאפליקציה.')}</p>${sendButtons('chat')}` },
    { title: t('{תפתחי|תפתח} את Claude ו{תדברי|תדבר} איתו'), body: `<p>${t('{מדביקים|מדביקים} בשיחה חדשה ו{מדברים|מדברים} חופשי. כש{מסיימים|מסיימים}, {כותבים|כותבים} לו "סיימנו", והוא ייתן קוד.')}</p>${openClaude}` },
    { title: t('{תדביקי|תדביק} את הקוד כאן'), body: `<textarea rows="5" data-in="paste" placeholder="${t('{הדביקי|הדבק} כאן את הקוד ש-Claude נתן')}">${esc(ui.paste || '')}</textarea>
      ${ui.err ? `<p class="warn">${esc(ui.err)}</p>` : ''}
      <button class="pill dark" data-act="chatCheck">לבדוק את השינויים</button>` },
  ])}`;
}

function viewPaste() {
  if (ui.pasted) {
    return `${topBack('חזרה', 'paste')}
    <h1 class="serif">לבדוק ולהוסיף</h1>
    <div class="list" inert>${ui.pasted.filter((x, i, arr) => !x.series || arr.findIndex((y) => y.series === x.series) === i).map((x) => taskRow(x, { showWeek: true, extra: x.series ? `🔁 ${x.rep} (${ui.pasted.filter((y) => y.series === x.series).length} פעמים)` : '' })).join('')}</div>
    <div class="row-btns"><button class="pill light" data-act="pasteCancel">ביטול</button><button class="pill dark" data-act="pasteOk">להוסיף ${new Set(ui.pasted.map((x) => x.series || x.group || x.id)).size} משימות</button></div>`;
  }
  return `${topBack('חזרה', 'add')}
  <h1 class="serif">📋 משימות מ-Claude</h1>
  <p class="lead">${t('{תבקשי|תבקש} מ-Claude להוסיף משימות, למשל: "תוסיף לי לשבוע הבא 3 משימות לשיווק". הוא ייתן קוד בתוך מסגרת. {תעתיקי|תעתיק} אותו ו{תדביקי|תדביק} כאן.')}</p>
  <textarea rows="6" data-in="paste" placeholder="${t('{הדביקי|הדבק} כאן')}">${esc(ui.paste || '')}</textarea>
  ${ui.err ? `<p class="warn">${esc(ui.err)}</p>` : ''}
  <button class="pill dark wide" data-act="pasteCheck">לבדוק</button>`;
}

function viewBackup() {
  return `${topBack('חזרה', 'me')}
  <h1 class="serif">גיבוי ושחזור</h1>
  <p class="lead">${t('הכל נשמר בטלפון שלך. כדאי לגבות פעם בשבוע: {לחצי|לחץ} "שליחה" ו{שמרי|שמור} את הגיבוי בפתקים או במייל לעצמך.')}</p>
  ${sendButtons('backup')}
  <h2 class="serif sm">שחזור</h2>
  <p>${t('{הדביקי|הדבק} כאן גיבוי ששמרת:')}</p>
  <textarea rows="4" data-in="paste">${esc(ui.paste || '')}</textarea>
  ${ui.err ? `<p class="warn">${esc(ui.err)}</p>` : ''}
  <button class="pill dark" data-act="restore">לשחזר</button>
  <h2 class="serif sm">החלפת משתמש</h2>
  <p class="muted small">${t('מוחק את כל המידע מהטלפון הזה. כדאי לגבות קודם.')}</p>
  <button class="pill light danger" data-act="reset">מחיקה והתחלה מחדש</button>`;
}

// ---------- פעולות ----------
const CHEERS = ['יש! עוד צעד קדימה 🎉', 'כל הכבוד! 💛', 'וואו, זה זז! ✨', 'ככה בונים חלומות 🚀'];
const promptFor = (kind) => (kind === 'plan' ? planPrompt() : kind === 'chat' ? chatPrompt() : JSON.stringify({ type: 'wemadeit-backup', data: S }));

const ACT = {
  pickUser: (d) => { S.user = { ...USERS[d.u] }; save(); go('home'); },
  go: (d) => go(d.v, d.w ? { w: d.w } : d.more ? { more: true } : d.title ? { title: d.title } : d.g ? { g: d.g } : {}),
  week: (d) => go('week', { w: d.w }),
  month: (d) => go('month', { m: d.m }),
  day: (d) => { V.d = d.d; render(); },
  bank: (d) => { bankView.by = d.by; bankView.a = d.a; go('bank'); },
  addTo: (d) => go('add', { g: d.g }),
  open: (d) => go('task', { id: d.id, from: V.name === 'task' ? 'home' : V.name, fromW: V.w, split: !!d.split }),
  toggle: (d) => {
    const x = task(d.id);
    x.status = x.status === 'done' ? 'todo' : 'done';
    save();
    if (x.status === 'done') {
      const g = goal(x.goalId), n = gardenCounts()[x.area] || 0, ar = area(x.area).name;
      const goalDone = g && S.tasks.filter((y) => y.goalId === g.id).every((y) => y.status === 'done');
      toast(goalDone ? `סגרת מטרה שלמה: ${g.title} 🏆`
        : n && n % 5 === 0 ? `🌷 פרח חדש פרח בגינה של ${ar}!`
        : `🌱 עוד עלה בגינה של ${ar}`);
    } else render();
  },
  score: (d) => { const a = (S.answers[d.a] = S.answers[d.a] || {}); a.score = Number(d.n); save(); keepScroll(); },
  quest: (d) => go('quest', { i: Number(d.i) }),
  questDone: () => { S.qDone = true; save(); go('home'); toast(t('כל הכבוד! עכשיו בונים תוכנית 💪')); },
  copy: async (d) => {
    let text;
    try { text = promptFor(d.kind); } catch (e) { toast(t('משהו השתבש בהכנת ההודעה. {ספרי|ספר} לי ואתקן')); return; }
    const ok = await copyText(text); toast(ok ? t('הועתק! עכשיו {תדביקי|תדביק} ב-Claude') : 'לא הצלחתי להעתיק, נסו "שליחה"'); },
  share: async (d) => {
    let text;
    try { text = promptFor(d.kind); } catch (e) { toast(t('משהו השתבש בהכנת ההודעה. {ספרי|ספר} לי ואתקן')); return; }
    try { await navigator.share({ text }); } catch (e) { /* המשתמש ביטל */ }
  },
  planCheck: () => {
    try {
      const p = parseBlock(ui.paste);
      if (!p.goals || !p.tasks) throw new Error('x');
      ui.plan = p; ui.err = null;
    } catch (e) { ui.err = t('לא הצלחתי לקרוא את זה. {תוודאי|תוודא} שהעתקת את כל הקוד ש-Claude נתן, מהסוגר הראשון עד האחרון.'); }
    render(); window.scrollTo(0, 0);
  },
  planCancel: () => { ui.plan = null; render(); },
  planOk: () => { importPlan(ui.plan); go('home'); toast(`התוכנית נכנסה! ${S.tasks.length} משימות 🎉`); },
  pasteCheck: () => {
    try {
      const p = parseBlock(ui.paste);
      const list = p.type === 'wemadeit-add' ? pasteTasks(p) : [];
      if (!list.length) throw new Error('x');
      ui.pasted = list; ui.err = null;
    } catch (e) { ui.err = t('לא הצלחתי לקרוא את זה. {תוודאי|תוודא} שהעתקת את כל הקוד, מהסוגר הראשון עד האחרון.'); }
    render(); window.scrollTo(0, 0);
  },
  pasteCancel: () => { ui.pasted = null; render(); },
  chatCheck: () => {
    try {
      const p = parseBlock(ui.paste);
      const ops = p.type === 'wemadeit-changes' ? readChanges(p) : p.type === 'wemadeit-add' ? [{ kind: 'add', list: pasteTasks(p) }] : [];
      if (!ops.length) throw new Error('x');
      ui.changes = ops; ui.err = null;
    } catch (e) { ui.err = t('לא הצלחתי לקרוא את זה. {תוודאי|תוודא} שהעתקת את כל הקוד, מהסוגר הראשון עד האחרון.'); }
    render(); window.scrollTo(0, 0);
  },
  chatCancel: () => { ui.changes = null; render(); },
  chatOk: () => { const n = ui.changes.length; applyChanges(ui.changes); go('home'); toast(`${n} שינויים נכנסו 🎉`); },
  pasteOk: () => { const n = new Set(ui.pasted.map((x) => x.series || x.group || x.id)).size; S.tasks.push(...ui.pasted); save(); go('bank'); toast(`נוספו ${n} משימות 🎉`); },
  update: async () => {
    toast('בודקת עדכון...');
    try { const r = await navigator.serviceWorker.getRegistration(); if (r) await r.update(); } catch (e) { /* בלי רשת */ }
    location.replace(`${location.pathname}?v=${Date.now()}`);
  },
  lateSkip: (d) => {
    const ids = new Set(d.ids.split(','));
    S.tasks = S.tasks.filter((y) => !ids.has(y.id)); save(); toast(ids.size > 1 ? `הוסרו ${ids.size} פעמים שפוספסו` : 'הוסר');
  },
  lateRe: (d) => { ui.lateRe = ui.lateRe === d.id ? null : d.id; keepScroll(); },
  lateMove: (d) => {
    // מזיזים את האחרונה, ושאר הפעמים שפוספסו (במשימה חוזרת) יורדות
    const ids = d.ids.split(','), x = task(ids[ids.length - 1]);
    const drop = new Set(ids.slice(0, -1));
    S.tasks = S.tasks.filter((y) => !drop.has(y.id));
    const to = { today: today(), tomorrow: addDays(today(), 1), after: addDays(today(), 2) }[d.to];
    if (to) { x.date = to; x.week = weekOf(to); } else { x.date = null; x.time = null; x.week = addDays(weekOf(today()), 7); }
    ui.lateRe = null; save(); toast(`תוזמן מחדש: ${whenText(x)}`);
  },
  blockAdd: (d) => {
    const title = (prompt('מה הבלוק? (למשל: פסיכולוגית)') || '').trim();
    if (!title) return;
    // קודם מקבעים את הסדר הנוכחי של היום, ואז הבלוק נכנס בסוף
    dayItems(d.d).forEach((x, i) => { x.ord = { d: d.d, i }; });
    S.blocks.push({ id: uid('b'), block: true, title, date: d.d, ord: { d: d.d, i: 999 } });
    save(); keepScroll();
  },
  blockEdit: (d) => {
    const b = S.blocks.find((x) => x.id === d.id);
    const title = (prompt('שם הבלוק', b.title) || '').trim();
    if (title) { b.title = title; save(); keepScroll(); }
  },
  blockDel: (d) => { S.blocks = S.blocks.filter((x) => x.id !== d.id); save(); keepScroll(); },
  freeze: () => {
    const x = task(V.id);
    const list = x.series ? seriesFrom(x) : [x];
    if (!confirm(list.length > 1 ? `להקפיא ל-2027 את המשימה וכל ${list.length - 1} החזרות הבאות שלה?` : 'להקפיא את המשימה ל-2027?')) return;
    freezeTasks(list); go(V.from || 'home', V.fromW ? { w: V.fromW } : {}); toast('❄️ הוקפא ל-2027');
  },
  freezeGoal: (d) => {
    const list = S.tasks.filter((x) => (d.g ? x.goalId === d.g : x.area === d.a) && x.status !== 'done');
    if (!list.length) return;
    if (!confirm(`להקפיא ל-2027 ${list.length} משימות${d.g ? ' של המטרה' : ' של כל התחום'}? הן יישמרו, ואפשר להפשיר בכל רגע.`)) return;
    freezeTasks(list); keepScroll(); toast(`❄️ ${list.length} משימות הוקפאו ל-2027`);
  },
  gardenArea: (d) => { bankView.a = d.a; bankView.q = ''; go('bank'); },
  seriesExtend: (d) => {
    const n = extendSeries(d.id); delete S.seriesEnd[d.id]; save();
    toast(n ? `החזרה נמשכה: עוד ${n} משימות 🔁` : 'לא הצלחתי להמשיך את החזרה הזו');
    keepScroll();
  },
  seriesExtendAll: () => {
    let n = 0; const ids = endingSeries().map((e) => e.id);
    ids.forEach((id) => { n += extendSeries(id); delete S.seriesEnd[id]; });
    save(); toast(`${ids.length} משימות חוזרות נמשכו: עוד ${n} משימות 🔁`); keepScroll();
  },
  seriesEndOk: (d) => { S.seriesEnd[d.id] = true; save(); toast('בסדר, היא תיגמר'); keepScroll(); },
  newProject: () => go('goal27', { now: true }),
  saveGoal27: (d) => {
    let g = goal(d.g);
    if (!g) {
      const title = document.getElementById('g27title').value.trim();
      if (!title) { toast('צריך לכתוב מה המטרה 🙂'); return; }
      g = { id: uid('g'), area: document.getElementById('g27area').value, title, why: document.getElementById('g27why').value.trim(), manual: true };
      if (!d.now) g.year = 2027;
      S.goals.push(g);
    }
    const lines = document.getElementById('g27tasks').value.split('\n').map((l) => l.trim()).filter(Boolean);
    if (d.now) {
      const week = document.getElementById('g27week').value;
      lines.forEach((title) => S.tasks.push({ id: uid('t'), goalId: g.id, area: g.area, title, week, date: null, time: null, status: 'todo', subs: [], manual: true }));
      save(); openState[`g-${g.area}-${g.id}`] = true; bankView.a = g.area; bankView.q = ''; go('bank');
      toast(lines.length ? `הפרויקט נשמר, עם ${lines.length} משימות 📁` : 'הפרויקט נשמר 📁');
      return;
    }
    lines.forEach((title) => S.frozen.push({ id: uid('t'), goalId: g.id, area: g.area, title, week: '2027-01-03', date: null, time: null, status: 'todo', subs: [], manual: true, frozen: true }));
    save(); openState.frozen = true; go('bank'); toast(lines.length ? `נשמר ל-2027, עם ${lines.length} משימות 🗓️` : 'המטרה נשמרה ל-2027 🗓️');
  },
  delGoal27: (d) => {
    const g = goal(d.g), n = S.frozen.filter((x) => x.goalId === d.g).length;
    if (!confirm(`למחוק את המטרה "${g.title}"${n ? ` ואת ${n} המשימות שלה` : ''}?`)) return;
    S.goals = S.goals.filter((y) => y.id !== d.g); S.frozen = S.frozen.filter((x) => x.goalId !== d.g); save(); keepScroll();
  },
  unfreeze: (d) => {
    const list = S.frozen.filter((x) => (d.id ? x.id === d.id : d.g ? x.goalId === d.g : x.area === d.a));
    // מטרה שהופשרה חוזרת להיות מטרה רגילה של השנה
    new Set(list.map((x) => x.goalId)).forEach((id) => { const g = goal(id); if (g) delete g.year; });
    S.frozen = S.frozen.filter((x) => !list.includes(x));
    list.forEach((x) => { x.date = null; x.time = null; if (x.week < weekOf(today())) x.week = weekOf(today()); delete x.frozen; S.tasks.push(x); });
    save(); keepScroll(); toast(`☀️ ${list.length} משימות חזרו (בלי יום, אפשר לתת להן יום בתוך כל משימה)`);
  },
  status: (d) => { const x = task(V.id); x.status = d.s; save(); if (d.s === 'done') toast(CHEERS[0]); else render(); },
  subAdd: () => {
    const inp = document.getElementById('subin');
    const v = inp && inp.value.trim();
    if (!v) return;
    task(V.id).subs.push({ id: uid('s'), title: v, done: false }); save(); V.split = true; render();
  },
  boostTime: (d) => { boostSeed = Math.floor(Math.random() * 9973) + 1; go('boost', { time: d.time }); },
  boostReset: () => go('boost'),
  boostArea: (d) => { boostArea = d.a; V.i = 0; keepScroll(); },
  boostNext: (d) => { V.i = Number(d.i); render(); window.scrollTo(0, 0); },
  boostGo: (d) => {
    const x = task(d.id);
    x.date = today(); x.week = weekOf(today()); if (x.status === 'todo') x.status = 'doing'; save();
    go('task', { id: x.id, from: 'home' }); toast(t('{בהצלחה|בהצלחה}! 💪'));
  },
  boostDone: (d) => {
    const x = task(d.id);
    if (d.sid) x.subs.find((y) => y.id === d.sid).done = true; else x.status = 'done';
    save(); toast(d.sid ? 'צעד קטן, ניצחון גדול ✨' : CHEERS[Math.floor(Math.random() * CHEERS.length)]);
  },
  subToggle: (d) => { const s = task(V.id).subs.find((y) => y.id === d.sid); s.done = !s.done; save(); if (s.done) toast('צעד קטן, ניצחון גדול ✨'); else render(); },
  subDel: (d) => { const x = task(V.id); x.subs = x.subs.filter((y) => y.id !== d.sid); save(); render(); },
  edit: () => { ui.edit = true; render(); window.scrollTo(0, 0); },
  editCancel: () => { ui.edit = false; render(); },
  editSave: () => {
    const x = task(V.id);
    const title = document.getElementById('etitle').value.trim();
    if (!title) { toast('צריך לכתוב מה עושים 🙂'); return; }
    const gEl = document.getElementById('egoal');
    const allEl = document.getElementById('eall');
    const goalId = (gEl && gEl.value) || null;
    const changes = { goalId, area: goalId ? goal(goalId).area : document.getElementById('earea').value };
    const targets = allEl && allEl.checked ? seriesFrom(x) : [x];
    targets.forEach((y) => { Object.assign(y, changes); y.base = title; y.title = title + (x.series ? y.suffix || '' : ''); });
    save(); ui.edit = false; toast(targets.length > 1 ? `נשמר ב-${targets.length} משימות ✓` : 'נשמר ✓');
  },
  delSeries: () => {
    const ids = new Set(seriesFrom(task(V.id)).map((y) => y.id));
    if (!confirm(`למחוק ${ids.size} משימות?`)) return;
    S.tasks = S.tasks.filter((y) => !ids.has(y.id)); save(); go(V.from || 'home', V.fromW ? { w: V.fromW } : {}); toast('נמחקו');
  },

  move: (d) => {
    const x = task(V.id);
    const to = { today: today(), tomorrow: addDays(today(), 1) }[d.to];
    if (to) { x.date = to; x.week = weekOf(to); }
    else if (d.to === 'nextweek') { x.week = addDays(weekOf(today()), 7); x.date = null; x.time = null; }
    else if (d.to === 'none') { x.date = null; x.time = null; if (x.week < weekOf(today())) x.week = weekOf(today()); }
    save(); toast(`הוזז: ${whenText(x)}`);
  },
  delTask: () => { if (!confirm('למחוק את המשימה?')) return; S.tasks = S.tasks.filter((y) => y.id !== V.id); save(); go(V.from || 'home', V.fromW ? { w: V.fromW } : {}); },
  addRep: (d) => { ui.add.rep = d.r; keepScroll(); },
  addDay: (d) => { const f = ui.add, i = Number(d.d); f.days = f.days.includes(i) ? f.days.filter((x) => x !== i) : [...f.days, i]; keepScroll(); },
  addN: (d) => { ui.add.n = Number(d.n); keepScroll(); },
  addTask: () => {
    const f = ui.add;
    const title = f.title.trim();
    if (!title) { toast('צריך לכתוב מה עושים 🙂'); return; }
    const list = repeatDates(f);
    if (!list.length) { toast('צריך לבחור מתי 🙂'); return; }
    const g = goal(f.goal);
    const series = f.rep === 'once' ? null : uid('r');
    list.forEach((o) => S.tasks.push({
      id: uid('t'), goalId: g ? g.id : null, area: g ? g.area : f.area, title: title + (o.suffix || ''), base: title, suffix: o.suffix || '',
      week: o.week, date: o.date, time: o.date ? f.time || null : null, status: 'todo', subs: [], manual: true,
      series, rep: series ? repText(f) : undefined,
    }));
    save(); go('home');
    toast(series ? `נוספו ${list.length} משימות, ${repText(f)} 🔁` : 'נוסף!');
  },

  restore: () => {
    try {
      const p = parseBlock(ui.paste);
      if (p.type !== 'wemadeit-backup' || !p.data || !p.data.user) throw new Error('x');
      if (!confirm('לשחזר? זה יחליף את מה שיש עכשיו.')) return;
      S = { ...fresh(), ...p.data }; save(); go('home'); toast('שוחזר!');
    } catch (e) { ui.err = 'זה לא נראה כמו גיבוי של WEMADEIT.'; render(); }
  },
  reset: () => { if (!confirm('למחוק את כל המידע מהטלפון הזה?')) return; S = fresh(); save(); go('home'); },
};
function keepScroll() { const y = window.scrollY; render(); window.scrollTo(0, y); }

const IN = {
  ans: (el) => { const a = (S.answers[el.dataset.a] = S.answers[el.dataset.a] || {}); a.a = a.a || []; a.a[Number(el.dataset.k)] = el.value; save(); },
  paste: (el) => { ui.paste = el.value; },
  add: (el) => {
    ui.add[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value;
    if (el.dataset.f === 'start' && el.value && ui.add.end < el.value) {
      ui.add.end = addDays(el.value, REPEAT_DAYS);
      const ne = document.getElementById('nend'); if (ne) ne.value = ui.add.end;
    }
    // בלי לרענן את המסך: רענון סוגר את בחירת התאריך באייפון באמצע
    if (el.type === 'date') { const c = document.getElementById('addcount'); if (c) c.innerHTML = countText(ui.add); }
    if (el.dataset.f === 'title') document.getElementById('dup').innerHTML = dupHtml(el.value);
  },
  // מעדכנים רק את התוצאות, כדי שהמקלדת לא תיסגר באמצע הקלדה
  bankq: (el) => {
    bankView.q = el.value;
    document.getElementById('bank-results').innerHTML = searchHtml(el.value);
    document.getElementById('bank-rest').hidden = el.value.trim().length > 1;
  },
};
const CH = {
  date: (el) => { const x = task(V.id); x.date = el.value || null; if (x.date) x.week = weekOf(x.date); save(); movedQuietly(x); },
  time: (el) => { const x = task(V.id); x.time = el.value || null; save(); if (x.date) movedQuietly(x); },
  week: (el) => { const x = task(V.id); x.week = el.value; x.date = null; x.time = null; save(); toast(`הוזז: ${whenText(x)}`); },
};

// גרירה של משימה בתוך יום: מחזיקים את הידית ⋮⋮ וגוררים למעלה או למטה
let drag = null;
app.addEventListener('pointerdown', (e) => {
  const h = e.target.closest('[data-drag]');
  if (!h) return;
  e.preventDefault();
  const row = h.closest('.trow');
  drag = { row, list: row.parentElement, id: e.pointerId };
  h.setPointerCapture(e.pointerId);
  row.classList.add('dragging');
});
app.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const { row, list } = drag;
  const next = [...list.children].find((c) => c !== row && e.clientY < c.getBoundingClientRect().top + c.offsetHeight / 2);
  if (next) { if (next !== row.nextSibling) list.insertBefore(row, next); } else if (list.lastElementChild !== row) list.appendChild(row);
  // קרוב לקצה המסך: גוללים
  if (e.clientY < 90) window.scrollBy(0, -12); else if (e.clientY > window.innerHeight - 130) window.scrollBy(0, 12);
});
const endDrag = (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const day = drag.list.dataset.day;
  [...drag.list.querySelectorAll('[data-drag]')].forEach((h, i) => { const x = task(h.dataset.drag) || S.blocks.find((b) => b.id === h.dataset.drag); if (x) x.ord = { d: day, i }; });
  drag.row.classList.remove('dragging');
  drag = null; save(); keepScroll();
};
app.addEventListener('pointerup', endDrag);
app.addEventListener('pointercancel', endDrag);

app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && ACT[el.dataset.act]) ACT[el.dataset.act](el.dataset, el, e);
});
app.addEventListener('toggle', (e) => { if (e.target.dataset && e.target.dataset.key) openState[e.target.dataset.key] = e.target.open; }, true);
app.addEventListener('input', (e) => { const f = IN[e.target.dataset.in]; if (f) f(e.target); });
app.addEventListener('change', (e) => { const f = CH[e.target.dataset.ch]; if (f) f(e.target); });
app.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'subin') ACT.subAdd(); });

render();

if ('serviceWorker' in navigator) {
  // כשיש גרסה חדשה, טוענים אותה מיד
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
}
