import fs from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve('src');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backup = path.resolve(`../HINATA-before-ALVARIA-${stamp}`);

await fs.cp(root, path.join(backup, 'src'), { recursive: true });
console.log('✅ Backup created:', backup);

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
      !full.split(path.sep).some(part => part.toLowerCase() === 'report')
    ) {
      files.push(full);
    }
  }
}

await walk(root);

let changed = 0;

for (const file of files) {
  const relative = path.relative(root, file).split(path.sep).join('/');
  let source = await fs.readFile(file, 'utf8');
  const original = source;

  // تحديث الاسم المزخرف الظاهر فقط.
  source = source.replaceAll('𝑯𝑰𝑵𝑨𝑻𝑨', '𝑨𝒍𝒗𝒂𝒓𝒊𝒂');

  // تحديث النصوص العادية داخل علامات الاقتباس مع حماية المفاتيح التقنية.
  source = source.replace(
    /(['"])(?:(?!\1)[^\\]|\\.)*\1/g,
    token => {
      if (/hinata[_-]|hinata\.|Hinata Hyuga/i.test(token)) return token;

      return token.replace(
        /(?<![A-Za-z0-9_])HINATA(?![A-Za-z0-9_])/gi,
        match => {
          if (match === 'HINATA') return 'ALVARIA';
          if (match === 'Hinata') return 'Alvaria';
          return 'alvaria';
        }
      );
    }
  );

  // هوية الإطار المركزي.
  if (relative === 'lib/text.js') {
    source = source.replace(
      /const HINATA_STYLE = Object\.freeze\(\{[\s\S]*?\n\}\);/,
      [
        'const HINATA_STYLE = Object.freeze({',
        "  top: '*╭━━━━━━〔 🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 ❅ 〕━━━━━━╮*',",
        "  innerTop: '┏━━━━━━━━━━━━━━━━━━━━━━┓',",
        "  innerBottom: '┗━━━━━━━━━━━━━━━━━━━━━━┛',",
        "  bottom: '*╰━━━━━━〔 ❅ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 🥀 〕━━━━━━╯*',",
        "  signature: '`🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂`',",
        "  separator: '┊ ─────── ❃ ─────── ┊'",
        '});'
      ].join('\n')
    );

    source = source
      .replaceAll('⌘', '❃')
      .replaceAll('🍁', '❅');
  }

  // اسم النداء الجديد مع الإبقاء على الاسم القديم.
  if (relative === 'lib/local-ai/assistant.js') {
    source = source.replace(
      /const DIRECT_ADDRESS = .*?;/,
      String.raw`const DIRECT_ADDRESS = /^(?:يا\s*)?(?:ألفاريا|الفاريا|alvaria|هيناتا|hinata)(?=$|[\s،,:؛!؟.!-])[\s،,:؛!؟-]*/iu;`
    );
  }

  if (relative === 'lib/local-ai/intent-resolver.js') {
    source = source.replace(
      /const ADDRESS = .*?;/,
      String.raw`const ADDRESS = /^(?:(?:يا\s*)?(?:ألفاريا|الفاريا|alvaria|هيناتا|hinata))(?:\s+|[,،:؛!؟.-]\s*)/iu;`
    );
  }

  // افتراضيات الأزرار.
  if (relative === 'lib/native-buttons.js') {
    source = source
      .replace("title = '🌸 HINATA'", "title = '🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂'")
      .replace("footer = '🌸 HINATA BOT'", "footer = '`🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂`'");
  }

  // الاسم الظاهر للقناة فقط؛ لا نغيّر ID أو رابط القناة.
  if (relative === 'lib/channel-attribution.js') {
    source = source.replace(
      /name: '.*?'/,
      "name: '『 🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 ❅↯⃝❃ 』'"
    );
    source = source
      .replaceAll('🌸', '🥀')
      .replaceAll('🍁', '❅');
  }

  // الإطار اليدوي في القائمة الرئيسية.
  if (relative === 'commands/core.js') {
    source = source.replace(
      /const HINATA_FRAME = \{[\s\S]*?\n\};/,
      [
        'const HINATA_FRAME = {',
        "  top: '╭━━〔 🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 ❅ 〕━━╮',",
        "  bottom: '╰━━〔 ❅ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 • BOT 〕━━╯'",
        '};'
      ].join('\n')
    );
    source = source
      .replaceAll('🌸', '🥀')
      .replaceAll('🍁', '❅');
  }

  if (source !== original) {
    await fs.writeFile(file, source, 'utf8');
    changed++;
  }
}

console.log(`✅ Updated ${changed} files.`);
console.log('✅ Alvaria branding pass finished.');
