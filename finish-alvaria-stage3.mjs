import fs from 'node:fs/promises';
import path from 'node:path';

const replacements = {
  'src/command-router.js': [
    ['🌸 هل تقصد', '🥀 هل تقصد'],
    ['🌸 للمساعدة الذكية', '🥀 للمساعدة الذكية'],
  ],

  'src/index.js': [
    ['🌸 ALVARIA متصل', '🥀 ALVARIA متصل'],
  ],

  'src/commands/core.js': [
    ['قسم النخبة — HINATA UNIVERSE', 'قسم النخبة — ALVARIA UNIVERSE'],
    ['العودة إلى قائمة HINATA الرئيسية', 'العودة إلى قائمة ALVARIA الرئيسية'],
    ['تحدَّ HINATA في لعبة', 'تحدَّ ALVARIA في لعبة'],
    ['سيتم إضافة ألعاب HINATA هنا.', 'سيتم إضافة ألعاب ALVARIA هنا.'],
    ['مرحبًا بك في مركز ألعاب HINATA.', 'مرحبًا بك في مركز ألعاب ALVARIA.'],
    ['🎧 HINATA MEDIA', '🎧 🥀 ALVARIA MEDIA'],
    ['🥀 الاسم: HINATA', '🥀 الاسم: 𝑨𝒍𝒗𝒂𝒓𝒊𝒂'],
    ['إذا كان HINATA مشرفًا', 'إذا كان ALVARIA مشرفًا'],
  ],

  'src/lib/subbots.js': [
    ['🌸 CHANNEL RESULT', '🥀 ALVARIA CHANNEL RESULT'],
    ['🌸 ALVARIA SUBBOT', '🥀 ALVARIA SUBBOT'],
    ['🌸 أصبحت جلستك جاهزة الآن.', '🥀 أصبحت جلستك جاهزة الآن.'],
  ],

  'src/lib/native-buttons.js': [
    ['🌸 ALVARIA', '🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂'],
    ['🌸 ALVARIA BOT', '🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 BOT'],
  ],

  'src/lib/member-extras.js': [
    ['🌸 بطاقة العضو', '🥀 بطاقة العضو'],
  ],

  'src/lib/member-management.js': [
    ['🌸 ALVARIA', '🥀 ALVARIA'],
  ],

  'src/lib/marasem.js': [
    ['🌸', '🥀'],
  ],

  'src/lib/events.js': [
    ['🍁', '❅'],
    ['🌸', '🥀'],
  ],

  'src/lib/stickers.js': [
    ['🌸 ملصقاتك المحفوظة:', '🥀 ملصقاتك المحفوظة:'],
    ['╰━━〔 🌸 ALVARIA 〕━━╯', '╰━━〔 🥀 ALVARIA 〕━━╯'],
    ['🍁 تم تحديث حقوق الملصق', '🥀 تم تحديث حقوق الملصق'],
    ['👑 الصانع: 🍁 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 𝑩𝑶𝑻 🍁', '👑 الصانع: 🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 𝑩𝑶𝑻'],
    ['🍁 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 𝑺𝑻𝑰𝑪𝑲𝑬𝑹𝑺 🍁', '🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 𝑺𝑻𝑰𝑪𝑲𝑬𝑹𝑺'],
    ["return found.length ? found : ['🌸'];", "return found.length ? found : ['🥀'];"],
  ],
};

const root = process.cwd();
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupRoot = path.resolve(root, '..', `ALVARIA-stage3-backup-${stamp}`);

let changedFiles = 0;
let totalChanges = 0;

for (const [relative, pairs] of Object.entries(replacements)) {
  if (relative.includes('report.js')) continue;

  const file = path.join(root, relative);
  let original;

  try {
    original = await fs.readFile(file, 'utf8');
  } catch {
    console.log(`SKIP missing: ${relative}`);
    continue;
  }

  let updated = original;
  let fileChanges = 0;

  for (const [before, after] of pairs) {
    const count = updated.split(before).length - 1;
    if (count > 0) {
      updated = updated.split(before).join(after);
      fileChanges += count;
    }
  }

  if (updated === original) {
    console.log(`UNCHANGED: ${relative}`);
    continue;
  }

  const backupFile = path.join(backupRoot, relative);
  await fs.mkdir(path.dirname(backupFile), { recursive: true });
  await fs.copyFile(file, backupFile);
  await fs.writeFile(file, updated, 'utf8');

  changedFiles++;
  totalChanges += fileChanges;
  console.log(`UPDATED: ${relative} (${fileChanges} replacements)`);
}

console.log('\n========== STAGE 3 RESULT ==========');
console.log(`Changed files: ${changedFiles}`);
console.log(`Text replacements: ${totalChanges}`);
console.log(`Backup: ${backupRoot}`);
console.log('Report files were excluded.');
