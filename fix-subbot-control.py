from pathlib import Path
from datetime import datetime
import shutil
import sys

def replace_once(file, old, new, label):
    s = file.read_text()
    count = s.count(old)
    if count != 1:
        sys.exit(f"STOP: {label}: expected 1 match, found {count}")
    file.write_text(s.replace(old, new, 1))
    print("OK:", label)

base = Path.cwd()
router = base / "src/command-router.js"
subbots = base / "src/lib/subbots.js"
core = base / "src/commands/core.js"

for f in (router, subbots, core):
    if not f.is_file():
        sys.exit(f"STOP: Missing {f}")

backup = base / "backups" / (
    "subbot-control-" + datetime.now().strftime("%Y%m%d-%H%M%S")
)
backup.mkdir(parents=True, exist_ok=True)

for f in (router, subbots, core):
    shutil.copy2(f, backup / f.name)

print("Backup:", backup)

# 1. Store owner identity in every subbot session.
replace_once(
    subbots,
    """      notify: notify || existing?.notify || null,
      notifiedConnected: existing?.notifiedConnected || false,""",
    """      notify: notify || existing?.notify || null,
      ownerJid: notify?.ownerJid || existing?.ownerJid || null,
      ownerAltJid: notify?.ownerAltJid || existing?.ownerAltJid || null,
      notifiedConnected: existing?.notifiedConnected || false,""",
    "subbot owner fields"
)

replace_once(
    subbots,
    """    sessions.set(sessionId, entry);

    if (force && existing?.socket) {""",
    """    sessions.set(sessionId, entry);

    if (entry.ownerJid || entry.ownerAltJid) {
      const fsPromises = await import('node:fs/promises');
      await fsPromises.writeFile(
        path.join(sessionDir, 'subbot-owner.json'),
        JSON.stringify({
          ownerJid: entry.ownerJid,
          ownerAltJid: entry.ownerAltJid
        }, null, 2),
        'utf8'
      );
    }

    if (force && existing?.socket) {""",
    "persist subbot owner"
)

replace_once(
    subbots,
    """            settingsStore: sessionSettingsStore,
            memberManager,
            memberExtras,
            subbotManager: manager,
            memberManager,
            logger""",
    """            settingsStore: sessionSettingsStore,
            memberManager,
            memberExtras,
            subbotManager: manager,
            subbotOwnerJid: entry.ownerJid,
            subbotOwnerAltJid: entry.ownerAltJid,
            logger""",
    "pass owner to router and remove duplicate memberManager"
)

replace_once(
    subbots,
    """        const { state } = await useMultiFileAuthState(sessionDir);

        if (state.creds.registered) {
          await startSession(
            parsed.sessionId,
            parsed.phone,
            false,
            false
          );
        }""",
    """        const { state } = await useMultiFileAuthState(sessionDir);

        let ownerNotify = null;
        try {
          const fsPromises = await import('node:fs/promises');
          ownerNotify = JSON.parse(
            await fsPromises.readFile(
              path.join(sessionDir, 'subbot-owner.json'),
              'utf8'
            )
          );
        } catch {}

        if (state.creds.registered) {
          await startSession(
            parsed.sessionId,
            parsed.phone,
            false,
            false,
            ownerNotify
          );
        }""",
    "restore owner after restart"
)

# 2. Capture the person who installed the subbot.
replace_once(
    core,
    """    const result = await ctx.subbotManager.create(phone, {
      groupJid: ctx.jid,
      mainSock: ctx.sock
    });""",
    """    const result = await ctx.subbotManager.create(phone, {
      groupJid: ctx.jid,
      mainSock: ctx.sock,
      ownerJid: ctx.senderJid,
      ownerAltJid: ctx.senderAltJid
    });""",
    "save installer as subbot owner"
)

# 3. Router receives owner identity.
replace_once(
    router,
    """  memberExtras,
  logger
}) {""",
    """  memberExtras,
  subbotOwnerJid = null,
  subbotOwnerAltJid = null,
  logger
}) {""",
    "router owner parameters"
)

# Move command lookup until after control interception.
replace_once(
    router,
    """  const command = coreCommands.get(parsed.name);
  if (!command) return;

  const groupSettings = await settingsStore.get(jid);""",
    """  const groupSettings = await settingsStore.get(jid);""",
    "move command lookup"
)

# 4. Insert working control commands before normal command lookup.
replace_once(
    router,
    """  const senderAltJid =
    senderCandidates.find(value => value !== senderJid) || null;

  // تسجيل نشاط أعضاء المجموعة من لحظة تفعيل الميزة.""",
    """  const senderAltJid =
    senderCandidates.find(value => value !== senderJid) || null;

  const ownerIds = [
    subbotOwnerJid,
    subbotOwnerAltJid
  ].filter(value => typeof value === 'string' && value.includes('@'));

  const senderIds = [
    ...senderCandidates,
    senderJid,
    senderAltJid
  ].filter(Boolean);

  const isSubbotOwner = ownerIds.some(owner => senderIds.includes(owner));

  const controlNames = ['نام', 'استيقط', 'استيقظ', 'خاص', 'عام'];
  const isModeCommand =
    parsed.name === 'مود' &&
    ['ادمن', 'اعضاء'].includes(parsed.args?.[0]);

  const isControlCommand = controlNames.includes(parsed.name) || isModeCommand;

  if (isControlCommand) {
    if (!isGroup) return;

    let controlAdmin = false;

    if (!isSubbotOwner) {
      try {
        controlAdmin = await isGroupAdmin(
          sock, jid, senderJid, senderAltJid
        );
      } catch (error) {
        logger.warn({ err: error, jid }, 'Could not verify control permissions');
      }
    }

    if (controlNames.includes(parsed.name) && !isSubbotOwner) {
      await reactToMessage(sock, jid, message, '🔒');
      return;
    }

    if (isModeCommand && !isSubbotOwner && !controlAdmin) {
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
      confirmation = '🌙 تم إيقاف ردود البوت الفرعي في هذه المجموعة.';
    } else if (parsed.name === 'استيقط' || parsed.name === 'استيقظ') {
      sleeping = false;
      confirmation = '☀️ عاد البوت الفرعي للعمل في هذه المجموعة.';
    } else if (parsed.name === 'خاص') {
      audience = 'private';
      confirmation = '👤 تم تفعيل الوضع الخاص: المالك فقط.';
    } else if (parsed.name === 'عام') {
      audience = 'members';
      confirmation = '🌍 تم تفعيل الوضع العام لجميع الأعضاء.';
    } else if (parsed.args[0] === 'ادمن') {
      audience = 'admins';
      confirmation = '🛡️ تم تفعيل وضع المشرفين والمالك.';
    } else if (parsed.args[0] === 'اعضاء') {
      audience = 'members';
      confirmation = '👥 تم السماح بالرد على جميع الأعضاء.';
    }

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

  const command = coreCommands.get(parsed.name);
  if (!command) return;

  // تسجيل نشاط أعضاء المجموعة من لحظة تفعيل الميزة.""",
    "insert control command execution"
)

print("PATCH_APPLIED")
