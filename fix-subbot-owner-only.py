from pathlib import Path
from datetime import datetime
import shutil
import sys

p = Path("src/command-router.js")
if not p.exists():
    sys.exit("❌ الملف غير موجود")

s = p.read_text(encoding="utf-8")

# تحقق من وجود دالة مطابقة الهوية التي أضيفت في المحاولة السابقة
if "async function matchesControlIdentity(" not in s:
    print("❌ دالة مطابقة الهوية غير موجودة.")
    print("لم أغيّر أي ملف. أرسل لي محتوى command-router.js.")
    sys.exit(1)

old = "if (!isSubbotOwner && !controlAdmin)"
new = "if (!isSubbotOwner)"

if old in s:
    s = s.replace(old, new, 1)
elif new not in s:
    sys.exit("❌ لم أجد شرط صلاحيات التحكم المتوقع.")

old_wake = """      const canWake =
        ['استيقط', 'استيقظ'].includes(earlyParsed?.name) &&
        (earlyIsOwner || earlyIsAdmin);"""

new_wake = """      const canWake =
        ['استيقط', 'استيقظ'].includes(earlyParsed?.name) &&
        earlyIsOwner;"""

if old_wake in s:
    s = s.replace(old_wake, new_wake, 1)
elif new_wake not in s:
    sys.exit("❌ لم أجد شرط الإيقاظ المتوقع.")

s = s.replace(
    "هذا الأمر متاح لمالك البوت الفرعي أو مشرفي المجموعة فقط.",
    "هذا الأمر متاح لمالك هذا البوت الفرعي فقط."
)

backup = p.with_name(
    "command-router.js.backup-" +
    datetime.now().strftime("%Y%m%d-%H%M%S")
)
shutil.copy2(p, backup)
p.write_text(s, encoding="utf-8")

print("✅ تم التعديل.")
print("📦 النسخة الاحتياطية:", backup)
