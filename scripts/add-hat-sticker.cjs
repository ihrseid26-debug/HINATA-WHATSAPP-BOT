const fs = require('fs');
const path = require('path');

const root = process.cwd();

function edit(file, transform) {
  const full = path.join(root, file);
  const original = fs.readFileSync(full, 'utf8');
  const updated = transform(original);

  if (updated === original) {
    throw new Error(`لم يحدث تعديل في ${file}`);
  }

  const backup = `${full}.backup-hat-sticker`;
  if (!fs.existsSync(backup)) {
    fs.copyFileSync(full, backup);
  }

  fs.writeFileSync(full, updated);
  console.log(`Updated: ${file}`);
}

function replaceOnce(text, before, after, label) {
  const first = text.indexOf(before);
  if (first < 0 || text.indexOf(before, first + before.length) >= 0) {
    throw new Error(`لم أجد موضعاً وحيداً مطابقاً: ${label}`);
  }
  return text.replace(before, after);
}

/* 1. Add stickerAudio support to sendSticker */
edit('src/lib/stickers.js', text => {
  text = replaceOnce(
    text,
    `  await ctx.sock.sendMessage(
    ctx.jid,
    { sticker: stickerBuffer },
    { quoted: ctx.message }
  );`,
    `  const stickerMessage = { sticker: stickerBuffer };

  if (options.stickerAudio) {
    stickerMessage.stickerAudio = options.stickerAudio;
  }

  await ctx.sock.sendMessage(
    ctx.jid,
    stickerMessage,
    { quoted: ctx.message }
  );`,
    'sendSticker'
  );

  /* 2. Add .هات handler */
  const marker = '\n\nasync function extractVideoFrame(ctx) {';

  if (!text.includes(marker)) {
    throw new Error('لم أجد موضع إضافة دالة هات');
  }

  const handler = `

async function hatSticker(ctx) {
  const media = await getMedia(ctx, ['videoMessage']);

  if (!media) {
    await ctx.reply('🎧 ردّ على فيديو يحتوي صوتًا، ثم اكتب .هات');
    return;
  }

  let audio;

  try {
    // استخراج الصوت كاملاً من الفيديو بصيغة OGG/Opus
    audio = await ffmpeg(media.buffer, 'ogg', [
      '-vn',
      '-c:a', 'libopus',
      '-b:a', '96k',
      '-application', 'audio',
      '-f', 'ogg'
    ]);
  } catch {
    await ctx.reply(
      '⚠️ لم أستطع استخراج صوت من الفيديو. تأكد أن الفيديو يحتوي على صوت.'
    );
    return;
  }

  // الملصق مربع، والحركة قصيرة؛ الصوت يبقى كاملاً.
  const attempts = [
    { duration: '5', fps: '8', quality: '50' },
    { duration: '5', fps: '8', quality: '40' },
    { duration: '4', fps: '6', quality: '35' }
  ];

  let webp = null;

  for (const attempt of attempts) {
    try {
      const candidate = await ffmpeg(media.buffer, 'webp', [
        '-t', attempt.duration,
        '-vf',
        'fps=' + attempt.fps +
          ',scale=320:320:force_original_aspect_ratio=decrease' +
          ',pad=320:320:(ow-iw)/2:(oh-ih)/2:color=0x00000000',
        '-c:v', 'libwebp',
        '-lossless', '0',
        '-q:v', attempt.quality,
        '-loop', '0',
        '-an'
      ]);

      const validWebp =
        candidate.length >= 12 &&
        candidate.toString('ascii', 0, 4) === 'RIFF' &&
        candidate.toString('ascii', 8, 12) === 'WEBP';

      // حد تقريبي لحجم الملصق المتحرك.
      if (validWebp && candidate.length <= 500 * 1024) {
        webp = candidate;
        break;
      }
    } catch {
      // جرّب إعداد ضغط أخف في المحاولة التالية.
    }
  }

  if (!webp) {
    await ctx.reply(
      '⚠️ لم أتمكن من ضغط حركة الفيديو إلى حجم ملصق مناسب. ' +
      'جرّب فيديو أقصر أو أقل حركة.'
    );
    return;
  }

  await sendSticker(ctx, webp, null, {
    stickerAudio: audio,
    metadataOptions: {
      packId: 'com.hinata.soundstickers',
      packName: '♔༻ HINATA • SOUND STICKER ༺♔',
      publisher: '♔༻ 𝑯𝑰𝑵𝑨𝑻𝑨 • 𝑩𝑶𝑻 ༺♔ 🌸✨🎞️🎧',
      emojis: ['🎵', '🌸', '✨', '🎧']
    }
  });
}
`;

  text = text.replace(marker, handler + marker);

  /* Register command in operations */
  text = replaceOnce(
    text,
    `  'ستيكر_فيديو': videoSticker,`,
    `  'ستيكر_فيديو': videoSticker,

  'هات': hatSticker,`,
    'operations .هات'
  );

  /* Add command to animated sticker help */
  text = replaceOnce(
    text,
    `commands: ['ستيكر_متحرك', 'ستيكر_فيديو', 'استخراج_ملصق']`,
    `commands: ['ستيكر_متحرك', 'ستيكر_فيديو', 'هات', 'استخراج_ملصق']`,
    'sticker help'
  );

  /* Add description */
  const descriptionLine =
    /(^\s*'ستيكر_فيديو'\s*:\s*[^,\n]+,)/m;

  if (!descriptionLine.test(text)) {
    throw new Error('لم أجد وصف ستيكر_فيديو لإضافة وصف هات');
  }

  text = text.replace(
    descriptionLine,
    `$1\n    'هات': 'ملصق مربع متحرك مع الصوت داخل نفس رسالة الملصق',`
  );

  return text;
});

/* 3. Attach prepared audioMessage inside stickerMessage */
edit('node_modules/@whiskeysockets/baileys/lib/Utils/messages.js', text => {
  const before = `        m = await prepareWAMessageMedia(message, options);
    }
    if (hasOptionalProperty(message, 'viewOnce') && !!message.viewOnce) {`;

  const after = `        m = await prepareWAMessageMedia(message, options);
    }

    if (hasNonNullishProperty(message, 'stickerAudio')) {
        if (!m.stickerMessage) {
            throw new Boom('stickerAudio requires a sticker message', {
                statusCode: 400
            });
        }

        const preparedAudio = await prepareWAMessageMedia({
            audio: message.stickerAudio,
            ptt: true,
            mimetype: 'audio/ogg; codecs=opus'
        }, options);

        if (!preparedAudio.audioMessage) {
            throw new Boom('Could not prepare sticker audio', {
                statusCode: 400
            });
        }

        m.stickerMessage.audioMessage = preparedAudio.audioMessage;
    }

    if (hasOptionalProperty(message, 'viewOnce') && !!message.viewOnce) {`;

  return replaceOnce(text, before, after, 'Baileys sticker audio preparation');
});

/* 4. Add TypeScript type */
edit('node_modules/@whiskeysockets/baileys/lib/Types/Message.d.ts', text => {
  return replaceOnce(
    text,
    `    sticker: WAMediaUpload;
    isAnimated?: boolean;`,
    `    sticker: WAMediaUpload;
    isAnimated?: boolean;
    /** Audio attached inside a sound sticker message */
    stickerAudio?: WAMediaUpload;`,
    'StickerMessage type'
  );
});

/* 5. Add patch-package postinstall so the Baileys patch survives reinstall */
edit('package.json', text => {
  const pkg = JSON.parse(text);

  pkg.scripts = pkg.scripts || {};

  if (!pkg.scripts.postinstall) {
    pkg.scripts.postinstall = 'patch-package';
  } else if (!pkg.scripts.postinstall.includes('patch-package')) {
    pkg.scripts.postinstall += ' && patch-package';
  }

  return JSON.stringify(pkg, null, 2) + '\n';
});

console.log('\nتم تطبيق التعديلات المحلية. الخطوة التالية إنشاء patch دائم.');
