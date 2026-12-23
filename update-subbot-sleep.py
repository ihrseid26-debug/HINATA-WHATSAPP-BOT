from pathlib import Path
from datetime import datetime
import shutil
import sys

p = Path("src/command-router.js")
s = p.read_text()

backup_dir = Path("backups") / (
    "sleep-gate-" + datetime.now().strftime("%Y%m%d-%H%M%S")
)
backup_dir.mkdir(parents=True, exist_ok=True)
shutil.copy2(p, backup_dir / p.name)
print("Backup:", backup_dir)

old = """  const isGroup = jid.endsWith('@g.us');

  // فحص كل رسائل المجموعة، حتى الرسائل التي ليست أوامر."""

new = """  const isGroup = jid.endsWith('@g.us');

  // عند النوم: لا تمرر أي رسالة إلى الحماية أو الأوامر.
  // الاستثناء الوحيد: المالك يستطيع إيقاظ البوت.
  if (isGroup) {
    const earlyBody = extractMessageText(message.message);
    const earlyParsed = earlyBody
      ? parseCommand(earlyBody, config.prefix)
      : null;

    const earlySenderIds = [
      key.participant,
      key.participantAlt,
      message.participant,
      message.participantAlt
    ].filter(value => typeof value === 'string' && value.includes('@'));

    const earlyOwnerIds = [
      subbotOwnerJid,
      subbotOwnerAltJid
    ].filter(value => typeof value === 'string' && value.includes('@'));

    const earlyIsOwner = earlyOwnerIds.some(owner =>
      earlySenderIds.includes(owner)
    );

    const earlySettings = await settingsStore.get(jid);
    const isSleeping = earlySettings.subbotControl?.sleeping === true;

    if (isSleeping) {
      const canWake =
        earlyIsOwner &&
        ['استيقط', 'استيقظ'].includes(earlyParsed?.name);

      if (!canWake) return;
    }
  }

  // فحص كل رسائل المجموعة، حتى الرسائل التي ليست أوامر."""

if s.count(old) != 1:
    sys.exit("STOP: موضع بداية فحص المجموعة غير مطابق. لم يتم التعديل.")

s = s.replace(old, new, 1)

old = """  const command = coreCommands.get(parsed.name);
  if (!command) return;"""

new = """  const command = coreCommands.get(parsed.name);
  if (!command) {
    await sock.sendMessage(
      jid,
      {
        text: formatHinataReply(
          '❔ هذا الأمر غير موجود. اكتب .اوامر لعرض قائمة الأوامر.'
        )
      },
      { quoted: message }
    );
    return;
  }"""

if s.count(old) != 1:
    sys.exit("STOP: موضع الأمر غير المعروف غير مطابق.")

s = s.replace(old, new, 1)
p.write_text(s)
print("PATCH_APPLIED")
