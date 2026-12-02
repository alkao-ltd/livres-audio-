import { EdgeTTS } from "edge-tts-universal/webworker";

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
      const tts = new EdgeTTS(text.slice(0, 3000), voice);
      const r = await tts.synthesize();
      return new Response(r.audio, {
        headers: { ...h, "Content-Type": "audio/mpeg" },
      });
    } catch (e) {
      return new Response(String(e), { status: 500, headers: h });
    }
  },
};
