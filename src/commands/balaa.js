/**
 * @file src/commands/balaa.js
 * @description أمر .بلع / .إبلع لمحاولة إضافة قائمة أرقام محددة في المجموعة بفاصل زمني قصير
 */

const CONFIG = Object.freeze({
    // ضع هنا الأرقام بصيغة دولية بدون + (مثلاً: '212600000000')
    TARGET_NUMBERS: [],
    DELAY_BETWEEN_ADDS_MS: 600
});

const FOOTER = `*❃⋅━̊━̊━̊---━̊━̊━̊━̊❄️━̊━̊━̊━̊━̊━̊━̊⋅❃*\n\`❄️ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂\``;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function normalizeToJid(num) {
    const digits = String(num || '').replace(/\D/g, '');
    return digits.length >= 7 ? `${digits}@s.whatsapp.net` : null;
}

export async function balaaCommand(ctx) {
    const { sock, message, jid, reply } = ctx;
    const chatId = jid || message?.key?.remoteJid;
    if (!chatId || !sock?.sendMessage) return;

    const sendMsg = async (text) => {
        if (typeof reply === 'function') {
            await reply(text);
        } else {
            await sock.sendMessage(chatId, { text }, message?.key ? { quoted: message } : {});
        }
    };

    try {
        if (message?.key) {
            await sock.sendMessage(chatId, { react: { text: '⚡', key: message.key } }).catch(() => {});
        }

        if (!String(chatId).endsWith('@g.us')) {
            await sendMsg(`⚠️ هذا الأمر مخصص للمجموعات فقط.\n\n${FOOTER}`);
            return;
        }

        if (typeof sock.groupParticipantsUpdate !== 'function') {
            await sendMsg(`⚠️ دالة إدارة أعضاء المجموعة غير متاحة في هذه الجلسة.\n\n${FOOTER}`);
            return;
        }

        const targets = CONFIG.TARGET_NUMBERS
            .slice(0, 10)
            .map(normalizeToJid)
            .filter(Boolean);

        if (!targets.length) {
            await sendMsg(`⚠️ لم يتم تحديد أرقام في TARGET_NUMBERS داخل src/commands/balaa.js بعد.\n\n${FOOTER}`);
            return;
        }

        let attempted = 0;
        let failed = 0;

        for (const userJid of targets) {
            attempted += 1;
            try {
                await sock.groupParticipantsUpdate(chatId, [userJid], 'add');
            } catch {
                failed += 1;
            }
            if (attempted < targets.length) {
                await sleep(CONFIG.DELAY_BETWEEN_ADDS_MS);
            }
        }

        await sendMsg(
            `⚡ تمت معالجة ${attempted} رقمًا (تعذّر على ${failed} بسبب الخصوصية أو الصلاحيات).\n\n${FOOTER}`
        );
    } catch (err) {
        await sendMsg(`❌ خطأ أثناء تنفيذ الأمر: ${err?.message || 'غير معروف'}\n\n${FOOTER}`);
    }
}

export default {
    name: 'بلع',
    command: ['بلع', 'إبلع', 'قفل_بلع'],
    category: 'group',
    description: 'محاولة إضافة حتى 10 أرقام محددة إلى المجموعة بفاصل زمني قصير',
    handler: balaaCommand
};
