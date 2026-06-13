const { askGemini } = require("./gemini");

const {
  default: makeWASocket,
  useMultiFileAuthState,
} = require("@whiskeysockets/baileys");

const qrcode = require("qrcode-terminal");

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState("auth_info");

  const sock = makeWASocket({
    auth: state,
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", (update) => {
    const { connection, qr, lastDisconnect } = update;

    if (qr) {
      qrcode.generate(qr, {
        small: true,
      });
    }

    if (connection === "open") {
      console.log("✅ WhatsApp Connected");
      console.log("Bot ID:", sock.user);
    }

    if (connection === "close") {
      console.log("❌ Connection Closed");
      console.log(lastDisconnect);

      setTimeout(() => {
        startBot();
      }, 5000);
    }
  });

  sock.ev.on("messages.upsert", async ({ messages }) => {
    const msg = messages[0];

    try {
      if (!msg?.message) return;

      // Abaikan pesan dari bot sendiri
      if (msg.key.fromMe) return;

      const text =
        msg.message?.conversation ||
        msg.message?.extendedTextMessage?.text ||
        "";

      if (!text) return;

      const isGroup = msg.key.remoteJid?.endsWith("@g.us");

      const mentionedJid =
        msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];

      console.log("\n====================");
      console.log("TEXT:", text);
      console.log("GROUP:", isGroup);
      console.log("MENTIONS:", mentionedJid);

      // =====================
      // CHAT PRIBADI
      // =====================
      if (!isGroup) {
        console.log("PRIVATE CHAT");

        await sock.sendPresenceUpdate("composing", msg.key.remoteJid);

        const jawaban = await askGemini(text);

        await sock.sendPresenceUpdate("paused", msg.key.remoteJid);

        await sock.sendMessage(msg.key.remoteJid, {
          text: jawaban,
        });

        return;
      }

      // =====================
      // CHAT GRUP
      // =====================

      const botLid = sock.user?.lid || "";

      const cleanBotLid = botLid.split(":")[0] + "@lid";

      console.log("BOT LID:", cleanBotLid);

      const isMentioned = mentionedJid.includes(cleanBotLid);

      console.log("IS MENTIONED:", isMentioned);

      // Jika tidak di-mention
      if (!isMentioned) {
        console.log("BOT NOT MENTIONED");
        return;
      }

      // Hapus mention dari teks
      const prompt = text.replace(/@\S+/g, "").trim();

      console.log("PROMPT:", prompt);

      if (!prompt) {
        await sock.sendMessage(msg.key.remoteJid, {
          text: "Silakan tulis pertanyaan setelah mention bot 😊",
        });

        return;
      }

      await sock.sendPresenceUpdate("composing", msg.key.remoteJid);

      const jawaban = await askGemini(prompt);

      await sock.sendPresenceUpdate("paused", msg.key.remoteJid);

      await sock.sendMessage(msg.key.remoteJid, {
        text: jawaban,
      });

      console.log("REPLY SENT");
    } catch (error) {
      console.error("ERROR:", error);

      let pesanError = "Maaf, terjadi kesalahan.";

      // Quota Gemini habis
      if (error?.status === 429) {
        pesanError = "⚠️ Kuota AI sedang habis. Silakan coba lagi nanti.";
      }

      try {
        await sock.sendMessage(msg.key.remoteJid, {
          text: pesanError,
        });
      } catch (e) {
        console.error("Gagal kirim pesan error:", e);
      }
    }
  });
}

startBot();
