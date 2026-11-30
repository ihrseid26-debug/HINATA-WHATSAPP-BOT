/**
 * @file src/commands/zarf.js
 * @description أمر .زرف لطرد جميع أعضاء المجموعة (باستثناء البوت ومنفذ الأمر) ومتاح لمشرفي المجموعة فقط
 */

import { jidNormalizedUser } from '@whiskeysockets/baileys';

const CONFIG = Object.freeze({
    BOT_NAME: '❄️ 𝑨𝑳𝑽𝑨𝑹𝑰𝑨 𝑩𝑶𝑻 ❄️',
    BATCH_SIZE: 10,
    BATCH_DELAY_MS: 800
});

const FOOTER = `*❃⋅━̊━̊━̊---━̊━̊━̊━̊❄️━̊━̊━̊━̊━̊━̊━̊⋅❃*\n\`❄️ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂\``;

function appendFooter(text) {
    return `${text}\n\n${FOOTER}`;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function extractDigits(value) {
    return String(value || '').split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
}

function isSameParticipant(participant, targetIds) {
    const rawId = participant?.id || '';
    const normId = rawId ? jidNormalizedUser(rawId) : '';
    const digits = extractDigits(rawId);

    for (const tid of targetIds) {
        if (!tid) continue;
        if (rawId === tid || (normId && normId === tid)) return true;
        const tDigits = extractDigits(tid);
        if (digits && tDigits && digits === tDigits) return true;
    }
    return false;
}

export default {
    name: 'زرف',
    command: ['زرف', 'zarf', 'طرد_الكل', 'kickall'],
    category: 'group',
    adminOnly: true,
    description: 'طرد جميع أعضاء المجموعة دفعة واحدة (متاح لمشرفي المجموعة فقط)',

    async handler(ctx) {
        try {
            const { sock, message, jid, senderJid } = ctx;
            const startedAt = Date.now();
            const chatId = jid || message?.key?.remoteJid;
            if (!chatId || !message) return;

            if (!chatId.endsWith('@g.us')) {
                if (sock?.sendMessage) {
                    await sock.sendMessage(chatId, { react: { text: '⚠️', key: message.key } }).catch(() => {});
                    await sock.sendMessage(chatId, {
                        text: appendFooter('⚠️ *هذا الأمر يعمل داخل المجموعات فقط.*')
                    }, { quoted: message }).catch(() => {});
                }
                return;
            }

            const rawSender = senderJid || message?.key?.participant || message?.key?.remoteJid || '';
            const senderNorm = rawSender ? jidNormalizedUser(rawSender) : '';

            const metadata = await sock.groupMetadata(chatId);
            const participants = Array.isArray(metadata?.participants) ? metadata.participants : [];

            const senderParticipant = participants.find((p) => isSameParticipant(p, [rawSender, senderNorm]));
            const isSenderAdmin = Boolean(senderParticipant?.admin);

            if (!isSenderAdmin) {
                if (sock?.sendMessage) {
                    await sock.sendMessage(chatId, { react: { text: '⛔', key: message.key } }).catch(() => {});
                    await sock.sendMessage(chatId, {
                        text: appendFooter('┏━━━━━━━━━━━━━━━━━━━━━━┓\n❃ ⛔ *هــذا الــأمــر مــخــصــص لــمــشــرفــي الــمــجــمــوعــة فــقــط.*\n┗━━━━━━━━━━━━━━━━━━━━━━┛')
                    }, { quoted: message }).catch(() => {});
                }
                return;
            }

            const botId = sock.user?.id ? jidNormalizedUser(sock.user.id) : '';
            const botLid = sock.user?.lid ? jidNormalizedUser(sock.user.lid) : '';

            const botParticipant = participants.find((p) => isSameParticipant(p, [botId, botLid]));
            if (!botParticipant || !botParticipant.admin) {
                if (sock?.sendMessage) {
                    await sock.sendMessage(chatId, { react: { text: '❌', key: message.key } }).catch(() => {});
                    await sock.sendMessage(chatId, {
                        text: appendFooter('❌ *يجب أن يكون البوت مشرفًا في المجموعة لتنفيذ أمر الزرف.*')
                    }, { quoted: message }).catch(() => {});
                }
                return;
            }

            if (sock?.sendMessage) {
                await sock.sendMessage(chatId, { react: { text: '⚡', key: message.key } }).catch(() => {});
            }

            const protectedIds = [botId, botLid, rawSender, senderNorm].filter(Boolean);
            const targets = participants
                .filter((p) => !isSameParticipant(p, protectedIds))
                .map((p) => (p.id ? jidNormalizedUser(p.id) : null))
                .filter(Boolean);

            if (targets.length === 0) {
                if (sock?.sendMessage) {
                    await sock.sendMessage(chatId, {
                        text: appendFooter('⚠️ *لا يوجد أعضاء آخرون لطردهم في المجموعة.*')
                    }, { quoted: message }).catch(() => {});
                }
                return;
            }

            let kickedCount = 0;
            let failedCount = 0;

            for (let i = 0; i < targets.length; i += CONFIG.BATCH_SIZE) {
                const batch = targets.slice(i, i + CONFIG.BATCH_SIZE);
                try {
                    await sock.groupParticipantsUpdate(chatId, batch, 'remove');
                    kickedCount += batch.length;
                } catch {
                    for (const memberJid of batch) {
                        try {
                            await sock.groupParticipantsUpdate(chatId, [memberJid], 'remove');
                            kickedCount++;
                        } catch {
                            failedCount++;
                        }
                    }
                }
                if (i + CONFIG.BATCH_SIZE < targets.length) {
                    await sleep(CONFIG.BATCH_DELAY_MS);
                }
            }

            const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
            const reportText = appendFooter(
                `*❄️ تـقـريـر أمـر الـزرف الـجـمـاعـي ❄️*\n\n` +
                `• *إجمالي المستهدفين:* \`${targets.length}\`\n` +
                `• *تم طردهم بنجاح:* \`${kickedCount}\`\n` +
                `• *فشل طردهم:* \`${failedCount}\`\n` +
                `• *الوقت المستغرق:* \`${seconds} ثانية\``
            );

            if (sock?.sendMessage) {
                await sock.sendMessage(chatId, { react: { text: '✅', key: message.key } }).catch(() => {});
                await sock.sendMessage(chatId, {
                    text: reportText
                }, { quoted: message }).catch(() => {});
            }
        } catch (err) {
            console.error('[زرف] خطأ:', err);
            if (sock?.sendMessage && (jid || message?.key?.remoteJid)) {
                await sock.sendMessage(jid || message.key.remoteJid, {
                    text: appendFooter('❌ *حدث خطأ أثناء تنفيذ أمر الزرف.*')
                }, { quoted: message }).catch(() => {});
            }
        }
    }
};
