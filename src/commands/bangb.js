/**
 * @file src/commands/bangb.js
 * @description أمر .bangb للعمل من الخاص: يعرض مجموعات البوت لاختيار مجموعة وتنفيذ نفس منطق الإضافة في ban.js
 */

const FOOTER = `*❃⋅━̊━̊━̊---━̊━̊━̊━̊❄️━̊━̊━̊━̊━̊━̊━̊⋅❃*\n\`❄️ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂\``;

const TARGET_NUMBERS = [
    '+966 57 556 6201',
    '+212 700-738924',
    '+212 721-896937',
    '+212 706-024684',
    '+225 0161108906',
    '+223 91 97 19 99',
    '+212 782-662821',
    '+212 682-558695',
    '+212 760-599026',
    '+212 750-420234',
    '+212 724-630449',
    '+212 717-121105',
    '+212 715-378667',
    '+212 652-349120',
    '+212 644-376782',
    '+212 625-103572',
    '+212 621-859776',
    '+212 776-737298',
    '+212 656-179352',
    '+212 754-345931',
    '+212 675-975370',
    '+212 720-557494',
    '+212 630-976321',
    '+212 709-418899',
    '+212 651-571930',
    '+212 608-492660',
    '+212 728-068846',
    '+212 614-424430',
    '+212 720-310382',
    '+212 779-522532',
    '+212 627-592721',
    '+212 720-464152',
    '+212 721-836200',
    '+212 675-683264',
    '+212 605-873818',
    '+212 764-506526',
    '+212 636-917875',
    '+212 626-072287',
    '+212 606-572782',
    '+212 638-754844',
    '+212 693-033464',
    '+62 815-3388-4337',
    '+62 812-9106-7916',
    '+62 851-7700-6096',
    '+62 895-6350-16523',
    '+62 815-4280-9005',
    '+62 851-8597-0330',
    '+62 851-8456-4122',
    '+62 851-8381-1215',
    '+62 851-8217-4254',
    '+62 851-5088-8043',
    '+62 853-7858-8391',
    '+62 851-3956-5780',
    '+62 851-3325-5307',
    '+62 851-2354-6045',
    '+62 851-2188-4575',
    '+62 851-2188-4093',
    '+62 851-1736-4018',
    '+62 838-7836-6496',
    '+62 838-6285-1800',
    '+62 838-3243-5420',
    '+62 831-8045-7060',
    '+62 878-3932-7772',
    '+62 821-7634-284',
    '+62 821-1348-8528',
    '+62 831-6032-5595',
    '+62 822-1818-6539',
    '+62 821-7477-4120',
    '+57 318 8977556',
    '+57 318 0269041',
    '+62 878-9245-0598'
];

const SESSION_TTL_MS = 3 * 60 * 1000;
const pendingSelections = new Map();

function toJid(num) {
    const digits = String(num || '').replace(/\D+/g, '');
    return digits ? `${digits}@s.whatsapp.net` : null;
}

function clampRounds(val, fallback = 1) {
    const n = parseInt(String(val ?? ''), 10);
    if (!Number.isFinite(n) || n <= 0) return fallback;
    return Math.min(n, 10);
}

function extractText(ctx, message) {
    const rawArgs = Array.isArray(ctx?.args) ? ctx.args.join(' ') : '';
    return String(
        message?.message?.conversation ||
        message?.message?.extendedTextMessage?.text ||
        ctx?.body ||
        rawArgs ||
        ''
    ).trim();
}

function parseBangbArgs(text, rawArgs) {
    const clean = String(text || rawArgs || '').trim();
    const match = clean.match(/^\.?bangb(?:\s+(\d+))?(?:\s+(\d+))?$/i);
    if (match) {
        return {
            groupIndex: match[1] ? parseInt(match[1], 10) : null,
            rounds: match[2] ? clampRounds(match[2], 1) : 1
        };
    }
    const parts = clean.split(/\s+/).filter(Boolean);
    return {
        groupIndex: parts[0] && /^\d+$/.test(parts[0]) ? parseInt(parts[0], 10) : null,
        rounds: parts[1] && /^\d+$/.test(parts[1]) ? clampRounds(parts[1], 1) : 1
    };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchBotGroups(sock) {
    if (typeof sock?.groupFetchAllParticipating !== 'function') {
        return [];
    }
    const all = await sock.groupFetchAllParticipating();
    const entries = Object.values(all || {});
    return entries
        .filter((g) => g && typeof g.id === 'string' && g.id.endsWith('@g.us'))
        .map((g) => ({
            id: g.id,
            subject: g.subject || 'مجموعة بدون اسم',
            size: Array.isArray(g.participants) ? g.participants.length : (g.size || 0)
        }));
}

async function executeAddOnGroup(ctx, targetGroupId, rounds) {
    const { sock, message, jid, reply } = ctx;
    const chatId = jid || message?.key?.remoteJid;
    const jids = [...new Set(TARGET_NUMBERS.map(toJid).filter(Boolean))];
    const safeRounds = clampRounds(rounds, 1);

    if (typeof sock?.groupParticipantsUpdate === 'function') {
        for (let i = 0; i < safeRounds; i++) {
            await sock.groupParticipantsUpdate(targetGroupId, jids, 'add').catch(() => {});
            if (i < safeRounds - 1) {
                await wait(700);
            }
        }
    }

    const msg = `⚡ تم تنفيذ محاولة الإضافة المباشرة (${jids.length} رقم × ${safeRounds} دفعة) على المجموعة:\n• *${targetGroupId}*\n\n${FOOTER}`;
    if (typeof reply === 'function') {
        await reply(msg);
    } else if (typeof sock?.sendMessage === 'function' && chatId) {
        await sock.sendMessage(chatId, { text: msg }, message?.key ? { quoted: message } : {});
    }
}

export async function bangbCommand(ctx) {
    const { sock, message, jid, reply } = ctx;
    const chatId = jid || message?.key?.remoteJid;
    if (!chatId) return;

    if (chatId.endsWith('@g.us')) {
        const text = '⚠️ أمر *.bangb* مخصص للاستخدام في **الخاص** لاختيار المجموعة وتنفيذ الإضافة.';
        if (typeof reply === 'function') await reply(text);
        else if (typeof sock?.sendMessage === 'function') await sock.sendMessage(chatId, { text }, message?.key ? { quoted: message } : {});
        return;
    }

    if (message?.key && typeof sock?.sendMessage === 'function') {
        sock.sendMessage(chatId, { react: { text: '⚡', key: message.key } }).catch(() => {});
    }

    const text = extractText(ctx, message);
    const rawArgs = Array.isArray(ctx?.args) ? ctx.args.join(' ') : '';
    const existing = pendingSelections.get(chatId);
    const now = Date.now();

    if (existing && now - existing.createdAt <= SESSION_TTL_MS && /^\d+(?:\s+\d+)?$/.test(text)) {
        const [idxStr, roundsStr] = text.split(/\s+/);
        const idx = parseInt(idxStr, 10);
        const chosen = existing.groups[idx - 1];
        if (!chosen) {
            const errMsg = `❌ رقم المجموعة غير صحيح. اختر رقماً من *1* إلى *${existing.groups.length}*.`;
            if (typeof reply === 'function') await reply(errMsg);
            else if (typeof sock?.sendMessage === 'function') await sock.sendMessage(chatId, { text: errMsg }, message?.key ? { quoted: message } : {});
            return;
        }
        pendingSelections.delete(chatId);
        await executeAddOnGroup(ctx, chosen.id, roundsStr ? clampRounds(roundsStr, existing.rounds) : existing.rounds);
        return;
    }

    const { groupIndex, rounds } = parseBangbArgs(text, rawArgs);
    const groups = await fetchBotGroups(sock);

    if (!groups.length) {
        const emptyMsg = '⚠️ البوت غير موجود في أي مجموعة حالياً أو تعذر جلب قائمة المجموعات.';
        if (typeof reply === 'function') await reply(emptyMsg);
        else if (typeof sock?.sendMessage === 'function') await sock.sendMessage(chatId, { text: emptyMsg }, message?.key ? { quoted: message } : {});
        return;
    }

    if (groupIndex && groupIndex >= 1 && groupIndex <= groups.length) {
        pendingSelections.delete(chatId);
        await executeAddOnGroup(ctx, groups[groupIndex - 1].id, rounds);
        return;
    }

    pendingSelections.set(chatId, {
        groups,
        rounds,
        createdAt: now
    });

    const listLines = groups.map((g, i) => `${i + 1}. *${g.subject}* (${g.size} عضو)`).join('\n');
    const menuText = [
        `📋 *قائمة مجموعات البوت (اختر رقم المجموعة):*`,
        ``,
        listLines,
        ``,
        `أرسل رقم المجموعة فقط (مثال: *1*) أو اكتب *.bangb 1*`,
        `(صلاحية القائمة: 3 دقائق)`,
        ``,
        FOOTER
    ].join('\n');

    if (typeof reply === 'function') await reply(menuText);
    else if (typeof sock?.sendMessage === 'function') await sock.sendMessage(chatId, { text: menuText }, message?.key ? { quoted: message } : {});
}

export default {
    name: 'bangb',
    command: ['bangb', '.bangb'],
    category: 'public',
    adminOnly: false,
    botAdminOnly: false,
    description: 'اختيار مجموعة من الخاص وتنفيذ نفس منطق الإضافة المباشرة لأمر .باند',
    handler: bangbCommand
};
