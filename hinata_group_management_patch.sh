#!/data/data/com.termux/files/usr/bin/bash
set -e
cd "$HOME/HINATA-SUBBOTS/HINATA"

mkdir -p backups
cp -p src/commands/core.js "backups/core.js.before-group-management-$(date +%Y%m%d-%H%M%S)"

cat > src/lib/group-management.js <<'EOF'
import { downloadMediaMessage } from '@whiskeysockets/baileys';

function unwrapMessage(message) {
  let current = message;
  while (current && typeof current === 'object') {
    if (current.ephemeralMessage?.message) current = current.ephemeralMessage.message;
    else if (current.viewOnceMessage?.message) current = current.viewOnceMessage.message;
    else if (current.viewOnceMessageV2?.message) current = current.viewOnceMessageV2.message;
    else if (current.documentWithCaptionMessage?.message) current = current.documentWithCaptionMessage.message;
    else break;
  }
  return current;
}

function findQuotedInfo(message) {
  const root = unwrapMessage(message?.message || message);
  const seen = new Set();
  const walk = value => {
    if (!value || typeof value !== 'object' || seen.has(value)) return null;
    seen.add(value);
    if (value.contextInfo?.quotedMessage) return value.contextInfo;
    for (const child of Object.values(value)) {
      if (child && typeof child === 'object') {
        const found = walk(child);
        if (found) return found;
      }
    }
    return null;
  };
  return walk(root);
}

function isImageMessage(message) {
  const content = unwrapMessage(message);
  return Boolean(content?.imageMessage);
}

function jidBase(value) {
  return String(value || '').trim().replace(/:\d+@/, '@');
}

function participantIds(participant) {
  return [participant?.id, participant?.jid, participant?.lid, participant?.phoneNumber]
    .filter(Boolean).map(jidBase);
}

async function getGroupAndCheckBot(ctx) {
  if (!ctx.jid?.endsWith('@g.us')) {
    await ctx.reply('⚠️ هذا الأمر يعمل داخل المجموعات فقط.');
    return null;
  }
  if (!ctx.isAdmin) {
    await ctx.reply('⛔ هذا الأمر للمشرفين فقط.');
    return null;
  }

  const metadata = await ctx.sock.groupMetadata(ctx.jid);
  const botIds = new Set([
    jidBase(ctx.sock.user?.id),
    jidBase(ctx.sock.user?.lid)
  ].filter(Boolean));
  const bot = metadata.participants?.find(p =>
    participantIds(p).some(id => botIds.has(id))
  );
  if (!bot || !bot.admin) {
    await ctx.reply('⚠️ يجب أن يكون HINATA مشرفًا لتنفيذ هذه العملية.');
    return null;
  }
  return metadata;
}

function commandText(ctx) {
  return String(ctx.args?.join(' ') || '').trim();
}

function register(commands, names, description, handler, reaction = '🌸') {
  for (const name of names) {
    commands.set(name, { description, handler, reaction, requiresAdmin: true });
  }
}

export function registerGroupManagementCommands(commands) {
  // مدخل القسم ظاهر في قائمة الأوامر، أما تنفيذ العمليات فيتطلب صلاحيات المشرف.
  commands.set('قسم_إدارة_المجموعة', {
    description: 'عرض أدوات إدارة إعدادات المجموعة',
    reaction: '🌸',
    handler: async ctx => {
      await ctx.reply(
        '╭━━〔 🌸 إِدَارَةُ الـمَـجْـمُـوعَـة 〕━━╮\n' +
        '『 𝑯𝑰𝑵𝑨𝑻𝑨 • 𝑮𝑹𝑶𝑼𝑷 𝑻𝑶𝑶𝑳𝑺 』\n\n' +
        '🖼️ .تغيير_صوره — بالرد على صورة\n' +
        '✏️ .تغيير_اسم اسم المجموعة\n' +
        '📝 .تغيير_وصف الوصف الجديد\n' +
        '🔗 .رابط_المجموعة\n' +
        '♻️ .تجديد_الرابط\n' +
        '📨 .طلبات_الانضمام\n' +
        '✅ .قبول — قبول كل الطلبات المعلقة\n' +
        '❌ .رفض — رفض كل الطلبات المعلقة\n\n' +
        '⚠️ أدوات هذا القسم للمشرفين، ويجب أن يكون HINATA مشرفًا أيضًا.\n' +
        '╰━━〔 🌸 HINATA 〕━━╯'
      );
    }
  });

  register(commands, ['تغيير_اسم'], 'تغيير اسم المجموعة', async ctx => {
    const subject = commandText(ctx);
    if (!subject) return ctx.reply('اكتب الاسم بعد الأمر. مثال: .تغيير_اسم عائلة HINATA');
    if (subject.length > 100) return ctx.reply('⚠️ اسم المجموعة طويل جدًا.');
    try {
      if (!await getGroupAndCheckBot(ctx)) return;
      await ctx.sock.groupUpdateSubject(ctx.jid, subject);
      await ctx.reply('✅ تم إرسال طلب تغيير اسم المجموعة بنجاح.');
    } catch (error) {
      console.error('[HINATA group subject]', error);
      await ctx.reply('❌ تعذر تغيير اسم المجموعة. تحقق من صلاحيات البوت وحاول مجددًا.');
    }
  }, '✏️');

  register(commands, ['تغيير_وصف'], 'تغيير وصف المجموعة', async ctx => {
    const description = commandText(ctx);
    if (!description) return ctx.reply('اكتب الوصف بعد الأمر.');
    if (description.length > 2048) return ctx.reply('⚠️ الوصف طويل جدًا.');
    try {
      if (!await getGroupAndCheckBot(ctx)) return;
      await ctx.sock.groupUpdateDescription(ctx.jid, description);
      await ctx.reply('✅ تم إرسال طلب تغيير وصف المجموعة بنجاح.');
    } catch (error) {
      console.error('[HINATA group description]', error);
      await ctx.reply('❌ تعذر تغيير وصف المجموعة.');
    }
  }, '📝');

  register(commands, ['تغيير_صوره', 'تغيير_صورة'], 'تغيير صورة المجموعة بالرد على صورة', async ctx => {
    try {
      if (!await getGroupAndCheckBot(ctx)) return;
      const info = findQuotedInfo(ctx.message);
      if (!info?.quotedMessage || !isImageMessage(info.quotedMessage)) {
        return ctx.reply('🖼️ ردّ على صورة بالأمر .تغيير_صوره');
      }
      const quoted = {
        key: {
          remoteJid: ctx.jid,
          fromMe: false,
          id: info.stanzaId,
          participant: info.participant || ctx.quotedParticipant || undefined
        },
        message: unwrapMessage(info.quotedMessage)
      };
      const buffer = await downloadMediaMessage(quoted, 'buffer', {});
      if (!Buffer.isBuffer(buffer) || !buffer.length) {
        return ctx.reply('❌ لم أتمكن من تنزيل الصورة المردود عليها.');
      }
      await ctx.sock.updateProfilePicture(ctx.jid, buffer);
      await ctx.reply('✅ تم تحديث صورة المجموعة.');
    } catch (error) {
      console.error('[HINATA group picture]', error);
      await ctx.reply('❌ تعذر تغيير الصورة. تأكد من أن الصورة متاحة وأن HINATA مشرف.');
    }
  }, '🖼️');

  register(commands, ['رابط_المجموعة'], 'عرض رابط دعوة المجموعة', async ctx => {
    try {
      if (!await getGroupAndCheckBot(ctx)) return;
      const code = await ctx.sock.groupInviteCode(ctx.jid);
      if (!code) return ctx.reply('❌ لم يتمكن واتساب من إرجاع رابط الدعوة.');
      await ctx.reply(`🔗 رابط المجموعة:\nhttps://chat.whatsapp.com/${code}`);
    } catch (error) {
      console.error('[HINATA group invite]', error);
      await ctx.reply('❌ تعذر جلب رابط المجموعة.');
    }
  }, '🔗');

  register(commands, ['تجديد_الرابط'], 'إبطال رابط الدعوة السابق وإنشاء رابط جديد', async ctx => {
    try {
      if (!await getGroupAndCheckBot(ctx)) return;
      const code = await ctx.sock.groupRevokeInvite(ctx.jid);
      if (!code) return ctx.reply('⚠️ تم تنفيذ الطلب، لكن لم يصل رابط جديد. استخدم .رابط_المجموعة');
      await ctx.reply(`♻️ تم تجديد رابط الدعوة:\nhttps://chat.whatsapp.com/${code}`);
    } catch (error) {
      console.error('[HINATA group revoke invite]', error);
      await ctx.reply('❌ تعذر تجديد الرابط.');
    }
  }, '♻️');

  async function getPending(ctx) {
    if (typeof ctx.sock.groupRequestParticipantsList !== 'function') {
      await ctx.reply('⚠️ إصدار Baileys الحالي لا يوفّر واجهة قراءة طلبات الانضمام.');
      return null;
    }
    const pending = await ctx.sock.groupRequestParticipantsList(ctx.jid);
    return Array.isArray(pending) ? pending : [];
  }

  register(commands, ['طلبات_الانضمام'], 'عرض عدد طلبات الانضمام المعلقة', async ctx => {
    try {
      if (!await getGroupAndCheckBot(ctx)) return;
      const pending = await getPending(ctx);
      if (!pending) return;
      await ctx.reply(`📨 طلبات الانضمام المعلقة: ${pending.length}`);
    } catch (error) {
      console.error('[HINATA group requests]', error);
      await ctx.reply('❌ تعذر جلب طلبات الانضمام.');
    }
  }, '📨');

  async function processRequests(ctx, action) {
    try {
      if (!await getGroupAndCheckBot(ctx)) return;
      if (typeof ctx.sock.groupRequestParticipantsUpdate !== 'function') {
        return ctx.reply('⚠️ إصدار Baileys الحالي لا يوفّر واجهة معالجة طلبات الانضمام.');
      }
      const pending = await getPending(ctx);
      if (!pending) return;
      const ids = pending.map(item => item.jid || item.id).filter(Boolean);
      if (!ids.length) return ctx.reply('📭 لا توجد طلبات انضمام معلقة.');
      let succeeded = 0;
      for (const jid of ids) {
        try {
          const result = await ctx.sock.groupRequestParticipantsUpdate(ctx.jid, [jid], action);
          if (Array.isArray(result) && result.some(item =>
            item.status === '200' || item.status === 200 || item.status === 'success'
          )) succeeded++;
        } catch (error) {
          console.error(`[HINATA request ${action}]`, error);
        }
      }
      await ctx.reply(`${action === 'approve' ? '✅' : '❌'} تمت معالجة ${succeeded} من أصل ${ids.length} طلبات.`);
    } catch (error) {
      console.error(`[HINATA group requests ${action}]`, error);
      await ctx.reply('❌ تعذرت معالجة طلبات الانضمام.');
    }
  }

  register(commands, ['قبول'], 'قبول طلبات الانضمام المعلقة', ctx => processRequests(ctx, 'approve'), '✅');
  register(commands, ['رفض'], 'رفض طلبات الانضمام المعلقة', ctx => processRequests(ctx, 'reject'), '❌');
}
EOF

python - <<'PY'
from pathlib import Path
p = Path('src/commands/core.js')
s = p.read_text()
imp = "import { registerGroupManagementCommands } from '../lib/group-management.js';\n"
if imp not in s:
    marker = "import { registerMemberExtrasCommands } from '../lib/member-extras.js';\n"
    if marker not in s: raise SystemExit('لم أجد موضع الاستيراد المتوقع؛ لم أعدّل core.js')
    s = s.replace(marker, marker + imp, 1)
call = 'registerGroupManagementCommands(coreCommands);\n'
if call not in s:
    marker = 'registerMemberExtrasCommands(coreCommands);\n'
    if marker not in s: raise SystemExit('لم أجد موضع تسجيل الأوامر؛ لم أعدّل core.js')
    s = s.replace(marker, marker + call, 1)
row = "    { title: '🔐 الإدارة والتحكم', description: 'قفل وفتح المجموعة والتنصيب', id: '.خيارات_الإدارة' },\n"
newrow = row + "    { title: '🌸 إدارة المجموعة', description: 'الاسم والصورة والوصف والرابط وطلبات الانضمام', id: '.قسم_إدارة_المجموعة' },\n"
if "id: '.قسم_إدارة_المجموعة'" not in s:
    if row not in s: raise SystemExit('لم أجد سطر قسم الإدارة المتوقع؛ أُضيف ملف الوحدة لكن لم أعدّل القائمة')
    s = s.replace(row, newrow, 1)
p.write_text(s)
PY

node --check src/lib/group-management.js
node --check src/commands/core.js
npm run check

echo
echo '✅ انتهى تطبيق التعديل والفحوصات.'
