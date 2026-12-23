import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const sourcePath = 'apply-alvaria-menu-redesign-fixed.mjs';

if (!fs.existsSync(sourcePath)) {
  console.error('❌ سكربت الإصلاح السابق غير موجود.');
  process.exit(1);
}

let script = fs.readFileSync(sourcePath, 'utf8');

const skipLabels = [
  'إطار القائمة الرئيسية',
  'عنوان دليل الأقسام',
  'وصف القائمة الرئيسية',
  'تعليمات القائمة الرئيسية',
  'توقيع القائمة الرئيسية',
  'إزالة تكرار العشوائيات وتحسين وصفه',
  'خيار قسم الميديا في القائمة الرئيسية',
  'خيار قسم الملصقات في القائمة الرئيسية',
  'وصف مركز الحماية',
  'وصف عالم الألعاب'
];

// نجعل الاستبدالات القديمة الخاصة بالقائمة الرئيسية تتجاوز النصوص
// حتى لا يحدث استبدال خاطئ أو توقف بسبب اختلاف تنسيق الأسطر.
const helperMarker = 'function replaceOnce(source, oldText, newText, label, required = true) {';

if (!script.includes(helperMarker)) {
  throw new Error('لم أجد دالة الاستبدال في السكربت.');
}

script = script.replace(
  helperMarker,
  helperMarker + `
  if (${JSON.stringify(skipLabels)}.some(item => label.endsWith(': ' + item))) {
    return source;
  }
`
);

// إعادة بناء دالة القائمة الرئيسية فقط.
const injectionMarker = `
    if (updated !== original) {`;

if (!script.includes(injectionMarker)) {
  throw new Error('لم أجد موضع حفظ الملف.');
}

const mainFunction = String.raw`
    if (relative === 'src/commands/core.js') {
      const startMarker = 'async function showMainSectionsMenu(ctx) {';
      const endMarker = "\nregister(\n  ['اوامر', 'الأوامر', 'قائمة_الأقسام']";

      const start = updated.indexOf(startMarker);
      const end = updated.indexOf(endMarker, start);

      if (start === -1 || end === -1) {
        throw new Error('لم أتمكن من تحديد دالة القائمة الرئيسية.');
      }

      const newFunction = String.raw\`async function showMainSectionsMenu(ctx) {
  const rows = [
    { title: '🛡️ مركز الحماية', description: 'أدوات حماية المجموعة وإعداداتها', id: '.قسم_مضاد_الحماية' },
    { title: '🥀 مراسم ALVARIA', description: 'الترحيب والوداع والصور والفيديو', id: '.مراسم' },
    { title: '🔐 الإدارة والتحكم', description: 'قفل وفتح المجموعة والتنصيب', id: '.خيارات_الإدارة' },
    { title: '🥀 إدارة المجموعة', description: 'الاسم والصورة والوصف والرابط وطلبات الانضمام', id: '.قسم_إدارة_المجموعة' },
    { title: '⚖️ إدارة الأعضاء', description: 'الإنذارات والكتم والطرد والإشراف', id: '.قائمة_أوامر_الأعضاء' },
    { title: '🎉 الفعاليات ❅', description: 'المسابقات والتحديات والتصويت', id: '.قسم_الفعاليات' },
    { title: '❅ مساحة العشوائيات', description: 'النرد والحظ والتوافق والتحديات الترفيهية', id: '.قسم_العشوائيات' },
    { title: '🎮 عالم الألعاب', description: 'ألعاب التحدي والذكاء والمنافسة', id: '.قسم_الألعاب' },
    { title: '❅ تحكم البوت الفرعي', description: 'شرح أوامر التحكم في البوت الفرعي', id: '.قسم_تحكم_البوت_الفرعي' },
    { title: '🎧 استوديو الميديا', description: 'البحث الصوتي والصور والإيديت وتنزيل الوسائط', id: '.قسم_الميديا' },
    { title: '🎨 مختبر الملصقات', description: 'إنشاء الملصقات وتعديلها وإدارة مكتبتك', id: '.قسم_الملصقات' },
    { title: '☄️ نُخْبَة', description: '𝑨𝒍𝒗𝒂𝒓𝒊𝒂 𝑼𝑵𝑰𝑽𝑬𝑹𝑺 • الميزات الأسطورية', id: '.قسم_النخبة' },
    { title: 'ℹ️ معلومات ALVARIA', description: 'معلومات البوت وعدد الأوامر', id: '.معلومات_البوت' }
  ];

  await sendHinataSelect(
    ctx,
    [
      '*╭━━━━〔 ❅ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 〕━━━━╮*',
      '*❅ دَلِـيـلُ أَقْـسَـامِ الـبُـوت*',
      '『 𝑴𝑨𝑰𝑵 𝑯𝑼𝑩 • 𝑺𝑬𝑪𝑻𝑰𝑶𝑵𝑺 』',
      '',
      '❃ كل قسم يفتح دليلًا مستقلًا يوضح أوامره ووظائفها.',
      '',
      '*╰━━━━〔 🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 • 𝑯𝑼𝑩 〕━━━━╯*'
    ].join('\\n'),
    rows,
    '🥀 أقسام ALVARIA',
    '❅ اختيار قسم'
  );
}\`;

      updated = updated.slice(0, start) + newFunction + updated.slice(end);
      console.log('+ إعادة بناء دالة القائمة الرئيسية وإزالة القسم المكرر.');
    }
`;

script = script.replace(injectionMarker, mainFunction + injectionMarker);

const fixedPath = 'apply-alvaria-menu-redesign-final.mjs';
fs.writeFileSync(fixedPath, script, 'utf8');

console.log('✅ تم تجهيز سكربت الإصلاح النهائي.');
execFileSync('node', ['--check', fixedPath], { stdio: 'inherit' });

console.log('🚀 تطبيق التعديلات...');
execFileSync('node', [fixedPath], { stdio: 'inherit' });
