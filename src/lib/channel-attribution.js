import { formatHinataReply } from './text.js';

const CHANNEL_INFO = Object.freeze({
  id: '120363429055128940@newsletter',
  name: '『 ❄️ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 ❅↯⃝❃ 』',
  serverMessageId: 100
});

// HINATA signature used as the quote content.
const DEMO_STATUS_AUTHOR = '867051314767696@bot';

const DEMO_STATUS_TEXT =
  '⿻ ⭒๋࣭ ⭑𝑴𝑨𝑫𝑬 ꒰ঌ𝑩𝒀໒꒱ 𝑯𝑰𝑵𝑨𝑻𝑨';

let demoStatusSequence = 0;

const installedSockets = new WeakSet();

function isSpecialMessage(content) {
  if (!content || typeof content !== 'object' || Array.isArray(content)) {
    return true;
  }

  return Boolean(
    content.raw ||
    content.react ||
    content.delete ||
    content.pin ||
    content.edit ||
    content.forward ||
    content.protocolMessage
  );
}

function hasDisplayableText(content) {
  return (
    typeof content.text === 'string' ||
    typeof content.caption === 'string'
  );
}

function createDemoStatusQuote() {
  demoStatusSequence = (demoStatusSequence + 1) % 1000000;

  return {
    key: {
      remoteJid: 'status@broadcast',
      fromMe: false,
      id: `FAKE_${Date.now()}_${demoStatusSequence}`,
      participant: DEMO_STATUS_AUTHOR
    },
    participant: DEMO_STATUS_AUTHOR,
    message: {
      conversation: DEMO_STATUS_TEXT
    }
  };
}

export function installChannelAttribution(sock, logger = console) {
  if (!sock?.sendMessage || installedSockets.has(sock)) return;

  installedSockets.add(sock);

  const originalSendMessage = sock.sendMessage.bind(sock);

  sock.sendMessage = async (jid, content, options = {}) => {
    if (
      typeof jid !== 'string' ||
      isSpecialMessage(content)
    ) {
      return originalSendMessage(jid, content, options);
    }

    const clonedContent = { ...content };

    const hasMedia = Boolean(
      clonedContent.audio ||
      clonedContent.video ||
      clonedContent.image ||
      clonedContent.document ||
      clonedContent.sticker
    );

    const hasOtherVisibleContent = Boolean(
      clonedContent.location ||
      clonedContent.contacts ||
      clonedContent.contact ||
      clonedContent.poll ||
      clonedContent.pollCreationMessage
    );

    if (
      !hasDisplayableText(clonedContent) &&
      !hasMedia &&
      !hasOtherVisibleContent
    ) {
      return originalSendMessage(jid, content, options);
    }

    // تنسيق الرسائل النصية والوصفية.
    const formatOutgoingText = value => {
      if (typeof value !== 'string' || !value.trim()) return value;

      // تنسيق الإيموجيات والرسائل العادية والمزخرفة مسبقاً.
      return formatHinataReply(value);
    };

    if (typeof clonedContent.text === 'string') {
      clonedContent.text = formatOutgoingText(clonedContent.text);
    }

    if (typeof clonedContent.caption === 'string') {
      clonedContent.caption = formatOutgoingText(clonedContent.caption);
    }

    const contextInfo = { ...(clonedContent.contextInfo || {}) };

    // إزالة بطاقة externalAdReply من جميع الرسائل المعالجة.
    delete contextInfo.externalAdReply;

    // وضع توقيع HINATA وحده داخل الاقتباس.
    const sendOptions = {
      ...options,
      backgroundColor: '#650014',
      quoted: createDemoStatusQuote()
    };

    // الاحتفاظ بنسبة الرسائل إلى قناة HINATA في المجموعات.
    if (
      (
        jid.endsWith('@g.us') ||
        clonedContent.audio ||
        clonedContent.video ||
        clonedContent.image
      ) &&
      !contextInfo.forwardedNewsletterMessageInfo
    ) {
      contextInfo.forwardingScore = Math.max(
        Number(contextInfo.forwardingScore) || 0,
        1
      );

      contextInfo.isForwarded = true;

      contextInfo.forwardedNewsletterMessageInfo = {
        newsletterJid: CHANNEL_INFO.id,
        newsletterName: CHANNEL_INFO.name,
        serverMessageId: CHANNEL_INFO.serverMessageId
      };
    }

    clonedContent.contextInfo = contextInfo;

    return originalSendMessage(jid, clonedContent, sendOptions);
  };

  logger.info?.(
    {
      newsletterJid: CHANNEL_INFO.id,
      demoStatusQuote: true,
      demoStatusAuthor: DEMO_STATUS_AUTHOR
    },
    'HINATA signature quote and channel attribution installed'
  );
}
