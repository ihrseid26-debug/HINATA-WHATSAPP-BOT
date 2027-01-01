import fs from 'node:fs/promises';
import path from 'node:path';
import { MessageBuilder } from 'zaileys';

const installed = new WeakSet();
const queues = new Map();
const MAX_IDS = 20000;
const MAX_DAYS = 120;

const categories = [
  'text', 'image', 'video', 'sticker', 'audio',
  'document', 'link', 'location', 'poll', 'contact', 'other'
];

function emptyStats() {
  return Object.fromEntries(categories.map(key => [key, 0]));
}

function emptyData() {
  return {
    version: 1,
    total: 0,
    links: 0,
    bot: { total: 0, categories: emptyStats() },
    members: {},
    categories: emptyStats(),
    daily: {},
    hours: Array(24).fill(0),
    events: { join: 0, leave: 0, promote: 0, demote: 0 },
    seen: [],
    updatedAt: null
  };
}

function unwrap(content) {
  let current = content || {};
  for (let i = 0; i < 8; i++) {
    const wrapper = [
      'ephemeralMessage',
      'viewOnceMessage',
      'viewOnceMessageV2',
      'viewOnceMessageV2Extension',
      'documentWithCaptionMessage',
      'editedMessage'
    ].find(key => current?.[key]?.message);

    if (!wrapper) break;
    current = current[wrapper].message;
  }
  return current || {};
}

function getText(content) {
  const m = unwrap(content);
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    m.documentWithCaptionMessage?.message?.documentMessage?.caption ||
    ''
  );
}

function classify(content) {
  const m = unwrap(content);
  const keys = Object.keys(m);

  if (m.imageMessage) return 'image';
  if (m.videoMessage) return 'video';
  if (m.stickerMessage) return 'sticker';
  if (m.audioMessage) return 'audio';
  if (m.documentMessage || m.documentWithCaptionMessage) return 'document';
  if (m.locationMessage || m.liveLocationMessage) return 'location';
  if (m.pollCreationMessage || m.pollCreationMessageV3) return 'poll';
  if (m.contactMessage || m.contactsArrayMessage) return 'contact';
  if (m.conversation || m.extendedTextMessage) return 'text';
  if (keys.some(key => /reaction/i.test(key))) return 'other';
  return 'other';
}

function classifyOutgoing(content) {
  if (!content || typeof content !== 'object') return 'other';
  if (content.image) return 'image';
  if (content.video) return 'video';
  if (content.sticker) return 'sticker';
  if (content.audio) return 'audio';
  if (content.document) return 'document';
  if (content.location || content.liveLocation) return 'location';
  if (content.poll || content.pollCreationMessage) return 'poll';
  if (content.contacts || content.contact || content.vcard) return 'contact';
  if (typeof content.text === 'string' || typeof content.caption === 'string') return 'text';
  return 'other';
}

function fileFor(databaseDir, sessionId, jid) {
  const safeSession = Buffer.from(String(sessionId || 'main')).toString('base64url');
  const safeGroup = Buffer.from(jid).toString('base64url');
  return path.join(databaseDir, 'group-analytics', safeSession, `${safeGroup}.json`);
}

async function readData(file) {
  try {
    const parsed = JSON.parse(await fs.readFile(file, 'utf8'));
    return { ...emptyData(), ...parsed };
  } catch (error) {
    if (error.code === 'ENOENT') return emptyData();
    throw error;
  }
}

function trimDays(data) {
  const keys = Object.keys(data.daily).sort();
  for (const key of keys.slice(0, Math.max(0, keys.length - MAX_DAYS))) {
    delete data.daily[key];
  }
}

async function updateFile(file, operation) {
  const previous = queues.get(file) || Promise.resolve();

  const next = previous.catch(() => {}).then(async () => {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const data = await readData(file);
    await operation(data);

    trimDays(data);
    data.updatedAt = new Date().toISOString();

    const temporary = `${file}.${process.pid}.tmp`;
    await fs.writeFile(temporary, JSON.stringify(data), 'utf8');
    await fs.rename(temporary, file);
  });

  queues.set(file, next);
  try {
    await next;
  } finally {
    if (queues.get(file) === next) queues.delete(file);
  }
}

function increment(data, category, sender, name, isBot, timestamp) {
  const date = new Date(timestamp);
  const day = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-');

  const hour = date.getHours();
  if (!data.daily[day]) {
    data.daily[day] = { total: 0, bot: 0, links: 0, categories: emptyStats() };
  }

  data.total++;
  data.categories[category] = (data.categories[category] || 0) + 1;
  data.daily[day].total++;
  data.daily[day].categories[category]++;
  data.hours[hour] = (data.hours[hour] || 0) + 1;

  if (isBot) {
    data.bot.total++;
    data.bot.categories[category]++;
    data.daily[day].bot++;
    return;
  }

  const id = sender || 'unknown';
  if (!data.members[id]) {
    data.members[id] = {
      name: name || id,
      total: 0,
      categories: emptyStats(),
      lastSeen: null
    };
  }

  const member = data.members[id];
  if (name) member.name = name;
  member.total++;
  member.categories[category]++;
  member.lastSeen = new Date(timestamp).toISOString();
}

async function record({
  databaseDir, sessionId, jid, id, sender, name,
  content, isBot = false, timestamp = Date.now(), forcedCategory
}) {
  if (!databaseDir || !jid?.endsWith('@g.us') || !id) return;

  const file = fileFor(databaseDir, sessionId, jid);
  const category = forcedCategory || classify(content);
  const text = getText(content) ||
    (typeof content?.text === 'string' ? content.text : '') ||
    (typeof content?.caption === 'string' ? content.caption : '');

  await updateFile(file, data => {
    if (data.seen.includes(id)) return;

    increment(data, category, sender, name, isBot, timestamp);

    if (text && /https?:\/\/|www\./i.test(text)) {
      data.links = (data.links || 0) + 1;

      const date = new Date(timestamp);
      const day = [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0')
      ].join('-');

      if (data.daily[day]) {
        data.daily[day].links = (data.daily[day].links || 0) + 1;
      }
    }

    data.seen.push(id);
    if (data.seen.length > MAX_IDS) {
      data.seen.splice(0, data.seen.length - MAX_IDS);
    }
  });
}

export function recordIncomingGroupMessage({
  databaseDir, sessionId = 'main', message
}) {
  const key = message?.key;
  if (!key || key.fromMe || !key.remoteJid?.endsWith('@g.us')) return;

  return record({
    databaseDir,
    sessionId,
    jid: key.remoteJid,
    id: key.id,
    sender: key.participant || message.participant || 'unknown',
    name: message.pushName || '',
    content: message.message,
    timestamp: Number(message.messageTimestamp || Date.now() / 1000) * 1000
  });
}

export function installGroupAnalyticsSocket(sock, {
  databaseDir, sessionId = 'main', logger = console
}) {
  if (!sock?.sendMessage || installed.has(sock)) return sock;
  installed.add(sock);

  const original = sock.sendMessage.bind(sock);

  sock.sendMessage = async (jid, content, options) => {
    const result = await original(jid, content, options);

    if (jid?.endsWith('@g.us') && result?.key?.id) {
      try {
        await record({
          databaseDir,
          sessionId,
          jid,
          id: result.key.id,
          sender: '__bot__',
          name: 'HINATA BOT',
          content,
          isBot: true,
          forcedCategory: classifyOutgoing(content)
        });
      } catch (error) {
        logger.warn?.({ err: error, jid }, 'Group analytics outgoing record failed');
      }
    }

    return result;
  };

  sock.ev?.on('group-participants.update', update => {
    const jid = update?.id;
    if (!jid?.endsWith('@g.us')) return;

    const action = update.action;
    const field = ({
      add: 'join',
      remove: 'leave',
      promote: 'promote',
      demote: 'demote'
    })[action];

    if (!field) return;

    updateFile(fileFor(databaseDir, sessionId, jid), data => {
      data.events[field] += update.participants?.length || 1;
    }).catch(error => {
      logger.warn?.({ err: error, jid }, 'Group analytics event record failed');
    });
  });

  return sock;
}

async function loadGroup(databaseDir, sessionId, jid) {
  return readData(fileFor(databaseDir, sessionId, jid));
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;',
    '"': '&quot;', "'": '&#39;'
  })[char]);
}

function buildHtml(data, groupName) {
  const safeData = JSON.stringify(data).replace(/</g, '\\u003c');
  const safeName = escapeHtml(groupName || 'إحصائيات المجموعة');

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>HINATA GROUP ANALYTICS</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#100b10;color:#f8edf2;font-family:Arial,sans-serif}
header{padding:22px 17px;background:linear-gradient(135deg,#451321,#170d16);border-bottom:1px solid #76502d}
h1{font-size:21px;margin:0 0 7px}header p{color:#d8b9c3;font-size:12px;margin:0}
nav{display:flex;gap:7px;padding:12px;overflow:auto;background:#191018;position:sticky;top:0}
nav button{white-space:nowrap;border:1px solid #56303e;background:#281722;color:#f7dce6;padding:10px 13px;border-radius:12px}
nav button.active{background:#8b334d;border-color:#d4a45f;color:white}
main{padding:14px;max-width:850px;margin:auto}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.card{background:#211620;border:1px solid #49303c;border-radius:15px;padding:14px;margin-bottom:10px}
.card small{color:#c9aab6}.number{font-size:25px;font-weight:bold;color:#f1c879;margin-top:8px}
.section{font-size:16px;margin:8px 0 13px}.row{display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid #382733}
.muted{color:#bca7b1;font-size:12px;line-height:1.7}.bar{height:8px;background:#392633;border-radius:9px;overflow:hidden;margin-top:7px}
.bar i{display:block;height:100%;background:linear-gradient(90deg,#9a3c58,#e6bd71);border-radius:9px}
.person{display:flex;justify-content:space-between;gap:12px;align-items:center}
.pill{font-size:11px;color:#f1c879;background:#392431;padding:5px 9px;border-radius:20px}
.page{display:none}.page.active{display:block}.notice{color:#d7b7c2;font-size:11px;text-align:center;padding:18px}

/* HINATA-SMOOTH-ANIMATION-V1 */

/* Animated star field */
body{
  min-height:100vh;
  overflow-x:hidden;
  background-color:#100b10;
  background-image:
    radial-gradient(1.5px 1.5px at 12% 22%,rgba(255,224,166,.8) 50%,transparent 100%),
    radial-gradient(2px 2px at 75% 18%,rgba(255,239,210,.65) 50%,transparent 100%),
    radial-gradient(1px 1px at 42% 65%,rgba(231,174,193,.7) 50%,transparent 100%),
    radial-gradient(1.5px 1.5px at 88% 78%,rgba(255,215,153,.7) 50%,transparent 100%),
    radial-gradient(1px 1px at 25% 88%,rgba(255,255,255,.55) 50%,transparent 100%);
  background-size:230px 230px,310px 310px,270px 270px,350px 350px,190px 190px;
  animation:hinataStars 32s linear infinite;
}

body::before,
body::after{
  content:"";
  position:fixed;
  inset:-35%;
  pointer-events:none;
  z-index:0;
}

body::before{
  background:
    linear-gradient(115deg,transparent 38%,rgba(218,169,102,.035) 46%,rgba(255,220,170,.13) 49%,rgba(218,169,102,.035) 52%,transparent 60%),
    linear-gradient(70deg,transparent 60%,rgba(151,55,88,.07) 68%,transparent 76%);
  transform:translateX(-45%) rotate(-8deg);
  animation:hinataRaySweep 17s ease-in-out infinite alternate;
}

body::after{
  background:
    radial-gradient(ellipse at 15% 20%,rgba(139,51,77,.15),transparent 42%),
    radial-gradient(ellipse at 85% 65%,rgba(212,164,95,.09),transparent 40%);
  animation:hinataGlow 12s ease-in-out infinite alternate;
}

header,nav,main{
  position:relative;
  z-index:1;
}

header{
  overflow:hidden;
  background:
    linear-gradient(120deg,rgba(69,19,33,.97),rgba(23,13,22,.96));
  background-size:200% 200%;
  animation:hinataHeader 12s ease infinite;
}

header h1{
  text-shadow:0 0 18px rgba(241,200,121,.28);
}

nav{
  backdrop-filter:blur(14px);
  -webkit-backdrop-filter:blur(14px);
  border-bottom:1px solid rgba(212,164,95,.12);
}

nav button{
  transition:transform .3s ease,background .3s ease,
    border-color .3s ease,box-shadow .3s ease;
}

nav button:active{
  transform:scale(.94);
}

nav button.active{
  box-shadow:0 0 18px rgba(139,51,77,.28);
}

.card{
  position:relative;
  overflow:hidden;
  transition:transform .35s ease,border-color .35s ease,
    box-shadow .35s ease;
  animation:hinataCardIn .65s both;
}

.card::before{
  content:"";
  position:absolute;
  top:-100%;
  left:-65%;
  width:35%;
  height:300%;
  transform:rotate(25deg);
  background:linear-gradient(90deg,transparent,rgba(255,226,180,.075),transparent);
  pointer-events:none;
  animation:hinataCardShine 8s ease-in-out infinite;
}

.card:hover{
  transform:translateY(-3px);
  border-color:rgba(212,164,95,.48);
  box-shadow:0 9px 28px rgba(0,0,0,.22),0 0 14px rgba(212,164,95,.07);
}

.grid .card:nth-child(2){animation-delay:.08s}
.grid .card:nth-child(3){animation-delay:.16s}
.grid .card:nth-child(4){animation-delay:.24s}

.number{
  text-shadow:0 0 16px rgba(241,200,121,.18);
  animation:hinataNumberGlow 4s ease-in-out infinite;
}

.bar{
  position:relative;
  background:rgba(57,38,51,.8);
}

.bar i{
  transform-origin:right center;
  animation:hinataBarIn 1.1s cubic-bezier(.2,.8,.2,1) both;
  box-shadow:0 0 10px rgba(230,189,113,.22);
}

.pill{
  transition:background .3s ease,transform .3s ease;
}

.person:hover .pill{
  background:#513044;
  transform:scale(1.04);
}

.page{
  display:none;
}

.page.active{
  display:block;
  animation:hinataPageIn .48s cubic-bezier(.2,.75,.25,1) both;
}

.row{
  transition:background .25s ease,padding .25s ease;
}

.row:hover{
  background:rgba(212,164,95,.035);
}

.notice{
  opacity:.8;
  animation:hinataGlow 5s ease-in-out infinite alternate;
}

@keyframes hinataStars{
  from{background-position:0 0,0 0,0 0,0 0,0 0}
  to{background-position:230px 180px,-310px 240px,270px -200px,-350px 280px,190px -190px}
}

@keyframes hinataRaySweep{
  0%{transform:translateX(-35%) rotate(-8deg);opacity:.45}
  50%{opacity:1}
  100%{transform:translateX(35%) rotate(-8deg);opacity:.55}
}

@keyframes hinataGlow{
  from{opacity:.55}
  to{opacity:1}
}

@keyframes hinataHeader{
  0%,100%{background-position:0% 50%}
  50%{background-position:100% 50%}
}

@keyframes hinataCardIn{
  from{opacity:0;transform:translateY(13px)}
  to{opacity:1;transform:translateY(0)}
}

@keyframes hinataCardShine{
  0%,65%{left:-65%;opacity:0}
  75%{opacity:1}
  100%{left:140%;opacity:0}
}

@keyframes hinataNumberGlow{
  0%,100%{text-shadow:0 0 8px rgba(241,200,121,.12)}
  50%{text-shadow:0 0 18px rgba(241,200,121,.35)}
}

@keyframes hinataBarIn{
  from{transform:scaleX(0);opacity:.4}
  to{transform:scaleX(1);opacity:1}
}

@keyframes hinataPageIn{
  from{opacity:0;transform:translateY(9px)}
  to{opacity:1;transform:translateY(0)}
}

@media(prefers-reduced-motion:reduce){
  *,*::before,*::after{
    animation-duration:.01ms!important;
    animation-iteration-count:1!important;
    scroll-behavior:auto!important;
    transition-duration:.01ms!important;
  }
  body::before,body::after{display:none}
}

@media(min-width:600px){.grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
</style>
</head>
<body>
<header><h1>❄️ ${safeName}</h1><p>HINATA • لوحة تحليل المجموعة</p></header>
<nav>
<button class="active" data-page="overview">الرئيسية</button>
<button data-page="members">الأعضاء</button>
<button data-page="bot">البوت</button>
<button data-page="media">الوسائط</button>
<button data-page="activity">النشاط</button>
<button data-page="group">المجموعة</button>
</nav>
<main>
<section id="overview" class="page active">
<h2 class="section">نظرة عامة</h2>
<div class="grid" id="overviewCards"></div>
<div class="card"><h3 class="section">أنواع الرسائل</h3><div id="overviewTypes"></div></div>
<div class="card"><h3 class="section">آخر 7 أيام</h3><div id="weekChart"></div></div>
</section>
<section id="members" class="page">
<h2 class="section">إحصائيات الأعضاء</h2>
<div class="card"><div class="muted">ترتيب الأعضاء حسب عدد الرسائل المسجلة</div><div id="membersList"></div></div>
</section>
<section id="bot" class="page">
<h2 class="section">صفحة البوت المستقلة</h2>
<div class="grid" id="botCards"></div>
<div class="card"><h3 class="section">أنواع رسائل البوت</h3><div id="botTypes"></div></div>
</section>
<section id="media" class="page">
<h2 class="section">الوسائط والمحتوى</h2>
<div class="card" id="mediaList"></div>
</section>
<section id="activity" class="page">
<h2 class="section">النشاط والوقت</h2>
<div class="card"><h3 class="section">نشاط الساعات</h3><div id="hoursList"></div></div>
<div class="card"><h3 class="section">النشاط اليومي</h3><div id="daysList"></div></div>
</section>
<section id="group" class="page">
<h2 class="section">أحداث المجموعة</h2>
<div class="grid" id="eventCards"></div>
<div class="card muted">يبدأ التسجيل من وقت تفعيل النظام. لا يمكن استرجاع إحصائيات الرسائل القديمة غير الموجودة في قاعدة البيانات.</div>
</section>
<p class="notice">HINATA ANALYTICS • يتم تحديث البيانات عند فتح الأمر مجددًا</p>
</main>
<script>
const D=${safeData};
const labels={text:'نصوص',image:'صور',video:'فيديو',sticker:'ملصقات',audio:'صوتيات',document:'ملفات',link:'روابط',location:'مواقع',poll:'استطلاعات',contact:'جهات اتصال',other:'أخرى'};
const $=id=>document.getElementById(id);
const number=n=>Number(n||0).toLocaleString('ar');
function card(label,value){return '<div class="card"><small>'+label+'</small><div class="number">'+number(value)+'</div></div>'}
function rows(obj){return Object.entries(labels).map(([k,v])=>'<div class="row"><span>'+v+'</span><b>'+number(obj?.[k])+'</b></div>').join('')}
function bars(entries){const max=Math.max(1,...entries.map(x=>x[1]));return entries.map(([name,value])=>'<div class="row"><div style="flex:1">'+name+'<div class="bar"><i style="width:'+(value/max*100)+'%"></i></div></div><b>'+number(value)+'</b></div>').join('')}
$('overviewCards').innerHTML=card('كل الرسائل',D.total)+card('الأعضاء المسجلون',Object.keys(D.members||{}).length)+card('رسائل البوت',D.bot?.total)+card('رسائل الأعضاء',Math.max(0,D.total-(D.bot?.total||0)));
$('overviewTypes').innerHTML=rows(D.categories);
$('botCards').innerHTML=card('إجمالي رسائل البوت',D.bot?.total)+card('نسبة من الإجمالي',D.total?Math.round((D.bot.total/D.total)*100)+'%':'0%');
$('botTypes').innerHTML=rows(D.bot?.categories);
const members=Object.entries(D.members||{}).sort((a,b)=>b[1].total-a[1].total);
$('membersList').innerHTML=members.length?members.map(([id,m],i)=>'<div class="row person"><span>'+(i+1)+'. '+String(m.name||id).replace(/[&<>"']/g,'')+'<div class="muted">'+String(id).replace(/[&<>"']/g,'')+'</div></span><span class="pill">'+number(m.total)+' رسالة</span></div>').join(''):'لا توجد بيانات أعضاء بعد.';
$('mediaList').innerHTML=rows(D.categories);
const days=Object.entries(D.daily||{}).sort((a,b)=>a[0].localeCompare(b[0]));
$('daysList').innerHTML=bars(days.slice(-30).map(([d,v])=>[d,v.total]));
$('weekChart').innerHTML=bars(days.slice(-7).map(([d,v])=>[d,v.total]));
$('hoursList').innerHTML=bars((D.hours||[]).map((v,i)=>[String(i).padStart(2,'0')+':00',v]));
$('eventCards').innerHTML=card('انضمام',D.events?.join)+card('مغادرة',D.events?.leave)+card('ترقية مشرف',D.events?.promote)+card('إزالة إشراف',D.events?.demote);
document.querySelectorAll('nav button').forEach(button=>button.addEventListener('click',()=>{
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b===button));
 document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p.id===button.dataset.page));
}));
</script>
</body></html>`;
}

export async function showGroupAnalytics(ctx) {
  if (!ctx.jid?.endsWith('@g.us')) {
    return ctx.reply('❄️ هذا الأمر يعمل داخل المجموعات فقط.');
  }

  const databaseDir = ctx.config?.databaseDir;
  if (!databaseDir) {
    return ctx.reply('تعذر تحديد مجلد قاعدة البيانات.');
  }

  const sessionId = ctx.subbotSessionId || 'main';
  const data = await loadGroup(databaseDir, sessionId, ctx.jid);

  let groupName = 'إحصائيات المجموعة';
  try {
    const metadata = await ctx.sock.groupMetadata(ctx.jid);
    groupName = metadata?.subject || groupName;
  } catch {}

  const html = buildHtml(data, groupName);
  const builder = MessageBuilder.create(ctx.sock, ctx.jid);

  await builder.htmlApp(html, {
    title: 'HINATA GROUP STATS',
    height: 720,
    device: 'android',
    fallback: '❄️ افتح هذا الأمر من واتساب Android لعرض لوحة الإحصائيات.',
    maxBytes: 262144,
    bypassDownload: false
  });
}

export function registerGroupAnalyticsCommands(commands) {
  const handler = async ctx => {
    try {
      await showGroupAnalytics(ctx);
    } catch (error) {
      console.error('[GROUP ANALYTICS]', error);
      await ctx.reply('تعذر فتح لوحة الإحصائيات: ' + (error.message || 'خطأ غير معروف'));
    }
  };

  const entry = {
    description: 'لوحة إحصائيات المجموعة التفاعلية',
    category: 'group',
    adminOnly: false,
    botAdminOnly: false,
    reaction: '📊',
    handler
  };

  for (const alias of [
    'احصائيات', 'إحصائيات', 'احصاء', 'إحصاء',
    'stats', 'groupstats'
  ]) {
    commands.set(alias, entry);
  }
}
