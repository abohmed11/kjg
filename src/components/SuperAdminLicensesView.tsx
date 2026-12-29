import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { SecuritySettingsPanel } from './SecuritySettingsPanel';
import { parseJsonSafe } from '../utils/http';

type LicenseDuration = '1m' | '3m' | '1y' | 'lifetime';
type LicenseStatus = 'unused' | 'active' | 'expired' | 'revoked';

interface ActivatedDevice {
  deviceId: string;
  activatedAt: string;
  lastSeenAt: string;
}

interface AdminLicenseItem {
  id: string;
  keyMasked: string;
  merchantName: string;
  merchantPhone: string;
  boundDeviceId: string;
  maxDevices: number;
  activatedDevices: ActivatedDevice[];
  duration: LicenseDuration;
  expiresAt: string | null;
  revoked: boolean;
  status: LicenseStatus;
  notes: string;
  createdAt: string;
}

interface ActivationLogItem {
  id: string;
  timestamp: string;
  deviceId: string;
  keyMasked: string;
  result: 'success' | 'rejected';
  reason: string;
  merchantName?: string;
}

const DURATION_LABELS: Record<LicenseDuration, string> = {
  '1m': 'شهر',
  '3m': '3 شهور',
  '1y': 'سنة',
  lifetime: 'مدى الحياة',
};

const STATUS_LABELS: Record<LicenseStatus, string> = {
  unused: 'غير مستخدم',
  active: 'مستخدم / فعال',
  expired: 'منتهي',
  revoked: 'ملغي',
};

interface SuperAdminLicensesViewProps {
  currentDeviceId: string;
  adminToken: string | null;
  onAdminTokenChange: (token: string | null) => void;
  onBack?: () => void;
  standalone?: boolean;
}

export function SuperAdminLicensesView({
  currentDeviceId,
  adminToken,
  onAdminTokenChange,
  onBack,
  standalone = false,
}: SuperAdminLicensesViewProps) {
  const [setupRequired, setSetupRequired] = useState(false);
  const [usingEnvPassword, setUsingEnvPassword] = useState(false);
  const [usingEnvLicenseSecret, setUsingEnvLicenseSecret] = useState(true);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [licenses, setLicenses] = useState<AdminLicenseItem[]>([]);
  const [logs, setLogs] = useState<ActivationLogItem[]>([]);
  const [viewTab, setViewTab] = useState<'licenses' | 'logs' | 'security'>('licenses');
  const [loadingList, setLoadingList] = useState(false);

  // Generate form
  const [merchantName, setMerchantName] = useState('');
  const [merchantPhone, setMerchantPhone] = useState('');
  const [boundDeviceId, setBoundDeviceId] = useState('');
  const [duration, setDuration] = useState<LicenseDuration>('1m');
  const [maxDevices, setMaxDevices] = useState(1);
  const [notes, setNotes] = useState('');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [newlyGenerated, setNewlyGenerated] = useState<{
    key: string;
    merchantName: string;
    boundDeviceId: string;
    duration: LicenseDuration;
  } | null>(null);
  const [copiedNewKey, setCopiedNewKey] = useState(false);

  const [extendTargetId, setExtendTargetId] = useState<string | null>(null);
  const [extendDuration, setExtendDuration] = useState<LicenseDuration>('1m');

  const checkAdminStatus = useCallback(async () => {
    setCheckingStatus(true);
    setStatusError(null);
    try {
      const res = await fetch('/api/super-admin/status');
      const parsed = await parseJsonSafe<{
        setupRequired?: boolean;
        usingEnvPassword?: boolean;
        usingEnvLicenseSecret?: boolean;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data) {
        setStatusError(
          parsed.rawError ||
            parsed.data?.error ||
            'تعذر الاتصال بخادم التحقق. تأكد من تشغيل الخادم ثم أعد المحاولة.'
        );
        return;
      }
      setSetupRequired(Boolean(parsed.data.setupRequired));
      setUsingEnvPassword(Boolean(parsed.data.usingEnvPassword));
      setUsingEnvLicenseSecret(Boolean(parsed.data.usingEnvLicenseSecret));
    } catch {
      setStatusError('تعذر الاتصال بخادم التحقق. تحقق من الإنترنت وأعد المحاولة.');
    } finally {
      setCheckingStatus(false);
    }
  }, []);

  useEffect(() => {
    void checkAdminStatus();
  }, [checkAdminStatus]);

  const loadLicenses = useCallback(
    async (tok: string) => {
      setLoadingList(true);
      try {
        const res = await fetch('/api/super-admin/licenses', {
          headers: { Authorization: `Bearer ${tok}` },
        });
        if (res.status === 401) {
          onAdminTokenChange(null);
          return;
        }
        const parsed = await parseJsonSafe<{
          licenses?: AdminLicenseItem[];
          logs?: ActivationLogItem[];
          usingEnvLicenseSecret?: boolean;
          error?: string;
        }>(res);
        if (!parsed.ok || !parsed.data) {
          setFormError(parsed.rawError || parsed.data?.error || 'تعذر تحميل قائمة التراخيص.');
          return;
        }
        setLicenses(Array.isArray(parsed.data.licenses) ? parsed.data.licenses : []);
        setLogs(Array.isArray(parsed.data.logs) ? parsed.data.logs : []);
        if (typeof parsed.data.usingEnvLicenseSecret === 'boolean') {
          setUsingEnvLicenseSecret(parsed.data.usingEnvLicenseSecret);
        }
      } catch {
        setFormError('تعذر الاتصال بالخادم أثناء تحميل التراخيص.');
      } finally {
        setLoadingList(false);
      }
    },
    [onAdminTokenChange]
  );

  useEffect(() => {
    if (!adminToken) return;
    void loadLicenses(adminToken);
  }, [adminToken, loadLicenses]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const endpoint = setupRequired ? '/api/super-admin/setup' : '/api/super-admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const parsed = await parseJsonSafe<{ token?: string; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.token) {
        if (setupRequired && res.status === 403) {
          await checkAdminStatus();
        }
        setAuthError(parsed.data?.error || parsed.rawError || 'تعذر تسجيل الدخول.');
        return;
      }
      setSetupRequired(false);
      setPassword('');
      setShowPassword(false);
      onAdminTokenChange(parsed.data.token);
    } catch {
      setAuthError('تعذر الاتصال بخادم تسجيل الدخول. تحقق من الإنترنت وأعد المحاولة.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCreateLicense = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setCreating(true);
    setFormError(null);
    setNewlyGenerated(null);
    try {
      const res = await fetch('/api/super-admin/licenses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          merchantName,
          merchantPhone,
          boundDeviceId,
          duration,
          maxDevices: Number(maxDevices) || 1,
          notes,
        }),
      });
      const parsed = await parseJsonSafe<{
        plainKeyOnce?: string;
        license?: AdminLicenseItem;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.plainKeyOnce || !parsed.data?.license) {
        setFormError(parsed.data?.error || parsed.rawError || 'تعذر توليد كود التفعيل.');
        return;
      }
      setNewlyGenerated({
        key: parsed.data.plainKeyOnce,
        merchantName: parsed.data.license.merchantName,
        boundDeviceId: parsed.data.license.boundDeviceId,
        duration: parsed.data.license.duration,
      });
      setMerchantName('');
      setMerchantPhone('');
      setBoundDeviceId('');
      setNotes('');
      await loadLicenses(adminToken);
    } catch {
      setFormError('تعذر الاتصال بالخادم لتوليد كود التفعيل.');
    } finally {
      setCreating(false);
    }
  };

  const handleRevokeToggle = async (lic: AdminLicenseItem) => {
    if (!adminToken) return;
    const action = lic.revoked ? 'restore' : 'revoke';
    const res = await fetch(`/api/super-admin/licenses/${encodeURIComponent(lic.id)}/${action}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (res.ok) await loadLicenses(adminToken);
  };

  const handleExtend = async (id: string) => {
    if (!adminToken) return;
    const res = await fetch(`/api/super-admin/licenses/${encodeURIComponent(id)}/extend`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ duration: extendDuration }),
    });
    if (res.ok) {
      setExtendTargetId(null);
      await loadLicenses(adminToken);
    }
  };

  const handleDelete = async (id: string) => {
    if (!adminToken) return;
    const res = await fetch(`/api/super-admin/licenses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (res.ok) await loadLicenses(adminToken);
  };

  const copyNewKey = () => {
    if (!newlyGenerated) return;
    void navigator.clipboard.writeText(newlyGenerated.key);
    setCopiedNewKey(true);
    setTimeout(() => setCopiedNewKey(false), 2000);
  };

  const wrapperClass = standalone
    ? 'min-h-screen bg-[#F4F6F9] p-5 lg:p-8'
    : '';

  if (!adminToken) {
    return (
      <div className={wrapperClass} dir="rtl">
        <div className="max-w-md mx-auto bg-white border border-slate-200 rounded-lg overflow-hidden mt-8 shadow-sm">
          <div className="px-6 py-4 bg-[#0F2744] text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-sky-300" />
              <h2 className="text-sm font-bold">لوحة تحكم Super Admin — التراخيص</h2>
            </div>
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="text-xs text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                رجوع
              </button>
            )}
          </div>

          <div className="p-6 space-y-4">
            {checkingStatus ? (
              <div className="text-center text-xs text-slate-500 py-6">جاري التحقق...</div>
            ) : statusError ? (
              <div className="space-y-3">
                <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700 leading-relaxed">
                  {statusError}
                </div>
                <button
                  type="button"
                  onClick={() => void checkAdminStatus()}
                  className="w-full py-2.5 bg-[#0F2744] text-white text-xs font-semibold rounded-md hover:bg-[#17385F] cursor-pointer"
                >
                  إعادة المحاولة
                </button>
              </div>
            ) : (
              <>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {setupRequired
                    ? 'إعداد لأول مرة: اختر كلمة مرور المشرف العام الخاصة بك وحدك لتأمين لوحة توليد وإدارة أكواد التفعيل.'
                    : usingEnvPassword
                    ? 'كلمة مرور المشرف العام مضبوطة عبر إعدادات الأسرار (SUPER_ADMIN_PASSWORD). أدخل نفس الكلمة بالضبط للدخول.'
                    : 'أدخل كلمة مرور المشرف العام للوصول إلى لوحة إدارة وتوليد أكواد التفعيل.'}
                </p>

                {authError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700 leading-relaxed">
                    {authError}
                  </div>
                )}

                <form onSubmit={handleAuthSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {setupRequired ? 'كلمة المرور الجديدة للمشرف العام' : 'كلمة مرور المشرف العام'}
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        dir="ltr"
                        required
                        minLength={setupRequired ? 6 : undefined}
                        autoComplete={setupRequired ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={setupRequired ? '6 أحرف على الأقل' : 'أدخل كلمة مرور المشرف'}
                        className="w-full pl-9 pr-3 py-2 text-sm text-right border border-slate-300 rounded-md"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        title={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full py-2.5 bg-[#0F2744] text-white text-sm font-semibold rounded-md hover:bg-[#17385F] disabled:opacity-60 cursor-pointer"
                  >
                    {authLoading
                      ? 'جاري التحقق...'
                      : setupRequired
                      ? 'حفظ كلمة المرور والدخول للوحة التحكم'
                      : 'دخول المشرف العام'}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={wrapperClass} dir="rtl">
      <div className="max-w-[1400px] mx-auto space-y-5">
        {/* Top Bar */}
        <div className="bg-white border border-slate-200 rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                رجوع للنظام
              </button>
            )}
            <div>
              <h1 className="text-base font-bold text-slate-900">
                لوحة تحكم Super Admin — إدارة التراخيص
              </h1>
              <p className="text-xs text-slate-500">
                الأكواد محفوظة بتجزئة مشفرة (HMAC-SHA256) ومربوطة ببصمة الجهاز
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadLicenses(adminToken)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              تحديث
            </button>
            <button
              type="button"
              onClick={() => onAdminTokenChange(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 bg-red-50 rounded-md hover:bg-red-100 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              خروج المشرف
            </button>
          </div>
        </div>

        {!usingEnvLicenseSecret && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>
              يُنصح بضبط المتغير <span className="font-mono">LICENSE_HMAC_SECRET</span> و <span className="font-mono">SUPER_ADMIN_PASSWORD</span> في إعدادات الأسرار قبل النشر النهائي لضمان ثبات التحقق من الأكواد بعد إعادة تشغيل الخادم.
            </span>
          </div>
        )}

        {/* Generate New License Form */}
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-5 py-3 bg-[#0F2744] text-white text-sm font-bold flex items-center gap-2">
            <Plus className="w-4 h-4 text-sky-300" />
            توليد كود تفعيل جديد (License Key)
          </div>

          <form onSubmit={handleCreateLicense} className="p-5 space-y-4">
            {formError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  اسم المحل / التاجر *
                </label>
                <input
                  type="text"
                  required
                  value={merchantName}
                  onChange={(e) => setMerchantName(e.target.value)}
                  placeholder="مثال: شركة الأمل للحاويات"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  رقم موبايل التاجر
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={merchantPhone}
                  onChange={(e) => setMerchantPhone(e.target.value)}
                  placeholder="01012345678"
                  className="w-full px-3 py-2 text-xs font-mono text-right border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Device ID (ربط بجهاز معين)
                </label>
                <div className="flex gap-1">
                  <input
                    type="text"
                    dir="ltr"
                    value={boundDeviceId}
                    onChange={(e) => setBoundDeviceId(e.target.value.toUpperCase())}
                    placeholder="DEV-XXXX-XXXX-XXXX"
                    className="flex-1 min-w-0 px-2.5 py-2 text-xs font-mono text-right border border-slate-300 rounded-md"
                  />
                  {currentDeviceId && (
                    <button
                      type="button"
                      onClick={() => setBoundDeviceId(currentDeviceId)}
                      title="استخدام Device ID هذا الجهاز"
                      className="px-2 py-2 text-[10px] font-semibold bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 cursor-pointer shrink-0"
                    >
                      جهازي
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  مدة التفعيل
                </label>
                <select
                  value={duration}
                  onChange={(e) => setDuration(e.target.value as LicenseDuration)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="1m">شهر</option>
                  <option value="3m">3 شهور</option>
                  <option value="1y">سنة</option>
                  <option value="lifetime">مدى الحياة</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  عدد الأجهزة المسموحة
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={maxDevices}
                  onChange={(e) => setMaxDevices(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ملاحظات اختيارية (مثل: رقم الاتفاق أو طريقة الدفع)"
                className="flex-1 min-w-[240px] px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#0F2744] text-white text-xs font-semibold rounded-md hover:bg-[#17385F] disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <KeyRound className="w-4 h-4" />
                {creating ? 'جاري التوليد...' : 'توليد كود التفعيل'}
              </button>
            </div>

            {/* One-Time Key Reveal */}
            {newlyGenerated && (
              <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-md space-y-2">
                <div className="text-xs font-bold text-emerald-900">
                  تم توليد كود التفعيل بنجاح (انسخه الآن — لن يظهر كنص صريح مرة أخرى لأنه محفوظ مشفراً):
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-xl font-bold text-[#0F2744] tracking-wider num-ltr bg-white border border-emerald-300 px-4 py-1.5 rounded select-all">
                    {newlyGenerated.key}
                  </span>
                  <button
                    type="button"
                    onClick={copyNewKey}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-md hover:bg-emerald-800 cursor-pointer"
                  >
                    {copiedNewKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedNewKey ? 'تم النسخ' : 'نسخ الكود'}
                  </button>
                </div>
                <div className="text-[11px] text-emerald-800">
                  التاجر: <strong>{newlyGenerated.merchantName}</strong> · المدة:{' '}
                  <strong>{DURATION_LABELS[newlyGenerated.duration]}</strong>
                  {newlyGenerated.boundDeviceId && (
                    <>
                      {' '}
                      · مربوط بالجهاز:{' '}
                      <strong className="font-mono num-ltr">{newlyGenerated.boundDeviceId}</strong>
                    </>
                  )}
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Switch between Licenses & Audit Logs */}
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="p-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
            <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md">
              <button
                type="button"
                onClick={() => setViewTab('licenses')}
                className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer ${
                  viewTab === 'licenses' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                الأكواد المتولدة ({licenses.length})
              </button>
              <button
                type="button"
                onClick={() => setViewTab('logs')}
                className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer ${
                  viewTab === 'logs' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                سجل محاولات التفعيل ({logs.length})
              </button>
              <button
                type="button"
                onClick={() => setViewTab('security')}
                className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer ${
                  viewTab === 'security' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                إعدادات الأمان والمفاتيح
              </button>
            </div>
          </div>

          {viewTab === 'security' ? (
            <SecuritySettingsPanel adminToken={adminToken} />
          ) : loadingList ? (
            <div className="py-10 text-center text-xs text-slate-500">جاري التحميل...</div>
          ) : viewTab === 'licenses' ? (
            licenses.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                لا توجد أكواد تفعيل متولدة بعد.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse whitespace-nowrap">
                  <thead>
                    <tr className="bg-[#0F2744] text-white">
                      <th className="px-3 py-2.5 text-center border-l border-white/15">الكود</th>
                      <th className="px-3 py-2.5 text-right border-l border-white/15">المحل / التاجر</th>
                      <th className="px-3 py-2.5 text-center border-l border-white/15">الجوال</th>
                      <th className="px-3 py-2.5 text-center border-l border-white/15">المدة / الانتهاء</th>
                      <th className="px-3 py-2.5 text-center border-l border-white/15">الأجهزة</th>
                      <th className="px-3 py-2.5 text-center border-l border-white/15">Device ID</th>
                      <th className="px-3 py-2.5 text-center border-l border-white/15">الحالة</th>
                      <th className="px-3 py-2.5 text-center">تحكم</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {licenses.map((lic) => (
                      <tr key={lic.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 text-center font-mono text-slate-800 border-l border-slate-200 num-ltr">
                          {lic.keyMasked}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-900 border-l border-slate-200">
                          {lic.merchantName}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono num-ltr text-slate-600 border-l border-slate-200">
                          {lic.merchantPhone || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-center border-l border-slate-200">
                          <div>{DURATION_LABELS[lic.duration]}</div>
                          <div className="font-mono text-[10px] text-slate-500 num-ltr">
                            {lic.expiresAt ? lic.expiresAt.slice(0, 10) : 'دائم'}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                          {lic.activatedDevices.length} / {lic.maxDevices}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono text-[11px] text-slate-600 border-l border-slate-200 num-ltr">
                          {lic.boundDeviceId ||
                            lic.activatedDevices[0]?.deviceId ||
                            'أي جهاز (أول تفعيل)'}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-center font-bold border-l border-slate-200 ${
                            lic.status === 'active'
                              ? 'text-emerald-700'
                              : lic.status === 'unused'
                              ? 'text-sky-800'
                              : lic.status === 'expired'
                              ? 'text-amber-700'
                              : 'text-red-700'
                          }`}
                        >
                          {STATUS_LABELS[lic.status]}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            {extendTargetId === lic.id ? (
                              <>
                                <select
                                  value={extendDuration}
                                  onChange={(e) => setExtendDuration(e.target.value as LicenseDuration)}
                                  className="px-1.5 py-1 text-[11px] border border-slate-300 rounded bg-white"
                                >
                                  <option value="1m">شهر</option>
                                  <option value="3m">3 شهور</option>
                                  <option value="1y">سنة</option>
                                  <option value="lifetime">مدى الحياة</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() => void handleExtend(lic.id)}
                                  className="px-2 py-1 text-[11px] font-semibold bg-sky-800 text-white rounded cursor-pointer"
                                >
                                  تأكيد
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setExtendTargetId(lic.id)}
                                className="px-2 py-1 text-[11px] font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded hover:bg-sky-100 cursor-pointer"
                              >
                                تمديد
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => void handleRevokeToggle(lic)}
                              className={`px-2 py-1 text-[11px] font-semibold rounded border cursor-pointer ${
                                lic.revoked
                                  ? 'text-emerald-800 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                                  : 'text-red-700 bg-red-50 border-red-200 hover:bg-red-100'
                              }`}
                            >
                              {lic.revoked ? 'إعادة تفعيل' : 'إلغاء فوري'}
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleDelete(lic.id)}
                              title="حذف"
                              className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : logs.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              لا توجد محاولات تفعيل مسجلة بعد.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-slate-800 text-white">
                    <th className="px-3 py-2.5 text-center border-l border-white/15">الوقت والتاريخ</th>
                    <th className="px-3 py-2.5 text-center border-l border-white/15">Device ID</th>
                    <th className="px-3 py-2.5 text-center border-l border-white/15">الكود</th>
                    <th className="px-3 py-2.5 text-right border-l border-white/15">التاجر</th>
                    <th className="px-3 py-2.5 text-center border-l border-white/15">النتيجة</th>
                    <th className="px-3 py-2.5 text-right">السبب</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-3 py-2 text-center font-mono num-ltr text-slate-600 border-l border-slate-200">
                        {log.timestamp.replace('T', ' ').slice(0, 19)}
                      </td>
                      <td className="px-3 py-2 text-center font-mono num-ltr text-slate-900 border-l border-slate-200">
                        {log.deviceId}
                      </td>
                      <td className="px-3 py-2 text-center font-mono num-ltr text-slate-700 border-l border-slate-200">
                        {log.keyMasked}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-800 border-l border-slate-200">
                        {log.merchantName || '—'}
                      </td>
                      <td
                        className={`px-3 py-2 text-center font-bold border-l border-slate-200 ${
                          log.result === 'success' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {log.result === 'success' ? 'ناجح' : 'مرفوض'}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-700">{log.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
