// server.ts
import "dotenv/config";
import crypto from "crypto";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT || 3e3);
var IS_PROD = process.env.NODE_ENV === "production";
var SESSION_SEED = (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16 ? process.env.SESSION_SECRET.trim() : "") || (process.env.LICENSE_HMAC_SECRET || "").trim() || (process.env.FAWRY_ENCRYPTION_KEY || "").trim() || (process.env.SUPER_ADMIN_PASSWORD || "").trim();
var SESSION_SECRET = SESSION_SEED ? crypto.createHmac("sha256", SESSION_SEED).update("container_erp_session_v1").digest("hex") : crypto.randomBytes(32).toString("hex");
var USING_ENV_ENCRYPTION_KEY = Boolean(
  process.env.FAWRY_ENCRYPTION_KEY && process.env.FAWRY_ENCRYPTION_KEY.trim().length > 0
);
var ENCRYPTION_KEY = crypto.createHash("sha256").update(
  USING_ENV_ENCRYPTION_KEY ? process.env.FAWRY_ENCRYPTION_KEY.trim() : crypto.randomBytes(32).toString("hex")
).digest();
var USING_ENV_LICENSE_SECRET = Boolean(
  process.env.LICENSE_HMAC_SECRET && process.env.LICENSE_HMAC_SECRET.trim().length > 0
);
var LICENSE_HMAC_SECRET = USING_ENV_LICENSE_SECRET ? process.env.LICENSE_HMAC_SECRET.trim() : USING_ENV_ENCRYPTION_KEY ? `lic_${process.env.FAWRY_ENCRYPTION_KEY.trim()}` : crypto.randomBytes(32).toString("hex");
var ENV_SUPER_ADMIN_PASSWORD = (process.env.SUPER_ADMIN_PASSWORD || "").trim();
var FAWRY_ENDPOINTS = {
  sandbox: "https://atfawry.fawrystaging.com/ECommerceWeb/Fawry/payments/charge",
  production: "https://www.atfawry.com/ECommerceWeb/Fawry/payments/charge"
};
var DATA_DIR = path.resolve(__dirname, "data");
var STORE_PATH = path.resolve(DATA_DIR, "fawry_store.json");
function ensureStorePathSafe() {
  if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
    throw new Error("Invalid store path");
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}
function loadStore() {
  try {
    ensureStorePathSafe();
    if (!fs.existsSync(STORE_PATH)) {
      return { merchants: {}, bookings: [] };
    }
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return {
      merchants: parsed.merchants && typeof parsed.merchants === "object" ? parsed.merchants : {},
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : []
    };
  } catch {
    return { merchants: {}, bookings: [] };
  }
}
function saveStore(store) {
  ensureStorePathSafe();
  const tmpPath = path.resolve(DATA_DIR, `fawry_store.${process.pid}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), { encoding: "utf8", mode: 384 });
  fs.renameSync(tmpPath, STORE_PATH);
}
function encryptFawryCredentials(creds) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", ENCRYPTION_KEY, iv);
  const plaintext = JSON.stringify(creds);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    data: encrypted.toString("base64")
  };
}
function decryptFawryCredentials(blob) {
  const iv = Buffer.from(blob.iv, "base64");
  const tag = Buffer.from(blob.tag, "base64");
  const data = Buffer.from(blob.data, "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", ENCRYPTION_KEY, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  return JSON.parse(decrypted);
}
function maskSecret(val) {
  const clean = String(val || "").trim();
  if (!clean) return "";
  if (clean.length <= 4) return "\u2022\u2022\u2022\u2022";
  return `\u2022\u2022\u2022\u2022${clean.slice(-4)}`;
}
function hashPassword(password, saltHex) {
  const salt = saltHex || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash: derived };
}
function verifyPassword(password, salt, expectedHash) {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHash, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
function signToken(merchantId) {
  const payload = Buffer.from(
    JSON.stringify({ sub: merchantId, exp: Date.now() + 1e3 * 60 * 60 * 24 }),
    "utf8"
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}
function verifyToken(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expectedSig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!parsed.sub || !parsed.exp || parsed.exp < Date.now()) return null;
    return parsed.sub;
  } catch {
    return null;
  }
}
function sha256Hex(input) {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}
function safeEqualHex(a, b) {
  const bufA = Buffer.from(String(a || "").toLowerCase(), "utf8");
  const bufB = Buffer.from(String(b || "").toLowerCase(), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
function cleanText(val, maxLen) {
  return String(val ?? "").trim().slice(0, maxLen);
}
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}
function isValidId(id) {
  return /^[a-zA-Z0-9_\-]{3,80}$/.test(id);
}
function defaultServices() {
  return [
    { id: "srv_12y", name: "\u062A\u0623\u062C\u064A\u0631 \u062D\u0627\u0648\u064A\u0629 12 \u064A\u0627\u0631\u062F\u0629", price: 450, description: "\u0634\u0627\u0645\u0644 \u0627\u0644\u062A\u0648\u0635\u064A\u0644 \u0648\u0627\u0644\u062A\u0641\u0631\u064A\u063A \u0644\u0645\u062F\u0629 11 \u064A\u0648\u0645" },
    { id: "srv_20y", name: "\u062A\u0623\u062C\u064A\u0631 \u062D\u0627\u0648\u064A\u0629 20 \u064A\u0627\u0631\u062F\u0629", price: 580, description: "\u0634\u0627\u0645\u0644 \u0627\u0644\u062A\u0648\u0635\u064A\u0644 \u0648\u0627\u0644\u062A\u0641\u0631\u064A\u063A \u0644\u0645\u062E\u0644\u0641\u0627\u062A \u0627\u0644\u0628\u0646\u0627\u0621" },
    { id: "srv_pickup", name: "\u0637\u0644\u0628 \u062A\u0641\u0631\u064A\u063A \u0625\u0636\u0627\u0641\u064A", price: 250, description: "\u062A\u0641\u0631\u064A\u063A \u0648\u0627\u0633\u062A\u0631\u062C\u0627\u0639 \u0641\u0648\u0631\u064A \u0644\u0644\u062D\u0627\u0648\u064A\u0629 \u0628\u0627\u0644\u0645\u0648\u0642\u0639" }
  ];
}
var app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "1mb" }));
function requireMerchantAuth(req, res, next) {
  const header = String(req.headers.authorization || "");
  if (!header.startsWith("Bearer ")) {
    res.status(401).json({ error: "\u064A\u0631\u062C\u0649 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0643\u0635\u0627\u062D\u0628 \u062E\u062F\u0645\u0629 \u0623\u0648\u0644\u0627\u064B." });
    return;
  }
  const token = header.slice(7).trim();
  const merchantId = verifyToken(token);
  if (!merchantId) {
    res.status(401).json({ error: "\u0627\u0646\u062A\u0647\u062A \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u062C\u0644\u0633\u0629\u060C \u064A\u0631\u062C\u0649 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0645\u062C\u062F\u062F\u0627\u064B." });
    return;
  }
  const store = loadStore();
  if (!store.merchants[merchantId]) {
    res.status(401).json({ error: "\u0627\u0644\u062D\u0633\u0627\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
    return;
  }
  req.merchantId = merchantId;
  next();
}
function sanitizeMerchantPublicInfo(m) {
  return {
    merchantId: m.merchantId,
    businessName: m.businessName,
    fawryConfigured: m.fawryConfigured,
    fawryEnvironment: m.fawryEnvironment,
    services: m.services
  };
}
function sanitizeMerchantPrivateInfo(m) {
  return {
    merchantId: m.merchantId,
    email: m.email,
    businessName: m.businessName,
    fawryEnvironment: m.fawryEnvironment,
    fawryConfigured: m.fawryConfigured,
    fawryMerchantCodeMasked: m.fawryMerchantCodeMasked,
    fawryApiKeyMasked: m.fawryApiKeyMasked,
    fawryUsernameMasked: m.fawryUsernameMasked,
    hasSecretKey: Boolean(m.encryptedFawry),
    usingEnvEncryptionKey: USING_ENV_ENCRYPTION_KEY,
    services: m.services,
    updatedAt: m.updatedAt
  };
}
app.post("/api/merchant/register", (req, res) => {
  const email = cleanText(req.body?.email, 160).toLowerCase();
  const businessName = cleanText(req.body?.businessName, 140);
  const password = String(req.body?.password ?? "");
  if (!isValidEmail(email)) {
    res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0628\u0631\u064A\u062F \u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0635\u062D\u064A\u062D." });
    return;
  }
  if (!businessName) {
    res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0633\u0645 \u0627\u0644\u0645\u0646\u0634\u0623\u0629 \u0623\u0648 \u0627\u0644\u062A\u0627\u062C\u0631." });
    return;
  }
  if (password.length < 6 || password.length > 128) {
    res.status(400).json({ error: "\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 6 \u0623\u062D\u0631\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644." });
    return;
  }
  const store = loadStore();
  const exists = Object.values(store.merchants).find((m) => m.email === email);
  if (exists) {
    res.status(409).json({ error: "\u0647\u0630\u0627 \u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0645\u0633\u062C\u0644 \u0645\u0633\u0628\u0642\u0627\u064B." });
    return;
  }
  const merchantId = `mrc_${crypto.randomBytes(6).toString("hex")}`;
  const { salt, hash } = hashPassword(password);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const record = {
    merchantId,
    email,
    businessName,
    passwordSalt: salt,
    passwordHash: hash,
    fawryEnvironment: "sandbox",
    encryptedFawry: null,
    fawryConfigured: false,
    fawryMerchantCodeMasked: "",
    fawryApiKeyMasked: "",
    fawryUsernameMasked: "",
    services: defaultServices(),
    createdAt: now,
    updatedAt: now
  };
  store.merchants[merchantId] = record;
  saveStore(store);
  const token = signToken(merchantId);
  res.status(201).json({
    token,
    merchant: sanitizeMerchantPrivateInfo(record)
  });
});
app.post("/api/merchant/login", (req, res) => {
  const email = cleanText(req.body?.email, 160).toLowerCase();
  const password = String(req.body?.password ?? "");
  if (!email || !password) {
    res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0648\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631." });
    return;
  }
  const store = loadStore();
  const merchant = Object.values(store.merchants).find((m) => m.email === email);
  if (!merchant || !verifyPassword(password, merchant.passwordSalt, merchant.passwordHash)) {
    res.status(401).json({ error: "\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062F\u062E\u0648\u0644 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629." });
    return;
  }
  const token = signToken(merchant.merchantId);
  res.json({
    token,
    merchant: sanitizeMerchantPrivateInfo(merchant)
  });
});
app.get("/api/merchant/profile", requireMerchantAuth, (req, res) => {
  const store = loadStore();
  const merchant = store.merchants[req.merchantId];
  res.json({ merchant: sanitizeMerchantPrivateInfo(merchant) });
});
app.put("/api/merchant/fawry-settings", requireMerchantAuth, (req, res) => {
  const store = loadStore();
  const merchant = store.merchants[req.merchantId];
  const businessName = cleanText(req.body?.businessName, 140) || merchant.businessName;
  const rawEnv = String(req.body?.fawryEnvironment || merchant.fawryEnvironment);
  const fawryEnvironment = rawEnv === "production" ? "production" : "sandbox";
  const merchantCodeInput = cleanText(req.body?.merchantCode, 120);
  const apiKeyInput = cleanText(req.body?.apiKey, 256);
  const usernameInput = cleanText(req.body?.username, 160);
  const secretKeyInput = cleanText(req.body?.secretKey, 256);
  let existingPlain = {
    merchantCode: "",
    apiKey: "",
    username: "",
    secretKey: ""
  };
  if (merchant.encryptedFawry) {
    try {
      existingPlain = decryptFawryCredentials(merchant.encryptedFawry);
    } catch {
      existingPlain = { merchantCode: "", apiKey: "", username: "", secretKey: "" };
    }
  }
  const nextCreds = {
    merchantCode: merchantCodeInput || existingPlain.merchantCode,
    apiKey: apiKeyInput || existingPlain.apiKey,
    username: usernameInput || existingPlain.username,
    secretKey: secretKeyInput || existingPlain.secretKey
  };
  if (!nextCreds.merchantCode || !nextCreds.secretKey) {
    res.status(400).json({
      error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0643\u0648\u062F \u0627\u0644\u062A\u0627\u062C\u0631 (Merchant Code) \u0648\u0627\u0644\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0633\u0631\u064A (Secret Key) \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644."
    });
    return;
  }
  merchant.businessName = businessName;
  merchant.fawryEnvironment = fawryEnvironment;
  merchant.encryptedFawry = encryptFawryCredentials(nextCreds);
  merchant.fawryConfigured = true;
  merchant.fawryMerchantCodeMasked = maskSecret(nextCreds.merchantCode);
  merchant.fawryApiKeyMasked = maskSecret(nextCreds.apiKey);
  merchant.fawryUsernameMasked = maskSecret(nextCreds.username);
  merchant.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  saveStore(store);
  res.json({ merchant: sanitizeMerchantPrivateInfo(merchant) });
});
app.put("/api/merchant/services", requireMerchantAuth, (req, res) => {
  const store = loadStore();
  const merchant = store.merchants[req.merchantId];
  const rawList = Array.isArray(req.body?.services) ? req.body.services : null;
  if (!rawList || rawList.length === 0 || rawList.length > 30) {
    res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0625\u0636\u0627\u0641\u0629 \u062E\u062F\u0645\u0629 \u0648\u0627\u062D\u062F\u0629 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 (\u062D\u062F \u0623\u0642\u0635\u0649 30)." });
    return;
  }
  const cleanServices = [];
  for (const item of rawList) {
    const name = cleanText(item?.name, 120);
    const price = Number(item?.price);
    const description = cleanText(item?.description, 240);
    const id = isValidId(String(item?.id || "")) ? String(item.id) : `srv_${crypto.randomBytes(4).toString("hex")}`;
    if (!name || !Number.isFinite(price) || price <= 0 || price > 1e6) {
      res.status(400).json({ error: "\u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u0633\u0645 \u0627\u0644\u062E\u062F\u0645\u0629 \u0648\u0627\u0644\u0633\u0639\u0631 (\u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0623\u0643\u0628\u0631 \u0645\u0646 0)." });
      return;
    }
    cleanServices.push({ id, name, price: Math.round(price * 100) / 100, description });
  }
  merchant.services = cleanServices;
  merchant.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  saveStore(store);
  res.json({ merchant: sanitizeMerchantPrivateInfo(merchant) });
});
app.get("/api/merchant/bookings", requireMerchantAuth, (req, res) => {
  const store = loadStore();
  const bookings = store.bookings.filter((b) => b.merchantId === req.merchantId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({ bookings });
});
app.post(
  "/api/merchant/bookings/:merchantRefNum/simulate-paid",
  requireMerchantAuth,
  (req, res) => {
    const merchantRefNum = cleanText(req.params.merchantRefNum, 80);
    const store = loadStore();
    const booking = store.bookings.find(
      (b) => b.merchantRefNum === merchantRefNum && b.merchantId === req.merchantId
    );
    if (!booking) {
      res.status(404).json({ error: "\u0627\u0644\u062D\u062C\u0632 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    if (booking.environment !== "sandbox") {
      res.status(403).json({ error: "\u0627\u0644\u0645\u062D\u0627\u0643\u0627\u0629 \u0645\u0633\u0645\u0648\u062D\u0629 \u0641\u064A \u0628\u064A\u0626\u0629 \u0627\u0644\u0627\u062E\u062A\u0628\u0627\u0631 (Sandbox) \u0641\u0642\u0637." });
      return;
    }
    if (booking.status === "confirmed") {
      res.json({ booking });
      return;
    }
    booking.status = "confirmed";
    booking.paidAt = (/* @__PURE__ */ new Date()).toISOString();
    booking.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    booking.isSandboxSimulated = true;
    saveStore(store);
    res.json({ booking });
  }
);
app.get("/api/public/merchants", (_req, res) => {
  const store = loadStore();
  const merchants = Object.values(store.merchants).map(sanitizeMerchantPublicInfo);
  res.json({ merchants });
});
app.post("/api/fawry/create-charge", async (req, res) => {
  const merchantId = cleanText(req.body?.merchantId, 80);
  const serviceId = cleanText(req.body?.serviceId, 80);
  const bookingDate = cleanText(req.body?.bookingDate, 10);
  const bookingTime = cleanText(req.body?.bookingTime, 10);
  const customerName = cleanText(req.body?.customerName, 120);
  const customerPhone = cleanText(req.body?.customerPhone, 32);
  const customerEmail = cleanText(req.body?.customerEmail, 160) || "customer@example.com";
  if (!isValidId(merchantId) || !isValidId(serviceId)) {
    res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0627\u062E\u062A\u064A\u0627\u0631 \u0627\u0644\u062A\u0627\u062C\u0631 \u0648\u0627\u0644\u062E\u062F\u0645\u0629." });
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bookingDate) || !bookingTime) {
    res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u062A\u062D\u062F\u064A\u062F \u0627\u0644\u064A\u0648\u0645 \u0648\u0627\u0644\u0633\u0627\u0639\u0629." });
    return;
  }
  if (!customerName || customerPhone.length < 8) {
    res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0633\u0645 \u0627\u0644\u0639\u0645\u064A\u0644 \u0648\u0631\u0642\u0645 \u0627\u0644\u062C\u0648\u0627\u0644 \u0628\u0634\u0643\u0644 \u0635\u062D\u064A\u062D." });
    return;
  }
  const store = loadStore();
  const merchant = store.merchants[merchantId];
  if (!merchant) {
    res.status(404).json({ error: "\u0635\u0627\u062D\u0628 \u0627\u0644\u062E\u062F\u0645\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
    return;
  }
  if (!merchant.fawryConfigured || !merchant.encryptedFawry) {
    res.status(400).json({ error: "\u0627\u0644\u062A\u0627\u062C\u0631 \u0644\u0645 \u064A\u0643\u0645\u0644 \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0641\u0648\u0631\u064A \u0627\u0644\u062E\u0627\u0635\u0629 \u0628\u0647 \u0628\u0639\u062F." });
    return;
  }
  const service = merchant.services.find((s) => s.id === serviceId);
  if (!service) {
    res.status(404).json({ error: "\u0627\u0644\u062E\u062F\u0645\u0629 \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629." });
    return;
  }
  let creds;
  try {
    creds = decryptFawryCredentials(merchant.encryptedFawry);
  } catch {
    res.status(500).json({
      error: "\u062A\u0639\u0630\u0631 \u0641\u0643 \u062A\u0634\u0641\u064A\u0631 \u0628\u064A\u0627\u0646\u0627\u062A \u0641\u0648\u0631\u064A. \u064A\u0631\u062C\u0649 \u0625\u0639\u0627\u062F\u0629 \u062D\u0641\u0638 \u0628\u064A\u0627\u0646\u0627\u062A \u0641\u0648\u0631\u064A \u0641\u064A \u0635\u0641\u062D\u0629 \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A."
    });
    return;
  }
  const amount = Number(service.price.toFixed(2));
  const merchantRefNum = `BK-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
  const customerProfileId = `cust_${sha256Hex(customerPhone).slice(0, 12)}`;
  const paymentMethod = "PAYATFAWRY";
  const paymentExpiryMs = Date.now() + 1e3 * 60 * 60 * 24;
  const signature = sha256Hex(
    `${creds.merchantCode}${merchantRefNum}${customerProfileId}${paymentMethod}${amount.toFixed(2)}${creds.secretKey}`
  );
  const chargePayload = {
    merchantCode: creds.merchantCode,
    merchantRefNum,
    customerProfileId,
    customerMobile: customerPhone,
    customerEmail,
    customerName,
    paymentMethod,
    amount,
    currencyCode: "EGP",
    language: "ar-eg",
    chargeItems: [
      {
        itemId: service.id,
        description: `${service.name} (${bookingDate} ${bookingTime})`,
        price: amount,
        quantity: 1
      }
    ],
    description: `\u062D\u062C\u0632 \u062E\u062F\u0645\u0629: ${service.name}`,
    paymentExpiry: paymentExpiryMs,
    signature
  };
  const targetUrl = FAWRY_ENDPOINTS[merchant.fawryEnvironment];
  try {
    const fawryRes = await fetch(targetUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...creds.apiKey ? { "X-Api-Key": creds.apiKey } : {}
      },
      body: JSON.stringify(chargePayload),
      signal: AbortSignal.timeout(12e3)
    });
    const data = await fawryRes.json().catch(() => ({}));
    if (!fawryRes.ok || !data.referenceNumber) {
      res.status(502).json({
        error: data.statusDescription || "\u062A\u0639\u0630\u0631 \u0625\u0646\u0634\u0627\u0621 \u0631\u0642\u0645 \u0645\u0631\u062C\u0639\u064A \u0645\u0646 \u0641\u0648\u0631\u064A \u0628\u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062A\u0627\u062C\u0631 \u0627\u0644\u062D\u0627\u0644\u064A\u0629. \u062A\u0623\u0643\u062F \u0645\u0646 \u0635\u062D\u0629 Merchant Code \u0648 Secret Key.",
        fawryStatusCode: data.statusCode || fawryRes.status
      });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const booking = {
      id: `fb_${crypto.randomBytes(6).toString("hex")}`,
      merchantRefNum,
      fawryRefNumber: String(data.referenceNumber),
      merchantId: merchant.merchantId,
      businessName: merchant.businessName,
      serviceId: service.id,
      serviceName: service.name,
      amount,
      currency: "EGP",
      bookingDate,
      bookingTime,
      customerName,
      customerPhone,
      customerEmail,
      status: "pending_payment",
      paymentMethod: "PAYATFAWRY",
      paymentExpiry: new Date(data.expirationTime || paymentExpiryMs).toISOString(),
      environment: merchant.fawryEnvironment,
      createdAt: now,
      updatedAt: now
    };
    const freshStore = loadStore();
    freshStore.bookings.push(booking);
    saveStore(freshStore);
    res.status(201).json({
      booking: {
        merchantRefNum: booking.merchantRefNum,
        referenceNumber: booking.fawryRefNumber,
        amount: booking.amount,
        currency: booking.currency,
        status: booking.status,
        serviceName: booking.serviceName,
        businessName: booking.businessName,
        bookingDate: booking.bookingDate,
        bookingTime: booking.bookingTime,
        paymentExpiry: booking.paymentExpiry,
        message: "\u0631\u0648\u062D \u0627\u062F\u0641\u0639 \u0627\u0644\u0631\u0642\u0645 \u062F\u0647 \u0641\u064A \u0623\u064A \u0645\u0646\u0641\u0630 \u0641\u0648\u0631\u064A"
      }
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error && err.name === "TimeoutError" ? "\u0627\u0646\u062A\u0647\u062A \u0645\u0647\u0644\u0629 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u062E\u0627\u062F\u0645 \u0641\u0648\u0631\u064A. \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0645\u062C\u062F\u062F\u0627\u064B." : "\u062A\u0639\u0630\u0631 \u0627\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 \u062E\u0627\u062F\u0645 \u0641\u0648\u0631\u064A \u062D\u0627\u0644\u064A\u0627\u064B. \u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u062A\u0635\u0627\u0644 \u0627\u0644\u0625\u0646\u062A\u0631\u0646\u062A \u0623\u0648 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062A\u0627\u062C\u0631."
    });
  }
});
app.get("/api/fawry/booking/:merchantRefNum", (req, res) => {
  const merchantRefNum = cleanText(req.params.merchantRefNum, 80);
  const store = loadStore();
  const booking = store.bookings.find((b) => b.merchantRefNum === merchantRefNum);
  if (!booking) {
    res.status(404).json({ error: "\u0644\u0645 \u064A\u062A\u0645 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u0649 \u0627\u0644\u062D\u062C\u0632." });
    return;
  }
  res.json({
    booking: {
      merchantRefNum: booking.merchantRefNum,
      referenceNumber: booking.fawryRefNumber,
      amount: booking.amount,
      currency: booking.currency,
      status: booking.status,
      serviceName: booking.serviceName,
      businessName: booking.businessName,
      bookingDate: booking.bookingDate,
      bookingTime: booking.bookingTime,
      paymentExpiry: booking.paymentExpiry,
      paidAt: booking.paidAt
    }
  });
});
app.post("/api/fawry/webhook", (req, res) => {
  const body = req.body;
  const fawryRefNumber = cleanText(body?.fawryRefNumber, 80);
  const merchantRefNumber = cleanText(body?.merchantRefNumber || body?.merchantRefNum, 80);
  const orderStatus = cleanText(body?.orderStatus, 40).toUpperCase();
  const paymentMethod = cleanText(body?.paymentMethod, 40);
  const paymentRefrenceNumber = cleanText(body?.paymentRefrenceNumber, 80);
  const receivedSignature = cleanText(body?.messageSignature, 160);
  const paymentAmount = Number(body?.paymentAmount ?? 0).toFixed(2);
  const orderAmount = Number(body?.orderAmount ?? 0).toFixed(2);
  if (!merchantRefNumber || !fawryRefNumber || !receivedSignature) {
    res.status(400).json({ error: "\u0628\u064A\u0627\u0646\u0627\u062A Webhook \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629." });
    return;
  }
  const store = loadStore();
  const booking = store.bookings.find(
    (b) => b.merchantRefNum === merchantRefNumber || b.fawryRefNumber === fawryRefNumber
  );
  if (!booking) {
    res.status(404).json({ error: "\u0627\u0644\u062D\u062C\u0632 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
    return;
  }
  const merchant = store.merchants[booking.merchantId];
  if (!merchant || !merchant.encryptedFawry) {
    res.status(401).json({ error: "\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062A\u0627\u062C\u0631 \u063A\u064A\u0631 \u0645\u0647\u064A\u0623\u0629." });
    return;
  }
  let creds;
  try {
    creds = decryptFawryCredentials(merchant.encryptedFawry);
  } catch {
    res.status(500).json({ error: "\u062A\u0639\u0630\u0631 \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u062A\u0648\u0642\u064A\u0639 \u0627\u0644\u062A\u0627\u062C\u0631." });
    return;
  }
  const expectedSignature = sha256Hex(
    `${fawryRefNumber}${merchantRefNumber}${paymentAmount}${orderAmount}${orderStatus}${paymentMethod}${paymentRefrenceNumber}${creds.secretKey}`
  );
  if (!safeEqualHex(expectedSignature, receivedSignature)) {
    res.status(401).json({ error: "\u062A\u0648\u0642\u064A\u0639 Webhook \u063A\u064A\u0631 \u0635\u0627\u0644\u062D." });
    return;
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  if (orderStatus === "PAID") {
    booking.status = "confirmed";
    booking.paidAt = now;
  } else if (orderStatus === "EXPIRED") {
    booking.status = "expired";
  } else if (orderStatus === "CANCELLED" || orderStatus === "CANCELED") {
    booking.status = "cancelled";
  } else if (orderStatus === "FAILED") {
    booking.status = "failed";
  }
  booking.paymentMethod = paymentMethod || booking.paymentMethod;
  booking.fawryRefNumber = fawryRefNumber;
  booking.updatedAt = now;
  saveStore(store);
  res.json({ ok: true, status: booking.status });
});
var LICENSE_STORE_PATH = path.resolve(DATA_DIR, "licenses_store.json");
function loadLicenseStore() {
  try {
    ensureStorePathSafe();
    if (!LICENSE_STORE_PATH.startsWith(DATA_DIR + path.sep)) {
      throw new Error("Invalid license store path");
    }
    if (!fs.existsSync(LICENSE_STORE_PATH)) {
      return { adminSalt: "", adminHash: "", licenses: [], logs: [] };
    }
    const raw = fs.readFileSync(LICENSE_STORE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return {
      adminSalt: typeof parsed.adminSalt === "string" ? parsed.adminSalt : "",
      adminHash: typeof parsed.adminHash === "string" ? parsed.adminHash : "",
      licenses: Array.isArray(parsed.licenses) ? parsed.licenses : [],
      logs: Array.isArray(parsed.logs) ? parsed.logs : []
    };
  } catch {
    return { adminSalt: "", adminHash: "", licenses: [], logs: [] };
  }
}
function saveLicenseStore(store) {
  ensureStorePathSafe();
  if (!LICENSE_STORE_PATH.startsWith(DATA_DIR + path.sep)) {
    throw new Error("Invalid license store path");
  }
  const tmpPath = path.resolve(DATA_DIR, `licenses_store.${process.pid}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), { encoding: "utf8", mode: 384 });
  fs.renameSync(tmpPath, LICENSE_STORE_PATH);
}
function normalizeLicenseKey(raw) {
  return String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}
function hashLicenseKey(raw) {
  const norm = normalizeLicenseKey(raw);
  return crypto.createHmac("sha256", LICENSE_HMAC_SECRET).update(norm).digest("hex");
}
function generateReadableLicenseKey() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const group = () => {
    let s = "";
    const bytes = crypto.randomBytes(4);
    for (let i = 0; i < 4; i++) {
      s += alphabet[bytes[i] % alphabet.length];
    }
    return s;
  };
  return `LIC-${group()}-${group()}-${group()}`;
}
function maskLicenseKey(raw) {
  const clean = normalizeLicenseKey(raw);
  const last4 = clean.slice(-4);
  return `LIC-\u2022\u2022\u2022\u2022-\u2022\u2022\u2022\u2022-${last4}`;
}
function addDurationToISO(baseIso, duration) {
  if (duration === "lifetime") return null;
  const dt = new Date(baseIso);
  if (Number.isNaN(dt.getTime())) return null;
  if (duration === "1m") dt.setUTCMonth(dt.getUTCMonth() + 1);
  else if (duration === "3m") dt.setUTCMonth(dt.getUTCMonth() + 3);
  else if (duration === "1y") dt.setUTCFullYear(dt.getUTCFullYear() + 1);
  return dt.toISOString();
}
function computeLicenseStatus(lic) {
  if (lic.revoked) return "revoked";
  if (lic.expiresAt && new Date(lic.expiresAt).getTime() < Date.now()) return "expired";
  if (lic.activatedDevices.length === 0) return "unused";
  return "active";
}
function sanitizeLicenseForAdmin(lic) {
  return {
    id: lic.id,
    keyMasked: lic.keyMasked,
    merchantName: lic.merchantName,
    merchantPhone: lic.merchantPhone,
    boundDeviceId: lic.boundDeviceId,
    maxDevices: lic.maxDevices,
    activatedDevices: lic.activatedDevices,
    duration: lic.duration,
    expiresAt: lic.expiresAt,
    revoked: lic.revoked,
    status: computeLicenseStatus(lic),
    notes: lic.notes,
    createdAt: lic.createdAt,
    updatedAt: lic.updatedAt
  };
}
function signAdminToken() {
  const payload = Buffer.from(
    JSON.stringify({ role: "super_admin", exp: Date.now() + 1e3 * 60 * 60 * 12 }),
    "utf8"
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}
function verifyAdminToken(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return false;
    const [payload, sig] = parts;
    const expectedSig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return parsed.role === "super_admin" && Boolean(parsed.exp && parsed.exp >= Date.now());
  } catch {
    return false;
  }
}
function requireSuperAdmin(req, res, next) {
  const header = String(req.headers.authorization || "");
  if (!header.startsWith("Bearer ")) {
    res.status(401).json({ error: "\u0645\u0637\u0644\u0648\u0628 \u062A\u0633\u062C\u064A\u0644 \u062F\u062E\u0648\u0644 \u0627\u0644\u0645\u0634\u0631\u0641 \u0627\u0644\u0639\u0627\u0645 (Super Admin)." });
    return;
  }
  const token = header.slice(7).trim();
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: "\u0627\u0646\u062A\u0647\u062A \u0635\u0644\u0627\u062D\u064A\u0629 \u062C\u0644\u0633\u0629 \u0627\u0644\u0645\u0634\u0631\u0641 \u0627\u0644\u0639\u0627\u0645." });
    return;
  }
  next();
}
function appendActivationLog(store, entry) {
  store.logs.unshift({
    id: `log_${crypto.randomBytes(5).toString("hex")}`,
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    ...entry
  });
  if (store.logs.length > 500) {
    store.logs = store.logs.slice(0, 500);
  }
}
function isValidDeviceId(val) {
  return /^DEV-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(val.trim().toUpperCase());
}
app.get("/api/super-admin/status", (_req, res) => {
  const store = loadLicenseStore();
  const envConfigured = Boolean(ENV_SUPER_ADMIN_PASSWORD);
  const claimedConfigured = Boolean(store.adminHash && store.adminSalt);
  res.json({
    setupRequired: !envConfigured && !claimedConfigured,
    usingEnvPassword: envConfigured,
    usingEnvLicenseSecret: USING_ENV_LICENSE_SECRET
  });
});
app.post("/api/super-admin/setup", (req, res) => {
  if (ENV_SUPER_ADMIN_PASSWORD) {
    res.status(403).json({
      error: "\u062A\u0645 \u0636\u0628\u0637 \u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u0627\u0644\u0645\u0634\u0631\u0641 \u0639\u0628\u0631 \u0645\u062A\u063A\u064A\u0631\u0627\u062A \u0627\u0644\u0628\u064A\u0626\u0629 (SUPER_ADMIN_PASSWORD) \u0628\u0627\u0644\u0641\u0639\u0644 \u2014 \u0627\u0633\u062A\u062E\u062F\u0645 \u0635\u0641\u062D\u0629 \u0627\u0644\u062F\u062E\u0648\u0644 \u0645\u0628\u0627\u0634\u0631\u0629 \u0628\u0646\u0641\u0633 \u0627\u0644\u0643\u0644\u0645\u0629."
    });
    return;
  }
  const store = loadLicenseStore();
  if (store.adminHash && store.adminSalt) {
    res.status(403).json({ error: "\u062A\u0645 \u0625\u0639\u062F\u0627\u062F \u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u0627\u0644\u0645\u0634\u0631\u0641 \u0627\u0644\u0639\u0627\u0645 \u0645\u0633\u0628\u0642\u0627\u064B. \u064A\u0631\u062C\u0649 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644." });
    return;
  }
  const password = String(req.body?.password ?? "");
  if (password.trim().length < 6 || password.length > 128) {
    res.status(400).json({ error: "\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 6 \u0623\u062D\u0631\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644." });
    return;
  }
  const { salt, hash } = hashPassword(password);
  store.adminSalt = salt;
  store.adminHash = hash;
  try {
    saveLicenseStore(store);
  } catch {
    res.status(500).json({
      error: "\u062A\u0639\u0630\u0631 \u062D\u0641\u0638 \u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0639\u0644\u0649 \u0642\u0631\u0635 \u0627\u0644\u0627\u0633\u062A\u0636\u0627\u0641\u0629. \u0623\u0636\u0641 \u0627\u0644\u0645\u062A\u063A\u064A\u0631 SUPER_ADMIN_PASSWORD \u0641\u064A \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0623\u0633\u0631\u0627\u0631 (Secrets) \u062B\u0645 \u0623\u0639\u062F \u0646\u0634\u0631 \u0627\u0644\u0645\u0648\u0642\u0639."
    });
    return;
  }
  res.status(201).json({ token: signAdminToken() });
});
function verifyCurrentSuperAdminPassword(password) {
  if (!password) {
    return { ok: false, error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0627\u0644\u062D\u0627\u0644\u064A\u0629." };
  }
  if (ENV_SUPER_ADMIN_PASSWORD) {
    const candidate = password.trim();
    const a = Buffer.from(candidate, "utf8");
    const b = Buffer.from(ENV_SUPER_ADMIN_PASSWORD, "utf8");
    return a.length === b.length && crypto.timingSafeEqual(a, b) ? { ok: true } : {
      ok: false,
      error: "\u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u0627\u0644\u0645\u0634\u0631\u0641 \u0627\u0644\u0639\u0627\u0645 \u063A\u064A\u0631 \u0645\u0637\u0627\u0628\u0642\u0629 \u0644\u0644\u0642\u064A\u0645\u0629 \u0627\u0644\u0645\u0636\u0628\u0648\u0637\u0629 \u0641\u064A \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0623\u0633\u0631\u0627\u0631 (SUPER_ADMIN_PASSWORD)."
    };
  }
  const store = loadLicenseStore();
  if (!store.adminHash || !store.adminSalt) {
    return { ok: false, error: "\u0644\u0645 \u064A\u062A\u0645 \u062A\u0639\u064A\u064A\u0646 \u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u0627\u0644\u0645\u0634\u0631\u0641 \u0627\u0644\u0639\u0627\u0645 \u0628\u0639\u062F." };
  }
  return verifyPassword(password, store.adminSalt, store.adminHash) ? { ok: true } : { ok: false, error: "\u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u0627\u0644\u0645\u0634\u0631\u0641 \u0627\u0644\u0639\u0627\u0645 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629." };
}
app.post("/api/super-admin/login", (req, res) => {
  const password = String(req.body?.password ?? "");
  const check = verifyCurrentSuperAdminPassword(password);
  if (!check.ok) {
    res.status(401).json({ error: check.error || "\u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u0627\u0644\u0645\u0634\u0631\u0641 \u0627\u0644\u0639\u0627\u0645 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629." });
    return;
  }
  res.json({ token: signAdminToken() });
});
app.get("/api/super-admin/security-settings", requireSuperAdmin, (_req, res) => {
  const store = loadLicenseStore();
  res.json({
    usingEnvPassword: Boolean(ENV_SUPER_ADMIN_PASSWORD),
    hasCustomPassword: Boolean(store.adminHash && store.adminSalt),
    usingEnvEncryptionKey: USING_ENV_ENCRYPTION_KEY,
    usingEnvLicenseSecret: USING_ENV_LICENSE_SECRET,
    totalLicenses: store.licenses.length,
    totalMerchants: Object.keys(loadStore().merchants).length
  });
});
app.put("/api/super-admin/security-settings/password", requireSuperAdmin, (req, res) => {
  if (ENV_SUPER_ADMIN_PASSWORD) {
    res.status(409).json({
      error: "\u062A\u0645 \u0636\u0628\u0637 SUPER_ADMIN_PASSWORD \u062D\u0627\u0644\u064A\u0627\u064B \u062F\u0627\u062E\u0644 \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0623\u0633\u0631\u0627\u0631 (Secrets) \u0641\u064A \u0627\u0644\u0628\u064A\u0626\u0629\u060C \u0648\u0644\u0630\u0644\u0643 \u064A\u062C\u0628 \u062A\u0639\u062F\u064A\u0644\u0647 \u0623\u0648 \u062D\u0630\u0641\u0647 \u0645\u0646 \u0647\u0646\u0627\u0643 \u0623\u0648\u0644\u0627\u064B."
    });
    return;
  }
  const currentPassword = String(req.body?.currentPassword ?? "");
  const newPassword = String(req.body?.newPassword ?? "");
  const check = verifyCurrentSuperAdminPassword(currentPassword);
  if (!check.ok) {
    res.status(401).json({ error: check.error || "\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629." });
    return;
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    res.status(400).json({ error: "\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 6 \u0623\u062D\u0631\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644." });
    return;
  }
  const store = loadLicenseStore();
  const { salt, hash } = hashPassword(newPassword);
  store.adminSalt = salt;
  store.adminHash = hash;
  saveLicenseStore(store);
  res.json({ ok: true, message: "\u062A\u0645 \u062A\u063A\u064A\u064A\u0631 \u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u0627\u0644\u0645\u0634\u0631\u0641 \u0627\u0644\u0639\u0627\u0645 \u0628\u0646\u062C\u0627\u062D." });
});
app.put("/api/super-admin/security-settings/fawry-key", requireSuperAdmin, (req, res) => {
  const currentPassword = String(req.body?.currentPassword ?? "");
  const newKeyRaw = String(req.body?.newKey ?? "").trim();
  const check = verifyCurrentSuperAdminPassword(currentPassword);
  if (!check.ok) {
    res.status(401).json({ error: check.error || "\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629." });
    return;
  }
  if (newKeyRaw.length < 16 || newKeyRaw.length > 256) {
    res.status(400).json({ error: "\u0645\u0641\u062A\u0627\u062D \u062A\u0634\u0641\u064A\u0631 \u0641\u0648\u0631\u064A \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 16 \u062D\u0631\u0641\u0627\u064B \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644." });
    return;
  }
  const newDerivedKey = crypto.createHash("sha256").update(newKeyRaw).digest();
  const fawryStore = loadStore();
  let reEncryptedCount = 0;
  try {
    for (const merchant of Object.values(fawryStore.merchants)) {
      if (!merchant.encryptedFawry) continue;
      const plain = decryptFawryCredentials(merchant.encryptedFawry);
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv("aes-256-gcm", newDerivedKey, iv);
      const enc = Buffer.concat([cipher.update(JSON.stringify(plain), "utf8"), cipher.final()]);
      const tag = cipher.getAuthTag();
      merchant.encryptedFawry = {
        iv: iv.toString("base64"),
        tag: tag.toString("base64"),
        data: enc.toString("base64")
      };
      merchant.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      reEncryptedCount += 1;
    }
    saveStore(fawryStore);
    ENCRYPTION_KEY = newDerivedKey;
    USING_ENV_ENCRYPTION_KEY = false;
  } catch {
    res.status(500).json({
      error: "\u062A\u0639\u0630\u0631 \u0625\u0639\u0627\u062F\u0629 \u062A\u0634\u0641\u064A\u0631 \u0628\u064A\u0627\u0646\u0627\u062A \u0628\u0639\u0636 \u0627\u0644\u062A\u062C\u0627\u0631 \u0628\u0627\u0644\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0633\u0627\u0628\u0642. \u0644\u0645 \u064A\u062A\u0645 \u062A\u063A\u064A\u064A\u0631 \u0627\u0644\u0645\u0641\u062A\u0627\u062D."
    });
    return;
  }
  res.json({
    ok: true,
    reEncryptedCount,
    message: `\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0645\u0641\u062A\u0627\u062D \u062A\u0634\u0641\u064A\u0631 \u0641\u0648\u0631\u064A \u0648\u0625\u0639\u0627\u062F\u0629 \u062A\u0634\u0641\u064A\u0631 \u0628\u064A\u0627\u0646\u0627\u062A ${reEncryptedCount} \u062A\u0627\u062C\u0631 \u0628\u0646\u062C\u0627\u062D. \u0627\u062D\u062A\u0641\u0638 \u0628\u0646\u0641\u0633 \u0627\u0644\u0642\u064A\u0645\u0629 \u0641\u064A FAWRY_ENCRYPTION_KEY \u0641\u064A \u0627\u0644\u0623\u0633\u0631\u0627\u0631 \u0644\u0636\u0645\u0627\u0646 \u062B\u0628\u0627\u062A\u0647\u0627 \u0639\u0646\u062F \u0625\u0639\u0627\u062F\u0629 \u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u062E\u0627\u062F\u0645.`
  });
});
app.put("/api/super-admin/security-settings/license-secret", requireSuperAdmin, (req, res) => {
  const currentPassword = String(req.body?.currentPassword ?? "");
  const newSecretRaw = String(req.body?.newSecret ?? "").trim();
  const confirmInvalidate = Boolean(req.body?.confirmInvalidate);
  const check = verifyCurrentSuperAdminPassword(currentPassword);
  if (!check.ok) {
    res.status(401).json({ error: check.error || "\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629." });
    return;
  }
  if (newSecretRaw.length < 16 || newSecretRaw.length > 256) {
    res.status(400).json({ error: "\u0645\u0641\u062A\u0627\u062D \u062A\u0634\u0641\u064A\u0631 \u0627\u0644\u062A\u0631\u0627\u062E\u064A\u0635 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 16 \u062D\u0631\u0641\u0627\u064B \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644." });
    return;
  }
  const licStore = loadLicenseStore();
  if (licStore.licenses.length > 0 && !confirmInvalidate) {
    res.status(409).json({
      error: "\u064A\u0648\u062C\u062F \u0623\u0643\u0648\u0627\u062F \u062A\u0641\u0639\u064A\u0644 \u062D\u0627\u0644\u064A\u0629. \u064A\u062C\u0628 \u062A\u0623\u0643\u064A\u062F \u0623\u0646\u0643 \u062A\u062F\u0631\u0643 \u0623\u0646 \u062A\u063A\u064A\u064A\u0631 \u0647\u0630\u0627 \u0627\u0644\u0645\u0641\u062A\u0627\u062D \u0633\u064A\u0648\u0642\u0641 \u0627\u0644\u0623\u0643\u0648\u0627\u062F \u0627\u0644\u0633\u0627\u0628\u0642\u0629."
    });
    return;
  }
  LICENSE_HMAC_SECRET = newSecretRaw;
  USING_ENV_LICENSE_SECRET = false;
  res.json({
    ok: true,
    message: "\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0645\u0641\u062A\u0627\u062D \u062A\u0634\u0641\u064A\u0631 \u0627\u0644\u062A\u0631\u0627\u062E\u064A\u0635 \u0644\u0644\u062C\u0644\u0633\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629. \u0627\u062D\u062A\u0641\u0638 \u0628\u0646\u0641\u0633 \u0627\u0644\u0642\u064A\u0645\u0629 \u0641\u064A LICENSE_HMAC_SECRET \u0641\u064A \u0627\u0644\u0623\u0633\u0631\u0627\u0631 \u0644\u0636\u0645\u0627\u0646 \u062B\u0628\u0627\u062A\u0647\u0627 \u0639\u0646\u062F \u0625\u0639\u0627\u062F\u0629 \u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u062E\u0627\u062F\u0645."
  });
});
app.get("/api/super-admin/licenses", requireSuperAdmin, (_req, res) => {
  const store = loadLicenseStore();
  res.json({
    licenses: store.licenses.map(sanitizeLicenseForAdmin),
    logs: store.logs,
    usingEnvLicenseSecret: USING_ENV_LICENSE_SECRET
  });
});
app.post("/api/super-admin/licenses", requireSuperAdmin, (req, res) => {
  const merchantName = cleanText(req.body?.merchantName, 140);
  const merchantPhone = cleanText(req.body?.merchantPhone, 32);
  const boundDeviceId = cleanText(req.body?.boundDeviceId, 32).toUpperCase();
  const durationRaw = cleanText(req.body?.duration, 20);
  const duration = durationRaw === "1m" || durationRaw === "3m" || durationRaw === "1y" || durationRaw === "lifetime" ? durationRaw : "1m";
  const maxDevicesRaw = Math.round(Number(req.body?.maxDevices ?? 1));
  const maxDevices = Number.isFinite(maxDevicesRaw) ? Math.min(20, Math.max(1, maxDevicesRaw)) : 1;
  const notes = cleanText(req.body?.notes, 300);
  if (!merchantName) {
    res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0633\u0645 \u0627\u0644\u0645\u062D\u0644 \u0623\u0648 \u0627\u0644\u062A\u0627\u062C\u0631." });
    return;
  }
  if (boundDeviceId && !isValidDeviceId(boundDeviceId)) {
    res.status(400).json({
      error: "\u0635\u064A\u063A\u0629 \u0627\u0644\u0640 Device ID \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629. \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 \u0645\u062B\u0644: DEV-XXXX-XXXX-XXXX"
    });
    return;
  }
  const rawKey = generateReadableLicenseKey();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const expiresAt = addDurationToISO(now, duration);
  const lic = {
    id: `lic_${crypto.randomBytes(6).toString("hex")}`,
    keyHash: hashLicenseKey(rawKey),
    keyMasked: maskLicenseKey(rawKey),
    merchantName,
    merchantPhone,
    boundDeviceId,
    maxDevices,
    activatedDevices: [],
    duration,
    expiresAt,
    revoked: false,
    notes,
    createdAt: now,
    updatedAt: now
  };
  const store = loadLicenseStore();
  store.licenses.unshift(lic);
  saveLicenseStore(store);
  res.status(201).json({
    plainKeyOnce: rawKey,
    license: sanitizeLicenseForAdmin(lic)
  });
});
app.post("/api/super-admin/licenses/:id/revoke", requireSuperAdmin, (req, res) => {
  const id = cleanText(req.params.id, 80);
  const store = loadLicenseStore();
  const lic = store.licenses.find((l) => l.id === id);
  if (!lic) {
    res.status(404).json({ error: "\u0627\u0644\u062A\u0631\u062E\u064A\u0635 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
    return;
  }
  lic.revoked = true;
  lic.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  saveLicenseStore(store);
  res.json({ license: sanitizeLicenseForAdmin(lic) });
});
app.post("/api/super-admin/licenses/:id/restore", requireSuperAdmin, (req, res) => {
  const id = cleanText(req.params.id, 80);
  const store = loadLicenseStore();
  const lic = store.licenses.find((l) => l.id === id);
  if (!lic) {
    res.status(404).json({ error: "\u0627\u0644\u062A\u0631\u062E\u064A\u0635 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
    return;
  }
  lic.revoked = false;
  lic.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  saveLicenseStore(store);
  res.json({ license: sanitizeLicenseForAdmin(lic) });
});
app.post("/api/super-admin/licenses/:id/extend", requireSuperAdmin, (req, res) => {
  const id = cleanText(req.params.id, 80);
  const durationRaw = cleanText(req.body?.duration, 20);
  const duration = durationRaw === "1m" || durationRaw === "3m" || durationRaw === "1y" || durationRaw === "lifetime" ? durationRaw : "1m";
  const store = loadLicenseStore();
  const lic = store.licenses.find((l) => l.id === id);
  if (!lic) {
    res.status(404).json({ error: "\u0627\u0644\u062A\u0631\u062E\u064A\u0635 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
    return;
  }
  const now = Date.now();
  const baseDate = lic.expiresAt && new Date(lic.expiresAt).getTime() > now ? lic.expiresAt : new Date(now).toISOString();
  lic.duration = duration;
  lic.expiresAt = addDurationToISO(baseDate, duration);
  lic.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  saveLicenseStore(store);
  res.json({ license: sanitizeLicenseForAdmin(lic) });
});
app.delete("/api/super-admin/licenses/:id", requireSuperAdmin, (req, res) => {
  const id = cleanText(req.params.id, 80);
  const store = loadLicenseStore();
  store.licenses = store.licenses.filter((l) => l.id !== id);
  saveLicenseStore(store);
  res.json({ ok: true });
});
app.post("/api/license/activate", (req, res) => {
  const rawKey = cleanText(req.body?.licenseKey, 80);
  const deviceId = cleanText(req.body?.deviceId, 32).toUpperCase();
  const store = loadLicenseStore();
  if (!isValidDeviceId(deviceId)) {
    appendActivationLog(store, {
      deviceId: deviceId || "INVALID",
      keyMasked: maskLicenseKey(rawKey),
      result: "rejected",
      reason: "\u0628\u0635\u0645\u0629 \u062C\u0647\u0627\u0632 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629"
    });
    saveLicenseStore(store);
    res.status(400).json({ error: "\u0628\u0635\u0645\u0629 \u0627\u0644\u062C\u0647\u0627\u0632 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629." });
    return;
  }
  if (!rawKey) {
    res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0643\u0648\u062F \u0627\u0644\u062A\u0641\u0639\u064A\u0644." });
    return;
  }
  const keyHash = hashLicenseKey(rawKey);
  const lic = store.licenses.find((l) => safeEqualHex(l.keyHash, keyHash));
  if (!lic) {
    appendActivationLog(store, {
      deviceId,
      keyMasked: maskLicenseKey(rawKey),
      result: "rejected",
      reason: "\u0643\u0648\u062F \u0627\u0644\u062A\u0641\u0639\u064A\u0644 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D \u0623\u0648 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F"
    });
    saveLicenseStore(store);
    res.status(401).json({ error: "\u0643\u0648\u062F \u0627\u0644\u062A\u0641\u0639\u064A\u0644 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D. \u062A\u0623\u0643\u062F \u0645\u0646 \u0625\u062F\u062E\u0627\u0644 \u0627\u0644\u0643\u0648\u062F \u0628\u062F\u0642\u0629." });
    return;
  }
  if (lic.revoked) {
    appendActivationLog(store, {
      deviceId,
      keyMasked: lic.keyMasked,
      merchantName: lic.merchantName,
      result: "rejected",
      reason: "\u0627\u0644\u0643\u0648\u062F \u0645\u0644\u063A\u064A \u0645\u0646 \u0627\u0644\u0645\u0634\u0631\u0641 \u0627\u0644\u0639\u0627\u0645"
    });
    saveLicenseStore(store);
    res.status(403).json({ error: "\u062A\u0645 \u0625\u0644\u063A\u0627\u0621 \u0643\u0648\u062F \u0627\u0644\u062A\u0641\u0639\u064A\u0644 \u0647\u0630\u0627 \u0645\u0646 \u0627\u0644\u0625\u062F\u0627\u0631\u0629. \u064A\u0631\u062C\u0649 \u0627\u0644\u062A\u0648\u0627\u0635\u0644 \u0644\u0644\u062D\u0635\u0648\u0644 \u0639\u0644\u0649 \u0643\u0648\u062F \u062C\u062F\u064A\u062F." });
    return;
  }
  if (lic.expiresAt && new Date(lic.expiresAt).getTime() < Date.now()) {
    appendActivationLog(store, {
      deviceId,
      keyMasked: lic.keyMasked,
      merchantName: lic.merchantName,
      result: "rejected",
      reason: "\u0627\u0646\u062A\u0647\u062A \u0645\u062F\u0629 \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u0643\u0648\u062F"
    });
    saveLicenseStore(store);
    res.status(403).json({ error: "\u0627\u0646\u062A\u0647\u062A \u0645\u062F\u0629 \u0635\u0644\u0627\u062D\u064A\u0629 \u0643\u0648\u062F \u0627\u0644\u062A\u0641\u0639\u064A\u0644. \u064A\u0631\u062C\u0649 \u062A\u062C\u062F\u064A\u062F \u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643." });
    return;
  }
  if (lic.boundDeviceId && lic.boundDeviceId !== deviceId) {
    appendActivationLog(store, {
      deviceId,
      keyMasked: lic.keyMasked,
      merchantName: lic.merchantName,
      result: "rejected",
      reason: "\u0627\u0644\u0643\u0648\u062F \u0645\u062E\u0635\u0635 \u0644\u062C\u0647\u0627\u0632 \u0622\u062E\u0631"
    });
    saveLicenseStore(store);
    res.status(403).json({
      error: "\u0647\u0630\u0627 \u0627\u0644\u0643\u0648\u062F \u0645\u0631\u0628\u0648\u0637 \u0628\u062C\u0647\u0627\u0632 \u0622\u062E\u0631 \u0648\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0641\u0639\u064A\u0644\u0647 \u0639\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u062C\u0647\u0627\u0632."
    });
    return;
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const alreadyOnDevice = lic.activatedDevices.find((d) => d.deviceId === deviceId);
  if (alreadyOnDevice) {
    alreadyOnDevice.lastSeenAt = now;
  } else {
    if (lic.activatedDevices.length >= lic.maxDevices) {
      appendActivationLog(store, {
        deviceId,
        keyMasked: lic.keyMasked,
        merchantName: lic.merchantName,
        result: "rejected",
        reason: `\u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0644\u0644\u0623\u062C\u0647\u0632\u0629 (${lic.maxDevices})`
      });
      saveLicenseStore(store);
      res.status(403).json({
        error: `\u062A\u0645 \u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0647\u0630\u0627 \u0627\u0644\u0643\u0648\u062F \u0628\u0627\u0644\u0641\u0639\u0644 \u0639\u0644\u0649 \u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0627\u0644\u0645\u0633\u0645\u0648\u062D \u0645\u0646 \u0627\u0644\u0623\u062C\u0647\u0632\u0629 (${lic.maxDevices}).`
      });
      return;
    }
    lic.activatedDevices.push({ deviceId, activatedAt: now, lastSeenAt: now });
  }
  lic.updatedAt = now;
  appendActivationLog(store, {
    deviceId,
    keyMasked: lic.keyMasked,
    merchantName: lic.merchantName,
    result: "success",
    reason: "\u062A\u0645 \u0627\u0644\u062A\u0641\u0639\u064A\u0644 \u0628\u0646\u062C\u0627\u062D"
  });
  saveLicenseStore(store);
  res.json({
    valid: true,
    license: {
      merchantName: lic.merchantName,
      duration: lic.duration,
      expiresAt: lic.expiresAt,
      keyMasked: lic.keyMasked
    }
  });
});
app.post("/api/license/verify", (req, res) => {
  const deviceId = cleanText(req.body?.deviceId, 32).toUpperCase();
  if (!isValidDeviceId(deviceId)) {
    res.json({ valid: false, reason: "invalid_device" });
    return;
  }
  const store = loadLicenseStore();
  const match = store.licenses.find(
    (l) => l.activatedDevices.some((d) => d.deviceId === deviceId)
  );
  if (!match) {
    res.json({ valid: false, reason: "not_activated" });
    return;
  }
  if (match.revoked) {
    res.json({
      valid: false,
      reason: "revoked",
      message: "\u062A\u0645 \u0625\u0644\u063A\u0627\u0621 \u062A\u0631\u062E\u064A\u0635 \u0647\u0630\u0627 \u0627\u0644\u062C\u0647\u0627\u0632 \u0645\u0646 \u0627\u0644\u0625\u062F\u0627\u0631\u0629. \u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0643\u0648\u062F \u062A\u0641\u0639\u064A\u0644 \u062C\u062F\u064A\u062F."
    });
    return;
  }
  if (match.expiresAt && new Date(match.expiresAt).getTime() < Date.now()) {
    res.json({
      valid: false,
      reason: "expired",
      message: "\u0627\u0646\u062A\u0647\u062A \u0645\u062F\u0629 \u0627\u0644\u062A\u0631\u062E\u064A\u0635 \u0644\u0647\u0630\u0627 \u0627\u0644\u062C\u0647\u0627\u0632. \u064A\u0631\u062C\u0649 \u0627\u0644\u062A\u062C\u062F\u064A\u062F \u0648\u0625\u062F\u062E\u0627\u0644 \u0643\u0648\u062F \u062A\u0641\u0639\u064A\u0644 \u062C\u062F\u064A\u062F."
    });
    return;
  }
  const devEntry = match.activatedDevices.find((d) => d.deviceId === deviceId);
  if (devEntry) {
    devEntry.lastSeenAt = (/* @__PURE__ */ new Date()).toISOString();
    try {
      saveLicenseStore(store);
    } catch {
    }
  }
  res.json({
    valid: true,
    license: {
      merchantName: match.merchantName,
      duration: match.duration,
      expiresAt: match.expiresAt,
      keyMasked: match.keyMasked
    }
  });
});
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "\u0627\u0644\u0645\u0633\u0627\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
});
app.use((err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (req.path.startsWith("/api/")) {
    const code = typeof err === "object" && err !== null && "code" in err ? String(err.code) : "";
    if (code === "EROFS" || code === "EACCES" || code === "EPERM") {
      res.status(500).json({
        error: "\u062A\u0639\u0630\u0631 \u0627\u0644\u062D\u0641\u0638 \u0639\u0644\u0649 \u0642\u0631\u0635 \u0627\u0644\u0627\u0633\u062A\u0636\u0627\u0641\u0629. \u064A\u064F\u0646\u0635\u062D \u0628\u0636\u0628\u0637 \u0627\u0644\u0645\u0641\u0627\u062A\u064A\u062D \u0641\u064A \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0623\u0633\u0631\u0627\u0631 (Secrets)."
      });
      return;
    }
    res.status(500).json({ error: "\u062D\u062F\u062B \u062E\u0637\u0623 \u063A\u064A\u0631 \u0645\u062A\u0648\u0642\u0639 \u0641\u064A \u0627\u0644\u062E\u0627\u062F\u0645." });
    return;
  }
  next(err);
});
async function start() {
  const distDir = path.resolve(__dirname, "dist");
  const distIndex = path.resolve(distDir, "index.html");
  const useStatic = IS_PROD || fs.existsSync(distIndex);
  if (!useStatic) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(distIndex);
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}
void start();
