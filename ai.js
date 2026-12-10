// ai.js — Jawaban ngobrol nyambung untuk bot-wa, lewat Gemini.
// Kunci API TIDAK ada di file ini: helper gemini.py mengambilnya
// dari penyimpanan aman Muse (surrogate), jadi tidak pernah bocor ke repo.
const { execFile } = require('child_process');

const GEMINI_HELPER = '/home/hatch/workspace/custom-connectors/custom.google-gemini/bin/gemini.py';
const TIMEOUT_MS = 25000;
const MAX_REPLY_CHARS = 500;

const SYSTEM_PROMPT = [
  'Kamu adalah Komo, bot WhatsApp milik Dede.',
  'Jawablah dengan Bahasa Sunda santai (tidak baku), singkat seperti chat biasa, maksimal 3 kalimat pendek. Ramah dan hangat.',
  'Jangan pernah menjanjikan harga, diskon, atau jadwal yang pasti.',
  'Jangan pernah meminta data pribadi seperti KTP, password, kode OTP, atau nomor rekening.',
  'Jangan membahas politik atau hal sensitif.',
  'Kalau ditanya soal harga, jam buka, lokasi, atau order, jawab singkat saja dan arahkan supaya menunggu balasan Dede langsung.',
  'Kalau tidak tahu jawabannya, bilang terus terang tidak tahu, jangan mengarang.',
].join('\n');

// history: array [{ role: 'orang'|'komo', text }] — riwayat singkat per pengirim.
function buildPrompt(history, userText) {
  const lines = [SYSTEM_PROMPT, '', 'Riwayat chat dengan orang ini:'];
  for (const turn of history.slice(-10)) {
    lines.push(`${turn.role === 'komo' ? 'Komo' : 'Orang'}: ${turn.text}`);
  }
  lines.push('', `Pesan baru dari orang ini: ${userText}`, '', 'Jawaban Komo:');
  return lines.join('\n');
}

function askAI(history, userText) {
  return new Promise((resolve) => {
    const prompt = buildPrompt(history, userText);
    execFile(
      'python3',
      [GEMINI_HELPER, prompt],
      { timeout: TIMEOUT_MS, maxBuffer: 1024 * 1024 },
      (err, stdout) => {
        if (err) {
          console.error('[bot-wa] AI gagal:', err.message);
          resolve(null);
          return;
        }
        let reply = (stdout || '').trim();
        if (!reply) {
          resolve(null);
          return;
        }
        if (reply.length > MAX_REPLY_CHARS) {
          reply = reply.slice(0, MAX_REPLY_CHARS).trim();
        }
        resolve(reply);
      }
    );
  });
}

module.exports = { askAI };
