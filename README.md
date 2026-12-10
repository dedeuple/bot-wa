# bot-wa

Bot WhatsApp auto-reply + jawab otomatis berbasis [Baileys](https://github.com/WhiskeySockets/Baileys).
Balasan bisa diubah lewat `replies.json` tanpa utak-atik kode.
Kalau tidak ada kata kunci yang cocok, bot menjawab pakai AI (Gemini) dengan
Bahasa Sunda santai dan mengingat alur obrolan, jadi bisa ngobrol nyambung
seperti chat biasa — lihat `ai.js`.

## ⚠️ PERINGATAN — baca dulu

Bot ini **tidak resmi** dan **bukan dari WhatsApp**. Bot memakai jalur
WhatsApp Web, jadi **tetap ada risiko nomor diblokir WhatsApp** walau sudah
pakai pengaman di bawah. Tidak ada cara yang 100% aman untuk bot tidak resmi.

**Paling aman: pakai nomor kedua, bukan nomor utama.**
Jangan pakai bot ini untuk spam, broadcast massal, atau kirim pesan ke orang
yang tidak chat duluan — itu yang paling cepat bikin nomor kena blokir.

## Pengaman anti-blokir yang sudah dipakai

- Hanya membalas **chat pribadi (DM)**. Grup, status/story, broadcast, dan
  newsletter diabaikan.
- Sebelum membalas, bot kirim status "mengetik" lalu jeda acak **2–5 detik**,
  seperti manusia.
- **Cooldown 60 detik** per nomor: satu nomor tidak dibalas lebih dari
  1x per menit.
- **Batas harian 20 balasan** per nomor.
- Bot tidak pernah mengirim pesan massal atau ke nomor yang tidak chat duluan.

## Cara menjalankan

```bash
npm install
npm start
```

Saat pertama jalan, bot membuat file `qr.png` di folder ini.

## Cara menyambungkan ke WhatsApp

1. Jalankan bot (`npm start`).
2. Buka WhatsApp di HP → **Perangkat Tertaut** → **Tautkan perangkat**.
3. Scan gambar `qr.png` yang dibuat bot.
4. Kalau HP cuma satu (tidak bisa scan QR), jalankan dengan kode pairing:
   `PAIRING_NUMBER=628xxxxxxxxxx npm start`, lalu masukkan kode 8 digit
   yang dicetak bot di WhatsApp → **Perangkat Tertaut** → **Tautkan perangkat**
   → **Tautkan dengan nomor telepon**.
5. Kalau sudah terhubung, bot siap membalas chat pribadi secara otomatis.

Sesi login tersimpan di folder `auth/`. Kalau sesi habis (bot menulis
"SESI HABIS"), hapus folder `auth/` lalu jalankan lagi dan scan QR baru.

## Cara edit balasan

Buka `replies.json`, formatnya seperti ini:

```json
[
  { "keywords": ["halo", "hai"], "reply": "Halo! Ada yang bisa dibantu?" },
  { "keywords": ["harga", "berapa"], "reply": "Untuk info harga, ..." }
]
```

- `keywords`: kata kunci yang dicari di pesan masuk (tidak peduli huruf besar/kecil).
- `reply`: balasan yang dikirim kalau ada kata kunci yang cocok.
- Kalau tidak ada kata kunci yang cocok, bot memakai balasan default.

Edit file lalu restart bot (`Ctrl+C`, lalu `npm start` lagi).

## File penting

- `index.js` — kode utama bot
- `replies.json` — daftar balasan otomatis
- `qr.png` — QR untuk scan (dibuat otomatis, jangan di-commit)
- `auth/` — sesi login WhatsApp (jangan di-commit, jangan dibagikan ke siapa pun)

## Menjalankan terus-menerus

Bot harus tetap jalan supaya bisa membalas. Di server, jalankan di background,
misalnya dengan `pm2` atau `nohup`:

```bash
nohup npm start > bot.log 2>&1 &
```

## Lisensi

ISC
