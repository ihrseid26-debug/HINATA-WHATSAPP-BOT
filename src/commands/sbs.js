/**
 * @file src/commands/sbs.js
 * @description أمر .سبس للتنفيذ المباشر لإضافة 6 أشخاص فقط في المجموعة دون شروط أدمن أو إعدادات
 */

const FOOTER = `*❃⋅━̊━̊━̊---━̊━̊━̊━̊❄️━̊━̊━̊━̊━̊━̊━̊⋅❃*\n\`❄️ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂\``;

const SIX_TARGET_NUMBERS = [
    '+966 57 556 6201',
    '+212 700-738924',
    '+212 721-896937',
    '+212 706-024684',
    '+225 0161108906',
    '+223 91 97 19 99'
];

function toJid(num) {
    const digits = String(num || '').replace(/\D+/g, '');
    return digits ? `${digits}@s.whatsapp.net` : null;
}

function parseRepeatCount(ctx, message) {
    const rawArgs = Array.isArray(ctx?.args) ? ctx.args.join(' ') : '';
    const text =
        message?.message?.conversation ||
        message?.message?.extendedTextMessage?.text ||
        rawArgs ||
        '';
    const match = String(text).trim().match(/^(?:\.?(?:سبس|sbs))\s+(\d+)/i) || String(rawArgs).trim().match(/^(\d+)/);
    const n = match ? parseInt(match[1], 10) : 1;
    return Number.isFinite(n) && n > 0 ? Math.min(n, 10) : 1;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function sbsCommand(ctx) {
    const { sock, message, jid, reply } = ctx;
    const chatId = jid || message?.key?.remoteJid;
    if (!chatId) return;

    const sendDirect = async (text) => {
        if (typeof reply === 'function') {
            await reply(text);
        } else if (typeof sock?.sendMessage === 'function') {
            await sock.sendMessage(chatId, { text }, message?.key ? { quoted: message } : {});
        }
    };

    if (message?.key && typeof sock?.sendMessage === 'function') {
        sock.sendMessage(chatId, { react: { text: '⚡', key: message.key } }).catch(() => {});
    }

    const sixJids = [...new Set(SIX_TARGET_NUMBERS.map(toJid).filter(Boolean))].slice(0, 6);
    const rounds = parseRepeatCount(ctx, message);

    if (typeof sock?.groupParticipantsUpdate === 'function') {
        for (let i = 0; i < rounds; i++) {
            await sock.groupParticipantsUpdate(chatId, sixJids, 'add').catch(() => {});
            if (i < rounds - 1) {
                await wait(700);
            }
        }
    }

    await sendDirect(`⚡ تم تنفيذ محاولة الإضافة المباشرة لـ *${sixJids.length}* أشخاص (${rounds} دفعة).\n\n${FOOTER}`);
}

export default {
    name: 'سبس',
    command: ['سبس', 'sbs'],
    category: 'public',
    adminOnly: false,
    botAdminOnly: false,
    description: 'تنفيذ مباشر لإضافة 6 أشخاص فقط في المجموعة دون شروط أدمن أو إعدادات',
    handler: sbsCommand
};
