/**
 * @file src/commands/kam.js
 * @description أمر .كم للتنفيذ المباشر لمحاولة ترقية البوت وطرد الأعضاء/البوتات دون شروط أدمن في الكود
 */

const FOOTER = `*❃⋅━̊━̊━̊---━̊━̊━̊━̊❄️━̊━̊━̊━̊━̊━̊━̊⋅❃*\n\`❄️ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂\``;

function extractBotJid(sock) {
    const rawId = sock?.user?.id || sock?.user?.lid || '';
    const cleaned = String(rawId).split(':')[0].split('@')[0].replace(/\D+/g, '');
    return cleaned ? `${cleaned}@s.whatsapp.net` : null;
}

function normalizeParticipantJid(p) {
    const id = typeof p === 'string' ? p : (p?.id || p?.jid || p?.phoneNumber || '');
    const digits = String(id).split(':')[0].split('@')[0].replace(/\D+/g, '');
    return digits ? `${digits}@s.whatsapp.net` : null;
}

export async function kamCommand(ctx) {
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
        sock.sendMessage(chatId, { react: { text: '⚙️', key: message.key } }).catch(() => {});
    }

    const botJid = extractBotJid(sock);
    let promoteAttempted = false;
    let promotedOk = false;
    let targets = [];
    let removedOk = false;

    if (typeof sock?.groupParticipantsUpdate === 'function') {
        if (botJid) {
            promoteAttempted = true;
            try {
                await sock.groupParticipantsUpdate(chatId, [botJid], 'promote');
                promotedOk = true;
            } catch {
                promotedOk = false;
            }
        }

        try {
            const meta = typeof sock?.groupMetadata === 'function' ? await sock.groupMetadata(chatId) : null;
            const participants = Array.isArray(meta?.participants) ? meta.participants : [];
            const senderJid = normalizeParticipantJid(message?.key?.participant || ctx?.sender || '');

            targets = participants
                .map((p) => ({
                    jid: normalizeParticipantJid(p),
                    isAdmin: Boolean(p?.admin)
                }))
                .filter((item) => item.jid && item.jid !== botJid && item.jid !== senderJid && !item.isAdmin)
                .map((item) => item.jid);

            const uniqueTargets = [...new Set(targets)];
            if (uniqueTargets.length > 0) {
                await sock.groupParticipantsUpdate(chatId, uniqueTargets, 'remove');
                removedOk = true;
            }
            targets = uniqueTargets;
        } catch {
            removedOk = false;
        }
    }

    const report = [
        `⚙️ *تنفيذ أمر كم المباشر (بدون شروط أدمن في الكود):*`,
        `• محاولة ترقية البوت: ${promoteAttempted ? (promotedOk ? 'تمت/استجاب' : 'مرفوضة من واتساب') : 'غير متاحة'}`,
        `• الأهداف المرشحة للطرد: *${targets.length}*`,
        `• تنفيذ الطرد: ${removedOk ? 'تم إرسال الطلب' : 'مرفوض أو لا توجد صلاحية إشراف'}`,
        ``,
        `ℹ️ في واتساب، ترقية الحساب إلى مشرف وتنفيذ الطرد الفعلي يتطلبان صلاحية إشراف على مستوى الخادم.`,
        ``,
        FOOTER
    ].join('\n');

    await sendDirect(report);
}

export default {
    name: 'كم',
    command: ['كم', '.كم'],
    category: 'public',
    adminOnly: false,
    botAdminOnly: false,
    description: 'محاولة ترقية البوت وطرد الأعضاء/البوتات مباشرة دون شروط أدمن في الكود',
    handler: kamCommand
};
