import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const file = path.resolve('src/commands/core.js');

if (!fs.existsSync(file)) {
  console.error('❌ لم يتم العثور على src/commands/core.js');
  process.exit(1);
}

const original = fs.readFileSync(file, 'utf8');
let updated = original;

function replaceButtons(block, label) {
  const pattern = /buttons:\s*\[[\s\S]*?\n\s*\]/;
  const replacement =
    "buttons: [\n" +
    "      {\n" +
    "        id: '.قسم_مضاد_الحماية',\n" +
    "        text: '⬅️ رجوع'\n" +
    "      }\n" +
    "    ]";

  if (pattern.test(block)) {
    return {
      text: block.replace(pattern, replacement),
      changed: true
    };
  }

  // إذا لم تكن هناك أزرار، نضيف زر الرجوع بعد التذييل.
  const footerPattern = /footer:\s*hinataFooter\(\),/;

  if (footerPattern.test(block)) {
    return {
      text: block.replace(
        footerPattern,
        match => match + '\n          ' + replacement
      ),
      changed: true
    };
  }

  throw new Error('لم أجد مكانًا آمنًا لإضافة الزر داخل: ' + label);
}

// 1) بطاقات الحماية العادية: نضيف زر الرجوع مع الإبقاء على التشغيل والإيقاف.
const helperStart = updated.indexOf(
  'async function sendProtectionControlCard('
);

if (helperStart === -1) {
  throw new Error('لم يتم العثور على sendProtectionControlCard');
}

const helperEnd = updated.indexOf(
  '\nfor (const feature of protectionCommands)',
  helperStart
);

if (helperEnd === -1) {
  throw new Error('لم يتم تحديد نهاية دالة بطاقات الحماية');
}

const helper = updated.slice(helperStart, helperEnd);

const oldButtons =
  /buttons:\s*\[\s*\{\s*id:\s*'\.تنفيذ_حماية_'\s*\+\s*feature\.key\s*\+\s*'_on'[\s\S]*?\n\s*\]/;

if (!oldButtons.test(helper)) {
  throw new Error(
    'لم أجد أزرار التشغيل والإيقاف بالشكل المتوقع. لم يتم تعديل الملف.'
  );
}

const newButtons = `buttons: [
      {
        id: '.تنفيذ_حماية_' + feature.key + '_on',
        text: '🟢 تشغيل'
      },
      {
        id: '.تنفيذ_حماية_' + feature.key + '_off',
        text: '🔴 إيقاف'
      },
      {
        id: '.قسم_مضاد_الحماية',
        text: '⬅️ رجوع'
      }
    ]`;

const newHelper = helper.replace(oldButtons, newButtons);

if (newHelper === helper) {
  throw new Error('لم يحدث أي تغيير في بطاقة الحماية.');
}

updated =
  updated.slice(0, helperStart) +
  newHelper +
  updated.slice(helperEnd);

// 2) بطاقة الحماية غير المتاحة: نضيف زر رجوع واحدًا أيضًا.
const unsupportedStart = updated.indexOf(
  'if (feature.supported === false) {'
);

if (unsupportedStart === -1) {
  throw new Error('لم يتم العثور على بطاقة الحماية غير المتاحة.');
}

const unsupportedEnd = updated.indexOf(
  '\n        return;',
  unsupportedStart
);

if (unsupportedEnd === -1) {
  throw new Error('لم يتم تحديد نهاية بطاقة الحماية غير المتاحة.');
}

let unsupportedBlock = updated.slice(
  unsupportedStart,
  unsupportedEnd
);

const result = replaceButtons(
  unsupportedBlock,
  'بطاقة الحماية غير المتاحة'
);

unsupportedBlock = result.text;

updated =
  updated.slice(0, unsupportedStart) +
  unsupportedBlock +
  updated.slice(unsupportedEnd);

// 3) تأكيد وجود زر الرجوع في الموضعين.
const helperCheck = updated.slice(
  updated.indexOf('async function sendProtectionControlCard('),
  updated.indexOf('\nfor (const feature of protectionCommands)')
);

const unsupportedCheck = updated.slice(
  updated.indexOf('if (feature.supported === false) {'),
  updated.indexOf('\n        return;', updated.indexOf('if (feature.supported === false) {'))
);

if (!helperCheck.includes("id: '.قسم_مضاد_الحماية'")) {
  throw new Error('فشل تأكيد زر الرجوع في بطاقات الحماية.');
}

if (!unsupportedCheck.includes("id: '.قسم_مضاد_الحماية'")) {
  throw new Error('فشل تأكيد زر الرجوع في البطاقة غير المتاحة.');
}

if (updated === original) {
  console.log('ℹ️ التعديل موجود مسبقًا؛ لم يتغير الملف.');
  process.exit(0);
}

// 4) نسخة احتياطية قبل الكتابة.
const backup = file + '.backup-protection-back-' + Date.now();
fs.copyFileSync(file, backup);

try {
  fs.writeFileSync(file, updated, 'utf8');

  const check = spawnSync(
    process.execPath,
    ['--check', file],
    { encoding: 'utf8' }
  );

  if (check.status !== 0) {
    throw new Error(
      check.stderr || check.stdout || 'فشل فحص JavaScript'
    );
  }

  console.log('✅ تمت إضافة زر الرجوع بنجاح.');
  console.log('✅ بطاقات الحماية العادية تحتفظ بالتشغيل والإيقاف.');
  console.log('✅ بطاقة الحماية غير المتاحة تحتوي زر الرجوع.');
  console.log('✅ فحص JavaScript ناجح.');
  console.log('📦 النسخة الاحتياطية: ' + backup);
} catch (error) {
  fs.copyFileSync(backup, file);
  console.error('❌ فشل التعديل، تمت استعادة الملف الأصلي.');
  console.error(error.message);
  process.exit(1);
}
