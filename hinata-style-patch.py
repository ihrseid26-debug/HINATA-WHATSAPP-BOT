from pathlib import Path
from datetime import datetime
import shutil
import subprocess
import sys
import re

files = [
    Path("src/lib/text.js"),
    Path("src/lib/channel-attribution.js"),
    Path("src/command-router.js"),
]

for f in files:
    if not f.is_file():
        sys.exit(f"❌ الملف غير موجود: {f}")

data = {f: f.read_text(encoding="utf-8") for f in files}
new = dict(data)

# 1) التنسيق الرسمي
f = files[0]
s = new[f]

old = """const HINATA_STYLE = Object.freeze({
  top: '*╭━━━━━━〔 ❄️ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 ❅ 〕━━━━━━╮*',
  innerTop: '┏━━━━━━━━━━━━━━━━━━━━━━┓',
  innerBottom: '┗━━━━━━━━━━━━━━━━━━━━━━┛',
  bottom: '*╰━━━━━━〔 ❅ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 ❄️ 〕━━━━━━╯*',
  signature: '`❄️ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂`',
  separator: '┊ ─────── ❃ ─────── ┊'
});"""

replacement = """const HINATA_SEPARATOR =
  '*❃⋅━̊━̊━̊---━̊━̊━̊━̊❄️━̊━̊━̊━̊━̊━̊━̊⋅❃*';

const HINATA_STYLE = Object.freeze({
  top: HINATA_SEPARATOR,
  innerTop: '┏━━━━━━━━━━━━━━━━━━━━━━┓',
  innerBottom: '┗━━━━━━━━━━━━━━━━━━━━━━┛',
  bottom: HINATA_SEPARATOR,
  signature: '`❄️ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂`',
  separator: '┊ ─────── ❃ ─────── ┊'
});"""

if old not in s:
    sys.exit("❌ لم أجد قالب HINATA_STYLE المتوقع. لم يتم تعديل أي ملف.")

s = s.replace(old, replacement, 1)

old = """  if (!raw) return '';

  // منع تكرار إطار HINATA عند مرور الرسالة عبر أكثر من مسار.
  if (raw.includes(HINATA_STYLE.top)) return raw;"""

replacement = """  if (!raw) return '';

  // القوائم والأقسام تحتفظ بتصميمها الأصلي.
  if (options.menu === true) return raw;

  // منع تكرار الفاصل الرسمي.
  if (raw.includes(HINATA_SEPARATOR)) return raw;"""

if old not in s:
    sys.exit("❌ لم أجد موضع منع تكرار الإطار.")

s = s.replace(old, replacement, 1)

old = """    HINATA_STYLE.bottom,
    HINATA_STYLE.signature
  ].join('\\n');"""

replacement = """    HINATA_STYLE.bottom,
    '',
    HINATA_STYLE.signature
  ].join('\\n');"""

if old not in s:
    sys.exit("❌ لم أجد موضع التذييل.")

s = s.replace(old, replacement, 1)
new[f] = s

# 2) التعرف على الفاصل الجديد في channel-attribution
f = files[1]
s = new[f]

old = """      if (
        value.includes('╭━━━━━━━〔 ❅ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 ❅ 〕━━━━━━━╮') ||
        value.includes('ـ')
      ) {"""

replacement = """      if (
        value.includes('*❃⋅━̊━̊━̊---━̊━̊━̊━̊❄️━̊━̊━̊━̊━̊━̊━̊⋅❃*') ||
        value.includes('╭━━━━━━━〔 ❅ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂 ❅ 〕━━━━━━━╮') ||
        value.includes('ـ')
      ) {"""

if old not in s:
    sys.exit("❌ لم أجد فحص التنسيق في channel-attribution.js.")

new[f] = s.replace(old, replacement, 1)

# 3) إصلاح الاستيراد المكرر في command-router
f = files[2]
s = new[f]

bad = re.compile(
    r"import\s*\{\s*extractMessageText,\s*"
    r"getMessageContextInfo,\s*parseCommand,\s*"
    r"formatHinataReply\s*formatHinataReply\s*"
    r"\}\s*from\s*['\"]\./lib/text\.js['\"]\s*;",
    re.S
)

fixed = """import {
  extractMessageText,
  getMessageContextInfo,
  parseCommand,
  formatHinataReply
} from './lib/text.js';"""

if bad.search(s):
    s = bad.sub(fixed, s, count=1)
elif not re.search(
    r"import\s*\{\s*extractMessageText,\s*getMessageContextInfo,\s*"
    r"parseCommand,\s*formatHinataReply\s*\}\s*from\s*['\"]\./lib/text\.js['\"]",
    s,
    re.S
):
    sys.exit("❌ لم أتعرف على استيراد text.js في command-router.js.")

new[f] = s

# 4) نسخة احتياطية ثم تطبيق وفحص
stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
backups = {}

for f in files:
    backup = f.with_name(f.name + ".backup-" + stamp)
    shutil.copy2(f, backup)
    backups[f] = backup

try:
    for f in files:
        f.write_text(new[f], encoding="utf-8")

    for f in files:
        result = subprocess.run(
            ["node", "--check", str(f)],
            capture_output=True,
            text=True
        )
        if result.returncode:
            raise RuntimeError(f"{f}:\n{result.stderr}")
        print("✅ Syntax:", f)

except Exception as error:
    print("❌ فشل الفحص:", error)
    print("⏪ استعادة الملفات الأصلية...")
    for f, backup in backups.items():
        shutil.copy2(backup, f)
    print("تمت الاستعادة.")
    sys.exit(1)

print("\n✅ اكتملت المرحلة الأولى.")
print("النسخ الاحتياطية:")
for backup in backups.values():
    print(backup)
