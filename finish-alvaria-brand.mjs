import fs from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve('src');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backup = path.resolve(`../ALVARIA-stage2-backup-${stamp}`);

await fs.cp(root, path.join(backup, 'src'), { recursive: true });
console.log('✅ Backup:', backup);

const files = [];

async function walk(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      await walk(full);
    } else if (
      entry.isFile() &&
      entry.name.endsWith('.js') &&
      entry.name !== 'report.js' &&
      !full.split(path.sep).some(p => p.toLowerCase() === 'report')
    ) {
      files.push(full);
    }
  }
}

await walk(root);

let changed = 0;

function updateLiteral(token) {
  // لا نغيّر القوالب التي تحتوي تعبيرات JavaScript مثل ${phone}.
  if (token.startsWith('`') && token.includes('${')) return token;

  return token.replace(
    /(?<![A-Za-z0-9_])HINATA(?![A-Za-z0-9_])/g,
    'ALVARIA'
  );
}

for (const file of files) {
  const relative = path.relative(root, file).split(path.sep).join('/');
  let source = await fs.readFile(file, 'utf8');
  const original = source;

  // النصوص العادية والقوالب النصية البسيطة فقط.
  source = source.replace(
    /'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g,
    updateLiteral
  );

  // تحديث عبارات النداء والمساعدة الظاهرة.
  source = source
    .replaceAll('يا هيناتا', 'يا ألفاريا')
    .replaceAll('HINATA MUSIC', 'ALVARIA MUSIC')
    .replaceAll('HINATA CHESS', 'ALVARIA CHESS')
    .replaceAll('HINATA CITY RACING', 'ALVARIA CITY RACING')
    .replaceAll('HINATA SNAKE', 'ALVARIA SNAKE')
    .replaceAll('HINATA XO', 'ALVARIA XO')
    .replaceAll('HINATA UNO', 'ALVARIA UNO')
    .replaceAll('HINATA MILLION', 'ALVARIA MILLION')
    .replaceAll('HINATA Hangman', 'ALVARIA Hangman')
    .replaceAll('HINATA SUBBOT', 'ALVARIA SUBBOT')
    .replaceAll('تحدِّي HINATA', 'تحدِّي ALVARIA')
    .replaceAll('اختيار HINATA', 'اختيار ALVARIA')
    .replaceAll('فعاليات HINATA', 'فعاليات ALVARIA');

  // معالجة القوالب متعددة الأسطر ذات المتغيرات.
  source = source
    .replaceAll('🌸 HINATA', '🥀 ALVARIA')
    .replaceAll('🍁 HINATA', '❅ ALVARIA')
    .replaceAll('HINATA • إنذار', 'ALVARIA • إنذار')
    .replaceAll('HINATA • معلومات العضو', 'ALVARIA • معلومات العضو')
    .replaceAll('HINATA • EXTRA TOOLS', 'ALVARIA • EXTRA TOOLS')
    .replaceAll('HINATA • EVENTS', 'ALVARIA • EVENTS')
    .replaceAll('HINATA • SECURITY', 'ALVARIA • SECURITY')
    .replaceAll('HINATA • PROTECTION', 'ALVARIA • PROTECTION');

  // التفاعلات الافتراضية المرتبطة بهوية البوت.
  if (
    relative === 'command-router.js' ||
    relative === 'lib/member-extras.js' ||
    relative === 'lib/marasem.js' ||
    relative === 'lib/events.js'
  ) {
    source = source
      .replaceAll("reaction: '🌸'", "reaction: '🥀'")
      .replaceAll("reaction: options.reaction || '🍁'", "reaction: options.reaction || '🥀'");
  }

  if (relative === 'command-router.js') {
    source = source
      .replaceAll("reactToMessage(sock, jid, message, '🌸')", "reactToMessage(sock, jid, message, '🥀')")
      .replaceAll('يا هيناتا', 'يا ألفاريا');
  }

  if (relative === 'index.js') {
    source = source
      .replaceAll('رمز ربط HINATA', 'رمز ربط ALVARIA')
      .replaceAll('HINATA failed to start', 'ALVARIA failed to start')
      .replaceAll('HINATA connected successfully', 'ALVARIA connected successfully');
  }

  if (relative === 'lib/native-buttons.js') {
    source = source
      .replace("title = '🌸 ALVARIA'", "title = '🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂'")
      .replace("footer = '🌸 ALVARIA BOT'", "footer = '`🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂`'");
  }

  if (relative === 'lib/local-ai/assistant.js') {
    source = source
      .replace('أنا HINATA', 'أنا 𝑨𝒍𝒗𝒂𝒓𝒊𝒂')
      .replace('أوامر HINATA', 'أوامر 𝑨𝒍𝒗𝒂𝒓𝒊𝒂')
      .replaceAll('🌸', '🥀');
  }

  if (relative === 'commands/core.js') {
    source = source
      .replaceAll('⌘', '❃')
      .replaceAll('MADE BY HINATA', 'MADE BY ALVARIA')
      .replaceAll('HINATA 🥀', 'ALVARIA 🥀')
      .replaceAll('HINATA 〕', 'ALVARIA 〕')
      .replaceAll('HINATA**', 'ALVARIA**')
      .replaceAll('HINATA\'', 'ALVARIA\'');
  }

  if (relative === 'lib/sticker-metadata.js') {
    source = source.replace(
      "options.packName || '🌸 𝑯𝑼𝑵𝑰𝑽'",
      "options.packName || '🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 𝑺𝑻𝑰𝑪𝑲𝑬𝑹𝑺'"
    );
  }

  if (relative === 'lib/sticker-packs.js') {
    source = source.replace(
      "const PACK_NAME = '🌸 𝑯𝑼𝑵𝑰𝑽';",
      "const PACK_NAME = '🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 𝑺𝑻𝑰𝑪𝑲𝑬𝑹𝑺';"
    );
  }

  if (source !== original) {
    await fs.writeFile(file, source, 'utf8');
    changed++;
  }
}

console.log(`✅ Updated files: ${changed}`);
console.log('✅ Stage 2 complete.');
