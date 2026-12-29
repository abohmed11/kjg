import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Lock, LogOut, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';

interface MerchantService {
  id: string;
  name: string;
  price: number;
  description: string;
}

interface MerchantPrivateProfile {
  merchantId: string;
  email: string;
  businessName: string;
  fawryEnvironment: 'sandbox' | 'production';
  fawryConfigured: boolean;
  fawryMerchantCodeMasked: string;
  fawryApiKeyMasked: string;
  fawryUsernameMasked: string;
  hasSecretKey: boolean;
  usingEnvEncryptionKey: boolean;
  services: MerchantService[];
  updatedAt: string;
}

interface MerchantBooking {
  id: string;
  merchantRefNum: string;
  fawryRefNumber: string;
  serviceName: string;
  amount: number;
  currency: string;
  bookingDate: string;
  bookingTime: string;
  customerName: string;
  customerPhone: string;
  status: 'pending_payment' | 'confirmed' | 'expired' | 'cancelled' | 'failed';
  environment: 'sandbox' | 'production';
  isSandboxSimulated?: boolean;
  paidAt?: string;
  createdAt: string;
}

const BOOKING_STATUS_LABELS: Record<MerchantBooking['status'], string> = {
  pending_payment: 'بانتظار الدفع (pending_payment)',
  confirmed: 'مؤكد (confirmed)',
  expired: 'منتهي الصلاحية',
  cancelled: 'ملغي',
  failed: 'فشل الدفع',
};

interface FawrySettingsViewProps {
  token: string | null;
  onTokenChange: (token: string | null) => void;
}

export function FawrySettingsView({ token, onTokenChange }: FawrySettingsViewProps) {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [regBusinessName, setRegBusinessName] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [merchant, setMerchant] = useState<MerchantPrivateProfile | null>(null);
  const [bookings, setBookings] = useState<MerchantBooking[]>([]);
  const [loadingProfile, setLoadingProfile] = useState(false);

  // Fawry Credentials Form (never pre-populated with plaintext secrets)
  const [businessName, setBusinessName] = useState('');
  const [fawryEnvironment, setFawryEnvironment] = useState<'sandbox' | 'production'>('sandbox');
  const [merchantCode, setMerchantCode] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [username, setUsername] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [savingCreds, setSavingCreds] = useState(false);
  const [credsMessage, setCredsMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Services form
  const [servicesDraft, setServicesDraft] = useState<MerchantService[]>([]);
  const [savingServices, setSavingServices] = useState(false);
  const [servicesMessage, setServicesMessage] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const webhookUrl = `${window.location.origin}/api/fawry/webhook`;

  const loadMerchantData = useCallback(async (activeToken: string) => {
    setLoadingProfile(true);
    try {
      const [profRes, bkRes] = await Promise.all([
        fetch('/api/merchant/profile', {
          headers: { Authorization: `Bearer ${activeToken}` },
        }),
        fetch('/api/merchant/bookings', {
          headers: { Authorization: `Bearer ${activeToken}` },
        }),
      ]);
      if (profRes.status === 401) {
        onTokenChange(null);
        setMerchant(null);
        return;
      }
      const profData = (await profRes.json()) as { merchant?: MerchantPrivateProfile };
      const bkData = (await bkRes.json()) as { bookings?: MerchantBooking[] };
      if (profData.merchant) {
        setMerchant(profData.merchant);
        setBusinessName(profData.merchant.businessName);
        setFawryEnvironment(profData.merchant.fawryEnvironment);
        setServicesDraft(profData.merchant.services);
      }
      if (Array.isArray(bkData.bookings)) {
        setBookings(bkData.bookings);
      }
    } finally {
      setLoadingProfile(false);
    }
  }, [onTokenChange]);

  useEffect(() => {
    if (!token) {
      setMerchant(null);
      setBookings([]);
      return;
    }
    void loadMerchantData(token);
  }, [token, loadMerchantData]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const endpoint = authMode === 'register' ? '/api/merchant/register' : '/api/merchant/login';
      const body =
        authMode === 'register'
          ? { email, password, businessName: regBusinessName }
          : { email, password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'تعذر تسجيل الدخول.');
        return;
      }
      onTokenChange(data.token);
      setPassword('');
    } catch {
      setAuthError('تعذر الاتصال بالخادم.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSaveFawry = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSavingCreds(true);
    setCredsMessage(null);
    try {
      const res = await fetch('/api/merchant/fawry-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          businessName,
          fawryEnvironment,
          merchantCode,
          apiKey,
          username,
          secretKey,
        }),
      });
      const data = (await res.json()) as { merchant?: MerchantPrivateProfile; error?: string };
      if (!res.ok || !data.merchant) {
        setCredsMessage({ type: 'err', text: data.error || 'تعذر حفظ إعدادات فوري.' });
        return;
      }
      setMerchant(data.merchant);
      // Clear secret fields from UI state after saving
      setMerchantCode('');
      setApiKey('');
      setUsername('');
      setSecretKey('');
      setCredsMessage({ type: 'ok', text: 'تم تشفير وحفظ بيانات فوري الخاصة بك بنجاح.' });
    } catch {
      setCredsMessage({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setSavingCreds(false);
    }
  };

  const handleSaveServices = async () => {
    if (!token) return;
    setSavingServices(true);
    setServicesMessage(null);
    try {
      const res = await fetch('/api/merchant/services', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ services: servicesDraft }),
      });
      const data = (await res.json()) as { merchant?: MerchantPrivateProfile; error?: string };
      if (!res.ok || !data.merchant) {
        setServicesMessage(data.error || 'تعذر حفظ الخدمات.');
        return;
      }
      setMerchant(data.merchant);
      setServicesDraft(data.merchant.services);
      setServicesMessage('تم تحديث قائمة الخدمات.');
    } finally {
      setSavingServices(false);
    }
  };

  const handleSimulatePaid = async (merchantRefNum: string) => {
    if (!token) return;
    const res = await fetch(`/api/merchant/bookings/${encodeURIComponent(merchantRefNum)}/simulate-paid`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await loadMerchantData(token);
    }
  };

  const copyWebhook = () => {
    void navigator.clipboard.writeText(webhookUrl);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2000);
  };

  if (!token) {
    return (
      <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-md overflow-hidden mt-4">
        <div className="px-6 py-4 bg-[#0F2744] text-white flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-sky-300" />
          <div>
            <h2 className="text-sm font-bold">إعدادات فوري الخاصة بكل تاجر</h2>
            <p className="text-[11px] text-slate-300">
              حساب معزول ومشفر لكل صاحب خدمة — لا يرى أي تاجر بيانات الآخر
            </p>
          </div>
        </div>

        <div className="p-6">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md mb-5">
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setAuthError(null);
              }}
              className={`flex-1 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                authMode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              إنشاء حساب تاجر جديد
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthError(null);
              }}
              className={`flex-1 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                authMode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              تسجيل دخول تاجر
            </button>
          </div>

          {authError && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {authMode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  اسم المنشأة / صاحب الخدمة *
                </label>
                <input
                  type="text"
                  required
                  value={regBusinessName}
                  onChange={(e) => setRegBusinessName(e.target.value)}
                  placeholder="مثال: شركة النيل لتأجير الحاويات"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                البريد الإلكتروني للتاجر *
              </label>
              <input
                type="email"
                dir="ltr"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="merchant@company.com"
                className="w-full px-3 py-2 text-sm font-mono text-right border border-slate-300 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                كلمة المرور *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="6 أحرف على الأقل"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2.5 bg-[#0F2744] text-white text-sm font-semibold rounded-md hover:bg-[#17385F] disabled:opacity-60 cursor-pointer"
            >
              {authLoading
                ? 'جاري المعالجة...'
                : authMode === 'register'
                ? 'إنشاء حساب التاجر وفتح إعدادات فوري'
                : 'دخول إلى إعدادات فوري'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Merchant Header Strip */}
      <div className="bg-white border border-slate-200 rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-bold text-slate-900">
            {merchant?.businessName || 'حساب التاجر'}
          </div>
          <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
            <span className="font-mono">{merchant?.email}</span>
            <span aria-hidden="true">·</span>
            <span>
              حالة فوري:{' '}
              <strong className={merchant?.fawryConfigured ? 'text-emerald-700' : 'text-amber-700'}>
                {merchant?.fawryConfigured ? 'مربوط ومشفر' : 'غير مكتمل'}
              </strong>
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onTokenChange(null)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          تبديل التاجر / خروج
        </button>
      </div>

      {loadingProfile && !merchant ? (
        <div className="bg-white border border-slate-200 rounded-md p-8 text-center text-xs text-slate-500">
          جاري تحميل بيانات التاجر...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Encrypted Fawry Credentials Form */}
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#0F2744] text-white flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold">
                <ShieldCheck className="w-4 h-4 text-emerald-300" />
                بيانات ربط فوري (مشفرة AES-256)
              </div>
              <span className="text-[11px] text-slate-200">
                {fawryEnvironment === 'production' ? 'تشغيل فعلي' : 'بيئة اختبار'}
              </span>
            </div>

            <form onSubmit={handleSaveFawry} className="p-5 space-y-4">
              {!merchant?.usingEnvEncryptionKey && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-900 leading-relaxed">
                  ملاحظة تشغيل: يرجى ضبط المتغير <span className="font-mono">FAWRY_ENCRYPTION_KEY</span> في إعدادات البيئة قبل النشر النهائي لضمان بقاء المفاتيح المشفرة بعد إعادة تشغيل الخادم.
                </div>
              )}

              {credsMessage && (
                <div
                  className={`p-3 rounded text-xs border ${
                    credsMessage.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {credsMessage.text}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    اسم المنشأة (يظهر للعميل)
                  </label>
                  <input
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    بيئة التشغيل
                  </label>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
                    <button
                      type="button"
                      onClick={() => setFawryEnvironment('sandbox')}
                      className={`flex-1 py-1.5 text-xs font-semibold rounded cursor-pointer ${
                        fawryEnvironment === 'sandbox'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      Sandbox (اختبار)
                    </button>
                    <button
                      type="button"
                      onClick={() => setFawryEnvironment('production')}
                      className={`flex-1 py-1.5 text-xs font-semibold rounded cursor-pointer ${
                        fawryEnvironment === 'production'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      Production (فعلي)
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fawry Merchant Code *
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={merchantCode}
                    onChange={(e) => setMerchantCode(e.target.value)}
                    placeholder={
                      merchant?.fawryMerchantCodeMasked
                        ? `محفوظ (${merchant.fawryMerchantCodeMasked})`
                        : 'أدخل Merchant Code'
                    }
                    className="w-full px-3 py-2 text-xs font-mono text-right border border-slate-300 rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fawry API Key
                  </label>
                  <input
                    type="password"
                    dir="ltr"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={
                      merchant?.fawryApiKeyMasked
                        ? `محفوظ (${merchant.fawryApiKeyMasked})`
                        : 'أدخل API Key'
                    }
                    className="w-full px-3 py-2 text-xs font-mono text-right border border-slate-300 rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fawry Username
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={
                      merchant?.fawryUsernameMasked
                        ? `محفوظ (${merchant.fawryUsernameMasked})`
                        : 'أدخل Username'
                    }
                    className="w-full px-3 py-2 text-xs font-mono text-right border border-slate-300 rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fawry Password / Secret Key *
                  </label>
                  <input
                    type="password"
                    dir="ltr"
                    value={secretKey}
                    onChange={(e) => setSecretKey(e.target.value)}
                    placeholder={
                      merchant?.hasSecretKey ? 'محفوظ ومشفر (اتركه للإبقاء)' : 'أدخل Secret Key'
                    }
                    className="w-full px-3 py-2 text-xs font-mono text-right border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingCreds}
                className="w-full py-2.5 bg-[#0F2744] text-white text-xs font-semibold rounded-md hover:bg-[#17385F] disabled:opacity-60 cursor-pointer"
              >
                {savingCreds ? 'جاري التشفير والحفظ...' : 'تشفير وحفظ بيانات فوري'}
              </button>

              {/* Webhook URL Box */}
              <div className="pt-3 border-t border-slate-200">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  رابط Webhook الخاص بتأكيد الدفع من فوري:
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    dir="ltr"
                    value={webhookUrl}
                    className="flex-1 px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-md text-slate-700"
                  />
                  <button
                    type="button"
                    onClick={copyWebhook}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 cursor-pointer whitespace-nowrap"
                  >
                    {copiedWebhook ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedWebhook ? 'تم النسخ' : 'نسخ'}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                  عندما يرسل فوري تأكيد الدفع لهذا الرابط، يتحقق النظام من التوقيع الرقمي (SHA-256) باستخدام المفتاح السري الخاص بك ويُحدّث الحجز تلقائياً إلى <span className="font-mono">confirmed</span>.
                </p>
              </div>
            </form>
          </div>

          {/* Merchant Services Catalog */}
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 bg-slate-800 text-white flex items-center justify-between">
              <div className="text-sm font-bold">خدمات التاجر المتاحة للحجز والدفع</div>
              <button
                type="button"
                onClick={() =>
                  setServicesDraft((prev) => [
                    ...prev,
                    { id: `srv_${Date.now()}`, name: '', price: 450, description: '' },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-semibold bg-white/15 hover:bg-white/25 px-2.5 py-1 rounded cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                إضافة خدمة
              </button>
            </div>

            <div className="p-5 space-y-3 flex-1">
              {servicesMessage && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800">
                  {servicesMessage}
                </div>
              )}

              {servicesDraft.map((srv, idx) => (
                <div key={srv.id} className="border border-slate-200 rounded-md p-3 space-y-2 bg-slate-50/50">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={srv.name}
                      onChange={(e) => {
                        const copy = [...servicesDraft];
                        copy[idx] = { ...copy[idx], name: e.target.value };
                        setServicesDraft(copy);
                      }}
                      placeholder="اسم الخدمة"
                      className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                    />
                    <input
                      type="number"
                      min={1}
                      value={srv.price}
                      onChange={(e) => {
                        const copy = [...servicesDraft];
                        copy[idx] = { ...copy[idx], price: Number(e.target.value) };
                        setServicesDraft(copy);
                      }}
                      placeholder="السعر"
                      className="w-24 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                    />
                    <span className="text-[11px] text-slate-500">ج.م</span>
                    <button
                      type="button"
                      onClick={() => setServicesDraft((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                      title="حذف"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={srv.description}
                    onChange={(e) => {
                      const copy = [...servicesDraft];
                      copy[idx] = { ...copy[idx], description: e.target.value };
                      setServicesDraft(copy);
                    }}
                    placeholder="وصف مختصر للخدمة"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                  />
                </div>
              ))}

              <button
                type="button"
                onClick={() => void handleSaveServices()}
                disabled={savingServices}
                className="w-full py-2 bg-slate-800 text-white text-xs font-semibold rounded-md hover:bg-slate-900 disabled:opacity-60 cursor-pointer"
              >
                {savingServices ? 'جاري الحفظ...' : 'حفظ قائمة الخدمات'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Merchant Fawry Bookings Table */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <h3 className="text-sm font-bold text-slate-900">
            حجوزات فوري الخاصة بك ({bookings.length})
          </h3>
          <button
            type="button"
            onClick={() => token && void loadMerchantData(token)}
            className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-slate-700 border border-slate-300 rounded bg-white hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            تحديث
          </button>
        </div>

        {bookings.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            لا توجد عمليات دفع عبر فوري لهذا التاجر بعد.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse whitespace-nowrap">
              <thead>
                <tr className="bg-[#0F2744] text-white">
                  <th className="px-3 py-2.5 text-center border-l border-white/15">الرقم المرجعي لفوري</th>
                  <th className="px-3 py-2.5 text-right border-l border-white/15">العميل</th>
                  <th className="px-3 py-2.5 text-center border-l border-white/15">الجوال</th>
                  <th className="px-3 py-2.5 text-right border-l border-white/15">الخدمة</th>
                  <th className="px-3 py-2.5 text-center border-l border-white/15">الموعد</th>
                  <th className="px-3 py-2.5 text-center border-l border-white/15">المبلغ</th>
                  <th className="px-3 py-2.5 text-center border-l border-white/15">الحالة</th>
                  <th className="px-3 py-2.5 text-center">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {bookings.map((bk) => (
                  <tr key={bk.id}>
                    <td className="px-3 py-2.5 text-center font-mono font-bold text-[#0F2744] border-l border-slate-200">
                      {bk.fawryRefNumber}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-900 border-l border-slate-200">
                      {bk.customerName}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono num-ltr text-slate-700 border-l border-slate-200">
                      {bk.customerPhone}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-800 border-l border-slate-200">
                      {bk.serviceName}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono num-ltr text-slate-600 border-l border-slate-200">
                      {bk.bookingDate} · {bk.bookingTime}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono font-semibold border-l border-slate-200">
                      {bk.amount.toFixed(2)} {bk.currency}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-center font-semibold border-l border-slate-200 ${
                        bk.status === 'confirmed'
                          ? 'text-emerald-700'
                          : bk.status === 'pending_payment'
                          ? 'text-amber-700'
                          : 'text-red-700'
                      }`}
                    >
                      {BOOKING_STATUS_LABELS[bk.status]}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {bk.status === 'pending_payment' && bk.environment === 'sandbox' ? (
                        <button
                          type="button"
                          onClick={() => void handleSimulatePaid(bk.merchantRefNum)}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-700 text-white rounded hover:bg-emerald-800 cursor-pointer"
                        >
                          محاكاة دفع (اختبار)
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
