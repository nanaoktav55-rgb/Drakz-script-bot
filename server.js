const { 
    default: makeWASocket, 
    useMultiFileAuthState, 
    DisconnectReason, 
    fetchLatestBaileysVersion, 
} = require("@whiskeysockets/baileys");
const pino = require("pino");
const { Boom } = require("@hapi/boom");
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const QRCode = require("qrcode");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const port = 3000;

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});

async function startDrakzBot() {
    const { state, saveCreds } = await useMultiFileAuthState("drakz_session");
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
        version,
        logger: pino({ level: "silent" }),
        auth: state,
        printQRInTerminal: true,
        browser: ["Drakz Bot", "Chrome", "1.0.0"]
    });

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async (update) => {
        const { connection, lastDisconnect, qr } = update;
        
        if (qr) {
            const qrDataURL = await QRCode.toDataURL(qr);
            io.emit("qr", qrDataURL);
            console.log("QR Code Ready! Silakan scan di dashboard web.");
        }

        if (connection === "close") {
            const shouldReconnect = (lastDisconnect.error instanceof Boom)?.output?.statusCode !== DisconnectReason.loggedOut;
            if (shouldReconnect) startDrakzBot();
            io.emit("status", "Disconnected");
        } else if (connection === "open") {
            console.log("Drakz Bot Berhasil Terhubung!");
            io.emit("status", "Connected");
            io.emit("qr", "connected"); 
        }
    });

    sock.ev.on("messages.upsert", async (chatUpdate) => {
        const m = chatUpdate.messages[0];
        if (!m.message || m.key.fromMe) return;
        const body = m.message.conversation || m.message.extendedTextMessage?.text || "";
        const from = m.key.remoteJid;

        if (body === ".menu") {
            await sock.sendMessage(from, { 
                image: { url: "https://cos-aigc-default.agnes-ai.com/agnes/chat_attachment/5bf38599-fe85-478d-86e3-35b47472f010/1778718138_14d1ff21.png" }, 
                caption: "*DRAKZ BOT DASHBOARD*\n\nStatus: Online 24/7\n\n*MENU GRUP*\n- .kick\n- .add\n- .hidetag\n\n*MENU AI*\n- .ai (tanya apa saja)\n\n*MENU GAME*\n- .tebakgambar\n- .rpg" 
            }, { quoted: m });
        }
    });
}

server.listen(port, () => {
    console.log(`Web Dashboard: http://localhost:${port}`);
    startDrakzBot();
});
