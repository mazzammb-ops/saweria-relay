import express from "express";
import crypto from "crypto";
import axios from "axios";

const PORT = Number(process.env.PORT) || 3000; // Render injects PORT
const ROBLOX_API_KEY = process.env.ROBLOX_API_KEY;   // add later if you want to publish to Roblox
const ROBLOX_UNIVERSE_ID = process.env.ROBLOX_UNIVERSE_ID;
const ROBLOX_TOPIC = process.env.ROBLOX_TOPIC || "saweria";
const SAWERIA_SECRET = process.env.SAWERIA_SECRET;   // optional now, recommended later

const app = express();
app.use(express.json({ verify: (req, res, buf) => { req.rawBody = buf; } }));

function verifySaweria(req) {
  if (!SAWERIA_SECRET) return true; // signature OFF for first test
  const sig = req.header("X-Signature") || req.header("X-Saweria-Signature");
  if (!sig) return false;
  const computed = crypto.createHmac("sha256", SAWERIA_SECRET).update(req.rawBody).digest("hex");
  return sig.toLowerCase() === computed.toLowerCase();
}

app.get("/", (req, res) => res.send("Saweria → Relay OK"));

app.post("/saweria/webhook", async (req, res) => {
  try {
    if (!verifySaweria(req)) return res.status(401).json({ ok: false, error: "invalid signature" });

    const p = req.body || {};
    const donor  = p.donor || p.name || p.username || "Supporter";
    const amount = Number(p.amount || p.nominal || 0);   // IDR
    const note   = (p.message || p.note || "").toString().slice(0, 200);
    if (!(amount > 0)) return res.status(400).json({ ok: false, error: "amount <= 0" });

    // (Optional) later publish to Roblox:
    // await axios.post(
    //   `https://apis.roblox.com/messaging-service/v1/universes/${ROBLOX_UNIVERSE_ID}/topics/${encodeURIComponent(ROBLOX_TOPIC)}:publish`,
    //   { message: JSON.stringify({ src:"saweria", donor, amount, message: note, ts: Date.now() }) },
    //   { headers: { "x-api-key": ROBLOX_API_KEY, "Content-Type": "application/json" }, timeout: 10000 }
    // );

    console.log("[relay] Received:", { donor, amount, note });
    res.json({ ok: true });
  } catch (e) {
    console.error("[relay] Webhook error:", e?.response?.data || e.message);
    res.status(500).json({ ok: false });
  }
});

app.listen(PORT, () => console.log("Relay listening on", PORT));
