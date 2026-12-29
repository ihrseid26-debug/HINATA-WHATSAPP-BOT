const WELCOME_TEMPLATE = [
  '*꧁༺ 𝑵𝑬𝑾 𝑴𝑬𝑴𝑩𝑬𝑹 ༻꧂*',
  '',
  '*_╼֪ׄ╾╼ׁ֪╾ִ╼🌸༉᱖╼֪ׄ╾╼ׁ֪╾ִ╼_*',
  '',
  '*_◎ 𝑾𝑬𝑳𝑪𝑶𝑴𝑬 𝑻𝑶 𝑶𝑼𝑹 𝑳𝑰𝑻𝑻𝑳𝑬 𝑭𝑨𝑴𝑰𝑳𝒀_*',
  '',
  '*_╼֪ׄ╾╼ׁ֪╾ִ╼🌸༉᱖╼֪ׄ╾╼ׁ֪╾ִ╼_*',
  '',
  '*┊𖣘 نَـوَّرتَ أَهْـلًا، وَوَطِـئْتَ سَـهْـلًا، أَيُّـهَـا الـعُـضْـوُ الـعَـزيـز 🍷𓋜*',
  '',
  '*_• خَـلِّـيـكَ بَـصْـمَـةً تُـتَـذَكَـر، وَكَـلِـمَـةً طَـيِّـبَـةً تُـقَـدَّر،_*',
  '*_وَأَخْـلَاقًـا تَـعْـلُـو مَـقَـامَـكَ، وَتَـجْـعَـلُ اسْـمَـكَ دَائِـمًـا_*',
  '*_يَـتَـصَـدَّر 📗_*',
  '',
  '*_╼֪ׄ╾╼ׁ֪╾ִ╼🌸༉᱖╼֪ׄ╾╼ׁ֪╾ִ╼_*',
  '',
  '*𖤓 الـعُـضْـوُ الـجَـديـد 『 {user} 』🕵🏻‍♀️*',
  '',
  '*𖤓 الـمَـجْـمـوعَـة 『 {group} ┊』👫*',
  '',
  '*𖤓 الـوَقْـت 『 {time} ┊』⏰*',
  '',
  '*_╼֪ׄ╾╼ׁ֪╾ִ╼🌸༉᱖╼֪ׄ╾╼ׁ֪╾ִ╼_*',
  '',
  '*⿻ ⭒๋࣭ ⭑𝑴𝑨𝑫𝑬 ꒰ঌ𝑩𝒀໒꒱ 𝑯𝑰𝑵𝑨𝑻𝑨*'
].join('\n');

function getMoroccoTime() {
  return new Intl.DateTimeFormat('ar-MA', {
    timeZone: 'Africa/Casablanca',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(new Date());
}

function renderWelcome(user, group) {
  return WELCOME_TEMPLATE
    .replaceAll('{user}', '@' + user.split('@')[0])
    .replaceAll('{group}', group || 'المجموعة')
    .replaceAll('{time}', getMoroccoTime());
}

export async function handleHinataWelcome(sock, update, logger) {
  if (
    !update?.id ||
    update.action !== 'add' ||
    !Array.isArray(update.participants) ||
    update.participants.length === 0
  ) {
    return;
  }

  let metadata;

  try {
    metadata = await sock.groupMetadata(update.id);
  } catch (error) {
    logger?.warn?.(
      { err: error, group: update.id },
      'Hinata welcome could not read group metadata'
    );
  }

  for (const participant of update.participants) {
    try {
      const user = typeof participant === 'string'
        ? participant
        : participant?.id ||
          participant?.phoneNumber ||
          participant?.jid ||
          participant?.lid;

      if (!user || typeof user !== 'string') {
        logger?.warn?.({ participant }, 'Hinata welcome: invalid participant');
        continue;
      }

      const text = renderWelcome(user, metadata?.subject);

      await sock.sendMessage(update.id, {
        text,
        mentions: [user]
      });

      logger?.info?.(
        { group: update.id, participant: user },
        'Hinata welcome message sent'
      );
    } catch (error) {
      logger?.error?.(
        { err: error, group: update.id, participant },
        'Hinata welcome message failed'
      );
    }
  }
}
