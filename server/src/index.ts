import express, { Request, Response, NextFunction } from "express";
import multer from "multer";
import QRCode from "qrcode";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import os from "os";

const PORT = Number(process.env.PORT) || 4000;
const TOKEN_MINUTES = 15;
const ROOT = path.join(__dirname, "..");
// On Vercel the project folder is read-only and only the temp folder is writable (and not shared
// between instances), so data and photos go there until real storage is connected.
// Set DATA_DIR to put them somewhere else.
const ON_VERCEL = Boolean(process.env.VERCEL);
const DATA_ROOT = process.env.DATA_DIR || (ON_VERCEL ? path.join(os.tmpdir(), "remit") : ROOT);
const DATA_FILE = path.join(DATA_ROOT, "data", "db.json");
const UPLOAD_DIR = path.join(DATA_ROOT, "uploads");
const CLIENT_DIST = path.join(ROOT, "..", "client", "dist");

fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

/* ---------- tiny JSON database ---------- */
interface Remit { id: string; orNumber: string; borrower: string; amount: number; createdAt: number }
interface Receipt { id: string; remitId: string; filename: string; size: number; uploadedAt: number }
interface UploadToken { token: string; remitId: string; expiresAt: number }
interface DB { remits: Remit[]; receipts: Receipt[]; tokens: UploadToken[] }

function load(): DB {
  if (fs.existsSync(DATA_FILE)) return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  const now = Date.now();
  const seed: DB = {
    remits: [
      { id: "r1", orNumber: "OR-10001", borrower: "Juan Dela Cruz", amount: 5000, createdAt: now },
      { id: "r2", orNumber: "OR-10002", borrower: "Maria Santos", amount: 12500, createdAt: now },
      { id: "r3", orNumber: "OR-10003", borrower: "Pedro Reyes", amount: 3200, createdAt: now },
    ],
    receipts: [],
    tokens: [],
  };
  fs.writeFileSync(DATA_FILE, JSON.stringify(seed, null, 2));
  return seed;
}
const db = load();
const save = () => fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
const id = () => crypto.randomBytes(6).toString("hex");

/* ---------- helpers ---------- */
function lanIp(): string | null {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list ?? []) {
      if (i.family === "IPv4" && !i.internal) return i.address;
    }
  }
  return null;
}

// The phone can't open "localhost", so swap it for this computer's LAN IP.
function phoneBaseUrl(clientOrigin: string): string {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  const u = new URL(clientOrigin);
  if (["localhost", "127.0.0.1", "::1"].includes(u.hostname)) {
    const ip = lanIp();
    if (ip) u.hostname = ip;
  }
  return u.origin;
}

function validToken(token: string): UploadToken | null {
  const t = db.tokens.find((x) => x.token === token);
  return t && t.expiresAt > Date.now() ? t : null;
}

/* ---------- app ---------- */
const app = express();
app.use(express.json());
app.use("/uploads", express.static(UPLOAD_DIR));

app.get("/api/remits", (req, res) => {
  const q = String(req.query.q ?? "").trim().toLowerCase();
  const list = db.remits
    .filter((r) => !q || r.orNumber.toLowerCase().includes(q) || r.borrower.toLowerCase().includes(q))
    .map((r) => ({ ...r, receiptCount: db.receipts.filter((x) => x.remitId === r.id).length }))
    .sort((a, b) => b.createdAt - a.createdAt);
  res.json(list);
});

app.post("/api/remits", (req, res) => {
  const { orNumber, borrower, amount } = req.body ?? {};
  if (!orNumber || !borrower) return res.status(400).json({ error: "OR number and borrower are required" });
  if (db.remits.some((r) => r.orNumber.toLowerCase() === String(orNumber).toLowerCase()))
    return res.status(409).json({ error: "That OR number already exists" });
  const remit: Remit = {
    id: id(), orNumber: String(orNumber).trim(), borrower: String(borrower).trim(),
    amount: Number(amount) || 0, createdAt: Date.now(),
  };
  db.remits.push(remit);
  save();
  res.status(201).json(remit);
});

app.get("/api/remits/:id", (req, res) => {
  const remit = db.remits.find((r) => r.id === req.params.id);
  if (!remit) return res.status(404).json({ error: "Remit not found" });
  const receipts = db.receipts
    .filter((x) => x.remitId === remit.id)
    .sort((a, b) => a.uploadedAt - b.uploadedAt)
    .map((x) => ({ ...x, url: `/uploads/${x.filename}` }));
  res.json({ ...remit, receipts });
});

app.delete("/api/receipts/:id", (req, res) => {
  const i = db.receipts.findIndex((x) => x.id === req.params.id);
  if (i < 0) return res.status(404).end();
  const [gone] = db.receipts.splice(i, 1);
  fs.rm(path.join(UPLOAD_DIR, gone.filename), () => {});
  save();
  res.status(204).end();
});

// Web page asks for a QR code for this remit
app.post("/api/remits/:id/upload-token", async (req, res) => {
  const remit = db.remits.find((r) => r.id === req.params.id);
  if (!remit) return res.status(404).json({ error: "Remit not found" });
  const token = crypto.randomBytes(24).toString("hex");
  const expiresAt = Date.now() + TOKEN_MINUTES * 60_000;
  db.tokens = db.tokens.filter((t) => t.expiresAt > Date.now());
  db.tokens.push({ token, remitId: remit.id, expiresAt });
  save();
  const origin = String(req.body?.origin || `http://localhost:${PORT}`);
  const url = `${phoneBaseUrl(origin)}/m/upload/${token}`;
  const qr = await QRCode.toDataURL(url, { margin: 1, width: 320 });
  res.json({ url, qr, expiresAt });
});

// Phone page: which remit is this link for?
app.get("/api/upload/:token", (req, res) => {
  const t = validToken(req.params.token);
  if (!t) return res.status(410).json({ error: "This link has expired. Generate a new QR code." });
  const remit = db.remits.find((r) => r.id === t.remitId)!;
  res.json({ orNumber: remit.orNumber, borrower: remit.borrower, expiresAt: t.expiresAt });
});

// Phone sends the captured photo
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || ".jpg";
      cb(null, `${Date.now()}-${crypto.randomBytes(5).toString("hex")}${ext}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, file.mimetype.startsWith("image/")),
});

function requireToken(req: Request, res: Response, next: NextFunction) {
  const t = validToken(req.params.token);
  if (!t) return res.status(410).json({ error: "This link has expired. Generate a new QR code." });
  (req as any).uploadToken = t;
  next();
}

app.post("/api/upload/:token", requireToken, upload.single("photo"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Send an image file (max 10 MB)" });
  const t: UploadToken = (req as any).uploadToken;
  const receipt: Receipt = {
    id: id(), remitId: t.remitId, filename: req.file.filename,
    size: req.file.size, uploadedAt: Date.now(),
  };
  db.receipts.push(receipt);
  save();
  res.status(201).json({ ...receipt, url: `/uploads/${receipt.filename}` });
});

/* ---------- serve built React app in production ---------- */
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get(/^\/(?!api|uploads).*/, (_req, res) => res.sendFile(path.join(CLIENT_DIST, "index.html")));
}

// Any failure (bad JSON, upload error, disk error) answers in JSON, which is what the web app reads.
app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
  res.status(status).json({ error: status === 500 ? "Something went wrong on the server. Try again." : err.message });
});

// Vercel runs the exported app itself; everywhere else we listen on a port.
if (!ON_VERCEL) {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`API running on http://localhost:${PORT}`);
    const ip = lanIp();
    if (ip) console.log(`On your phone (same Wi-Fi), open the web app at http://${ip}:5173 (dev) or http://${ip}:${PORT} (production)`);
  });
}

export default app;
