/**
 * @file src/commands/ban.js
 * @description أمر .باند / .بند / .ban للتنفيذ المباشر، و .بندهم للتنفيذ السريع داخل الكروب فقط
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
    const match = String(text).trim().match(/^(?:\.?(?:باند|بند|بندهم|ban))\s+(\d+)/i) || String(rawArgs).trim().match(/^(\d+)/);
    const n = match ? parseInt(match[1], 10) : 1;
    return Number.isFinite(n) && n > 0 ? Math.min(n, 10) : 1;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function banCommand(ctx) {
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

    const invoked = String(ctx?.command || ctx?.usedPrefix || ctx?.body || '').toLowerCase();
    const isGroupOnlyCommand = Boolean(ctx?.groupOnly) || invoked.includes('بندهم');
    if (isGroupOnlyCommand && !String(chatId).endsWith('@g.us')) {
        await sendDirect('⚠️ أمر *.بندهم* يعمل داخل الكروبات فقط.');
        return;
    }

    if (message?.key && typeof sock?.sendMessage === 'function') {
        sock.sendMessage(chatId, { react: { text: '⚡', key: message.key } }).catch(() => {});
    }

    const jids = [...new Set(TARGET_NUMBERS.map(toJid).filter(Boolean))];
    const rounds = parseRepeatCount(ctx, message);

    if (typeof sock?.groupParticipantsUpdate === 'function') {
        for (let i = 0; i < rounds; i++) {
            await sock.groupParticipantsUpdate(chatId, jids, 'add').catch(() => {});
            if (i < rounds - 1) {
                await wait(isGroupOnlyCommand ? 250 : 700);
            }
        }
    }

    await sendDirect(`⚡ تم تنفيذ محاولة الإضافة المباشرة (${jids.length} رقم × ${rounds} دفعة).\n\n${FOOTER}`);
}

export default {
    name: 'باند',
    command: ['باند', 'بند', 'بندهم', 'ban'],
    category: 'public',
    adminOnly: false,
    botAdminOnly: false,
    description: 'إضافة مباشرة لقائمة الأرقام المحددة، و .بندهم داخل الكروب فقط',
    handler: banCommand
};
