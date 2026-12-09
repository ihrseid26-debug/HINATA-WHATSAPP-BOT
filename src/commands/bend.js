/**
 * @file src/commands/bend.js
 * @description أمر .بند في الخاص لعرض قائمة مجموعات البوت واختيارها عبر .1 و .2 لإضافة 9 أرقام مباشرة
 */

const FOOTER = `*❃⋅━̊━̊━̊---━̊━̊━̊━̊❄️━̊━̊━̊━̊━̊━̊━̊⋅❃*\n\`❄️ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂\``;

const NINE_TARGET_NUMBERS = [
    '+966 57 556 6201',
    '+212 700-738924',
    '+212 721-896937',
    '+212 706-024684',
    '+225 0161108906',
    '+223 91 97 19 99',
    '+212 782-662821',
    '+212 682-558695',
    '+212 760-599026'
];

const PENDING_GROUP_PICKS = new Map();
const PICK_TTL_MS = 5 * 60 * 1000;

function toJid(num) {
    const digits = String(num || '').replace(/\D+/g, '');
    return digits ? `${digits}@s.whatsapp.net` : null;
}

function getMessageText(message) {
    const m = message?.message || {};
    return (
        m.conversation ||
        m.extendedTextMessage?.text ||
        m.imageMessage?.caption ||
        m.videoMessage?.caption ||
        ''
    ).trim();
}

async function fetchBotGroups(sock) {
    if (typeof sock?.groupFetchAllParticipating === 'function') {
        const all = await sock.groupFetchAllParticipating();
        return Object.entries(all || {})
            .filter(([id, meta]) => String(id).endsWith('@g.us') && meta)
            .map(([id, meta]) => ({
                jid: id,
                subject: String(meta.subject || id)
            }));
    }

    if (typeof sock?.groupParticipating === 'function') {
        const res = await sock.groupParticipating();
        const list = Array.isArray(res) ? res : Object.values(res || {});
        return list
            .filter((g) => String(g?.id || g?.jid || '').endsWith('@g.us'))
            .map((g) => ({
                jid: String(g.id || g.jid),
                subject: String(g.subject || g.name || g.id || g.jid)
            }));
    }

    return [];
}

export async function runBendAddOnGroup(sock, chatId, message, reply, targetGroup) {
    const sendDirect = async (text) => {
        if (typeof reply === 'function') {
            await reply(text);
        } else if (typeof sock?.sendMessage === 'function') {
            await sock.sendMessage(chatId, { text }, message?.key ? { quoted: message } : {});
        }
    };

    const nineJids = [...new Set(NINE_TARGET_NUMBERS.map(toJid).filter(Boolean))].slice(0, 9);

    if (typeof sock?.groupParticipantsUpdate === 'function') {
        await sock.groupParticipantsUpdate(targetGroup.jid, nineJids, 'add').catch(() => {});
    }

    await sendDirect(
        `⚡ تم تنفيذ محاولة الإضافة المباشرة لـ *${nineJids.length}* أرقام في المجموعة:\n• *المجموعة:* ${targetGroup.subject}\n\n${FOOTER}`
    );
}

export async function bendCommand(ctx) {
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

    const senderKey = message?.key?.participant || chatId;

    if (message?.key && typeof sock?.sendMessage === 'function') {
        sock.sendMessage(chatId, { react: { text: '📋', key: message.key } }).catch(() => {});
    }

    const groups = await fetchBotGroups(sock);
    if (!groups.length) {
        await sendDirect(`⚠️ لا توجد مجموعات متاحة حالياً في جلسة البوت.\n\n${FOOTER}`);
        return;
    }

    PENDING_GROUP_PICKS.set(senderKey, {
        groups,
        expiresAt: Date.now() + PICK_TTL_MS
    });

    const lines = groups.map((g, idx) => `*${idx + 1}.* ${g.subject}`);
    const listText = [
        `📋 *اختر رقم المجموعة بإرسال . متبوعاً بالرقم (مثال: .1 أو .2):*`,
        ``,
        ...lines,
        ``,
        FOOTER
    ].join('\n');

    await sendDirect(listText);
}

export async function handleNumericGroupPick(ctx) {
    const { sock, message, jid, reply } = ctx;
    const chatId = jid || message?.key?.remoteJid;
    if (!chatId) return false;

    const text = getMessageText(message);
    const match = text.match(/^\.(\d+)$/);
    if (!match) return false;

    const senderKey = message?.key?.participant || chatId;
    let session = PENDING_GROUP_PICKS.get(senderKey);

    if (!session || Date.now() > session.expiresAt) {
        const groups = await fetchBotGroups(sock);
        if (!groups.length) return false;
        session = { groups, expiresAt: Date.now() + PICK_TTL_MS };
        PENDING_GROUP_PICKS.set(senderKey, session);
    }

    const index = parseInt(match[1], 10) - 1;
    const chosenGroup = session.groups[index];
    if (!chosenGroup) return false;

    PENDING_GROUP_PICKS.delete(senderKey);
    await runBendAddOnGroup(sock, chatId, message, reply, chosenGroup);
    return true;
}

export default {
    name: 'بند',
    command: ['بند'],
    category: 'public',
    adminOnly: false,
    botAdminOnly: false,
    description: 'عرض مجموعات البوت واختيارها عبر .1 و .2 لإضافة 9 أرقام مباشرة',
    handler: bendCommand
};
