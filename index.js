const TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const VERSION = "1-130.0.2849.68";

async function gec() {
  let t = Math.floor(Date.now() / 1000) + 11644473600;
  t = t - (t % 300);
  const ticks = BigInt(t) * 10000000n;
  const data = new TextEncoder().encode(String(ticks) + TOKEN);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

function esc(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function synth(text, voice) {
  const id = crypto.randomUUID().replace(/-/g, "");
  const url =
    "https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1" +
    "?TrustedClientToken=" + TOKEN +
    "&Sec-MS-GEC=" + (await gec()) +
    "&Sec-MS-GEC-Version=" + VERSION +
    "&ConnectionId=" + id;
  const resp = await fetch(url, {
    headers: {
      Upgrade: "websocket",
      Origin: "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold",
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0",
      Pragma: "no-cache",
      "Cache-Control": "no-cache",
    },
  });
  const ws = resp.webSocket;
  if (!ws) throw new Error("Connexion refusee, code " + resp.status);
  ws.accept();
  const date = new Date().toString();
  const chunks = [];
  const result = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Delai depasse")), 25000);
    ws.addEventListener("message", (e) => {
      if (typeof e.data === "string") {
        if (e.data.includes("Path:turn.end")) {
          clearTimeout(timer);
          resolve();
        }
      } else {
        const buf = e.data;
        const hl = new DataView(buf).getUint16(0);
        const head = new TextDecoder().decode(buf.slice(2, 2 + hl));
        if (head.includes("Path:audio")) {
          chunks.push(new Uint8Array(buf.slice(2 + hl)));
        }
      }
    });
    ws.addEventListener("error", () => {
      clearTimeout(timer);
      reject(new Error("Erreur de connexion Microsoft"));
    });
    ws.addEventListener("close", () => {
      clearTimeout(timer);
      resolve();
    });
  });
  ws.send(
    "X-Timestamp:" + date + "\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n" +
      '{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n'
  );
  ws.send(
    "X-RequestId:" + id + "\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:" + date + "Z\r\nPath:ssml\r\n\r\n" +
      "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='fr-FR'><voice name='" +
      voice +
      "'><prosody pitch='+0Hz' rate='+0%' volume='+0%'>" +
      esc(text) +
      "</prosody></voice></speak>"
  );
  await result;
  try { ws.close(); } catch (e) {}
  const total = chunks.reduce((n, c) => n + c.length, 0);
  if (!total) throw new Error("Aucun audio recu");
  const out = new Uint8Array(total);
  let p = 0;
  for (const c of chunks) { out.set(c, p); p += c.length; }
  return out;
}

export default {
  async fetch(request) {
    const h = { "Access-Control-Allow-Origin": "*" };
    try {
      const u = new URL(request.url);
      const text = u.searchParams.get("text");
      const voice = u.searchParams.get("voice") || "fr-FR-DeniseNeural";
      if (!text) {
        return new Response("Ajoute ?text=Bonjour a l'adresse", { headers: h });
      }
      const audio = await synth(text.slice(0, 3000), voice);
      return new Response(audio, {
        headers: { ...h, "Content-Type": "audio/mpeg" },
      });
    } catch (e) {
      return new Response("Erreur: " + String(e), { status: 500, headers: h });
    }
  },
};
