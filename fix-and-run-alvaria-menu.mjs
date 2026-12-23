import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const originalPath = path.resolve('apply-alvaria-menu-redesign.mjs');
const fixedPath = path.resolve('apply-alvaria-menu-redesign-fixed.mjs');

if (!fs.existsSync(originalPath)) {
  console.error('❌ لم أجد سكربت التعديل الأصلي.');
  process.exit(1);
}

let script = fs.readFileSync(originalPath, 'utf8');

const start = script.indexOf('function replaceOnce(');
const end = script.indexOf('\n\nconst changes = {', start);

if (start === -1 || end === -1) {
  console.error('❌ لم أتمكن من تحديد دالة الاستبدال بأمان.');
  process.exit(1);
}

const replacement = String.raw`function replaceOnce(source, oldText, newText, label, required = true) {
  const mediaLabels = [
    'هوية قسم الميديا',
    'عنوان قسم الميديا',
    'وصف مركز الميديا',
    'عنوان أدوات الصوت',
    'تنسيق أمر الأغاني',
    'وصف البحث الموسيقي',
    'تنسيق أمر الصور',
    'وصف الصور',
    'تنسيق أمر الإيديت',
    'وصف الإيديت',
    'عنوان التحميل',
    'تنسيق أمر التحميل',
    'وصف معاينة التحميل',
    'وصف خيارات التحميل',
    'توقيع الميديا'
  ];

  const isMediaChange = mediaLabels.some(item => label.endsWith(': ' + item));

  if (isMediaChange) {
    const marker = '// ❅ قسم الميديا — ALVARIA MEDIA STUDIO.';
    const markerIndex = source.indexOf(marker);

    if (markerIndex === -1) {
      throw new Error('لم أجد بداية قسم الميديا: ' + label);
    }

    const menuStart = source.indexOf('const menuText = [', markerIndex);
    const endToken = "].join('\\n');";
    const menuEnd = source.indexOf(endToken, menuStart);

    if (menuStart === -1 || menuEnd === -1) {
      throw new Error('لم أتمكن من تحديد نص قائمة الميديا: ' + label);
    }

    const before = source.slice(0, menuStart);
    const menu = source.slice(menuStart, menuEnd + endToken.length);
    const after = source.slice(menuEnd + endToken.length);

    const count = menu.split(oldText).length - 1;

    if (count === 0) {
      if (required) throw new Error('لم أجد النص المطلوب داخل الميديا: ' + label);
      console.log('- تخطي نص غير موجود: ' + label);
      return source;
    }

    if (count > 1) {
      throw new Error('النص مكرر داخل رسالة الميديا (' + count + ' مرات): ' + label);
    }

    console.log('+ تعديل داخل قسم الميديا: ' + label);
    return before + menu.replace(oldText, newText) + after;
  }

  const count = source.split(oldText).length - 1;

  if (count === 0) {
    if (required) throw new Error('لم أجد النص المطلوب: ' + label);
    console.log('- تخطي نص غير موجود: ' + label);
    return source;
  }

  if (count > 1) {
    throw new Error('النص مكرر (' + count + ' مرات)، أوقفت التعديل لحماية الملف: ' + label);
  }

  console.log('+ تعديل: ' + label);
  return source.replace(oldText, newText);
}`;

script = script.slice(0, start) + replacement + script.slice(end);
fs.writeFileSync(fixedPath, script, 'utf8');

console.log('✅ أُنشئت نسخة الإصلاح.');
console.log('🔍 فحص صياغة سكربت التعديل...');

execFileSync('node', ['--check', fixedPath], { stdio: 'inherit' });

console.log('🚀 بدء تطبيق التعديلات...');
execFileSync('node', [fixedPath], { stdio: 'inherit' });
