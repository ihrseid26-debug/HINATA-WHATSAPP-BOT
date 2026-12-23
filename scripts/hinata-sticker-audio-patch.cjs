const fs = require('fs');
const path = require('path');

const base = path.join(
  process.cwd(),
  'node_modules/@whiskeysockets/baileys/WAProto'
);

const protoPath = path.join(base, 'WAProto.proto');
const genPath = path.join(base, 'index.js');

let proto = fs.readFileSync(protoPath, 'utf8');
let gen = fs.readFileSync(genPath, 'utf8');

function replaceOnce(text, oldText, newText, label) {
  const count = text.split(oldText).length - 1;
  if (count !== 1) {
    throw new Error(`${label}: expected 1 match, found ${count}`);
  }
  return text.replace(oldText, newText);
}

console.log('HINATA sticker-audio patch loaded.');
console.log('Proto:', protoPath);
console.log('Generated:', genPath);

// Find the complete StickerMessage proto block
const protoStart = proto.indexOf('message StickerMessage {');
if (protoStart < 0) throw new Error('StickerMessage proto not found');

let depth = 0;
let protoEnd = -1;
for (let i = proto.indexOf('{', protoStart); i < proto.length; i++) {
  if (proto[i] === '{') depth++;
  if (proto[i] === '}') {
    depth--;
    if (depth === 0) {
      protoEnd = i;
      break;
    }
  }
}
if (protoEnd < 0) throw new Error('StickerMessage closing brace not found');

const protoBlock = proto.slice(protoStart, protoEnd + 1);
if (/audioMessage\s*=\s*26/.test(protoBlock)) {
  throw new Error('Proto field 26 already exists; stopping safely');
}

proto = proto.slice(0, protoEnd) +
  '\n    oneof audio {\n        Message.AudioMessage audioMessage = 26;\n    }\n' +
  proto.slice(protoEnd);

// Locate generated StickerMessage code
const classStart = 'Message.StickerMessage = (function() {';
const classEnd = 'Message.StickerPackMessage = (function() {';

const blockStart = gen.indexOf(classStart);
const blockEnd = gen.indexOf(classEnd, blockStart);

if (blockStart < 0 || blockEnd < 0 || blockEnd <= blockStart) {
  throw new Error('Generated StickerMessage class not found');
}

let stickerCode = gen.slice(blockStart, blockEnd);

stickerCode = replaceOnce(
  stickerCode,
  'StickerMessage.prototype.mediaKeyDomain = null;',
  'StickerMessage.prototype.mediaKeyDomain = null;\n' +
  '            StickerMessage.prototype.audioMessage = null;',
  'StickerMessage prototype field'
);

stickerCode = replaceOnce(
  stickerCode,
  '            StickerMessage.create = function create(properties) {',
  '            Object.defineProperty(StickerMessage.prototype, "_audio", {\n' +
  '                get: $util.oneOfGetter($oneOfFields = ["audioMessage"]),\n' +
  '                set: $util.oneOfSetter($oneOfFields)\n' +
  '            });\n\n' +
  '            StickerMessage.create = function create(properties) {',
  'StickerMessage oneof getter'
);


// Add audioMessage encoding
const encodeStart = 'StickerMessage.encode = function encode(m, w) {';
const decodeStart = 'StickerMessage.decode = function decode(r, l, e) {';

let encStart = stickerCode.indexOf(encodeStart);
let decStart = stickerCode.indexOf(decodeStart);

if (encStart < 0 || decStart < 0 || decStart <= encStart) {
  throw new Error('StickerMessage encode/decode functions not found');
}

let encodePart = stickerCode.slice(encStart, decStart);
const returnW = '                return w;';
const returnIndex = encodePart.lastIndexOf(returnW);

if (returnIndex < 0) {
  throw new Error('Encode return statement not found');
}

encodePart = encodePart.slice(0, returnIndex) +
  '                if (m.audioMessage != null && Object.hasOwnProperty.call(m, "audioMessage"))\n' +
  '                    $root.proto.Message.AudioMessage.encode(m.audioMessage, w.uint32(210).fork()).ldelim();\n' +
  encodePart.slice(returnIndex);

stickerCode = stickerCode.slice(0, encStart) +
  encodePart +
  stickerCode.slice(decStart);

// Add audioMessage decoding as protobuf field 26
const fromObjectStart = 'StickerMessage.fromObject = function fromObject(d) {';
decStart = stickerCode.indexOf(decodeStart);
let fromStart = stickerCode.indexOf(fromObjectStart, decStart);

if (decStart < 0 || fromStart < 0 || fromStart <= decStart) {
  throw new Error('Decode/fromObject functions not found');
}

let decodePart = stickerCode.slice(decStart, fromStart);
const defaultCase = '                    default:\n                        r.skipType(t & 7);';

decodePart = replaceOnce(
  decodePart,
  defaultCase,
  '                    case 26: {\n' +
  '                            m.audioMessage = $root.proto.Message.AudioMessage.decode(r, r.uint32());\n' +
  '                            break;\n' +
  '                        }\n' +
  defaultCase,
  'StickerMessage decode field 26'
);

stickerCode = stickerCode.slice(0, decStart) +
  decodePart +
  stickerCode.slice(fromStart);


// Add audioMessage conversion from plain objects
fromStart = stickerCode.indexOf(fromObjectStart);
const toObjectStart = 'StickerMessage.toObject = function toObject(m, o) {';
toStart = stickerCode.indexOf(toObjectStart, fromStart);

if (fromStart < 0 || toStart < 0 || toStart <= fromStart) {
  throw new Error('fromObject/toObject functions not found');
}

let fromPart = stickerCode.slice(fromStart, toStart);
const returnM = '                return m;';
const returnMIndex = fromPart.lastIndexOf(returnM);

if (returnMIndex < 0) {
  throw new Error('fromObject return statement not found');
}

fromPart = fromPart.slice(0, returnMIndex) +
  '                if (d.audioMessage != null) {\n' +
  '                    if (typeof d.audioMessage !== "object")\n' +
  '                        throw TypeError(".proto.Message.StickerMessage.audioMessage: object expected");\n' +
  '                    m.audioMessage = $root.proto.Message.AudioMessage.fromObject(d.audioMessage);\n' +
  '                }\n' +
  fromPart.slice(returnMIndex);

stickerCode = stickerCode.slice(0, fromStart) +
  fromPart +
  stickerCode.slice(toStart);

// Add audioMessage conversion to plain objects
toStart = stickerCode.indexOf(toObjectStart);
const jsonStart = 'StickerMessage.prototype.toJSON = function toJSON() {';
let jsonIndex = stickerCode.indexOf(jsonStart, toStart);

if (toStart < 0 || jsonIndex < 0 || jsonIndex <= toStart) {
  throw new Error('toObject/toJSON functions not found');
}

let toPart = stickerCode.slice(toStart, jsonIndex);
const returnD = '                return d;';
const returnDIndex = toPart.lastIndexOf(returnD);

if (returnDIndex < 0) {
  throw new Error('toObject return statement not found');
}

toPart = toPart.slice(0, returnDIndex) +
  '                if (m.audioMessage != null && m.hasOwnProperty("audioMessage")) {\n' +
  '                    d.audioMessage = $root.proto.Message.AudioMessage.toObject(m.audioMessage, o);\n' +
  '                    if (o.oneofs)\n' +
  '                        d._audio = "audioMessage";\n' +
  '                }\n' +
  toPart.slice(returnDIndex);

stickerCode = stickerCode.slice(0, toStart) +
  toPart +
  stickerCode.slice(jsonIndex);

// Rebuild generated file and verify the expected additions
gen = gen.slice(0, blockStart) + stickerCode + gen.slice(blockEnd);

if (!stickerCode.includes('audioMessage = 26') &&
    !stickerCode.includes('m.audioMessage')) {
  throw new Error('Generated audio field insertion verification failed');
}

if (!proto.includes('Message.AudioMessage audioMessage = 26;')) {
  throw new Error('Proto audio field insertion verification failed');
}

// Create backups, then write only the two Baileys protobuf files
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
fs.copyFileSync(protoPath, `${protoPath}.hinata-backup-${stamp}`);
fs.copyFileSync(genPath, `${genPath}.hinata-backup-${stamp}`);

fs.writeFileSync(protoPath, proto);
fs.writeFileSync(genPath, gen);

console.log('StickerMessage audio field 26 patched.');
console.log('Backups created with suffix:', stamp);
