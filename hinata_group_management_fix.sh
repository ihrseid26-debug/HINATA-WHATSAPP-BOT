#!/data/data/com.termux/files/usr/bin/bash
set -e
cd "$HOME/HINATA-SUBBOTS/HINATA"

FILE='src/lib/group-management.js'
[ -f "$FILE" ] || { echo '❌ الملف غير موجود: src/lib/group-management.js'; exit 1; }
mkdir -p backups
cp -p "$FILE" "backups/group-management.js.before-fix-$(date +%Y%m%d-%H%M%S)"

python - <<'PY'
from pathlib import Path
p = Path('src/lib/group-management.js')
s = p.read_text()
# اجعل رابط المجموعة متاحًا بالاسم المختصر .رابط مع الإبقاء على الاسم القديم.
s = s.replace("register(commands, ['رابط_المجموعة'], 'عرض رابط دعوة المجموعة'", "register(commands, ['رابط', 'رابط_المجموعة'], 'عرض رابط دعوة المجموعة'")
# غيّر رمز قسم إدارة المجموعة فقط، مع رمز تفاعل القسم والافتراضي لأوامره.
s = s.replace("function register(commands, names, description, handler, reaction = '🌸')", "function register(commands, names, description, handler, reaction = '⚙️')")
s = s.replace("    reaction: '🌸',\n    handler: async ctx => {\n      await ctx.reply(\n        '╭━━〔 🌸 إِدَارَةُ الـمَـجْـمُـوعَـة 〕━━╮\\n' +", "    reaction: '⚙️',\n    handler: async ctx => {\n      await ctx.reply(\n        '╭━━〔 ⚙️ إِدَارَةُ الـمَـجْـمُـوعَـة 〕━━╮\\n' +")
s = s.replace("'╰━━〔 🌸 HINATA 〕━━╯'", "'╰━━〔 ⚙️ HINATA 〕━━╯'", 1)
# تحديث تعليمات الرابط داخل نص القسم.
s = s.replace("'🔗 .رابط_المجموعة\\n'", "'🔗 .رابط\\n'")
# تحسين تنزيل الصورة المقتبس عليها: تمرير سياق إعادة طلب الوسائط في Baileys 7.
s = s.replace("participant: info.participant || ctx.quotedParticipant || undefined", "participant: info.participant || info.participantAlt || ctx.quotedParticipant || undefined")
s = s.replace("const buffer = await downloadMediaMessage(quoted, 'buffer', {});", "const buffer = await downloadMediaMessage(\n        quoted,\n        'buffer',\n        {},\n        { logger: console, reuploadRequest: ctx.sock.updateMediaMessage?.bind(ctx.sock) }\n      );")
# افصل أخطاء الصورة عن بعضها لتحديد السبب بدل رسالة عامة مضللة.
s = s.replace("    try {\n      if (!await getGroupAndCheckBot(ctx)) return;\n      const info = findQuotedInfo(ctx.message);", "    let stage = 'permissions';\n    try {\n      if (!await getGroupAndCheckBot(ctx)) return;\n      stage = 'quoted-image';\n      const info = findQuotedInfo(ctx.message);")
s = s.replace("      const buffer = await downloadMediaMessage(\n", "      stage = 'download';\n      const buffer = await downloadMediaMessage(\n")
s = s.replace("      await ctx.sock.updateProfilePicture(ctx.jid, buffer);", "      stage = 'upload';\n      await ctx.sock.updateProfilePicture(ctx.jid, buffer);")
s = s.replace("      await ctx.reply('❌ تعذر تغيير الصورة. تأكد من أن الصورة متاحة وأن HINATA مشرف.');", "      const message = stage === 'download'\n        ? '❌ تعذر تنزيل الصورة. أعد إرسال الصورة ثم ردّ عليها بالأمر.'\n        : stage === 'upload'\n          ? '❌ تعذر رفع الصورة. تحقق من صلاحية HINATA كمشرف ومن واجهة تحديث صورة المجموعة.'\n          : '❌ تعذر تنفيذ تغيير الصورة. تحقق من صلاحيات المشرف.';\n      await ctx.reply(message);")
p.write_text(s)
PY

node --check "$FILE"
npm run check

echo
echo '===== تحقق من التعديلات ====='
grep -nE "رابط\x27|رابط_المجموعة|إِدَارَةُ الـمَـجْـمُـوعَـة|stage = 'download'|reuploadRequest" "$FILE"
echo
echo '✅ انتهى الإصلاح واجتازت الملفات الفحوصات.'
