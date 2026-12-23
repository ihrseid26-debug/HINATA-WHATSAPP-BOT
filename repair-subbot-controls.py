from pathlib import Path
from datetime import datetime
import shutil
import sys

p = Path("src/command-router.js")
s = p.read_text(encoding="utf-8")

backup = Path("backups") / (
    "controls-repair-" + datetime.now().strftime("%Y%m%d-%H%M%S")
)
backup.mkdir(parents=True, exist_ok=True)
shutil.copy2(p, backup / p.name)
print("Backup created:", backup)

# 1) السماح للمالك أو مشرف المجموعة بإيقاظ البوت أثناء النوم.
old = """      const canWake =
        earlyIsOwner &&
        ['استيقط', 'استيقظ'].includes(earlyParsed?.name);

      if (!canWake) return;"""

new = """      let earlyIsAdmin = false;

      if (!earlyIsOwner && earlyParsed &&
          ['استيقط', 'استيقظ'].includes(earlyParsed.name)) {
        const earlySender =
          earlySenderIds.find(value =>
            value.endsWith('@s.whatsapp.net') ||
            value.endsWith('@c.us')
          ) || earlySenderIds[0];

        try {
          earlyIsAdmin = await isGroupAdmin(
            sock,
            jid,
            earlySender,
            earlySenderIds.find(value => value !== earlySender) || null
          );
        } catch (error) {
          logger.warn({ err: error, jid }, 'Could not verify wake permission');
        }
      }

      const canWake =
        ['استيقط', 'استيقظ'].includes(earlyParsed?.name) &&
        (earlyIsOwner || earlyIsAdmin);

      if (!canWake) return;"""

if s.count(old) != 1:
    sys.exit("STOP: لم أجد شرط الإيقاظ المتوقع. لم يتم تطبيق التعديل.")

s = s.replace(old, new, 1)

# 2) استبدال كتلة أوامر التحكم الناقصة بكتلة مكتملة.
start = s.find("  const controlNames =")
end = s.find("  const command = coreCommands.get(parsed.name);")

if start < 0 or end < 0 or end <= start:
    sys.exit("STOP: لم أجد حدود كتلة التحكم. لم يتم تطبيق التعديل.")

replacement = r"""  const controlNames = ['نام', 'استيقط', 'استيقظ', 'خاص', 'عام'];

  const modeArg = String(parsed.args?.[0] || '')
    .normalize('NFC')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/أ|إ|آ/g, 'ا')
    .trim();

  const isModeCommand =
    parsed.name === 'مود' &&
    ['ادمن', 'اعضاء'].includes(modeArg);

  const isControlCommand =
    controlNames.includes(parsed.name) || isModeCommand;

  if (isControlCommand) {
    if (!isGroup) {
      await sock.sendMessage(
        jid,
        { text: formatHinataReply('⚠️ أوامر التحكم تعمل داخل المجموعات فقط.') },
        { quoted: message }
      );
      return;
    }

    let controlAdmin = false;

    try {
      controlAdmin = await isGroupAdmin(
        sock, jid, senderJid, senderAltJid
      );
    } catch (error) {
      logger.warn({ err: error, jid }, 'Could not verify control permissions');
    }

    // كل بوت فرعي يقبل أوامر التحكم من مالكه أو مشرف المجموعة.
    if (!isSubbotOwner && !controlAdmin) {
      await sock.sendMessage(
        jid,
        {
          text: formatHinataReply(
            '🔒 هذا الأمر متاح لمالك البوت الفرعي أو مشرفي المجموعة فقط.'
          )
        },
        { quoted: message }
      );
      await reactToMessage(sock, jid, message, '🔒');
      return;
    }

    const previous = groupSettings.subbotControl || {
      sleeping: false,
      audience: 'members'
    };

    let sleeping = previous.sleeping === true;
    let audience = previous.audience || 'members';
    let confirmation = '';

    if (parsed.name === 'نام') {
      sleeping = true;
      confirmation = '🌙 دخل البوت الفرعي وضع النوم في هذه المجموعة.';
    } else if (
      parsed.name === 'استيقط' ||
      parsed.name === 'استيقظ'
    ) {
      sleeping = false;
      confirmation = '☀️ استيقظ البوت الفرعي وعاد للعمل.';
    } else if (parsed.name === 'خاص') {
      audience = 'private';
      confirmation = '👤 تم تفعيل الوضع الخاص: الردود لمالك البوت الفرعي فقط.';
    } else if (parsed.name === 'عام') {
      audience = 'members';
      confirmation = '🌍 تم تفعيل الوضع العام: الردود متاحة للجميع.';
    } else if (modeArg === 'ادمن') {
      audience = 'admins';
      confirmation = '🛡️ تم تفعيل وضع المشرفين ومالك البوت الفرعي.';
    } else if (modeArg === 'اعضاء') {
      audience = 'members';
      confirmation = '👥 تم تفعيل وضع الأعضاء: الردود متاحة للجميع.';
    }

    try {
      await settingsStore.setSubbotControl(jid, {
        sleeping,
        audience
      });

      await sock.sendMessage(
        jid,
        { text: formatHinataReply(confirmation) },
        { quoted: message }
      );

      await reactToMessage(sock, jid, message, '✅');
    } catch (error) {
      logger.error({ err: error, jid }, 'Could not save subbot controls');

      await sock.sendMessage(
        jid,
        {
          text: formatHinataReply(
            '❌ لم يتم حفظ الإعداد. تحقق من قاعدة البيانات وحاول مجددًا.'
          )
        },
        { quoted: message }
      );
    }

    return;
  }

  const subbotControl = groupSettings.subbotControl || {
    sleeping: false,
    audience: 'members'
  };

  if (subbotControl.sleeping === true) return;

  if (subbotControl.audience === 'private' && !isSubbotOwner) {
    await reactToMessage(sock, jid, message, '🔒');
    return;
  }

  if (subbotControl.audience === 'admins' && !isSubbotOwner) {
    let allowedAdmin = false;

    try {
      allowedAdmin = await isGroupAdmin(
        sock, jid, senderJid, senderAltJid
      );
    } catch (error) {
      logger.warn({ err: error, jid }, 'Could not verify subbot admin mode');
    }

    if (!allowedAdmin) {
      await reactToMessage(sock, jid, message, '🔒');
      return;
    }
  }

"""

s = s[:start] + replacement + s[end:]

# 3) تصحيح فحص صلاحية المشرف في الأوامر العادية.
old = """  let isAdmin = Boolean(key.fromMe);

  if (needsAdmin && !isAdmin) {
    try {
      isAdmin = await isGroupAdmin(
        sock,
        jid,
        senderJid,
        key.participantAlt
      );"""

new = """  let isAdmin = false;

  if (needsAdmin) {
    try {
      isAdmin = await isGroupAdmin(
        sock,
        jid,
        senderJid,
        senderAltJid
      );"""

if s.count(old) != 1:
    sys.exit("STOP: لم أجد فحص المشرف المتوقع. لم يتم حفظ التعديل.")

s = s.replace(old, new, 1)

p.write_text(s, encoding="utf-8")
print("PATCH_APPLIED")
