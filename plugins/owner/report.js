/**
 * @file plugins/owner/report.js
 * @description الإبلاغ الجماعي السريع (10 بلاغات لكل بوت) من البوت الرئيسي وجميع البوتات الفرعية بالتوازي (مخصص حصرياً لرقم المطورة)
 * ♢ •┆˹🪸╵ `𝙼𝙰𝙳𝙴 𝙱𝚈 𝚁𝙾𝙳Y`╷⇊˼
 */

const path = require('path');
const { generateMessageIDV2, jidNormalizedUser } = require('@whiskeysockets/baileys');

// ─── رقم المطورة المعتمد ───
const ALLOWED_DEVELOPER = '380911818719';

// ─── جلب مدير جلسات البوتات الفرعية بحذر ───
let subSessionManager = null;
try {
    subSessionManager = require(path.join(process.cwd(), 'utils', 'subSessionManager'));
} catch { /* يتم استكمال التنفيذ بالبوت الرئيسي فقط لو لم يتوفر الملف */ }

const CONFIG = Object.freeze({
    CHANNEL_ID: '120363427347904077@newsletter',
    BOT_NAME: '𝑨𝑼𝑹𝑬𝙻𝑰𝑨 𝐁𝐎𝐓',
    CONCURRENCY: 10,        // عدد العمليات بالتوازي
    BOT_TIMEOUT_MS: 7000,   // مهلة البلاغ الواحد
    REPORTS_COUNT: 10       // 10 بلاغات لكل بوت (الرقم المثالي والآمن)
});

const FOOTER = `* *♢ •┆˹🪸\u25f5 \`𝙼𝙰𝙳𝙴 𝙱𝚈 🇷وْدْʏ\`╷⇊˼*`;

function appendFooter(text) {
    return `${text}\n\n${FOOTER}`;
}

const withTimeout = (promise, ms, label) =>
    Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error(`انتهت المهلة (${label})`)), ms))
    ]);

async function runPool(items, limit, worker) {
    const results = new Array(items.length);
    let next = 0;
    const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (true) {
            const i = next++;
            if (i >= items.length) return;
            results[i] = await worker(items[i], i);
        }
    });
    await Promise.all(runners);
    return results;
}

function formatSuccess(title, fields) {
    const fieldsText = fields.map(f =>
        `*🝮 ${f.label} ˼‏${f.icon}˹ ⇣*\n* *•「 ${f.value} 」•*`
    ).join('\n\n');
    return appendFooter(
`*〘 ${title} ۪ ۫۫ 〙*
*˚.𖦹 ⋅━ׄ━ׄ━ׄ━ׄ┄ׅ━ׄ ˹🪷˼‏ ━ׄ┄ׅ━ׄ━ׄ━ׄ━ׄ⋅ 𖦹.˚*

${fieldsText}

*˚.𖦹 ⋅━ׄ━ׄ━ׄ━ׄ┄ׅ━ׄ ˹🪷˼‏ ━ׄ┄ׅ━ׄ━ׄ━ׄ━ׄ⋅ 𖦹.˚*`
    );
}

function formatUsageError(note, examples) {
    const examplesText = examples.map((ex, i) =>
        `*\`مـثـال ${i+1}\`┊${ex.description}*`
    ).join('\n');
    return appendFooter(
`*↲┋اسـتـخـدام خـاطـئ ⇡‼️⇣*
*˚.𖦹 ⋅━ׄ━ׄ━ׄ━ׄ┄ׅ━ׄ ˹🪷˼‏ ━ׄ┄ׅ━ׄ━ׄ━ׄ━ׄ⋅ 𖦹.˚*

*🝮 \`مــلــــحـوظــة\` ˼‏❄️˹ ⤺*
- *┊${note}*

*🝮 امــثـــــــــــلـــة ˼‏❄️˹ ⤺*
${examplesText}

*˚.𖦹 ⋅━ׄ━ׄ━ׄ━ׄ┄ׅ━ׄ ˹🪷˼‏ ━ׄ┄ׅ━ׄ━ׄ━ׄ━ׄ⋅ 𖦹.˚*`
    );
}

function formatShort(text, emoji = '❌') {
    return appendFooter(`*❮ ${emoji}┇ ${text} ❯*`);
}

const buildChannelContext = () => ({
    forwardingScore: 999,
    isForwarded: true,
    forwardedNewsletterMessageInfo: {
        newsletterJid: CONFIG.CHANNEL_ID,
        newsletterName: CONFIG.BOT_NAME,
        serverMessageId: -1,
    },
});

async function sendReport(sock, targetJid) {
    const cleanJid = jidNormalizedUser(targetJid).split(':')[0].split('@')[0] + '@s.whatsapp.net';
    const iqId = generateMessageIDV2(sock.user?.id) || `iq-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    return await sock.query({
        tag: 'iq',
        attrs: {
            id: iqId,
            type: 'set',
            to: 's.whatsapp.net',
            xmlns: 'spam'
        },
        content: [
            {
                tag: 'spam_list',
                attrs: {
                    jid: cleanJid,
                    spam_flow: 'account_info_report'
                }
            }
        ]
    });
}

module.exports = {
    name: 'ريبورت',
    command: ['ريبورت', 'report', 'ابلاغ', 'إبلاغ', 'بلغ'],
    category: 'owner',
    ownerOnly: true,
    description: 'الإبلاغ الجماعي السريع (10 بلاغات لكل بوت) من البوت الرئيسي وجميع البوتات الفرعية (مخصص للمطورة فقط)',

    async execute(sock, message, args, extra = {}) {
        const startedAt = Date.now();
        const chatId = extra.from || message.key.remoteJid;
        const senderJid = extra.sender || message.key.participant || message.key.remoteJid;
        const senderNum = senderJid ? senderJid.split('@')[0].split(':')[0] : '';

        if (senderNum !== ALLOWED_DEVELOPER) {
            sock.sendMessage(chatId, { react: { text: '❌', key: message.key } }).catch(() => {});
            return await sock.sendMessage(chatId, {
                text: formatShort('عـذراً، هـذا الأمـر مـخـصـص لـرقم الـمـطـورة فـقـط! ⛔', '🚫'),
                contextInfo: buildChannelContext()
            }, { quoted: message });
        }

        const input = args.join(' ').trim();
        let targetJid = null;
        let phone = null;

        const quotedParticipant = message.message?.extendedTextMessage?.contextInfo?.participant;
        const mentionedJid = message.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];

        if (quotedParticipant) {
            targetJid = jidNormalizedUser(quotedParticipant);
        } else if (mentionedJid) {
            targetJid = jidNormalizedUser(mentionedJid);
        } else if (input) {
            let cleaned = input.replace(/[^0-9]/g, '');
            if (cleaned.startsWith('00')) cleaned = cleaned.slice(2);
            if (cleaned.length >= 7 && cleaned.length <= 15) {
                targetJid = `${cleaned}@s.whatsapp.net`;
            }
        }

        if (!targetJid) {
            sock.sendMessage(chatId, { react: { text: '❌', key: message.key } }).catch(() => {});
            return await sock.sendMessage(chatId, {
                text: formatUsageError(
                    'يـرجـى إدخـال رقـم صـحـيـح مـع رمز الـدولـة، أو الـرد عـلـى رسـالـة الـشـخـص، أو مـنـشـنـتـه.',
                    [
                        { description: `.ريبورت 966500000000` },
                        { description: `.ريبورت +12025550123` },
                        { description: `بالرد على رسالة أو عمل منشن @` }
                    ]
                ),
                contextInfo: buildChannelContext()
            }, { quoted: message });
        }

        phone = targetJid.split('@')[0].split(':')[0];

        sock.sendMessage(chatId, { react: { text: '⏳', key: message.key } }).catch(() => {});

        const bots = [];
        const seenSocks = new WeakSet();

        bots.push({
            label: sock.isSubBot ? `فـرعـي (${sock.ownerNumber || 'حـالـي'})` : 'الـرئـيـسـي',
            sock
        });
        seenSocks.add(sock);

        if (subSessionManager) {
            try {
                let activeSubs = [];
                if (typeof subSessionManager.getActiveSessions === 'function') {
                    const sessions = await subSessionManager.getActiveSessions();
                    activeSubs = (sessions || []).filter(s => s.status === 'connected' && s.sock).map(s => ({
                        ownerNumber: s.ownerNumber,
                        sock: s.sock
                    }));
                } else if (typeof subSessionManager.getActiveSubBots === 'function') {
                    activeSubs = subSessionManager.getActiveSubBots();
                }

                for (const sub of activeSubs) {
                    if (!sub?.sock || seenSocks.has(sub.sock)) continue;
                    seenSocks.add(sub.sock);
                    bots.push({
                        label: sub.ownerNumber ? `فـرعـي (${sub.ownerNumber})` : 'فـرعـي',
                        sock: sub.sock
                    });
                }
            } catch (e) {
                console.error('[ريبورت] فشل جلب البوتات الفرعية:', e.message);
            }
        }

        const tasks = [];
        for (const bot of bots) {
            for (let i = 1; i <= CONFIG.REPORTS_COUNT; i++) {
                tasks.push({ bot, reportIndex: i });
            }
        }

        const botStats = new Map();
        bots.forEach(b => botStats.set(b.label, { success: 0, failed: 0 }));

        await runPool(tasks, CONFIG.CONCURRENCY, async (task) => {
            const { bot, reportIndex } = task;
            const stats = botStats.get(bot.label);
            try {
                await withTimeout(sendReport(bot.sock, targetJid), CONFIG.BOT_TIMEOUT_MS, `إبلاغ ${reportIndex}`);
                stats.success++;
            } catch (err) {
                stats.failed++;
            }
        });

        let totalSuccess = 0;
        let totalFailed = 0;
        const details = [];

        for (const bot of bots) {
            const stats = botStats.get(bot.label);
            totalSuccess += stats.success;
            totalFailed += stats.failed;
            details.push(`• ${bot.label}: نـجـح (${stats.success}/${CONFIG.REPORTS_COUNT}) 📊`);
        }

        const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
        const totalReportsTarget = bots.length * CONFIG.REPORTS_COUNT;

        const resultMessage = formatSuccess(
            'نـتـائـج الإبـلاغ الـجـمـاعـي 🚨',
            [
                { icon: '📞', label: 'الـرقـم الـمـسـتـهـدف', value: `+${phone}` },
                { icon: '🤖', label: 'إجـمـالـي البوتات', value: `${bots.length} (${totalReportsTarget} بلاغ مُستهدف)` },
                { icon: '📊', label: 'حـالـة الإرسـال', value: `نـجـح: ${totalSuccess} | فـشـل: ${totalFailed}` },
                { icon: '⏱️', label: 'الـوقـت الـمـسـتـغـرق', value: `${seconds} ثـانـيـة` },
                { icon: '📋', label: 'الـتـفـاصـيـل', value: details.join('\n') }
            ]
        );

        sock.sendMessage(chatId, { react: { text: totalSuccess > 0 ? '✅' : '❌', key: message.key } }).catch(() => {});
        await sock.sendMessage(chatId, {
            text: resultMessage,
            contextInfo: buildChannelContext()
        }, { quoted: message });
    }
};
