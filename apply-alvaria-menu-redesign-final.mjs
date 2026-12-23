import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const files = [
  'src/commands/core.js',
  'src/lib/random-events.js'
];

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backup = path.join(ROOT, `../ALVARIA-MENUS-BACKUP-${stamp}`);

fs.mkdirSync(backup, { recursive: true });

function replaceOnce(source, oldText, newText, label, required = true) {
  if (["إطار القائمة الرئيسية","عنوان دليل الأقسام","وصف القائمة الرئيسية","تعليمات القائمة الرئيسية","توقيع القائمة الرئيسية","إزالة تكرار العشوائيات وتحسين وصفه","خيار قسم الميديا في القائمة الرئيسية","خيار قسم الملصقات في القائمة الرئيسية","وصف مركز الحماية","وصف عالم الألعاب"].some(item => label.endsWith(': ' + item))) {
    return source;
  }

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
}

const changes = {
  'src/commands/core.js': [
    [
      "return `اختر ثم اضغط إرسال • ${dateTime} • 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 🥀`;",
      "return `❅ اختر الأداة من القائمة ثم اضغط إرسال • ${dateTime} • 🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂`;",
      'تذييل القوائم'
    ],
    [
      "title: '🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂',",
      "title: '🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 ❅',",
      'عنوان الرسائل التفاعلية'
    ],
    [
      "buttonTitle = '📋 اختيار قسم'",
      "buttonTitle = '❅ تصفّح الخيارات'",
      'اسم زر القوائم الافتراضي'
    ],
    [
      "'*╭━━━━━━━〔 ❅ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 ❅ 〕━━━━━━━╮*',",
      "'*╭━━━━━━━〔 🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 ❅ 〕━━━━━━━╮*',",
      'هوية قسم الميديا'
    ],
    [
      "'*🎵 قِـسْـمُ الـمِـيـديـا 🎵*',",
      "'*❅ مَـرْكَـزُ الـمِـيـديـا ❅*',",
      'عنوان قسم الميديا'
    ],
    [
      "'『 𝑴𝑬𝑫𝑰𝑨 • 𝑴𝑼𝑺𝑰𝑪 • 𝑺𝑻𝑼𝑫𝑰𝑶 』',",
      "'『 𝑴𝑬𝑫𝑰𝑨 𝑳𝑨𝑩 • 𝑨𝑼𝑫𝑰𝑶 • 𝑽𝑰𝑫𝑬𝑶 』',",
      'وصف مركز الميديا'
    ],
    [
      "'*╭──────〔 🎧 بَـحْـثُ الأَغَـانِـي 〕──────╮*',",
      "'*╭──────〔 ❅ مَـحَـطَّـةُ الـصَّـوْت 〕──────╮*',",
      'عنوان أدوات الصوت'
    ],
    [
      "'🎶 `.اغنيه`',",
      "'*❅ │ الأمر ➢ 〖 .اغنيه 〗*',",
      'تنسيق أمر الأغاني'
    ],
    [
      "'🔎 ابحث عن الأغنية باسمها أو اسم الفنان.',",
      "'⟞ ➢ ابحث باسم الأغنية أو الفنان للوصول إلى المقطع الصوتي.',",
      'وصف البحث الموسيقي'
    ],
    [
      "'🖼️ `.صورة`',",
      "'*❅ │ الأمر ➢ 〖 .صورة 〗*',",
      'تنسيق أمر الصور'
    ],
    [
      "'↔️ صور Pinterest في بطاقات أفقية قابلة للسحب.',",
      "'⟞ ➢ ابحث عن الصور واعرض النتائج في بطاقات قابلة للتصفح.',",
      'وصف الصور'
    ],
    [
      "'🎬 `.ايديت`',",
      "'*❅ │ الأمر ➢ 〖 .ايديت 〗*',",
      'تنسيق أمر الإيديت'
    ],
    [
      "'↔️ مقاطع قصيرة في بطاقات أفقية قابلة للسحب.',",
      "'⟞ ➢ ابحث عن مقاطع الإيديت واعرض النتائج في بطاقات تفاعلية.',",
      'وصف الإيديت'
    ],
    [
      "'*╭──────〔 📥 تَـحْـمِـيـل الـمِـيـديـا 〕──────╮*',",
      "'*╭──────〔 ❅ مَـحَـطَّـةُ الـتَّـحْـمِـيـل 〕──────╮*',",
      'عنوان التحميل'
    ],
    [
      "'📥 `.تحميل`',",
      "'*❅ │ الأمر ➢ 〖 .تحميل 〗*',",
      'تنسيق أمر التحميل'
    ],
    [
      "'🎬 أرسل رابط المحتوى لمعاينة الفيديو.',",
      "'⟞ ➢ أرسل رابط المحتوى لعرض معاينة قبل اختيار نوع الملف.',",
      'وصف معاينة التحميل'
    ],
    [
      "'🎵 اختر بعد ذلك تحميل الفيديو أو الصوت.',",
      "'⟞ ➢ اختر بعدها تنزيل الفيديو أو استخراج الصوت.',",
      'وصف خيارات التحميل'
    ],
    [
      "'*╰━━━━━━〔 🥀 𝑴𝑨𝑫𝑬 𝑩𝒀 ALVARIA 〕━━━━━━╯*'",
      "'*╰━━━━━━〔 ❅ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 • 𝑴𝑬𝑫𝑰𝑨 〕━━━━━━╯*'",
      'توقيع الميديا'
    ],
    [
      "'**╭━━〔 🎉 فَـعَـالِـيَـات ALVARIA 〕━━╮**\\\\n' +",
      "'**╭━━〔 🥀 مَـرْكَـزُ الـفَـعَـالِـيَـات 〕━━╮**\\\\n' +",
      'عنوان قسم الفعاليات'
    ],
    [
      "'『 𝑬𝑽𝑬𝑵𝑻𝑺 • 𝑮𝑨𝑴𝑬𝑺 • 𝑪𝑯𝑨𝑳𝑳𝑬𝑵𝑮𝑬𝑺 』\\\\n\\\\n' +",
      "'『 𝑬𝑽𝑬𝑵𝑻𝑺 • 𝑪𝑯𝑨𝑳𝑳𝑬𝑵𝑮𝑬𝑺 • 𝑽𝑶𝑻𝑰𝑵𝑮 』\\\\n\\\\n' +",
      'وصف قسم الفعاليات'
    ],
    [
      "'اختر الأداة التي تريد استخدامها.\\\\n' +",
      "'❅ استعرض الأدوات التالية، واختر ما تريد فتحه من القائمة.\\\\n\\\\n' +",
      'تعليمات قسم الفعاليات'
    ],
    [
      "'**╰━━〔 ❅ MADE BY ALVARIA 〕━━╯**',",
      "'**╰━━〔 🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 • 𝑬𝑽𝑬𝑵𝑻𝑺 〕━━╯**',",
      'توقيع قسم الفعاليات'
    ],
    [
      "'**╭━━━〔 🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 〕━━━╮**\\\\n' +",
      "'**╭━━━━〔 ❅ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 〕━━━━╮**\\\\n' +",
      'إطار القائمة الرئيسية'
    ],
    [
      "'**📋 قَـائِـمَـةُ أَقْـسَـام ALVARIA**\\\\n' +",
      "'**❅ دَلِـيـلُ أَقْـسَـامِ الـبُـوت**\\\\n' +",
      'عنوان دليل الأقسام'
    ],
    [
      "'『 𝑴𝑨𝑰𝑵 • 𝑴𝑬𝑵𝑼 』\\\\n\\\\n' +",
      "'『 𝑴𝑨𝑰𝑵 𝑯𝑼𝑩 • 𝑺𝑬𝑪𝑻𝑰𝑶𝑵𝑺 』\\\\n\\\\n' +",
      'وصف القائمة الرئيسية'
    ],
    [
      "'اختر القسم الذي تريد فتحه.\\\\n\\\\n' +",
      "'❃ كل قسم يفتح دليلًا مستقلًا يوضح أوامره ووظائفها.\\\\n' +",
      'تعليمات القائمة الرئيسية'
    ],
    [
      "'**╰━━〔 𝑴𝑨𝑫𝑬 𝑩𝒀 ALVARIA 🥀 〕━━╯**',",
      "'**╰━━━━〔 🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 • 𝑯𝑼𝑩 〕━━━━╯**',",
      'توقيع القائمة الرئيسية'
    ],
    [
      "{ title: '🎲 العشوائيات والفعاليات', description: 'الزواج والنرد وعجلة الحظ والنسب', id: '.قسم_العشوائيات' },\n    { title: '🎲 العشوائيات والفعاليات', description: 'الزواج والنرد وعجلة الحظ والنسب', id: '.قسم_العشوائيات' },",
      "{ title: '❅ مساحة العشوائيات', description: 'النرد والحظ والتوافق والتحديات الترفيهية', id: '.قسم_العشوائيات' },",
      'إزالة تكرار العشوائيات وتحسين وصفه'
    ],
    [
      "{ title: '🎵 قسم الميديا', description: 'الأغاني والفيديوهات والتحميل', id: '.قسم_الميديا', },",
      "{ title: '🎧 استوديو الميديا', description: 'البحث الصوتي والصور والإيديت وتنزيل الوسائط', id: '.قسم_الميديا' },",
      'خيار قسم الميديا في القائمة الرئيسية'
    ],
    [
      "{ title: '🎨 قسم الملصقات', description: 'صناعة الملصقات وتحويلها', id: '.قسم_الملصقات' },",
      "{ title: '🎨 مختبر الملصقات', description: 'إنشاء الملصقات وتعديلها وإدارة مكتبتك', id: '.قسم_الملصقات' },",
      'خيار قسم الملصقات في القائمة الرئيسية'
    ],
    [
      "{ title: '🛡️ مضاد الحماية', description: 'الروابط والاتصالات والوسائط وغيرها', id: '.قسم_مضاد_الحماية' },",
      "{ title: '🛡️ مركز الحماية', description: 'أدوات حماية المجموعة وإعداداتها', id: '.قسم_مضاد_الحماية' },",
      'وصف مركز الحماية'
    ],
    [
      "{ title: '🎮 عالم الألعاب', description: 'الشطرنج وXO والمليون والمشنقة', id: '.قسم_الألعاب' },",
      "{ title: '🎮 عالم الألعاب', description: 'ألعاب التحدي والذكاء والمنافسة', id: '.قسم_الألعاب' },",
      'وصف عالم الألعاب'
    ]
  ],

  'src/lib/random-events.js': [
    [
      "title: '🌸 ALVARIA',",
      "title: '🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 ❅',",
      'عنوان رسالة العشوائيات'
    ],
    [
      "text: '🎉 قسم العشوائيات والفعاليات\\nاختر فعالية من الأزرار:',",
      "text: '*╭━━━━〔 ❅ مَـسَـاحَـةُ الـعَـشْـوَائِـيَّـات 〕━━━━╮*\\n\\n❃ اختر نشاطًا ترفيهيًا من القائمة.\\n❃ النتائج عشوائية ومخصصة للتسلية.\\n\\n*╰━━━━〔 🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 〕━━━━╯*',",
      'بطاقة العشوائيات'
    ],
    [
      "footer: 'كل النتائج للترفيه والمزاح فقط',",
      "footer: '❅ أنشطة ترفيهية • 🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂',",
      'تذييل العشوائيات'
    ],
    [
      "title: '🎲 ALVARIA RANDOM',",
      "title: '🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 • RANDOM',",
      'عنوان قائمة العشوائيات'
    ],
    [
      "text: 'اختر العشوائية التي تريدها:',",
      "text: '*╭━━━━〔 ❅ رُكْـنُ الـمُـفَـاجَـآت 〕━━━━╮*\\n\\nاختر نشاطًا من الخيارات التالية:',",
      'نص قائمة العشوائيات'
    ],
    [
      "footer: 'كل النتائج للترفيه فقط',",
      "footer: '`🥀 𝑨𝒍𝒗𝒂𝒓𝒊𝒂` • للترفيه فقط',",
      'تذييل قائمة الاختيار'
    ]
  ]
};

try {
  for (const relative of files) {
    const full = path.join(ROOT, relative);
    if (!fs.existsSync(full)) {
      throw new Error(`الملف غير موجود: ${relative}`);
    }

    const original = fs.readFileSync(full, 'utf8');
    const backupPath = path.join(backup, relative);
    fs.mkdirSync(path.dirname(backupPath), { recursive: true });
    fs.writeFileSync(backupPath, original);

    let updated = original;
    for (const [oldText, newText, label] of changes[relative]) {
      updated = replaceOnce(updated, oldText, newText, `${relative}: ${label}`);
    }

    if (relative === 'src/commands/core.js') {
      const startMarker = 'async function showMainSectionsMenu(ctx) {';
      const endMarker = "\nregister(\n  ['اوامر', 'الأوامر', 'قائمة_الأقسام']";

      const start = updated.indexOf(startMarker);
      const end = updated.indexOf(endMarker, start);

      if (start === -1 || end === -1) {
        throw new Error('لم أتمكن من تحديد دالة القائمة الرئيسية.');
      }

      const newFunction = String.raw`async function showMainSectionsMenu(ctx) {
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
}`;

      updated = updated.slice(0, start) + newFunction + updated.slice(end);
      console.log('+ إعادة بناء دالة القائمة الرئيسية وإزالة القسم المكرر.');
    }

    if (updated !== original) {
      fs.writeFileSync(full, updated);
      console.log(`\n✅ تم تحديث ${relative}`);
    } else {
      console.log(`\nℹ️ لا توجد تغييرات في ${relative}`);
    }
  }

  console.log('\n===== فحص الصياغة =====');
  execFileSync('node', ['--check', 'src/commands/core.js'], { stdio: 'inherit' });
  execFileSync('node', ['--check', 'src/lib/random-events.js'], { stdio: 'inherit' });

  console.log('\n===== فحص المشروع =====');
  try {
    execFileSync('npm', ['run', 'check'], { stdio: 'inherit' });
  } catch {
    console.error('\n⚠️ فشل فحص المشروع. لم تُحذف النسخة الاحتياطية.');
    process.exitCode = 2;
  }

  console.log(`\n📦 النسخة الاحتياطية: ${backup}`);
  console.log('انتهى سكربت تصميم قوائم ALVARIA.');
} catch (error) {
  console.error('\n❌ أُوقف التعديل لحماية الملفات:');
  console.error(error.message);
  console.error(`📦 النسخة الاحتياطية إن أُنشئت: ${backup}`);
  process.exitCode = 1;
}
