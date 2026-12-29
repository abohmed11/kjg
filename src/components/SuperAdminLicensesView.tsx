import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  MailCheck,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  createCloudLicense,
  deleteCloudLicense,
  extendCloudLicense,
  listLicensesAndLogs,
  setCloudLicenseRevoked,
  SUPER_ADMIN_EMAIL,
  type ActivationLogItem,
  type AdminLicenseItem,
  type LicenseDuration,
  type LicenseStatus,
} from '../services/licenseService';
import { SecuritySettingsPanel } from './SecuritySettingsPanel';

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
  onBack?: () => void;
  standalone?: boolean;
}

export function SuperAdminLicensesView({
  currentDeviceId,
  onBack,
  standalone = false,
}: SuperAdminLicensesViewProps) {
  const [authReady, setAuthReady] = useState(false);
  const [adminUser, setAdminUser] = useState<User | null>(null);
  const [unverifiedUser, setUnverifiedUser] = useState<User | null>(null);
  const [emailInput, setEmailInput] = useState(SUPER_ADMIN_EMAIL);
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [licenses, setLicenses] = useState<AdminLicenseItem[]>([]);
  const [logs, setLogs] = useState<ActivationLogItem[]>([]);
  const [viewTab, setViewTab] = useState<'licenses' | 'logs' | 'security'>('licenses');
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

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

  const isAuthorizedAdmin = (user: User | null): boolean => {
    if (!user || !user.emailVerified || !user.email) return false;
    return user.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user && isAuthorizedAdmin(user)) {
        setAdminUser(user);
        setUnverifiedUser(null);
        setAuthError(null);
      } else if (
        user &&
        user.email &&
        user.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase() &&
        !user.emailVerified
      ) {
        setAdminUser(null);
        setUnverifiedUser(user);
      } else {
        setAdminUser(null);
        setUnverifiedUser(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadLicenses = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const data = await listLicensesAndLogs();
      setLicenses(data.licenses);
      setLogs(data.logs);
    } catch {
      setListError('تعذر تحميل التراخيص من قاعدة البيانات السحابية. تحقق من الاتصال وحاول مجدداً.');
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    if (!adminUser) return;
    void loadLicenses();
  }, [adminUser, loadLicenses]);

  const handleEmailSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setVerificationSent(false);
    setAuthLoading(true);
    try {
      const cleanEmail = emailInput.trim();
      if (!cleanEmail || !passwordInput) {
        setAuthError('يرجى إدخال البريد الإلكتروني وكلمة المرور.');
        return;
      }
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, passwordInput);
      const emailMatches =
        cred.user.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
      if (!emailMatches) {
        const wrongEmail = cred.user.email || 'حساب غير معروف';
        await signOut(auth);
        setAdminUser(null);
        setUnverifiedUser(null);
        setAuthError(
          `الحساب (${wrongEmail}) غير مخوّل كمشرف عام. استخدم حسابك المعتمد.`
        );
        return;
      }
      if (!cred.user.emailVerified) {
        setUnverifiedUser(cred.user);
        try {
          await sendEmailVerification(cred.user);
          setVerificationSent(true);
        } catch {
          // user can retry via resend button
        }
        return;
      }
      setPasswordInput('');
      setShowPassword(false);
      setUnverifiedUser(null);
      setAdminUser(cred.user);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'تسجيل الدخول بالبريد وكلمة المرور غير مفعّل بعد في Firebase. فعّل Email/Password من لوحة Firebase أولاً.'
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setAuthError(
          'البريد الإلكتروني أو كلمة المرور غير صحيحة (تأكد من إنشاء المستخدم داخل تبويب Users في Firebase).'
        );
      } else if (code === 'auth/too-many-requests') {
        setAuthError('محاولات كثيرة متتالية. انتظر دقائق ثم حاول مجدداً.');
      } else {
        setAuthError(
          code
            ? `تعذر تسجيل الدخول (${code}). حاول مجدداً.`
            : 'تعذر تسجيل الدخول. حاول مجدداً.'
        );
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedUser) return;
    setAuthLoading(true);
    setAuthError(null);
    try {
      await sendEmailVerification(unverifiedUser);
      setVerificationSent(true);
    } catch {
      setAuthError('تعذر إرسال رابط التأكيد الآن. انتظر قليلاً وحاول مجدداً.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRefreshVerification = async () => {
    if (!unverifiedUser) return;
    setAuthLoading(true);
    setAuthError(null);
    try {
      await unverifiedUser.reload();
      if (auth.currentUser && isAuthorizedAdmin(auth.currentUser)) {
        await auth.currentUser.getIdToken(true);
        setUnverifiedUser(null);
        setAdminUser(auth.currentUser);
      } else {
        setAuthError('لم يتم تأكيد البريد الإلكتروني بعد. افتح الرابط المرسل لبريدك ثم حاول مجدداً.');
      }
    } catch {
      setAuthError('تعذر تحديث حالة التحقق.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (!isAuthorizedAdmin(cred.user)) {
        const wrongEmail = cred.user.email || 'حساب غير معروف';
        await signOut(auth);
        setAdminUser(null);
        setAuthError(
          `تم اختيار الحساب (${wrongEmail}) وهو غير مخوّل كمشرف عام. اضغط الزر مجدداً واختر حسابك المعتمد.`
        );
        return;
      }
      setUnverifiedUser(null);
      setAdminUser(cred.user);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('تم إغلاق نافذة تسجيل الدخول قبل الإكمال.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('المتصفح منع نافذة تسجيل الدخول. اسمح بالنوافذ المنبثقة ثم حاول مجدداً.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `النطاق (${window.location.hostname}) غير مضاف بعد في إعدادات Firebase Auth (Authorized Domains). يمكنك الدخول بالبريد وكلمة المرور بالأعلى بدون إضافة النطاق.`
        );
      } else {
        setAuthError(
          code
            ? `تعذر تسجيل الدخول بحساب Google (${code}). حاول مجدداً.`
            : 'تعذر تسجيل الدخول بحساب Google. حاول مجدداً.'
        );
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setAdminUser(null);
    setUnverifiedUser(null);
    setLicenses([]);
    setLogs([]);
    setNewlyGenerated(null);
  };

  const handleCreateLicense = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminUser) return;
    setCreating(true);
    setFormError(null);
    setNewlyGenerated(null);
    try {
      const result = await createCloudLicense({
        merchantName,
        merchantPhone,
        boundDeviceId,
        duration,
        maxDevices: Number(maxDevices) || 1,
        notes,
      });
      setNewlyGenerated({
        key: result.plainKeyOnce,
        merchantName: result.license.merchantName,
        boundDeviceId: result.license.boundDeviceId,
        duration: result.license.duration,
      });
      setMerchantName('');
      setMerchantPhone('');
      setBoundDeviceId('');
      setNotes('');
      await loadLicenses();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setFormError(
        msg.startsWith('{') ? 'تعذر حفظ الكود في قاعدة البيانات. تحقق من صلاحيات المشرف.' : msg || 'تعذر توليد كود التفعيل.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleRevokeToggle = async (lic: AdminLicenseItem) => {
    if (!adminUser) return;
    setListError(null);
    try {
      await setCloudLicenseRevoked(lic.keyHash, !lic.revoked);
      await loadLicenses();
    } catch {
      setListError('تعذر تحديث حالة الترخيص. حاول مجدداً.');
    }
  };

  const handleExtend = async (lic: AdminLicenseItem) => {
    if (!adminUser) return;
    setListError(null);
    try {
      await extendCloudLicense(lic, extendDuration);
      setExtendTargetId(null);
      await loadLicenses();
    } catch {
      setListError('تعذر تمديد مدة الترخيص. حاول مجدداً.');
    }
  };

  const handleDelete = async (lic: AdminLicenseItem) => {
    if (!adminUser) return;
    setListError(null);
    try {
      await deleteCloudLicense(lic);
      await loadLicenses();
    } catch {
      setListError('تعذر حذف الترخيص. حاول مجدداً.');
    }
  };

  const copyNewKey = () => {
    if (!newlyGenerated) return;
    void navigator.clipboard.writeText(newlyGenerated.key);
    setCopiedNewKey(true);
    setTimeout(() => setCopiedNewKey(false), 2000);
  };

  const wrapperClass = standalone ? 'min-h-screen bg-[#F4F6F9] p-5 lg:p-8' : '';

  if (!adminUser) {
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
            {!authReady ? (
              <div className="text-center text-xs text-slate-500 py-6">جاري التحقق...</div>
            ) : unverifiedUser ? (
              <div className="space-y-3.5">
                <div className="p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-900 flex items-start gap-2 leading-relaxed">
                  <MailCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                  <span>
                    {verificationSent
                      ? `تم إرسال رابط تأكيد إلى (${unverifiedUser.email}). افتح الرابط في بريدك ثم اضغط زر «تحقق الآن».`
                      : `حسابك (${unverifiedUser.email}) يحتاج تأكيد البريد الإلكتروني مرة واحدة قبل الدخول.`}
                  </span>
                </div>
                {authError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700 leading-relaxed">
                    {authError}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => void handleRefreshVerification()}
                  disabled={authLoading}
                  className="w-full py-2.5 bg-[#0F2744] text-white text-xs font-semibold rounded-md hover:bg-[#17385F] disabled:opacity-60 cursor-pointer"
                >
                  تم التأكيد — تحقق الآن وادخل
                </button>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => void handleResendVerification()}
                    disabled={authLoading}
                    className="text-sky-800 font-semibold hover:underline cursor-pointer"
                  >
                    إعادة إرسال رابط التأكيد
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    تسجيل الخروج
                  </button>
                </div>
              </div>
            ) : (
              <>
                <p className="text-xs text-slate-600 leading-relaxed">
                  سجّل دخولك بالبريد وكلمة المرور لإدارة التراخيص (يعمل على أي رابط مرفوع بدون إضافة النطاق)، أو استخدم حساب Google.
                </p>

                {authError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700 leading-relaxed">
                    {authError}
                  </div>
                )}

                <form onSubmit={handleEmailSignIn} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      البريد الإلكتروني للمشرف
                    </label>
                    <input
                      type="email"
                      dir="ltr"
                      required
                      autoComplete="username"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder={SUPER_ADMIN_EMAIL}
                      className="w-full px-3 py-2 text-sm text-right border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      كلمة المرور
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        dir="ltr"
                        required
                        autoComplete="current-password"
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="أدخل كلمة المرور"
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
                    {authLoading ? 'جاري التحقق...' : 'دخول المشرف العام'}
                  </button>
                </form>

                <div className="relative py-1">
                  <div className="border-t border-slate-200" />
                  <span className="absolute left-1/2 -translate-x-1/2 -top-2 bg-white px-2 text-[11px] text-slate-400">
                    أو
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => void handleGoogleSignIn()}
                  disabled={authLoading}
                  className="w-full py-2 px-4 bg-white text-slate-800 border border-slate-300 text-xs font-semibold rounded-md hover:bg-slate-50 disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4 text-[#0F2744]" />
                  الدخول بحساب Google
                </button>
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
                الأكواد محفوظة بتجزئة مشفرة (SHA-256) ومزامنة لحظياً لإلغاء أو تفعيل أي جهاز فوراً
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadLicenses()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              تحديث
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 bg-red-50 rounded-md hover:bg-red-100 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              خروج المشرف
            </button>
          </div>
        </div>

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

        {/* Switch between Licenses, Audit Logs, and Security Settings */}
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="p-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
            <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md flex-wrap">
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

          {listError && viewTab !== 'security' && (
            <div className="m-4 p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700">
              {listError}
            </div>
          )}

          {viewTab === 'security' ? (
            <SecuritySettingsPanel adminEmail={adminUser.email || ''} />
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
                          {lic.activatedDeviceIds.length} / {lic.maxDevices}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono text-[11px] text-slate-600 border-l border-slate-200 num-ltr">
                          {lic.boundDeviceId ||
                            lic.activatedDeviceIds[0] ||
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
                                  onClick={() => void handleExtend(lic)}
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
                              onClick={() => void handleDelete(lic)}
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
                        {log.timestamp ? log.timestamp.replace('T', ' ').slice(0, 19) : '—'}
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
