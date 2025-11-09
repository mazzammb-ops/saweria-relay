import express from "express";
import crypto from "crypto";
import axios from "axios";

const PORT = Number(process.env.PORT) || 3000;     // Render provides PORT at runtime
const ROBLOX_API_KEY = process.env.ROBLOX_API_KEY; // optional now; needed if you publish to Roblox later
const ROBLOX_UNIVERSE_ID = process.env.ROBLOX_UNIVERSE_ID;
const ROBLOX_TOPIC = process.env.ROBLOX_TOPIC || "saweria";
const SAWERIA_SECRET = process.env.SAWERIA_SECRET; // recommended

// If you want to test easily first, you can leave SAWERIA_SECRET empty (disables signature check)
// Later, set SAWERIA_SECRET and Saweria will send a signature header you can verify.

const app = express();
app.use(express.json({ verify: (req, res, buf) => { req.rawBody = buf; } }));

function verifySaweria(req) {
  if (!SAWERIA_SECRET) return true; // signature check OFF
  const sig = req.header("X-Signature") || req.header("X-Saweria-Signature");
  if (!sig) return false;
  const computed = crypto.createHmac("sha256", SAWERIA_SECRET).update(req.rawBody).digest("hex");
  return sig.toLowerCase() === computed.toLowerCase();
}

app.get("/", (req, res) => res.send("Saweria → Relay OK"));   // health check

app.post("/saweria/webhook", async (req, res) => {
  try {
    if (!verifySaweria(req)) return res.status(401).json({ ok: false, error: "invalid signature" });

    // Normalize Saweria-like fields (different integrations sometimes vary)
    const p = req.body || {};
    const donor  = p.donor   || p.name || p.username || "Supporter";
    const amount = Number(p.amount || p.nominal || 0);   // IDR
    const note   = (p.message || p.note || "").toString().slice(0, 200);

    if (!(amount > 0)) return res.status(400).json({ ok: false, error: "amount <= 0" });

    // OPTIONAL: publish to Roblox Open Cloud later (keep commented until you add envs)
    // await publishToRoblox({ donor, amount, message: note });

    console.log("[relay] Received:", { donor, amount, note });
    return res.json({ ok: true });
  } catch (e) {
    console.error("[relay] Webhook error:", e?.response?.data || e.message);
    return res.status(500).json({ ok: false });
  }
});

// OPTIONAL function for Roblox (leave here for later use)
async function publishToRoblox({ donor, amount, message }) {
  if (!ROBLOX_API_KEY || !ROBLOX_UNIVERSE_ID) throw new Error("Missing Open Cloud envs");

  const url =
    "https://apis.roblox.com/messaging-service/v1/universes/" +
    ROBLOX_UNIVERSE_ID + "/topics/" + encodeURIComponent(ROBLOX_TOPIC) + ":publish";

  await axios.post(
    url,
    { message: JSON.stringify({ src: "saweria", donor, amount, message, ts: Date.now() }) },
    { headers: { "x-api-key": ROBLOX_API_KEY, "Content-Type": "application/json" }, timeout: 10000 }
  );
}

app.listen(PORT, () => console.log("Relay listening on", PORT));
