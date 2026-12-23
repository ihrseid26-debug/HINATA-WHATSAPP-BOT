import fs from 'node:fs';
import path from 'node:path';

const files = [
  'src/index.js',
  'src/lib/protection-monitor.js',
  'src/lib/member-management.js',
  'src/lib/subbots.js',
  'src/lib/stickers.js',
  'src/lib/music.js',
  'src/lib/media-download.js'
];

const replacements = {
  'src/index.js': [
    ["'🌸 الاسم:'", "'🥀 الاسم:'"]
  ],

  'src/lib/protection-monitor.js': [
    ["🌸 ALVARIA", "🥀 ALVARIA"]
  ],

  'src/lib/member-management.js': [
    ["ALVARIA 🌸", "ALVARIA 🥀"]
  ],

  'src/lib/subbots.js': [
    ["🌸 Pairing code created", "🥀 Pairing code created"]
  ],

  'src/lib/stickers.js': [
    ["🍁 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 𝑩𝑶𝑻 🍁", "🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 𝑩𝑶𝑻 ❅"],
    ["🌸 ALVARIA Sticker Studio", "🥀 ALVARIA Sticker Studio"],
    ["🍁 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 🍁", "🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 ❅"],
    ["🌸 𝑺𝑻𝑰𝑪𝑲𝑬𝑹 𝑺𝑻𝑼𝑫𝑰𝑶", "🥀 𝑺𝑻𝑰𝑪𝑲𝑬𝑹 𝑺𝑻𝑼𝑫𝑰𝑶"],
    ["🍁 𝑴𝑨𝑫𝑬 𝑩𝒀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 🍁", "❅ 𝑴𝑨𝑫𝑬 𝑩𝒀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 🥀"]
  ],

  'src/lib/music.js': [
    ["Your music space 🌸", "Your music space 🥀"],
    ["Made with 🌸", "Made with 🥀"]
  ],

  'src/lib/media-download.js': [
    ["🍁 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 🍁", "🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 ❅"],
    ["🍁 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 •", "🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 •"],
    ["🍁 MADE BY ALVARIA", "❅ MADE BY ALVARIA"],
    ["🌸 MADE BY ALVARIA", "🥀 MADE BY ALVARIA"],
    ["🍁 ${info.title", "🥀 ${info.title"]
  ]
};

const root = process.cwd();
const backup = path.resolve(
  root,
  `../ALVARIA-stage4-backup-${Date.now()}`
);

let changed = [];

for (const relative of files) {
  const full = path.join(root, relative);

  if (!fs.existsSync(full)) {
    console.log(`SKIP: ${relative} (not found)`);
    continue;
  }

  let original = fs.readFileSync(full, 'utf8');
  let updated = original;

  for (const [before, after] of replacements[relative] || []) {
    updated = updated.split(before).join(after);
  }

  if (updated !== original) {
    const backupFile = path.join(backup, relative);
    fs.mkdirSync(path.dirname(backupFile), { recursive: true });
    fs.copyFileSync(full, backupFile);
    fs.writeFileSync(full, updated, 'utf8');
    changed.push(relative);
    console.log(`UPDATED: ${relative}`);
  }
}

console.log('\n===== STAGE 4 =====');
console.log(`Changed files: ${changed.length}`);
console.log(changed.length ? `Backup: ${backup}` : 'No changes required.');
