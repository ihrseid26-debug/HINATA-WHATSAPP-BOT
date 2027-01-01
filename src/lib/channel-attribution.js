import { AsyncLocalStorage } from 'node:async_hooks';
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

// HINATA_GLOBAL_LINK_PREVIEW_V1
const HINATA_PREVIEW_URL =
  'https://whatsapp.com/channel/0029VbE4YgU8PgsK59l5hI2N';

const HINATA_LINK_PREVIEW = Object.freeze({
  'matched-text': HINATA_PREVIEW_URL,
  title: '*_.❮❏↵˼‏♛˹ 𝑯𝑰𝑵𝑨𝑻𝑨 𝑾𝑰𝑻𝑯 𝒀𝑶𝑼 ˼♛┇ ❯_*',
  description: 'commandos suggestion'
});

let demoStatusSequence = 0;

const installedSockets = new WeakSet();

// سياق مستقل لكل أمر حتى لا تختلط صور المستخدمين المتزامنين.
const senderContext = new AsyncLocalStorage();
const senderThumbnailCache = new Map();

export function runWithSenderContext(sender, callback) {
  return senderContext.run(sender, callback);
}

async function getSenderThumbnail(sock, sender) {
  const candidates = [
    sender.senderJid,
    sender.senderAltJid
  ].filter((value, index, list) =>
    typeof value === 'string' &&
    value.includes('@') &&
    list.indexOf(value) === index
  );

  if (!candidates.length) return null;

  const cacheKey = candidates.join('|');
  const cached = senderThumbnailCache.get(cacheKey);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  for (const jid of candidates) {
    try {
      if (typeof sock?.profilePictureUrl !== 'function') break;

      const url = await sock.profilePictureUrl(jid, 'image');
      if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
        continue;
      }

      const response = await fetch(url, {
        signal: AbortSignal.timeout(8000)
      });

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.startsWith('image/')) continue;

      const image = Buffer.from(await response.arrayBuffer());

      if (!image.length || image.length > 512 * 1024) continue;

      senderThumbnailCache.set(cacheKey, {
        value: image,
        expiresAt: Date.now() + 15 * 60 * 1000
      });

      if (senderThumbnailCache.size > 300) {
        const firstKey = senderThumbnailCache.keys().next().value;
        if (firstKey) senderThumbnailCache.delete(firstKey);
      }

      return image;
    } catch {
      // صورة غير متاحة أو تعذر تحميلها؛ نتابع دون تعطيل الرسالة.
    }
  }

  senderThumbnailCache.set(cacheKey, {
    value: null,
    expiresAt: Date.now() + 2 * 60 * 1000
  });

  return null;
}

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

    // HINATA_PROFILE_PREVIEW_V2
    // أرفق صورة صاحب الأمر بالمعاينة دون تغيير نص الرسالة.
    if (
      typeof clonedContent.text === 'string' &&
      clonedContent.text.trim() &&
      !clonedContent.linkPreview
    ) {
      const sender = senderContext.getStore();
      const thumbnail = sender
        ? await getSenderThumbnail(sock, sender)
        : null;

      clonedContent.linkPreview = {
        ...HINATA_LINK_PREVIEW,
        ...(thumbnail ? { jpegThumbnail: thumbnail } : {})
      };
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
