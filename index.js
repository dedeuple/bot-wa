// bot-wa — Bot WhatsApp auto-reply berbasis Baileys (tidak resmi).
// PERINGATAN: bot ini memakai WhatsApp Web dan BUKAN produk resmi WhatsApp.
// Tetap ada risiko nomor diblokir. Paling aman pakai nomor kedua.
// Pengaman anti-blokir yang dipakai di sini:
//  - Hanya balas chat PRIBADI (DM). Grup, status, broadcast, newsletter diabaikan.
//  - Presence 'composing' + jeda acak 2-5 detik sebelum membalas (seperti manusia).
//  - Cooldown 60 detik per nomor, dan batas 20 balasan otomatis per nomor per hari.
//  - Tidak pernah kirim pesan massal / broadcast / ke nomor yang tidak chat duluan.

const fs = require('fs');
const path = require('path');
const pino = require('pino');
const QRCode = require('qrcode');
const { HttpsProxyAgent } = require('https-proxy-agent');
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require('@whiskeysockets/baileys');

const AUTH_DIR = path.join(__dirname, 'auth');
const QR_PATH = path.join(__dirname, 'qr.png');
const REPLIES_PATH = path.join(__dirname, 'replies.json');

// ---- Batas anti-blokir (bisa diubah di sini) ----
const COOLDOWN_MS = 60 * 1000; // 1 balasan otomatis per nomor per 60 detik
const DAILY_LIMIT = 20; // maks 20 balasan otomatis per nomor per hari
const TYPING_MIN_MS = 2000; // jeda ketik minimum
const TYPING_MAX_MS = 5000; // jeda ketik maksimum

// ---- State cooldown & batas harian (di memori, reset tiap bot restart) ----
const lastReplyAt = new Map(); // jid -> timestamp ms balasan terakhir
const dailyCount = new Map(); // jid -> { date: 'YYYY-MM-DD', count: n }

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function canReply(jid) {
  const now = Date.now();
  const last = lastReplyAt.get(jid) || 0;
  if (now - last < COOLDOWN_MS) return false;

  const rec = dailyCount.get(jid);
  const today = todayStr();
  if (rec && rec.date === today && rec.count >= DAILY_LIMIT) return false;
  return true;
}

function markReplied(jid) {
  lastReplyAt.set(jid, Date.now());
  const today = todayStr();
  const rec = dailyCount.get(jid);
  if (rec && rec.date === today) {
    rec.count += 1;
  } else {
    dailyCount.set(jid, { date: today, count: 1 });
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomDelay(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// ---- Muat balasan dari replies.json ----
function loadReplies() {
  try {
    const raw = fs.readFileSync(REPLIES_PATH, 'utf8');
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter(
      (item) =>
        item &&
        Array.isArray(item.keywords) &&
        typeof item.reply === 'string'
    );
  } catch (err) {
    console.error('[bot-wa] Gagal membaca replies.json:', err.message);
    return [];
  }
}

const DEFAULT_REPLY =
  'Halo! Pesan kamu sudah diterima, nanti dibalas ya. Terima kasih sudah menghubungi.';

function findReply(text) {
  const replies = loadReplies();
  const lower = (text || '').toLowerCase();
  for (const item of replies) {
    for (const kw of item.keywords) {
      if (kw && lower.includes(String(kw).toLowerCase())) {
        return item.reply;
      }
    }
  }
  return DEFAULT_REPLY;
}

// ---- Cek apakah chat ini boleh dibalas ----
// Hanya chat pribadi (JID berakhiran @s.whatsapp.net).
// Abaikan: grup (@g.us), broadcast/status (@broadcast, @status),
// newsletter (@newsletter), dan pesan dari diri sendiri.
function isPrivateChat(msg) {
  const jid = msg.key?.remoteJid || '';
  if (!jid.endsWith('@s.whatsapp.net')) return false;
  if (msg.key?.fromMe) return false;
  return true;
}

function getText(msg) {
  const m = msg.message || {};
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    ''
  );
}

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();

  // VM ini wajib lewat egress proxy untuk koneksi keluar.
  // Tanpa agent ini, WebSocket Baileys gagal (TLS ditolak jaringan).
  // URL proxy dibaca dari env — jangan pernah di-log (ada kredensial di dalamnya).
  const proxyUrl =
    process.env.HTTPS_PROXY ||
    process.env.https_proxy ||
    process.env.HTTP_PROXY ||
    process.env.http_proxy ||
    '';
  const agent = proxyUrl ? new HttpsProxyAgent(proxyUrl) : undefined;
  if (agent) console.log('[bot-wa] Memakai proxy egress dari environment.');

  const sock = makeWASocket({
    version,
    auth: state,
    agent,
    logger: pino({ level: 'error' }),
    markOnlineOnConnect: false,
    syncFullHistory: false,
    generateHighQualityLinkPreview: false,
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      try {
        await QRCode.toFile(QR_PATH, qr, { width: 512 });
        console.log('[bot-wa] QR baru tersimpan di qr.png — scan dari WhatsApp > Perangkat Tertaut');
      } catch (err) {
        console.error('[bot-wa] Gagal menyimpan qr.png:', err.message);
      }
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const loggedOut =
        statusCode === DisconnectReason.loggedOut ||
        statusCode === 401;

      if (loggedOut) {
        console.log('[bot-wa] SESI HABIS — scan ulang QR (hapus folder auth/ lalu jalankan lagi).');
        process.exit(1);
      }

      // Putus bukan karena logout: reconnect otomatis dengan backoff.
      const delay = randomDelay(5000, 15000);
      console.log(`[bot-wa] Koneksi putus (kode ${statusCode}). Coba sambung lagi dalam ${Math.round(delay / 1000)} detik...`);
      await sleep(delay);
      start().catch((err) => console.error('[bot-wa] Gagal reconnect:', err.message));
    } else if (connection === 'open') {
      console.log('[bot-wa] Terhubung ke WhatsApp. Bot siap membalas chat pribadi.');
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;

    for (const msg of messages) {
      try {
        if (!isPrivateChat(msg)) continue;

        const jid = msg.key.remoteJid;
        const text = getText(msg);
        if (!text.trim()) continue;

        if (!canReply(jid)) {
          // Cooldown atau batas harian tercapai: lewati diam-diam.
          continue;
        }

        const reply = findReply(text);

        // Seolah mengetik dulu seperti manusia, lalu balas.
        await sock.sendPresenceUpdate('composing', jid);
        await sleep(randomDelay(TYPING_MIN_MS, TYPING_MAX_MS));
        await sock.sendMessage(jid, { text: reply });
        await sock.sendPresenceUpdate('paused', jid);
        markReplied(jid);
        console.log(`[bot-wa] Membalas ${jid}: ${reply.slice(0, 60)}`);
      } catch (err) {
        console.error('[bot-wa] Gagal memproses pesan:', err.message);
      }
    }
  });
}

start().catch((err) => {
  console.error('[bot-wa] Gagal start:', err.message);
  process.exit(1);
});
