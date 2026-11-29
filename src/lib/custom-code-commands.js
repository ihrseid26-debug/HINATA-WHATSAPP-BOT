import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { extractMessageText, getMessageContextInfo } from './text.js';

const STORE = path.join(config.databaseDir, 'custom-code-commands.json');

function readStore() {
  try {
    return JSON.parse(fs.readFileSync(STORE, 'utf8')) || {};
  } catch {
    return {};
  }
}

function saveStore(data) {
  fs.mkdirSync(config.databaseDir, { recursive: true });
  const temp = `${STORE}.${randomUUID()}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(temp, STORE);
}

function getQuotedCode(ctx) {
  const info = getMessageContextInfo(ctx.message?.message || {});
  if (!info.quotedMessage) return '';

  return String(extractMessageText(info.quotedMessage) || '')
    .trim()
    .replace(/^```(?:js|javascript|node)?\s*\n?/i, '')
    .replace(/\n?```\s*$/, '')
    .trim();
}

function syntaxCheck(code) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hinata-check-'));
  const file = path.join(tempDir, 'check.mjs');

  try {
    fs.writeFileSync(file, code, 'utf8');

    const result = spawnSync(process.execPath, ['--check', file], {
      encoding: 'utf8',
      timeout: 8000,
      maxBuffer: 128 * 1024
    });

    return {
      ok: result.status === 0,
      output: [result.stderr, result.stdout]
        .filter(Boolean)
        .join('\n')
        .trim() || result.error?.message || ''
    };
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

function parseSafeReplies(code) {
  const statement = /^\s*(?:await\s+)?ctx\.reply\(("(?:\\.|[^"\\])*")\)\s*;?\s*$/gm;
  const replies = [];
  let cursor = 0;
  let match;

  while ((match = statement.exec(code)) !== null) {
    if (code.slice(cursor, match.index).trim()) return null;

    let text;
    try {
      text = JSON.parse(match[1]);
    } catch {
      return null;
    }

    if (typeof text !== 'string') return null;
    replies.push(text);
    cursor = statement.lastIndex;

    if (replies.length > 20) return null;
  }

  if (code.slice(cursor).trim()) return null;
  return replies.length ? replies : null;
}

function parseNamedSafeCommand(code) {
  const lines = code.split(/\r?\n/);
  let name = '';

  if (lines.length && lines[0].startsWith('// name:')) {
    name = lines.shift().slice(8).trim();
  }

  if (name && !/^[\p{L}\p{N}_]{1,32}$/u.test(name)) {
    return null;
  }

  const replies = parseSafeReplies(lines.join('\n'));
  if (!replies) return null;

  return {
    name: name || `مخصص_${randomUUID().slice(0, 8)}`,
    replies
  };
}

function senderId(ctx) {
  return String(ctx.senderJid || '')
    .replace(/:\d+@/, '@');
}

const NADO_ALLOWED_NUMBERS = new Set([
  '22541633349',
  '966575566201',
  '21262486452'
]);

function normalizeNadoNumber(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('2120')) digits = '212' + digits.slice(4);
  return digits;
}

function isNadoAllowed(ctx) {
  const jid = String(ctx.senderJid || '').replace(/:\d+@/, '@');
  const number = jid.split('@')[0].split(':')[0];
  return NADO_ALLOWED_NUMBERS.has(normalizeNadoNumber(number));
}

function registerPersonalCommand(commands, name, entry) {
  if (commands.has(name)) return;

  commands.set(name, {
    description: 'أمر شخصي محفوظ بواسطة .نادو',
    reaction: '🧩',
    handler: async ctx => {
      if (senderId(ctx) !== entry.owner) {
        return ctx.reply('🔒 هذا الأمر خاص بصاحبه.');
      }

      const replies = Array.isArray(entry.replyTexts)
        ? entry.replyTexts
        : [entry.replyText];
      for (const text of replies) await ctx.reply(text);
    }
  });
}

export function registerCustomCodeCommands(commands) {
  const saved = readStore();

  for (const [name, entry] of Object.entries(saved)) {
    if (!/^(?:مخصص_[a-z0-9_]{1,40}|[\u0600-\u06FF\w]{1,32})$/i.test(name)) continue;
    if (typeof entry?.owner !== 'string') continue;
    if (
      typeof entry?.replyText !== 'string' &&
      !(Array.isArray(entry?.replyTexts) &&
        entry.replyTexts.every((text) => typeof text === 'string'))
    ) continue;

    registerPersonalCommand(commands, name, entry);
  }

  commands.set('تجربة', {
    description: 'فحص كود JavaScript المردود عليه',
    reaction: '🔍',
    handler: async ctx => {
      const code = getQuotedCode(ctx);

      if (!code) {
        return ctx.reply(
          '↩️ رد على رسالة كود JavaScript واكتب .تجربة'
        );
      }

      if (code.length > 20000) {
        return ctx.reply('⚠️ الحد الأقصى للكود 20KB.');
      }

      const result = syntaxCheck(code);

      if (!result.ok) {
        return ctx.reply(
          '❌ يوجد خطأ Syntax:\n\n' +
          (result.output || 'تعذر تحديد الخطأ.')
        );
      }

      await ctx.reply(
        '✅ الكود اجتاز فحص Syntax.\n' +
        '⚠️ هذا لا يضمن صحة عمله؛ لم يتم تشغيل الكود.'
      );
    }
  });

  commands.set('نادو', {
    description: 'إنشاء أمر شخصي محفوظ من كود رد آمن',
    reaction: '🛠️',
    handler: async ctx => {
      if (!isNadoAllowed(ctx)) {
        return ctx.reply('🔒 .نادو متاح فقط للأرقام المصرح لها.');
      }

      const code = getQuotedCode(ctx);

      if (!code) {
        return ctx.reply(
          '↩️ رد على رسالة كود واكتب .نادو\n\n' +
          'الصيغة المدعومة:\n' +
          '// name: ترحيب\n' +
          'await ctx.reply("مرحبا")'
        );
      }

      if (code.length > 20000) {
        return ctx.reply('⚠️ الحد الأقصى للكود 20KB.');
      }

      const check = syntaxCheck(code);

      if (!check.ok) {
        return ctx.reply(
          '❌ لم أنشئ الأمر بسبب خطأ Syntax:\n\n' +
          (check.output || 'تعذر تحديد الخطأ.')
        );
      }

      const parsed = parseNamedSafeCommand(code);

      if (parsed === null) {
        return ctx.reply(
          '⚠️ الكود صحيح نحويًا، لكن الصيغة غير مدعومة بعد.\n\n' +
          'استخدم حاليًا:\n' +
          'await ctx.reply("النص الذي سيرسله الأمر")'
        );
      }

      const owner = senderId(ctx);

      if (!owner) {
        return ctx.reply('❌ لم أتمكن من تحديد صاحب الأمر.');
      }

      const name = parsed.name;

      if (commands.has(name) || Object.hasOwn(readStore(), name)) {
        return ctx.reply('⚠️ اسم الأمر مستخدم بالفعل. اختر اسمًا آخر.');
      }
      const entry = {
        owner,
        replyTexts: parsed.replies,
        createdAt: new Date().toISOString()
      };

      const data = readStore();
      data[name] = entry;

      try {
        saveStore(data);
        registerPersonalCommand(commands, name, entry);
      } catch (error) {
        delete data[name];
        try {
          saveStore(data);
        } catch {}

        return ctx.reply(
          '❌ فشل حفظ الأمر:\n' + (error?.message || String(error))
        );
      }

      await ctx.reply(
        '✅ تم إنشاء أمرك الشخصي!\n\n' +
        `🧩 اسم الأمر: .${name}\n` +
        '💾 محفوظ بعد إعادة تشغيل البوت.\n' +
        '🔒 لا يستطيع غيرك استخدامه.'
      );
    }
  });
}
