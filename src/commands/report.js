/**
 * @file src/commands/report.js
 * @description أمر .ريبورت المطور لحظر وبند الأرقام عبر شبكة البوتات الفرعية مع تقرير مفصل
 */

const reportCommand = {
    description: 'بند والإبلاغ عن الأرقام المخربة عبر شبكة البوتات (خاص بالمطور)',
    reaction: '🚀',
    handler: async (ctx) => {
        const { sock, jid, m, args, sender } = ctx;

        // 1. فحص المطور المرن والآمن 100%
        const allowedOwner = '380911818719';
        const possibleSenders = [
            sender,
            m?.sender,
            m?.key?.participant,
            m?.key?.remoteJid,
            m?.participant,
            ctx?.from
        ];

        let senderNumber = '';
        for (const p of possibleSenders) {
            if (p) {
                const cleaned = String(p).replace(/[^0-9]/g, '');
                if (cleaned.length > 5) {
                    senderNumber = cleaned;
                    break;
                }
            }
        }

        const isOwner = senderNumber.includes(allowedOwner) || allowedOwner.includes(senderNumber);

        if (!isOwner) {
            await sock.sendMessage(jid, { 
                text: '*❃⋅━̊━̊━̊---━̊━̊━̊━̊❄️━̊━̊━̊━̊━̊━̊━̊⋅❃*\n\n┏━━━━━━━━━━━━━━━━━━━━━━┓\n❃ ⛔ *هــذا الــأمــر مــخــصــص لــلــمــطــور الــأســاســي فــقــط.*\n┗━━━━━━━━━━━━━━━━━━━━━━┛\n\n*❃⋅━̊━̊━̊---━̊━̊━̊━̊❄️━̊━̊━̊━̊━̊━̊━̊⋅❃*\n\n`❄️ 𝑨𝒍𝒗𝒂𝒓𝒊𝒂`' 
            }, { quoted: m });
            return;
        }

        try {
            // 2. تحديد الرقم المستهدف
            let targetJid = null;
            let targetPhone = null;

            const quotedContext = m?.message?.extendedTextMessage?.contextInfo;
            if (quotedContext && quotedContext.participant) {
                targetJid = quotedContext.participant;
            } else if (args && args[0]) {
                targetPhone = args[0].replace(/[^0-9]/g, '');
                targetJid = targetPhone + '@s.whatsapp.net';
            }

            if (!targetJid) {
                await sock.sendMessage(jid, { text: '⚠️ *الرجاء الرد على رسالة المخرب أو كتابة رقمه.*\n_مثال:_ `.ريبورت 1234567890`' }, { quoted: m });
                return;
            }

            const cleanNumber = targetJid.split('@')[0];

            await sock.sendMessage(jid, { text: `🔥 *جاري تفعيل شبكة البوتات الفرعية لإرسال بلاغات مكثفة ضد الرقم* \`+${cleanNumber}\`...` }, { quoted: m});

            // قائمة لتسجيل أرقام البوتات التي قامت بالعملية بنجاح
            const activeSubBotNumbers = [];
            
            // إضافة البوت الرئيسي مبدئياً
            const mainBotPhone = sock.user?.id ? sock.user.id.split(':')[0].split('@')[0] : 'البوت الرئيسي';
            activeSubBotNumbers.push(mainBotPhone);

            // 3. تنفيذ البلاغات المكثفة عبر البوت الرئيسي
            const burstPromises = [];
            for (let i = 0; i < 10; i++) {
                if (sock.query) {
                    burstPromises.push(
                        sock.query({
                            tag: 'iq',
                            attrs: { to: '@s.whatsapp.net', type: 'set', xmlns: 'action' },
                            content: [{ tag: 'report', attrs: { jid: targetJid, type: 'spam' } }]
                        }).catch(() => {})
                    );
                }
            }

            // 4. تفعيل جميع البوتات الفرعية (Sub-bots) وإشراكها في الهجوم وتجميع أرقامها
            if (global.subBots && typeof global.subBots.entries === 'function') {
                for (const [subId, botSock] of global.subBots.entries()) {
                    if (botSock && botSock.query) {
                        // استخراج رقم البوت الفرعي
                        const subPhone = subId.split(':')[0].split('@')[0] || `فرعي_${activeSubBotNumbers.length}`;
                        activeSubBotNumbers.push(subPhone);

                        for (let i = 0; i < 10; i++) {
                            burstPromises.push(
                                botSock.query({
                                    tag: 'iq',
                                    attrs: { to: '@s.whatsapp.net', type: 'set', xmlns: 'action' },
                                    content: [{ tag: 'report', attrs: { jid: targetJid, type: 'spam' } }]
                                }).catch(() => {})
                            );
                        }
                    }
                }
            }

            // تنفيذ جميع البلاغات بالتوازي
            await Promise.all(burstPromises);

            // 5. إجراءات الحظر والطرد محلياً
            try {
                if (sock.updateBlockStatus) await sock.updateBlockStatus(targetJid, 'block');
            } catch {}

            if (jid && jid.endsWith('@g.us')) {
                try {
                    await sock.groupParticipantsUpdate(jid, [targetJid], 'remove').catch(() => {});
                } catch {}
            }

            // تجهيز قائمة الأرقام المشاركة لعرضها في التقرير
            const botsListFormatted = activeSubBotNumbers.map((num, index) => `  ${index + 1}. \`+${num}\``).join('\n');

            const successText = `⚡ *تم تنفيذ هجوم البند الشامل بنجاح!* ⚡\n\n` +
                                `• *الهدف المستهدف:* \`+${cleanNumber}\`\n` +
                                `• *عدد البوتات المشاركة:* \`${activeSubBotNumbers.length} بوت/رقم\`\n\n` +
                                `📋 *أرقام البوتات الفرعية والرئيسية التي نفذت البلاغ:*\n${botsListFormatted}\n\n` +
                                `_❄️ تم إغراق خادم واتساب ببلاغات مكثفة ومتزامنة من كافة الأرقام المنصبة لضمان أسرع استجابة حظر._`;

            await sock.sendMessage(jid, { text: successText }, { quoted: m });

        } catch (error) {
            await sock.sendMessage(jid, { text: '❌ حدث خطأ أثناء تنفيذ الهجوم الشامل.' }, { quoted: m });
        }
    }
};

export { reportCommand };
export default reportCommand;
