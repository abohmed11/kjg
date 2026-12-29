import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// --- Server-Side Encryption & Session Signing Keys (never stored on disk) ---
const SESSION_SEED =
  (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : '') ||
  (process.env.LICENSE_HMAC_SECRET || '').trim() ||
  (process.env.FAWRY_ENCRYPTION_KEY || '').trim() ||
  (process.env.SUPER_ADMIN_PASSWORD || '').trim();

const SESSION_SECRET = SESSION_SEED
  ? crypto.createHmac('sha256', SESSION_SEED).update('container_erp_session_v1').digest('hex')
  : crypto.randomBytes(32).toString('hex');

let USING_ENV_ENCRYPTION_KEY = Boolean(
  process.env.FAWRY_ENCRYPTION_KEY && process.env.FAWRY_ENCRYPTION_KEY.trim().length > 0
);

let ENCRYPTION_KEY: Buffer = crypto
  .createHash('sha256')
  .update(
    USING_ENV_ENCRYPTION_KEY
      ? process.env.FAWRY_ENCRYPTION_KEY!.trim()
      : crypto.randomBytes(32).toString('hex')
  )
  .digest();

let USING_ENV_LICENSE_SECRET = Boolean(
  process.env.LICENSE_HMAC_SECRET && process.env.LICENSE_HMAC_SECRET.trim().length > 0
);

let LICENSE_HMAC_SECRET: string = USING_ENV_LICENSE_SECRET
  ? process.env.LICENSE_HMAC_SECRET!.trim()
  : USING_ENV_ENCRYPTION_KEY
  ? `lic_${process.env.FAWRY_ENCRYPTION_KEY!.trim()}`
  : crypto.randomBytes(32).toString('hex');

const ENV_SUPER_ADMIN_PASSWORD = (process.env.SUPER_ADMIN_PASSWORD || '').trim();

const FAWRY_ENDPOINTS = {
  sandbox: 'https://atfawry.fawrystaging.com/ECommerceWeb/Fawry/payments/charge',
  production: 'https://www.atfawry.com/ECommerceWeb/Fawry/payments/charge',
} as const;

type FawryEnv = keyof typeof FAWRY_ENDPOINTS;

interface EncryptedBlob {
  iv: string;
  tag: string;
  data: string;
}

interface MerchantService {
  id: string;
  name: string;
  price: number;
  description: string;
}

interface MerchantRecord {
  merchantId: string;
  email: string;
  businessName: string;
  passwordSalt: string;
  passwordHash: string;
  fawryEnvironment: FawryEnv;
  encryptedFawry: EncryptedBlob | null;
  fawryConfigured: boolean;
  fawryMerchantCodeMasked: string;
  fawryApiKeyMasked: string;
  fawryUsernameMasked: string;
  services: MerchantService[];
  createdAt: string;
  updatedAt: string;
}

interface FawryCredentialsPlain {
  merchantCode: string;
  apiKey: string;
  username: string;
  secretKey: string;
}

type PaymentBookingStatus = 'pending_payment' | 'confirmed' | 'expired' | 'cancelled' | 'failed';

interface FawryBookingRecord {
  id: string;
  merchantRefNum: string;
  fawryRefNumber: string;
  merchantId: string;
  businessName: string;
  serviceId: string;
  serviceName: string;
  amount: number;
  currency: string;
  bookingDate: string;
  bookingTime: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  status: PaymentBookingStatus;
  paymentMethod: string;
  paymentExpiry: string;
  environment: FawryEnv;
  isSandboxSimulated?: boolean;
  paidAt?: string;
  createdAt: string;
  updatedAt: string;
}

interface ServerStore {
  merchants: Record<string, MerchantRecord>;
  bookings: FawryBookingRecord[];
}

// --- Safe Local File Persistence (Strictly confined to ./data) ---
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'fawry_store.json');

function ensureStorePathSafe(): void {
  if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store path');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadStore(): ServerStore {
  try {
    ensureStorePathSafe();
    if (!fs.existsSync(STORE_PATH)) {
      return { merchants: {}, bookings: [] };
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerStore>;
    return {
      merchants: parsed.merchants && typeof parsed.merchants === 'object' ? parsed.merchants : {},
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
    };
  } catch {
    return { merchants: {}, bookings: [] };
  }
}

function saveStore(store: ServerStore): void {
  ensureStorePathSafe();
  const tmpPath = path.resolve(DATA_DIR, `fawry_store.${process.pid}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, STORE_PATH);
}

// --- Crypto Helpers (AES-256-GCM + scrypt + HMAC Bearer Token) ---
function encryptFawryCredentials(creds: FawryCredentialsPlain): EncryptedBlob {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
  const plaintext = JSON.stringify(creds);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
  };
}

function decryptFawryCredentials(blob: EncryptedBlob): FawryCredentialsPlain {
  const iv = Buffer.from(blob.iv, 'base64');
  const tag = Buffer.from(blob.tag, 'base64');
  const data = Buffer.from(blob.data, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  return JSON.parse(decrypted) as FawryCredentialsPlain;
}

function maskSecret(val: string): string {
  const clean = String(val || '').trim();
  if (!clean) return '';
  if (clean.length <= 4) return '••••';
  return `••••${clean.slice(-4)}`;
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function signToken(merchantId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: merchantId, exp: Date.now() + 1000 * 60 * 60 * 24 }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(payload)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    if (!parsed.sub || !parsed.exp || parsed.exp < Date.now()) return null;
    return parsed.sub;
  } catch {
    return null;
  }
}

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(String(a || '').toLowerCase(), 'utf8');
  const bufB = Buffer.from(String(b || '').toLowerCase(), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function cleanText(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

function isValidId(id: string): boolean {
  return /^[a-zA-Z0-9_\-]{3,80}$/.test(id);
}

function defaultServices(): MerchantService[] {
  return [
    { id: 'srv_12y', name: 'تأجير حاوية 12 ياردة', price: 450, description: 'شامل التوصيل والتفريغ لمدة 11 يوم' },
    { id: 'srv_20y', name: 'تأجير حاوية 20 ياردة', price: 580, description: 'شامل التوصيل والتفريغ لمخلفات البناء' },
    { id: 'srv_pickup', name: 'طلب تفريغ إضافي', price: 250, description: 'تفريغ واسترجاع فوري للحاوية بالموقع' },
  ];
}

// --- Express App ---
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

interface AuthedRequest extends Request {
  merchantId?: string;
}

function requireMerchantAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = String(req.headers.authorization || '');
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول كصاحب خدمة أولاً.' });
    return;
  }
  const token = header.slice(7).trim();
  const merchantId = verifyToken(token);
  if (!merchantId) {
    res.status(401).json({ error: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.' });
    return;
  }
  const store = loadStore();
  if (!store.merchants[merchantId]) {
    res.status(401).json({ error: 'الحساب غير موجود.' });
    return;
  }
  req.merchantId = merchantId;
  next();
}

function sanitizeMerchantPublicInfo(m: MerchantRecord) {
  return {
    merchantId: m.merchantId,
    businessName: m.businessName,
    fawryConfigured: m.fawryConfigured,
    fawryEnvironment: m.fawryEnvironment,
    services: m.services,
  };
}

function sanitizeMerchantPrivateInfo(m: MerchantRecord) {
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
    updatedAt: m.updatedAt,
  };
}

// --- Merchant Auth Routes ---
app.post('/api/merchant/register', (req: Request, res: Response) => {
  const email = cleanText(req.body?.email, 160).toLowerCase();
  const businessName = cleanText(req.body?.businessName, 140);
  const password = String(req.body?.password ?? '');

  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح.' });
    return;
  }
  if (!businessName) {
    res.status(400).json({ error: 'يرجى إدخال اسم المنشأة أو التاجر.' });
    return;
  }
  if (password.length < 6 || password.length > 128) {
    res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.' });
    return;
  }

  const store = loadStore();
  const exists = Object.values(store.merchants).find((m) => m.email === email);
  if (exists) {
    res.status(409).json({ error: 'هذا البريد الإلكتروني مسجل مسبقاً.' });
    return;
  }

  const merchantId = `mrc_${crypto.randomBytes(6).toString('hex')}`;
  const { salt, hash } = hashPassword(password);
  const now = new Date().toISOString();

  const record: MerchantRecord = {
    merchantId,
    email,
    businessName,
    passwordSalt: salt,
    passwordHash: hash,
    fawryEnvironment: 'sandbox',
    encryptedFawry: null,
    fawryConfigured: false,
    fawryMerchantCodeMasked: '',
    fawryApiKeyMasked: '',
    fawryUsernameMasked: '',
    services: defaultServices(),
    createdAt: now,
    updatedAt: now,
  };

  store.merchants[merchantId] = record;
  saveStore(store);

  const token = signToken(merchantId);
  res.status(201).json({
    token,
    merchant: sanitizeMerchantPrivateInfo(record),
  });
});

app.post('/api/merchant/login', (req: Request, res: Response) => {
  const email = cleanText(req.body?.email, 160).toLowerCase();
  const password = String(req.body?.password ?? '');

  if (!email || !password) {
    res.status(400).json({ error: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' });
    return;
  }

  const store = loadStore();
  const merchant = Object.values(store.merchants).find((m) => m.email === email);
  if (!merchant || !verifyPassword(password, merchant.passwordSalt, merchant.passwordHash)) {
    res.status(401).json({ error: 'بيانات الدخول غير صحيحة.' });
    return;
  }

  const token = signToken(merchant.merchantId);
  res.json({
    token,
    merchant: sanitizeMerchantPrivateInfo(merchant),
  });
});

// --- Protected Per-Merchant Settings Routes ---
app.get('/api/merchant/profile', requireMerchantAuth, (req: AuthedRequest, res: Response) => {
  const store = loadStore();
  const merchant = store.merchants[req.merchantId!];
  res.json({ merchant: sanitizeMerchantPrivateInfo(merchant) });
});

app.put('/api/merchant/fawry-settings', requireMerchantAuth, (req: AuthedRequest, res: Response) => {
  const store = loadStore();
  const merchant = store.merchants[req.merchantId!];

  const businessName = cleanText(req.body?.businessName, 140) || merchant.businessName;
  const rawEnv = String(req.body?.fawryEnvironment || merchant.fawryEnvironment);
  const fawryEnvironment: FawryEnv = rawEnv === 'production' ? 'production' : 'sandbox';

  const merchantCodeInput = cleanText(req.body?.merchantCode, 120);
  const apiKeyInput = cleanText(req.body?.apiKey, 256);
  const usernameInput = cleanText(req.body?.username, 160);
  const secretKeyInput = cleanText(req.body?.secretKey, 256);

  let existingPlain: FawryCredentialsPlain = {
    merchantCode: '',
    apiKey: '',
    username: '',
    secretKey: '',
  };

  if (merchant.encryptedFawry) {
    try {
      existingPlain = decryptFawryCredentials(merchant.encryptedFawry);
    } catch {
      existingPlain = { merchantCode: '', apiKey: '', username: '', secretKey: '' };
    }
  }

  const nextCreds: FawryCredentialsPlain = {
    merchantCode: merchantCodeInput || existingPlain.merchantCode,
    apiKey: apiKeyInput || existingPlain.apiKey,
    username: usernameInput || existingPlain.username,
    secretKey: secretKeyInput || existingPlain.secretKey,
  };

  if (!nextCreds.merchantCode || !nextCreds.secretKey) {
    res.status(400).json({
      error: 'يرجى إدخال كود التاجر (Merchant Code) والمفتاح السري (Secret Key) على الأقل.',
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
  merchant.updatedAt = new Date().toISOString();

  saveStore(store);
  res.json({ merchant: sanitizeMerchantPrivateInfo(merchant) });
});

app.put('/api/merchant/services', requireMerchantAuth, (req: AuthedRequest, res: Response) => {
  const store = loadStore();
  const merchant = store.merchants[req.merchantId!];
  const rawList = Array.isArray(req.body?.services) ? req.body.services : null;
  if (!rawList || rawList.length === 0 || rawList.length > 30) {
    res.status(400).json({ error: 'يرجى إضافة خدمة واحدة على الأقل (حد أقصى 30).' });
    return;
  }

  const cleanServices: MerchantService[] = [];
  for (const item of rawList) {
    const name = cleanText(item?.name, 120);
    const price = Number(item?.price);
    const description = cleanText(item?.description, 240);
    const id = isValidId(String(item?.id || '')) ? String(item.id) : `srv_${crypto.randomBytes(4).toString('hex')}`;
    if (!name || !Number.isFinite(price) || price <= 0 || price > 1000000) {
      res.status(400).json({ error: 'تحقق من اسم الخدمة والسعر (يجب أن يكون أكبر من 0).' });
      return;
    }
    cleanServices.push({ id, name, price: Math.round(price * 100) / 100, description });
  }

  merchant.services = cleanServices;
  merchant.updatedAt = new Date().toISOString();
  saveStore(store);

  res.json({ merchant: sanitizeMerchantPrivateInfo(merchant) });
});

app.get('/api/merchant/bookings', requireMerchantAuth, (req: AuthedRequest, res: Response) => {
  const store = loadStore();
  const bookings = store.bookings
    .filter((b) => b.merchantId === req.merchantId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({ bookings });
});

// Sandbox-only helper for logged-in merchant to test their webhook flow safely
app.post(
  '/api/merchant/bookings/:merchantRefNum/simulate-paid',
  requireMerchantAuth,
  (req: AuthedRequest, res: Response) => {
    const merchantRefNum = cleanText(req.params.merchantRefNum, 80);
    const store = loadStore();
    const booking = store.bookings.find(
      (b) => b.merchantRefNum === merchantRefNum && b.merchantId === req.merchantId
    );
    if (!booking) {
      res.status(404).json({ error: 'الحجز غير موجود.' });
      return;
    }
    if (booking.environment !== 'sandbox') {
      res.status(403).json({ error: 'المحاكاة مسموحة في بيئة الاختبار (Sandbox) فقط.' });
      return;
    }
    if (booking.status === 'confirmed') {
      res.json({ booking });
      return;
    }
    booking.status = 'confirmed';
    booking.paidAt = new Date().toISOString();
    booking.updatedAt = new Date().toISOString();
    booking.isSandboxSimulated = true;
    saveStore(store);
    res.json({ booking });
  }
);

// --- Public Booking Catalog & Customer Checkout ---
app.get('/api/public/merchants', (_req: Request, res: Response) => {
  const store = loadStore();
  const merchants = Object.values(store.merchants).map(sanitizeMerchantPublicInfo);
  res.json({ merchants });
});

app.post('/api/fawry/create-charge', async (req: Request, res: Response) => {
  const merchantId = cleanText(req.body?.merchantId, 80);
  const serviceId = cleanText(req.body?.serviceId, 80);
  const bookingDate = cleanText(req.body?.bookingDate, 10);
  const bookingTime = cleanText(req.body?.bookingTime, 10);
  const customerName = cleanText(req.body?.customerName, 120);
  const customerPhone = cleanText(req.body?.customerPhone, 32);
  const customerEmail = cleanText(req.body?.customerEmail, 160) || 'customer@example.com';

  if (!isValidId(merchantId) || !isValidId(serviceId)) {
    res.status(400).json({ error: 'يرجى اختيار التاجر والخدمة.' });
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bookingDate) || !bookingTime) {
    res.status(400).json({ error: 'يرجى تحديد اليوم والساعة.' });
    return;
  }
  if (!customerName || customerPhone.length < 8) {
    res.status(400).json({ error: 'يرجى إدخال اسم العميل ورقم الجوال بشكل صحيح.' });
    return;
  }

  const store = loadStore();
  const merchant = store.merchants[merchantId];
  if (!merchant) {
    res.status(404).json({ error: 'صاحب الخدمة غير موجود.' });
    return;
  }
  if (!merchant.fawryConfigured || !merchant.encryptedFawry) {
    res.status(400).json({ error: 'التاجر لم يكمل إعدادات فوري الخاصة به بعد.' });
    return;
  }

  const service = merchant.services.find((s) => s.id === serviceId);
  if (!service) {
    res.status(404).json({ error: 'الخدمة المختارة غير موجودة.' });
    return;
  }

  let creds: FawryCredentialsPlain;
  try {
    creds = decryptFawryCredentials(merchant.encryptedFawry);
  } catch {
    res.status(500).json({
      error: 'تعذر فك تشفير بيانات فوري. يرجى إعادة حفظ بيانات فوري في صفحة الإعدادات.',
    });
    return;
  }

  const amount = Number(service.price.toFixed(2));
  const merchantRefNum = `BK-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const customerProfileId = `cust_${sha256Hex(customerPhone).slice(0, 12)}`;
  const paymentMethod = 'PAYATFAWRY';
  const paymentExpiryMs = Date.now() + 1000 * 60 * 60 * 24; // 24 hours

  // Official Fawry Charge Request SHA-256 signature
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
    currencyCode: 'EGP',
    language: 'ar-eg',
    chargeItems: [
      {
        itemId: service.id,
        description: `${service.name} (${bookingDate} ${bookingTime})`,
        price: amount,
        quantity: 1,
      },
    ],
    description: `حجز خدمة: ${service.name}`,
    paymentExpiry: paymentExpiryMs,
    signature,
  };

  const targetUrl = FAWRY_ENDPOINTS[merchant.fawryEnvironment];

  try {
    const fawryRes = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(creds.apiKey ? { 'X-Api-Key': creds.apiKey } : {}),
      },
      body: JSON.stringify(chargePayload),
      signal: AbortSignal.timeout(12000),
    });

    const data = (await fawryRes.json().catch(() => ({}))) as {
      referenceNumber?: string;
      statusCode?: number;
      statusDescription?: string;
      expirationTime?: number;
    };

    if (!fawryRes.ok || !data.referenceNumber) {
      res.status(502).json({
        error:
          data.statusDescription ||
          'تعذر إنشاء رقم مرجعي من فوري باستخدام بيانات التاجر الحالية. تأكد من صحة Merchant Code و Secret Key.',
        fawryStatusCode: data.statusCode || fawryRes.status,
      });
      return;
    }

    const now = new Date().toISOString();
    const booking: FawryBookingRecord = {
      id: `fb_${crypto.randomBytes(6).toString('hex')}`,
      merchantRefNum,
      fawryRefNumber: String(data.referenceNumber),
      merchantId: merchant.merchantId,
      businessName: merchant.businessName,
      serviceId: service.id,
      serviceName: service.name,
      amount,
      currency: 'EGP',
      bookingDate,
      bookingTime,
      customerName,
      customerPhone,
      customerEmail,
      status: 'pending_payment',
      paymentMethod: 'PAYATFAWRY',
      paymentExpiry: new Date(data.expirationTime || paymentExpiryMs).toISOString(),
      environment: merchant.fawryEnvironment,
      createdAt: now,
      updatedAt: now,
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
        message: 'روح ادفع الرقم ده في أي منفذ فوري',
      },
    });
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error && err.name === 'TimeoutError'
          ? 'انتهت مهلة الاتصال بخادم فوري. يرجى المحاولة مجدداً.'
          : 'تعذر الوصول إلى خادم فوري حالياً. تحقق من اتصال الإنترنت أو بيانات التاجر.',
    });
  }
});

// Public booking status polling (safe non-secret projection)
app.get('/api/fawry/booking/:merchantRefNum', (req: Request, res: Response) => {
  const merchantRefNum = cleanText(req.params.merchantRefNum, 80);
  const store = loadStore();
  const booking = store.bookings.find((b) => b.merchantRefNum === merchantRefNum);
  if (!booking) {
    res.status(404).json({ error: 'لم يتم العثور على الحجز.' });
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
      paidAt: booking.paidAt,
    },
  });
});

// --- Official Fawry Webhook Endpoint ---
app.post('/api/fawry/webhook', (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown>;
  const fawryRefNumber = cleanText(body?.fawryRefNumber, 80);
  const merchantRefNumber = cleanText(body?.merchantRefNumber || body?.merchantRefNum, 80);
  const orderStatus = cleanText(body?.orderStatus, 40).toUpperCase();
  const paymentMethod = cleanText(body?.paymentMethod, 40);
  const paymentRefrenceNumber = cleanText(body?.paymentRefrenceNumber, 80);
  const receivedSignature = cleanText(body?.messageSignature, 160);
  const paymentAmount = Number(body?.paymentAmount ?? 0).toFixed(2);
  const orderAmount = Number(body?.orderAmount ?? 0).toFixed(2);

  if (!merchantRefNumber || !fawryRefNumber || !receivedSignature) {
    res.status(400).json({ error: 'بيانات Webhook غير مكتملة.' });
    return;
  }

  const store = loadStore();
  const booking = store.bookings.find(
    (b) => b.merchantRefNum === merchantRefNumber || b.fawryRefNumber === fawryRefNumber
  );
  if (!booking) {
    res.status(404).json({ error: 'الحجز غير موجود.' });
    return;
  }

  const merchant = store.merchants[booking.merchantId];
  if (!merchant || !merchant.encryptedFawry) {
    res.status(401).json({ error: 'بيانات التاجر غير مهيأة.' });
    return;
  }

  let creds: FawryCredentialsPlain;
  try {
    creds = decryptFawryCredentials(merchant.encryptedFawry);
  } catch {
    res.status(500).json({ error: 'تعذر التحقق من توقيع التاجر.' });
    return;
  }

  // Official Fawry Webhook Signature verification
  const expectedSignature = sha256Hex(
    `${fawryRefNumber}${merchantRefNumber}${paymentAmount}${orderAmount}${orderStatus}${paymentMethod}${paymentRefrenceNumber}${creds.secretKey}`
  );

  if (!safeEqualHex(expectedSignature, receivedSignature)) {
    res.status(401).json({ error: 'توقيع Webhook غير صالح.' });
    return;
  }

  const now = new Date().toISOString();
  if (orderStatus === 'PAID') {
    booking.status = 'confirmed';
    booking.paidAt = now;
  } else if (orderStatus === 'EXPIRED') {
    booking.status = 'expired';
  } else if (orderStatus === 'CANCELLED' || orderStatus === 'CANCELED') {
    booking.status = 'cancelled';
  } else if (orderStatus === 'FAILED') {
    booking.status = 'failed';
  }
  booking.paymentMethod = paymentMethod || booking.paymentMethod;
  booking.fawryRefNumber = fawryRefNumber;
  booking.updatedAt = now;
  saveStore(store);

  res.json({ ok: true, status: booking.status });
});

// --- Licensing & Super Admin System (Hashed Keys, Device Binding & Audit Log) ---
type LicenseDuration = '1m' | '3m' | '1y' | 'lifetime';
type LicenseStatus = 'unused' | 'active' | 'expired' | 'revoked';

interface ActivatedDevice {
  deviceId: string;
  activatedAt: string;
  lastSeenAt: string;
}

interface LicenseRecord {
  id: string;
  keyHash: string;
  keyMasked: string;
  merchantName: string;
  merchantPhone: string;
  boundDeviceId: string; // Optional pre-bound device ID
  maxDevices: number;
  activatedDevices: ActivatedDevice[];
  duration: LicenseDuration;
  expiresAt: string | null; // null = lifetime
  revoked: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

interface ActivationLogEntry {
  id: string;
  timestamp: string;
  deviceId: string;
  keyMasked: string;
  result: 'success' | 'rejected';
  reason: string;
  merchantName?: string;
}

interface LicenseStore {
  adminSalt: string;
  adminHash: string;
  licenses: LicenseRecord[];
  logs: ActivationLogEntry[];
}

const LICENSE_STORE_PATH = path.resolve(DATA_DIR, 'licenses_store.json');

function loadLicenseStore(): LicenseStore {
  try {
    ensureStorePathSafe();
    if (!LICENSE_STORE_PATH.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Invalid license store path');
    }
    if (!fs.existsSync(LICENSE_STORE_PATH)) {
      return { adminSalt: '', adminHash: '', licenses: [], logs: [] };
    }
    const raw = fs.readFileSync(LICENSE_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LicenseStore>;
    return {
      adminSalt: typeof parsed.adminSalt === 'string' ? parsed.adminSalt : '',
      adminHash: typeof parsed.adminHash === 'string' ? parsed.adminHash : '',
      licenses: Array.isArray(parsed.licenses) ? parsed.licenses : [],
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
    };
  } catch {
    return { adminSalt: '', adminHash: '', licenses: [], logs: [] };
  }
}

function saveLicenseStore(store: LicenseStore): void {
  ensureStorePathSafe();
  if (!LICENSE_STORE_PATH.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid license store path');
  }
  const tmpPath = path.resolve(DATA_DIR, `licenses_store.${process.pid}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, LICENSE_STORE_PATH);
}

function normalizeLicenseKey(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function hashLicenseKey(raw: string): string {
  const norm = normalizeLicenseKey(raw);
  return crypto.createHmac('sha256', LICENSE_HMAC_SECRET).update(norm).digest('hex');
}

function generateReadableLicenseKey(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const group = () => {
    let s = '';
    const bytes = crypto.randomBytes(4);
    for (let i = 0; i < 4; i++) {
      s += alphabet[bytes[i] % alphabet.length];
    }
    return s;
  };
  return `LIC-${group()}-${group()}-${group()}`;
}

function maskLicenseKey(raw: string): string {
  const clean = normalizeLicenseKey(raw);
  const last4 = clean.slice(-4);
  return `LIC-••••-••••-${last4}`;
}

function addDurationToISO(baseIso: string, duration: LicenseDuration): string | null {
  if (duration === 'lifetime') return null;
  const dt = new Date(baseIso);
  if (Number.isNaN(dt.getTime())) return null;
  if (duration === '1m') dt.setUTCMonth(dt.getUTCMonth() + 1);
  else if (duration === '3m') dt.setUTCMonth(dt.getUTCMonth() + 3);
  else if (duration === '1y') dt.setUTCFullYear(dt.getUTCFullYear() + 1);
  return dt.toISOString();
}

function computeLicenseStatus(lic: LicenseRecord): LicenseStatus {
  if (lic.revoked) return 'revoked';
  if (lic.expiresAt && new Date(lic.expiresAt).getTime() < Date.now()) return 'expired';
  if (lic.activatedDevices.length === 0) return 'unused';
  return 'active';
}

function sanitizeLicenseForAdmin(lic: LicenseRecord) {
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
    updatedAt: lic.updatedAt,
  };
}

function signAdminToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ role: 'super_admin', exp: Date.now() + 1000 * 60 * 60 * 12 }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return false;
    const [payload, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(payload)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'super_admin' && Boolean(parsed.exp && parsed.exp >= Date.now());
  } catch {
    return false;
  }
}

function requireSuperAdmin(req: Request, res: Response, next: NextFunction): void {
  const header = String(req.headers.authorization || '');
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'مطلوب تسجيل دخول المشرف العام (Super Admin).' });
    return;
  }
  const token = header.slice(7).trim();
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: 'انتهت صلاحية جلسة المشرف العام.' });
    return;
  }
  next();
}

function appendActivationLog(
  store: LicenseStore,
  entry: Omit<ActivationLogEntry, 'id' | 'timestamp'>
): void {
  store.logs.unshift({
    id: `log_${crypto.randomBytes(5).toString('hex')}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (store.logs.length > 500) {
    store.logs = store.logs.slice(0, 500);
  }
}

function isValidDeviceId(val: string): boolean {
  return /^DEV-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(val.trim().toUpperCase());
}

// Public: check if Super Admin password is configured (for first-run claim UX)
app.get('/api/super-admin/status', (_req: Request, res: Response) => {
  const store = loadLicenseStore();
  const envConfigured = Boolean(ENV_SUPER_ADMIN_PASSWORD);
  const claimedConfigured = Boolean(store.adminHash && store.adminSalt);
  res.json({
    setupRequired: !envConfigured && !claimedConfigured,
    usingEnvPassword: envConfigured,
    usingEnvLicenseSecret: USING_ENV_LICENSE_SECRET,
  });
});

// One-time bootstrap claim (locks immediately once claimed or when SUPER_ADMIN_PASSWORD env is set)
app.post('/api/super-admin/setup', (req: Request, res: Response) => {
  if (ENV_SUPER_ADMIN_PASSWORD) {
    res.status(403).json({
      error:
        'تم ضبط كلمة مرور المشرف عبر متغيرات البيئة (SUPER_ADMIN_PASSWORD) بالفعل — استخدم صفحة الدخول مباشرة بنفس الكلمة.',
    });
    return;
  }
  const store = loadLicenseStore();
  if (store.adminHash && store.adminSalt) {
    res.status(403).json({ error: 'تم إعداد كلمة مرور المشرف العام مسبقاً. يرجى تسجيل الدخول.' });
    return;
  }
  const password = String(req.body?.password ?? '');
  if (password.trim().length < 6 || password.length > 128) {
    res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.' });
    return;
  }
  const { salt, hash } = hashPassword(password);
  store.adminSalt = salt;
  store.adminHash = hash;
  try {
    saveLicenseStore(store);
  } catch {
    res.status(500).json({
      error:
        'تعذر حفظ كلمة المرور على قرص الاستضافة. أضف المتغير SUPER_ADMIN_PASSWORD في إعدادات الأسرار (Secrets) ثم أعد نشر الموقع.',
    });
    return;
  }

  res.status(201).json({ token: signAdminToken() });
});

function verifyCurrentSuperAdminPassword(password: string): { ok: boolean; error?: string } {
  if (!password) {
    return { ok: false, error: 'يرجى إدخال كلمة المرور الحالية.' };
  }
  if (ENV_SUPER_ADMIN_PASSWORD) {
    const candidate = password.trim();
    const a = Buffer.from(candidate, 'utf8');
    const b = Buffer.from(ENV_SUPER_ADMIN_PASSWORD, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b)
      ? { ok: true }
      : {
          ok: false,
          error:
            'كلمة مرور المشرف العام غير مطابقة للقيمة المضبوطة في إعدادات الأسرار (SUPER_ADMIN_PASSWORD).',
        };
  }
  const store = loadLicenseStore();
  if (!store.adminHash || !store.adminSalt) {
    return { ok: false, error: 'لم يتم تعيين كلمة مرور المشرف العام بعد.' };
  }
  return verifyPassword(password, store.adminSalt, store.adminHash)
    ? { ok: true }
    : { ok: false, error: 'كلمة مرور المشرف العام غير صحيحة.' };
}

app.post('/api/super-admin/login', (req: Request, res: Response) => {
  const password = String(req.body?.password ?? '');
  const check = verifyCurrentSuperAdminPassword(password);
  if (!check.ok) {
    res.status(401).json({ error: check.error || 'كلمة مرور المشرف العام غير صحيحة.' });
    return;
  }
  res.json({ token: signAdminToken() });
});

// Super Admin: Security Settings status (never exposes plaintext secrets)
app.get('/api/super-admin/security-settings', requireSuperAdmin, (_req: Request, res: Response) => {
  const store = loadLicenseStore();
  res.json({
    usingEnvPassword: Boolean(ENV_SUPER_ADMIN_PASSWORD),
    hasCustomPassword: Boolean(store.adminHash && store.adminSalt),
    usingEnvEncryptionKey: USING_ENV_ENCRYPTION_KEY,
    usingEnvLicenseSecret: USING_ENV_LICENSE_SECRET,
    totalLicenses: store.licenses.length,
    totalMerchants: Object.keys(loadStore().merchants).length,
  });
});

// Super Admin: Change Admin Password
app.put('/api/super-admin/security-settings/password', requireSuperAdmin, (req: Request, res: Response) => {
  if (ENV_SUPER_ADMIN_PASSWORD) {
    res.status(409).json({
      error:
        'تم ضبط SUPER_ADMIN_PASSWORD حالياً داخل إعدادات الأسرار (Secrets) في البيئة، ولذلك يجب تعديله أو حذفه من هناك أولاً.',
    });
    return;
  }
  const currentPassword = String(req.body?.currentPassword ?? '');
  const newPassword = String(req.body?.newPassword ?? '');

  const check = verifyCurrentSuperAdminPassword(currentPassword);
  if (!check.ok) {
    res.status(401).json({ error: check.error || 'كلمة المرور الحالية غير صحيحة.' });
    return;
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل.' });
    return;
  }

  const store = loadLicenseStore();
  const { salt, hash } = hashPassword(newPassword);
  store.adminSalt = salt;
  store.adminHash = hash;
  saveLicenseStore(store);

  res.json({ ok: true, message: 'تم تغيير كلمة مرور المشرف العام بنجاح.' });
});

// Super Admin: Rotate Fawry AES-256-GCM encryption key & re-encrypt existing merchant blobs atomically
app.put('/api/super-admin/security-settings/fawry-key', requireSuperAdmin, (req: Request, res: Response) => {
  const currentPassword = String(req.body?.currentPassword ?? '');
  const newKeyRaw = String(req.body?.newKey ?? '').trim();

  const check = verifyCurrentSuperAdminPassword(currentPassword);
  if (!check.ok) {
    res.status(401).json({ error: check.error || 'كلمة المرور الحالية غير صحيحة.' });
    return;
  }
  if (newKeyRaw.length < 16 || newKeyRaw.length > 256) {
    res.status(400).json({ error: 'مفتاح تشفير فوري يجب أن يكون 16 حرفاً على الأقل.' });
    return;
  }

  const newDerivedKey = crypto.createHash('sha256').update(newKeyRaw).digest();
  const fawryStore = loadStore();
  let reEncryptedCount = 0;

  try {
    for (const merchant of Object.values(fawryStore.merchants)) {
      if (!merchant.encryptedFawry) continue;
      const plain = decryptFawryCredentials(merchant.encryptedFawry);
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', newDerivedKey, iv);
      const enc = Buffer.concat([cipher.update(JSON.stringify(plain), 'utf8'), cipher.final()]);
      const tag = cipher.getAuthTag();
      merchant.encryptedFawry = {
        iv: iv.toString('base64'),
        tag: tag.toString('base64'),
        data: enc.toString('base64'),
      };
      merchant.updatedAt = new Date().toISOString();
      reEncryptedCount += 1;
    }
    saveStore(fawryStore);
    ENCRYPTION_KEY = newDerivedKey;
    USING_ENV_ENCRYPTION_KEY = false;
  } catch {
    res.status(500).json({
      error: 'تعذر إعادة تشفير بيانات بعض التجار بالمفتاح السابق. لم يتم تغيير المفتاح.',
    });
    return;
  }

  res.json({
    ok: true,
    reEncryptedCount,
    message: `تم تحديث مفتاح تشفير فوري وإعادة تشفير بيانات ${reEncryptedCount} تاجر بنجاح. احتفظ بنفس القيمة في FAWRY_ENCRYPTION_KEY في الأسرار لضمان ثباتها عند إعادة تشغيل الخادم.`,
  });
});

// Super Admin: Rotate License HMAC secret (requires explicit confirmation if licenses exist)
app.put('/api/super-admin/security-settings/license-secret', requireSuperAdmin, (req: Request, res: Response) => {
  const currentPassword = String(req.body?.currentPassword ?? '');
  const newSecretRaw = String(req.body?.newSecret ?? '').trim();
  const confirmInvalidate = Boolean(req.body?.confirmInvalidate);

  const check = verifyCurrentSuperAdminPassword(currentPassword);
  if (!check.ok) {
    res.status(401).json({ error: check.error || 'كلمة المرور الحالية غير صحيحة.' });
    return;
  }
  if (newSecretRaw.length < 16 || newSecretRaw.length > 256) {
    res.status(400).json({ error: 'مفتاح تشفير التراخيص يجب أن يكون 16 حرفاً على الأقل.' });
    return;
  }

  const licStore = loadLicenseStore();
  if (licStore.licenses.length > 0 && !confirmInvalidate) {
    res.status(409).json({
      error: 'يوجد أكواد تفعيل حالية. يجب تأكيد أنك تدرك أن تغيير هذا المفتاح سيوقف الأكواد السابقة.',
    });
    return;
  }

  LICENSE_HMAC_SECRET = newSecretRaw;
  USING_ENV_LICENSE_SECRET = false;

  res.json({
    ok: true,
    message:
      'تم تحديث مفتاح تشفير التراخيص للجلسة الحالية. احتفظ بنفس القيمة في LICENSE_HMAC_SECRET في الأسرار لضمان ثباتها عند إعادة تشغيل الخادم.',
  });
});

// Super Admin: list all licenses and audit logs
app.get('/api/super-admin/licenses', requireSuperAdmin, (_req: Request, res: Response) => {
  const store = loadLicenseStore();
  res.json({
    licenses: store.licenses.map(sanitizeLicenseForAdmin),
    logs: store.logs,
    usingEnvLicenseSecret: USING_ENV_LICENSE_SECRET,
  });
});

// Super Admin: generate new device-bound license key (returns plaintext ONCE only)
app.post('/api/super-admin/licenses', requireSuperAdmin, (req: Request, res: Response) => {
  const merchantName = cleanText(req.body?.merchantName, 140);
  const merchantPhone = cleanText(req.body?.merchantPhone, 32);
  const boundDeviceId = cleanText(req.body?.boundDeviceId, 32).toUpperCase();
  const durationRaw = cleanText(req.body?.duration, 20);
  const duration: LicenseDuration =
    durationRaw === '1m' || durationRaw === '3m' || durationRaw === '1y' || durationRaw === 'lifetime'
      ? durationRaw
      : '1m';
  const maxDevicesRaw = Math.round(Number(req.body?.maxDevices ?? 1));
  const maxDevices = Number.isFinite(maxDevicesRaw) ? Math.min(20, Math.max(1, maxDevicesRaw)) : 1;
  const notes = cleanText(req.body?.notes, 300);

  if (!merchantName) {
    res.status(400).json({ error: 'يرجى إدخال اسم المحل أو التاجر.' });
    return;
  }
  if (boundDeviceId && !isValidDeviceId(boundDeviceId)) {
    res.status(400).json({
      error: 'صيغة الـ Device ID غير صحيحة. يجب أن تكون مثل: DEV-XXXX-XXXX-XXXX',
    });
    return;
  }

  const rawKey = generateReadableLicenseKey();
  const now = new Date().toISOString();
  const expiresAt = addDurationToISO(now, duration);

  const lic: LicenseRecord = {
    id: `lic_${crypto.randomBytes(6).toString('hex')}`,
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
    updatedAt: now,
  };

  const store = loadLicenseStore();
  store.licenses.unshift(lic);
  saveLicenseStore(store);

  res.status(201).json({
    plainKeyOnce: rawKey,
    license: sanitizeLicenseForAdmin(lic),
  });
});

// Super Admin: revoke or restore a license immediately
app.post('/api/super-admin/licenses/:id/revoke', requireSuperAdmin, (req: Request, res: Response) => {
  const id = cleanText(req.params.id, 80);
  const store = loadLicenseStore();
  const lic = store.licenses.find((l) => l.id === id);
  if (!lic) {
    res.status(404).json({ error: 'الترخيص غير موجود.' });
    return;
  }
  lic.revoked = true;
  lic.updatedAt = new Date().toISOString();
  saveLicenseStore(store);
  res.json({ license: sanitizeLicenseForAdmin(lic) });
});

app.post('/api/super-admin/licenses/:id/restore', requireSuperAdmin, (req: Request, res: Response) => {
  const id = cleanText(req.params.id, 80);
  const store = loadLicenseStore();
  const lic = store.licenses.find((l) => l.id === id);
  if (!lic) {
    res.status(404).json({ error: 'الترخيص غير موجود.' });
    return;
  }
  lic.revoked = false;
  lic.updatedAt = new Date().toISOString();
  saveLicenseStore(store);
  res.json({ license: sanitizeLicenseForAdmin(lic) });
});

// Super Admin: extend an existing license
app.post('/api/super-admin/licenses/:id/extend', requireSuperAdmin, (req: Request, res: Response) => {
  const id = cleanText(req.params.id, 80);
  const durationRaw = cleanText(req.body?.duration, 20);
  const duration: LicenseDuration =
    durationRaw === '1m' || durationRaw === '3m' || durationRaw === '1y' || durationRaw === 'lifetime'
      ? durationRaw
      : '1m';

  const store = loadLicenseStore();
  const lic = store.licenses.find((l) => l.id === id);
  if (!lic) {
    res.status(404).json({ error: 'الترخيص غير موجود.' });
    return;
  }

  const now = Date.now();
  const baseDate =
    lic.expiresAt && new Date(lic.expiresAt).getTime() > now
      ? lic.expiresAt
      : new Date(now).toISOString();

  lic.duration = duration;
  lic.expiresAt = addDurationToISO(baseDate, duration);
  lic.updatedAt = new Date().toISOString();
  saveLicenseStore(store);

  res.json({ license: sanitizeLicenseForAdmin(lic) });
});

app.delete('/api/super-admin/licenses/:id', requireSuperAdmin, (req: Request, res: Response) => {
  const id = cleanText(req.params.id, 80);
  const store = loadLicenseStore();
  store.licenses = store.licenses.filter((l) => l.id !== id);
  saveLicenseStore(store);
  res.json({ ok: true });
});

// Public: Activate system on a specific device
app.post('/api/license/activate', (req: Request, res: Response) => {
  const rawKey = cleanText(req.body?.licenseKey, 80);
  const deviceId = cleanText(req.body?.deviceId, 32).toUpperCase();

  const store = loadLicenseStore();
  if (!isValidDeviceId(deviceId)) {
    appendActivationLog(store, {
      deviceId: deviceId || 'INVALID',
      keyMasked: maskLicenseKey(rawKey),
      result: 'rejected',
      reason: 'بصمة جهاز غير صالحة',
    });
    saveLicenseStore(store);
    res.status(400).json({ error: 'بصمة الجهاز غير صالحة.' });
    return;
  }

  if (!rawKey) {
    res.status(400).json({ error: 'يرجى إدخال كود التفعيل.' });
    return;
  }

  const keyHash = hashLicenseKey(rawKey);
  const lic = store.licenses.find((l) => safeEqualHex(l.keyHash, keyHash));

  if (!lic) {
    appendActivationLog(store, {
      deviceId,
      keyMasked: maskLicenseKey(rawKey),
      result: 'rejected',
      reason: 'كود التفعيل غير صحيح أو غير موجود',
    });
    saveLicenseStore(store);
    res.status(401).json({ error: 'كود التفعيل غير صحيح. تأكد من إدخال الكود بدقة.' });
    return;
  }

  if (lic.revoked) {
    appendActivationLog(store, {
      deviceId,
      keyMasked: lic.keyMasked,
      merchantName: lic.merchantName,
      result: 'rejected',
      reason: 'الكود ملغي من المشرف العام',
    });
    saveLicenseStore(store);
    res.status(403).json({ error: 'تم إلغاء كود التفعيل هذا من الإدارة. يرجى التواصل للحصول على كود جديد.' });
    return;
  }

  if (lic.expiresAt && new Date(lic.expiresAt).getTime() < Date.now()) {
    appendActivationLog(store, {
      deviceId,
      keyMasked: lic.keyMasked,
      merchantName: lic.merchantName,
      result: 'rejected',
      reason: 'انتهت مدة صلاحية الكود',
    });
    saveLicenseStore(store);
    res.status(403).json({ error: 'انتهت مدة صلاحية كود التفعيل. يرجى تجديد الاشتراك.' });
    return;
  }

  if (lic.boundDeviceId && lic.boundDeviceId !== deviceId) {
    appendActivationLog(store, {
      deviceId,
      keyMasked: lic.keyMasked,
      merchantName: lic.merchantName,
      result: 'rejected',
      reason: 'الكود مخصص لجهاز آخر',
    });
    saveLicenseStore(store);
    res.status(403).json({
      error: 'هذا الكود مربوط بجهاز آخر ولا يمكن تفعيله على هذا الجهاز.',
    });
    return;
  }

  const now = new Date().toISOString();
  const alreadyOnDevice = lic.activatedDevices.find((d) => d.deviceId === deviceId);
  if (alreadyOnDevice) {
    alreadyOnDevice.lastSeenAt = now;
  } else {
    if (lic.activatedDevices.length >= lic.maxDevices) {
      appendActivationLog(store, {
        deviceId,
        keyMasked: lic.keyMasked,
        merchantName: lic.merchantName,
        result: 'rejected',
        reason: `تجاوز الحد الأقصى للأجهزة (${lic.maxDevices})`,
      });
      saveLicenseStore(store);
      res.status(403).json({
        error: `تم استخدام هذا الكود بالفعل على الحد الأقصى المسموح من الأجهزة (${lic.maxDevices}).`,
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
    result: 'success',
    reason: 'تم التفعيل بنجاح',
  });
  saveLicenseStore(store);

  res.json({
    valid: true,
    license: {
      merchantName: lic.merchantName,
      duration: lic.duration,
      expiresAt: lic.expiresAt,
      keyMasked: lic.keyMasked,
    },
  });
});

// Public: Periodic heartbeat verification (locks app automatically if revoked/expired/moved)
app.post('/api/license/verify', (req: Request, res: Response) => {
  const deviceId = cleanText(req.body?.deviceId, 32).toUpperCase();
  if (!isValidDeviceId(deviceId)) {
    res.json({ valid: false, reason: 'invalid_device' });
    return;
  }

  const store = loadLicenseStore();
  const match = store.licenses.find((l) =>
    l.activatedDevices.some((d) => d.deviceId === deviceId)
  );

  if (!match) {
    res.json({ valid: false, reason: 'not_activated' });
    return;
  }

  if (match.revoked) {
    res.json({
      valid: false,
      reason: 'revoked',
      message: 'تم إلغاء ترخيص هذا الجهاز من الإدارة. يرجى إدخال كود تفعيل جديد.',
    });
    return;
  }

  if (match.expiresAt && new Date(match.expiresAt).getTime() < Date.now()) {
    res.json({
      valid: false,
      reason: 'expired',
      message: 'انتهت مدة الترخيص لهذا الجهاز. يرجى التجديد وإدخال كود تفعيل جديد.',
    });
    return;
  }

  // Update lastSeen quietly without failing verification on read-only containers
  const devEntry = match.activatedDevices.find((d) => d.deviceId === deviceId);
  if (devEntry) {
    devEntry.lastSeenAt = new Date().toISOString();
    try {
      saveLicenseStore(store);
    } catch {
      // ignore non-critical heartbeat write errors
    }
  }

  res.json({
    valid: true,
    license: {
      merchantName: match.merchantName,
      duration: match.duration,
      expiresAt: match.expiresAt,
      keyMasked: match.keyMasked,
    },
  });
});

// Ensure unknown /api routes always return JSON instead of SPA index.html
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'المسار غير موجود.' });
});

// JSON error handler for API routes (e.g., malformed JSON or read-only storage)
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (req.path.startsWith('/api/')) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'EROFS' || code === 'EACCES' || code === 'EPERM') {
      res.status(500).json({
        error:
          'تعذر الحفظ على قرص الاستضافة. يُنصح بضبط المفاتيح في إعدادات الأسرار (Secrets).',
      });
      return;
    }
    res.status(500).json({ error: 'حدث خطأ غير متوقع في الخادم.' });
    return;
  }
  next(err);
});

// --- Vite Middleware in Dev / Static dist in Prod ---
async function start() {
  const distDir = path.resolve(__dirname, 'dist');
  const distIndex = path.resolve(distDir, 'index.html');
  const useStatic = IS_PROD || fs.existsSync(distIndex);

  if (!useStatic) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void start();
