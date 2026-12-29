import { useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, Lock, Shield } from 'lucide-react';

interface ActivationLockScreenProps {
  deviceId: string;
  lockReason?: string | null;
  onActivate: (licenseKey: string) => Promise<{ ok: boolean; error?: string }>;
  onOpenSuperAdmin: () => void;
}

export function ActivationLockScreen({
  deviceId,
  lockReason,
  onActivate,
  onOpenSuperAdmin,
}: ActivationLockScreenProps) {
  const [licenseKey, setLicenseKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(lockReason || null);
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard.writeText(deviceId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!licenseKey.trim()) {
      setError('يرجى إدخال كود التفعيل.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await onActivate(licenseKey.trim());
      if (!result.ok) {
        setError(result.error || 'تعذر تفعيل النظام.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(
    `السلام عليكم، أرجو إصدار كود تفعيل للنظام.\nDevice ID: ${deviceId}`
  )}`;

  return (
    <div className="min-h-screen bg-[#0F2744] flex items-center justify-center p-5" dir="rtl">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xl">
        {/* Header */}
        <div className="px-6 py-5 bg-[#132F52] text-white flex items-center gap-3 border-b border-white/10">
          <div className="w-10 h-10 rounded-md bg-white/10 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <h1 className="text-lg font-bold">النظام مقفول — يلزم التفعيل</h1>
            <p className="text-xs text-slate-300 mt-0.5">
              هذا النظام يعمل فقط بكود تفعيل مرتبط بهذا الجهاز تحديداً
            </p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {/* Device ID Display Box */}
          <div className="bg-slate-50 border border-slate-300 rounded-md p-4 text-center">
            <div className="text-xs font-semibold text-slate-600 mb-1.5">
              معرّف هذا الجهاز (Device ID)
            </div>
            <div className="font-mono text-2xl sm:text-3xl font-bold tracking-wider text-[#0F2744] num-ltr select-all mb-3">
              {deviceId || 'جاري القراءة...'}
            </div>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'تم نسخ الـ Device ID' : 'نسخ الـ Device ID'}
              </button>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800"
              >
                إرسال على واتساب
              </a>
            </div>
            <p className="text-[11px] text-slate-500 mt-2.5 leading-relaxed">
              أرسل رقم الـ Device ID إلى الإدارة لاستلام كود التفعيل المخصص لجهازك.
            </p>
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 font-medium leading-relaxed">
              {error}
            </div>
          )}

          {/* Activation Key Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                كود التفعيل (License Key)
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={licenseKey}
                  onChange={(e) => setLicenseKey(e.target.value.toUpperCase())}
                  placeholder="LIC-XXXX-XXXX-XXXX"
                  className="w-full pr-9 pl-3 py-2.5 text-sm font-mono text-center tracking-wider border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !deviceId}
              className="w-full py-3 bg-[#0F2744] text-white text-sm font-bold rounded-md hover:bg-[#17385F] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'جاري التحقق والتفعيل...' : 'تفعيل النظام الآن'}
            </button>
          </form>

          {/* Super Admin Discrete Footer Link */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span>محمي بنظام ربط الأجهزة</span>
            <button
              type="button"
              onClick={onOpenSuperAdmin}
              className="inline-flex items-center gap-1.5 font-semibold text-[#0F2744] hover:underline cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              دخول المشرف العام (إدارة التراخيص)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
