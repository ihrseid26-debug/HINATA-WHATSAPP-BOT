import 'dotenv/config';

import makeWASocket, {
  useMultiFileAuthState
} from '@whiskeysockets/baileys';

import { config } from './src/config.js';
import pino from 'pino';
import readline from 'node:readline/promises';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const inviteUrl = await rl.question('🌸 رابط القناة: ');
rl.close();

const match = inviteUrl.trim().match(
  /whatsapp\.com\/channel\/([A-Za-z0-9_-]+)/
);

if (!match) {
  console.log('❌ رابط القناة غير صحيح.');
  process.exit(1);
}

let sock;
let finished = false;

function finish(code) {
  if (finished) return;
  finished = true;
  clearTimeout(timeout);

  try {
    sock?.end(undefined);
  } catch {}

  process.exitCode = code;
}

const timeout = setTimeout(() => {
  console.log('❌ انتهت مهلة الاتصال.');
  finish(1);
}, 60000);

try {
  const { state, saveCreds } = await useMultiFileAuthState(
    config.sessionDir
  );

  sock = makeWASocket({
    auth: state,
    printQRInTerminal: false,
    markOnlineOnConnect: false,
    syncFullHistory: false,
    logger: pino({ level: 'silent' })
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async ({ connection, lastDisconnect }) => {
    if (finished) return;

    if (connection === 'open') {
      console.log('✅ الاتصال المؤقت نجح، جارٍ استخراج المعرّف...');

      try {
        const metadata = await sock.newsletterMetadata(
          'invite',
          match[1]
        );

        if (!metadata?.id) {
          console.log('❌ لم يرجع واتساب معرّف القناة.');
          finish(1);
          return;
        }

        console.log('\n========== HINATA CHANNEL ==========');
        console.log('اسم القناة:', metadata.name);
        console.log('معرّف القناة:', metadata.id);
        console.log('رقم المنشور المطلوب: 100');
        console.log('====================================');

        finish(0);
      } catch (error) {
        console.log('❌ خطأ استخراج البيانات:', error.message);
        finish(1);
      }
    }

    if (connection === 'close') {
      const error = lastDisconnect?.error;
      console.log('❌ فشل الاتصال المؤقت.');
      console.log('السبب:', error?.message || 'غير معروف');
      console.log('رمز الحالة:', error?.output?.statusCode || 'غير متوفر');
      finish(1);
    }
  });

} catch (error) {
  console.log('❌ خطأ:', error.message);
  finish(1);
}
