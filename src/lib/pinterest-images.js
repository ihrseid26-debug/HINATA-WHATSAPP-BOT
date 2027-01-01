import { PinterestClient } from 'pinterest-unofficial';
import {
  proto,
  prepareWAMessageMedia,
  generateWAMessageFromContent
} from '@whiskeysockets/baileys';


const REQUEST_TIMEOUT = 15000;
const MAX_IMAGE_SIZE = 12 * 1024 * 1024;

let pinterestClient;
let bootstrapPromise;

async function getPinterest() {
  if (!pinterestClient) {
    pinterestClient = new PinterestClient();
  }

  if (!bootstrapPromise) {
    bootstrapPromise = pinterestClient.bootstrap().catch(error => {
      bootstrapPromise = null;
      pinterestClient = null;
      throw error;
    });
  }

  await bootstrapPromise;
  return pinterestClient;
}

function getPinImage(pin) {
  const images = pin?.images || {};

  return (
    images.orig?.url ||
    images['736x']?.url ||
    images['474x']?.url ||
    images['236x']?.url ||
    null
  );
}

function detectImageType(buffer) {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return 'image/jpeg';
  }

  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    )
  ) {
    return 'image/png';
  }

  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

async function downloadPinterestImage(url) {
  if (!url || !/^https?:\/\//i.test(url)) {
    throw new Error('رابط الصورة غير صالح');
  }

  const response = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36',
      Accept: 'image/avif,image/webp,image/png,image/jpeg,*/*'
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT)
  });

  if (!response.ok) {
    throw new Error(`Pinterest image HTTP ${response.status}`);
  }

  const declaredLength = Number(response.headers.get('content-length') || 0);

  if (declaredLength > MAX_IMAGE_SIZE) {
    throw new Error('حجم الصورة كبير جدًا');
  }

  const buffer = Buffer.from(await response.arrayBuffer());

  if (!buffer.length || buffer.length > MAX_IMAGE_SIZE) {
    throw new Error('الصورة فارغة أو حجمها غير مناسب');
  }

  const mimetype = detectImageType(buffer);

  if (!mimetype) {
    throw new Error('صيغة الصورة غير مدعومة');
  }

  return { buffer, mimetype };
}

async function sendReply(ctx, text) {
  if (typeof ctx.reply === 'function') {
    return ctx.reply(text);
  }

  return ctx.sock.sendMessage(ctx.jid, { text });
}

async function sendOneImage(ctx, pin, image) {
  const title = String(pin?.title || 'Pinterest Image')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);

  const caption = [
    '🌸 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 • 𝑷𝑰𝑵𝑻𝑬𝑹𝑬𝑺𝑻',
    '',
    `🖼️ ${title || 'صورة من Pinterest'}`,
    '',
    '╰━━━〔 🌸 ALVARIA 〕━━━╯'
  ].join('\n');

  const options = {};

  if (ctx.message) {
    options.quoted = ctx.message;
  }

  return ctx.sock.sendMessage(
    ctx.jid,
    {
      image: image.buffer,
      mimetype: image.mimetype,
      caption
    },
    options
  );
}


async function mapPinterestLimit(items, limit, mapper) {
  const results = new Array(items.length);
  let next = 0;

  async function worker() {
    while (true) {
      const index = next++;
      if (index >= items.length) return;

      results[index] = await mapper(items[index], index);
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(limit, items.length) },
      () => worker()
    )
  );

  return results;
}

async function preparePinterestCard(sock, item, index) {
  const media = await prepareWAMessageMedia(
    {
      image: item.image.buffer,
      mimetype: item.image.mimetype
    },
    {
      upload: sock.waUploadToServer.bind(sock)
    }
  );

  if (!media?.imageMessage) {
    throw new Error('Pinterest image upload failed');
  }

  const title = String(item.pin?.title || 'Pinterest Image')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);

  const pinId = String(item.pin?.id || '');
  const pinUrl = /^\d+$/.test(pinId)
    ? `https://www.pinterest.com/pin/${pinId}/`
    : '';

  const buttons = pinUrl
    ? [{
        name: 'cta_url',
        buttonParamsJson: JSON.stringify({
          display_text: '📌 فتح الصورة في Pinterest',
          url: pinUrl,
          merchant_url: pinUrl
        })
      }]
    : [];

  return proto.Message.InteractiveMessage.fromObject({
    header: {
      title: `🖼️ الصورة ${index + 1}`,
      hasMediaAttachment: true,
      ...media
    },

    body: {
      text:
        `🌸 ${title || 'صورة من Pinterest'}\n\n` +
        '🌸 HINATA • PINTEREST'
    },

    footer: {
      text: '🌸 HINATA BOT'
    },

    ...(buttons.length
      ? { nativeFlowMessage: { buttons } }
      : {})
  });
}

async function sendPinterestCarousel(ctx, items, query) {
  const sock = ctx.sock;
  const jid = ctx.jid;

  const cards = await mapPinterestLimit(
    items,
    2,
    (item, index) => preparePinterestCard(sock, item, index)
  );

  if (cards.length !== 6 || cards.some(card => !card)) {
    throw new Error('Could not prepare all six Pinterest cards');
  }

  const userJid =
    sock.user?.id ||
    sock.authState?.creds?.me?.id;

  if (!userJid) {
    throw new Error('HINATA socket identity unavailable');
  }

  const interactive = proto.Message.InteractiveMessage.fromObject({
    header: {
      title: '🌸 HINATA • PINTEREST',
      hasMediaAttachment: false
    },

    body: {
      text:
        `🖼️ نتائج البحث عن: ${query}\n\n` +
        'تم العثور على 6 صور.\n' +
        'اسحب البطاقات لمشاهدة الصور.'
    },

    footer: {
      text: '🌸 HINATA BOT'
    },

    carouselMessage: {
      cards,
      messageVersion: 1
    }
  });

  const generated = generateWAMessageFromContent(
    jid,
    {
      viewOnceMessage: {
        message: {
          messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2
          },
          interactiveMessage: interactive
        }
      }
    },
    {
      userJid,
      quoted: ctx.message
    }
  );

  const additionalNodes = [
    {
      tag: 'biz',
      attrs: {},
      content: [
        {
          tag: 'interactive',
          attrs: { type: 'native_flow', v: '1' },
          content: [
            {
              tag: 'native_flow',
              attrs: { v: '9', name: 'mixed' }
            }
          ]
        }
      ]
    }
  ];

  if (!String(jid).endsWith('@g.us')) {
    additionalNodes.push({
      tag: 'bot',
      attrs: { biz_bot: '1' }
    });
  }

  await sock.relayMessage(jid, generated.message, {
    messageId: generated.key.id,
    additionalNodes
  });
}

async function handlePinterestCarousel(ctx) {
  const query = String(
    ctx.args?.join(' ') ||
    ctx.query ||
    ctx.text ||
    ''
  ).trim();

  if (!query) {
    return sendReply(
      ctx,
      '🖼️ اكتب موضوع البحث عن الصور.\n\nمثال:\n.بنترست Hinata Hyuga'
    );
  }

  if (query.length > 100) {
    return sendReply(ctx, '⚠️ عبارة البحث طويلة جداً.');
  }

  try {
    await sendReply(ctx, '🔎 جاري البحث عن 6 صور في Pinterest...');

    const client = await getPinterest();
    const result = await client.search.searchPins({
      query,
      pageSize: 30
    });

    const pins = result?.data?.results || [];
    const seen = new Set();
    const candidates = [];

    for (const pin of pins) {
      const url = getPinImage(pin);

      if (!url || seen.has(url)) continue;

      seen.add(url);
      candidates.push({ pin, url });
    }

    const selected = [];

    // تنزيل صورتين في كل دفعة، والتوقف فور الحصول على ست صور صالحة.
    for (let i = 0; i < candidates.length && selected.length < 6; i += 2) {
      const batch = candidates.slice(i, i + 2);

      const downloaded = await Promise.all(
        batch.map(async item => {
          try {
            const image = await downloadPinterestImage(item.url);
            return { ...item, image };
          } catch (error) {
            console.warn(
              '[HINATA PINTEREST] Image skipped:',
              error.message
            );
            return null;
          }
        })
      );

      for (const item of downloaded) {
        if (item && selected.length < 6) {
          selected.push(item);
        }
      }
    }

    if (selected.length !== 6) {
      return sendReply(
        ctx,
        `❌ لم أتمكن من تجهيز 6 صور صالحة.\nتم العثور على ${selected.length} صور فقط. جرّب بحثاً آخر.`
      );
    }

    await sendReply(ctx, '📤 تم تجهيز الصور، جاري إرسال Carousel...');
    await sendPinterestCarousel(ctx, selected, query);

    console.log(`[HINATA PINTEREST] Sent 6 images: ${query}`);
  } catch (error) {
    console.error('[HINATA PINTEREST CAROUSEL ERROR]', error);

    await sendReply(
      ctx,
      '❌ تعذّر إرسال مجموعة الصور حالياً.\nجرّب البحث مرة أخرى بعد قليل.'
    ).catch(() => {});
  }
}

export function registerPinterestImageCommands(commands) {
  const handler = async ctx => {
    const query = String(
      ctx.args?.join(' ') ||
      ctx.query ||
      ctx.text ||
      ''
    ).trim();

    if (!query) {
      return sendReply(
        ctx,
        '🖼️ اكتب اسم الصورة التي تريد البحث عنها.\n\nمثال:\n.صورة Hinata Hyuga'
      );
    }

    try {
      await sendReply(ctx, '🔎 جاري البحث عن صورة...');

      const client = await getPinterest();

      const result = await client.search.searchPins({
        query,
        pageSize: 8
      });

      const pins = result?.data?.results || [];
      const pin = pins.find(item => getPinImage(item));

      if (!pin) {
        return sendReply(ctx, '❌ لم أجد صورة لهذا البحث، جرّب اسمًا آخر.');
      }

      const imageUrl = getPinImage(pin);
      const image = await downloadPinterestImage(imageUrl);

      await sendOneImage(ctx, pin, image);

      console.log(`[HINATA PINTEREST] Sent one image: ${query}`);
    } catch (error) {
      console.error('[ALVARIA PINTEREST ERROR]', error);

      await sendReply(
        ctx,
        '❌ تعذّر إرسال الصورة حاليًا.\nجرّب البحث مرة أخرى بعد قليل.'
      ).catch(() => {});
    }
  };

  commands.set('صورة', {
    description: 'البحث عن صورة واحدة في Pinterest',
    handler,
    reaction: '🖼️'
  });

  commands.set('صوره', {
    description: 'البحث عن صورة واحدة في Pinterest',
    handler,
    reaction: '🖼️'
  });

  commands.set('بنترست', {
    description: 'البحث عن 6 صور في Pinterest وعرضها في Carousel',
    handler: handlePinterestCarousel,
    reaction: '📌'
  });
}
