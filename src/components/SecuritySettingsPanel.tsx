import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import { parseJsonSafe } from '../utils/http';

interface SecurityStatus {
  usingEnvPassword: boolean;
  hasCustomPassword: boolean;
  usingEnvEncryptionKey: boolean;
  usingEnvLicenseSecret: boolean;
  totalLicenses: number;
  totalMerchants: number;
}

interface SecuritySettingsPanelProps {
  adminEmail: string;
}

function generateStrongSecret(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function SecuritySettingsPanel({ adminEmail }: SecuritySettingsPanelProps) {
  const [backendAvailable, setBackendAvailable] = useState<boolean | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [serverPassword, setServerPassword] = useState('');
  const [setupRequired, setSetupRequired] = useState(false);
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [status, setStatus] = useState<SecurityStatus | null>(null);
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [fkCurrent, setFkCurrent] = useState('');
  const [fkNew, setFkNew] = useState('');
  const [fkSaving, setFkSaving] = useState(false);
  const [fkMsg, setFkMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [fkCopied, setFkCopied] = useState(false);

  const [lsCurrent, setLsCurrent] = useState('');
  const [lsNew, setLsNew] = useState('');
  const [lsConfirm, setLsConfirm] = useState(false);
  const [lsSaving, setLsSaving] = useState(false);
  const [lsMsg, setLsMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [lsCopied, setLsCopied] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await fetch('/api/super-admin/status');
        const parsed = await parseJsonSafe<{ setupRequired?: boolean }>(res);
        if (!active) return;
        if (parsed.ok && parsed.data) {
          setSetupRequired(Boolean(parsed.data.setupRequired));
          setBackendAvailable(true);
        } else {
          setBackendAvailable(false);
        }
      } catch {
        if (active) setBackendAvailable(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const loadStatus = useCallback(async (tok: string) => {
    try {
      const res = await fetch('/api/super-admin/security-settings', {
        headers: { Authorization: `Bearer ${tok}` },
      });
      const parsed = await parseJsonSafe<SecurityStatus>(res);
      if (parsed.ok && parsed.data) {
        setStatus(parsed.data);
      }
    } catch {
      // handled cleanly
    }
  }, []);

  useEffect(() => {
    if (!adminToken) return;
    void loadStatus(adminToken);
  }, [adminToken, loadStatus]);

  const handleServerUnlock = async (e: FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthMsg(null);
    try {
      const endpoint = setupRequired ? '/api/super-admin/setup' : '/api/super-admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: serverPassword }),
      });
      const parsed = await parseJsonSafe<{ token?: string; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.token) {
        setAuthMsg(parsed.data?.error || parsed.rawError || 'تعذر التحقق من كلمة مرور الخادم.');
        return;
      }
      setAdminToken(parsed.data.token);
      setSetupRequired(false);
      setServerPassword('');
    } catch {
      setAuthMsg('تعذر الاتصال بالخادم.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setPwSaving(true);
    setPwMsg(null);
    try {
      const res = await fetch('/api/super-admin/security-settings/password', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ currentPassword: pwCurrent, newPassword: pwNew }),
      });
      const parsed = await parseJsonSafe<{ message?: string; error?: string }>(res);
      if (!parsed.ok) {
        setPwMsg({ type: 'err', text: parsed.data?.error || parsed.rawError || 'تعذر تغيير كلمة المرور.' });
        return;
      }
      setPwMsg({ type: 'ok', text: parsed.data?.message || 'تم تحديث كلمة المرور.' });
      setPwCurrent('');
      setPwNew('');
      await loadStatus(adminToken);
    } catch {
      setPwMsg({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setPwSaving(false);
    }
  };

  const handleRotateFawryKey = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setFkSaving(true);
    setFkMsg(null);
    try {
      const res = await fetch('/api/super-admin/security-settings/fawry-key', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ currentPassword: fkCurrent, newKey: fkNew }),
      });
      const parsed = await parseJsonSafe<{ message?: string; error?: string }>(res);
      if (!parsed.ok) {
        setFkMsg({ type: 'err', text: parsed.data?.error || parsed.rawError || 'تعذر تحديث مفتاح تشفير فوري.' });
        return;
      }
      setFkMsg({ type: 'ok', text: parsed.data?.message || 'تم تحديث مفتاح تشفير فوري.' });
      setFkCurrent('');
      await loadStatus(adminToken);
    } catch {
      setFkMsg({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setFkSaving(false);
    }
  };

  const handleRotateLicenseSecret = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setLsSaving(true);
    setLsMsg(null);
    try {
      const res = await fetch('/api/super-admin/security-settings/license-secret', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          currentPassword: lsCurrent,
          newSecret: lsNew,
          confirmInvalidate: lsConfirm,
        }),
      });
      const parsed = await parseJsonSafe<{ message?: string; error?: string }>(res);
      if (!parsed.ok) {
        setLsMsg({ type: 'err', text: parsed.data?.error || parsed.rawError || 'تعذر تحديث مفتاح تشفير التراخيص.' });
        return;
      }
      setLsMsg({ type: 'ok', text: parsed.data?.message || 'تم تحديث مفتاح تشفير التراخيص.' });
      setLsCurrent('');
      setLsConfirm(false);
      await loadStatus(adminToken);
    } catch {
      setLsMsg({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setLsSaving(false);
    }
  };

  return (
    <div className="p-5 space-y-5">
      {/* Cloud Security Status Card (Always Active) */}
      <div className="border border-emerald-200 bg-emerald-50/70 rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            حماية المشرف العام والتراخيص مفعّلة سحابياً
          </div>
          <p className="text-[11px] text-emerald-800 leading-relaxed">
            تسجيل دخول المشرف العام مربوط بحساب Google الموثّق (<span className="font-mono">{adminEmail}</span>)، وجميع أكواد التفعيل محفوظة بتجزئة SHA-256 داخل قاعدة البيانات السحابية ولا تضيع عند إعادة النشر.
          </p>
        </div>
      </div>

      {/* Optional Server Key Management (only when Node backend is present) */}
      {backendAvailable === null ? (
        <div className="py-4 text-center text-xs text-slate-500">جاري فحص حالة خادم فوري...</div>
      ) : !backendAvailable ? (
        <div className="border border-slate-200 bg-slate-50 rounded-md p-4 text-xs text-slate-600 leading-relaxed">
          هذا الرابط يعمل حالياً بدون خادم Node خلفي؛ لذلك إدارة التراخيص ودخول المشرف العام يعملان مباشرة وبأمان عبر قاعدة البيانات السحابية. إعدادات مفاتيح خادم فوري (<span className="font-mono">FAWRY_ENCRYPTION_KEY</span>) تتوفر تلقائياً عند تشغيل الخادم الخلفي.
        </div>
      ) : !adminToken ? (
        <form onSubmit={handleServerUnlock} className="max-w-md border border-slate-200 rounded-md p-4 space-y-3 bg-slate-50/50">
          <div className="text-xs font-bold text-[#0F2744]">
            إدارة مفاتيح خادم فوري (اختياري)
          </div>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            أدخل كلمة مرور خادم فوري (<span className="font-mono">SUPER_ADMIN_PASSWORD</span>) لفتح أدوات تدوير مفاتيح التشفير على الخادم.
          </p>
          {authMsg && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded text-xs text-red-700">
              {authMsg}
            </div>
          )}
          <input
            type="password"
            required
            dir="ltr"
            value={serverPassword}
            onChange={(e) => setServerPassword(e.target.value)}
            placeholder="كلمة مرور الخادم"
            className="w-full px-3 py-1.5 text-xs text-right bg-white border border-slate-300 rounded"
          />
          <button
            type="submit"
            disabled={authLoading}
            className="px-4 py-1.5 bg-[#0F2744] text-white text-xs font-semibold rounded hover:bg-[#17385F] cursor-pointer disabled:opacity-60"
          >
            {authLoading ? 'جاري التحقق...' : 'فتح إعدادات مفاتيح الخادم'}
          </button>
        </form>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* 1. SUPER_ADMIN_PASSWORD */}
          <form
            onSubmit={handleChangePassword}
            className="border border-slate-200 rounded-md p-4 bg-slate-50/40 flex flex-col justify-between space-y-4"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <div className="flex items-center gap-2 text-xs font-bold text-[#0F2744]">
                  <Lock className="w-4 h-4" />
                  كلمة مرور الخادم
                </div>
                <span className="text-[10px] font-mono text-slate-500">SUPER_ADMIN_PASSWORD</span>
              </div>

              <div className="text-[11px] text-slate-600 leading-relaxed">
                {status?.usingEnvPassword
                  ? 'مضبوطة حالياً في إعدادات الأسرار (Secrets). لتغييرها من هنا احذفها من الأسرار أولاً أو حدّثها مباشرة هناك.'
                  : 'يمكنك تغيير كلمة مرور الخادم في أي وقت مباشرة من هنا.'}
              </div>

              {pwMsg && (
                <div
                  className={`p-2.5 rounded text-xs border ${
                    pwMsg.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {pwMsg.text}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  كلمة المرور الحالية
                </label>
                <input
                  type="password"
                  required
                  disabled={status?.usingEnvPassword}
                  value={pwCurrent}
                  onChange={(e) => setPwCurrent(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  كلمة المرور الجديدة (6 أحرف على الأقل)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  disabled={status?.usingEnvPassword}
                  value={pwNew}
                  onChange={(e) => setPwNew(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded disabled:opacity-50"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={pwSaving || status?.usingEnvPassword}
              className="w-full py-2 bg-[#0F2744] text-white text-xs font-semibold rounded-md hover:bg-[#17385F] disabled:opacity-50 cursor-pointer"
            >
              {pwSaving ? 'جاري التحديث...' : 'تغيير كلمة المرور'}
            </button>
          </form>

          {/* 2. FAWRY_ENCRYPTION_KEY */}
          <form
            onSubmit={handleRotateFawryKey}
            className="border border-slate-200 rounded-md p-4 bg-slate-50/40 flex flex-col justify-between space-y-4"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <div className="flex items-center gap-2 text-xs font-bold text-[#0F2744]">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  مفتاح تشفير بيانات فوري
                </div>
                <span className="text-[10px] font-mono text-slate-500">FAWRY_ENCRYPTION_KEY</span>
              </div>

              <div className="text-[11px] text-slate-600 leading-relaxed">
                عند تغييره، يقوم الخادم تلقائياً بإعادة تشفير بيانات جميع التجار الحاليين ({status?.totalMerchants ?? 0} تاجر).
              </div>

              {fkMsg && (
                <div
                  className={`p-2.5 rounded text-xs border leading-relaxed ${
                    fkMsg.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {fkMsg.text}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  تأكيد كلمة مرور الخادم الحالية
                </label>
                <input
                  type="password"
                  required
                  value={fkCurrent}
                  onChange={(e) => setFkCurrent(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-700">
                    المفتاح الجديد (16 حرفاً فأكثر)
                  </label>
                  <button
                    type="button"
                    onClick={() => setFkNew(generateStrongSecret())}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-800 hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    توليد عشوائي
                  </button>
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    dir="ltr"
                    required
                    minLength={16}
                    value={fkNew}
                    onChange={(e) => setFkNew(e.target.value)}
                    placeholder="أدخل مفتاحاً طويلاً أو اضغط توليد"
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                  />
                  {fkNew && (
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(fkNew);
                        setFkCopied(true);
                        setTimeout(() => setFkCopied(false), 1800);
                      }}
                      className="px-2 py-1.5 bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
                      title="نسخ المفتاح"
                    >
                      {fkCopied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5 text-slate-600" />}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={fkSaving}
              className="w-full py-2 bg-emerald-700 text-white text-xs font-semibold rounded-md hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              {fkSaving ? 'جاري إعادة التشفير...' : 'حفظ وتدوير مفتاح فوري'}
            </button>
          </form>

          {/* 3. LICENSE_HMAC_SECRET */}
          <form
            onSubmit={handleRotateLicenseSecret}
            className="border border-slate-200 rounded-md p-4 bg-slate-50/40 flex flex-col justify-between space-y-4"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <div className="flex items-center gap-2 text-xs font-bold text-[#0F2744]">
                  <KeyRound className="w-4 h-4 text-amber-700" />
                  مفتاح تشفير الخادم
                </div>
                <span className="text-[10px] font-mono text-slate-500">LICENSE_HMAC_SECRET</span>
              </div>

              <div className="text-[11px] text-slate-600 leading-relaxed">
                يُستخدم فقط لمسار الخادم المحلي؛ التراخيص السحابية الجديدة تُشفّر بـ SHA-256 مباشرة في قاعدة البيانات.
              </div>

              {lsMsg && (
                <div
                  className={`p-2.5 rounded text-xs border leading-relaxed ${
                    lsMsg.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {lsMsg.text}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  تأكيد كلمة مرور الخادم الحالية
                </label>
                <input
                  type="password"
                  required
                  value={lsCurrent}
                  onChange={(e) => setLsCurrent(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-700">
                    المفتاح الجديد (16 حرفاً فأكثر)
                  </label>
                  <button
                    type="button"
                    onClick={() => setLsNew(generateStrongSecret())}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-800 hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    توليد عشوائي
                  </button>
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    dir="ltr"
                    required
                    minLength={16}
                    value={lsNew}
                    onChange={(e) => setLsNew(e.target.value)}
                    placeholder="أدخل مفتاحاً طويلاً أو اضغط توليد"
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                  />
                  {lsNew && (
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(lsNew);
                        setLsCopied(true);
                        setTimeout(() => setLsCopied(false), 1800);
                      }}
                      className="px-2 py-1.5 bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
                      title="نسخ المفتاح"
                    >
                      {lsCopied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5 text-slate-600" />}
                    </button>
                  )}
                </div>
              </div>

              {(status?.totalLicenses ?? 0) > 0 && (
                <label className="flex items-start gap-2 text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded p-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lsConfirm}
                    onChange={(e) => setLsConfirm(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>أوافق على أن تغيير المفتاح سيوقف الأكواد الصادرة سابقاً بالمفتاح القديم</span>
                </label>
              )}
            </div>

            <button
              type="submit"
              disabled={lsSaving || ((status?.totalLicenses ?? 0) > 0 && !lsConfirm)}
              className="w-full py-2 bg-amber-700 text-white text-xs font-semibold rounded-md hover:bg-amber-800 disabled:opacity-50 cursor-pointer"
            >
              {lsSaving ? 'جاري التحديث...' : 'تحديث مفتاح الخادم'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
