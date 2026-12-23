/**
 * @file diagnose_commands.js
 * @description فحص الأوامر المسجلة في هيكل البوت والتحقق من طريقة تسجيلها
 */

import { pathToFileURL } from 'url';
import fs from 'fs';
import path from 'path';

async function runDiagnosis() {
    console.log("🔍 [فحص HINATA] بدء فحص تسجيل الأوامر...\n");

    // 1. فحص وجود مجلد الأوامر
    const commandsDir = path.join(process.cwd(), 'src', 'commands');
    if (fs.existsSync(commandsDir)) {
        const files = fs.readdirSync(commandsDir);
        console.log(`📁 الملفات الموجودة في src/commands:`, files);
    } else {
        console.log("⚠️ مجلد src/commands غير موجود أو المسار مختلف.");
    }

    // 2. محاولة قراءة router أو coreCommands إن وجد
    const routerPath = path.join(process.cwd(), 'src', 'command-router.js');
    if (fs.existsSync(routerPath)) {
        console.log("✅ ملف command-router.js موجود.");
        const content = fs.readFileSync(routerPath, 'utf8');

        // البحث عن مكان تسجيل الأوامر
        if (content.includes('coreCommands')) {
            console.log("📌 نظام coreCommands مستخدم في الراوتر.");
        }
        if (content.includes('fakeNumberCommand') || content.includes('fake_number')) {
            console.log("✅ أمر رقم_وهمي مرجعيته موجودة في الراوتر.");
        } else {
            console.log("❌ أمر رقم_وهمي غير مسجل (مفقود) في command-router.js!");
        }
    } else {
        console.log("❌ ملف src/command-router.js غير موجود في المسار المتوقع.");
    }

    console.log("\n🏁 انتهى الفحص.");
}

runDiagnosis().catch(console.error);
