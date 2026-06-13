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
    try {
      const msg = messages[0];

      if (!msg?.message) return;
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

      // CHAT PRIBADI
      if (!isGroup) {
        console.log("PRIVATE CHAT");

        const jawaban = await askGemini(text);

        await sock.sendMessage(msg.key.remoteJid, {
          text: jawaban,
        });

        return;
      }

      // GROUP CHAT
      const botLid = sock.user?.lid || "";

      // contoh:
      // 12073790615722:2@lid
      // menjadi:
      // 12073790615722@lid
      const cleanBotLid = botLid.split(":")[0] + "@lid";

      console.log("BOT LID:", cleanBotLid);

      const isMentioned = mentionedJid.includes(cleanBotLid);

      console.log("IS MENTIONED:", isMentioned);

      // tidak di mention
      if (!isMentioned) {
        console.log("BOT NOT MENTIONED");
        return;
      }

      const prompt = text.replace(/@\S+/g, "").trim();

      console.log("PROMPT:", prompt);

      if (!prompt) {
        await sock.sendMessage(msg.key.remoteJid, {
          text: "Silakan tulis pertanyaan setelah mention bot 😊",
        });
        return;
      }

      // tampilkan "sedang mengetik..."
      await sock.sendPresenceUpdate("composing", msg.key.remoteJid);

      const jawaban = await askGemini(prompt);

      // hentikan status mengetik
      await sock.sendPresenceUpdate("paused", msg.key.remoteJid);

      await sock.sendMessage(msg.key.remoteJid, {
        text: jawaban,
      });

      console.log("REPLY SENT");
    } catch (error) {
      console.error("ERROR:", error);
    }
  });
}

startBot();
