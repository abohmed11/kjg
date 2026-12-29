import { Building2, CalendarDays, FileSpreadsheet, FileText, Receipt, Truck } from 'lucide-react';

interface LoginScreenProps {
  onSignIn: () => void;
  loading: boolean;
  error: string | null;
}

export function LoginScreen({ onSignIn, loading, error }: LoginScreenProps) {
  return (
    <div className="min-h-screen bg-[#F4F6F9] flex items-stretch" dir="rtl">
      {/* Right Visual Identity Panel (Navy echoing Excel header) */}
      <div className="hidden lg:flex lg:w-[54%] bg-[#0F2744] text-white flex-col justify-between p-12 border-l border-[#1C3D66]">
        <div>
          <div className="text-2xl font-bold tracking-tight">نظام إدارة الحاويات</div>
          <p className="text-sm text-slate-300 mt-1">
            منصة سطح مكتب متكاملة لإدارة أسطول وتأجير الحاويات
          </p>
        </div>

        <div className="my-auto py-8">
          <h1 className="text-3xl font-bold leading-snug text-balance max-w-xl mb-4">
            كل شيتات الإكسيل اليومية في نظام واحد منظم وسهل
          </h1>
          <p className="text-slate-300 text-base leading-relaxed max-w-lg mb-10">
            بدلاً من الملفات المتفرقة والمعادلات المعقدة، أدر الحجوزات اليومية، جدول التفريغ خلال 12 يوماً، الإيصالات، العقود، وعروض الأسعار بوضوح تام وسرعة عالية.
          </p>

          <div className="grid grid-cols-2 gap-x-8 gap-y-6 border-t border-white/15 pt-8 max-w-xl">
            <div className="flex items-start gap-3">
              <CalendarDays className="w-5 h-5 text-sky-300 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold">جدول التفريغ الذكي</div>
                <div className="text-xs text-slate-300 mt-0.5">
                  متابعة يومية لمواعيد السحب والتنبيه الفوري للمتأخر
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Truck className="w-5 h-5 text-sky-300 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold">إدارة التوصيل والسائقين</div>
                <div className="text-xs text-slate-300 mt-0.5">
                  ربط السائقين والشاحنات وتتبع حركة كل حاوية
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Receipt className="w-5 h-5 text-sky-300 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold">الإيصالات والتحصيل</div>
                <div className="text-xs text-slate-300 mt-0.5">
                  حساب تلقائي للمبالغ المحصلة والمتبقية وطباعة السندات
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <FileText className="w-5 h-5 text-sky-300 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold">العقود وعروض الأسعار</div>
                <div className="text-xs text-slate-300 mt-0.5">
                  عقود بخصم أو بدون خصم وعروض أسعار قابلة للطباعة
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <FileSpreadsheet className="w-4 h-4 text-sky-300" />
            تصدير مباشر إلى Excel
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-sky-300" />
            حفظ سحابي خاص وآمن لكل منشأة
          </span>
        </div>
      </div>

      {/* Left Sign-In Form Area */}
      <div className="flex-1 flex items-center justify-center p-8 lg:p-14 bg-white">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-8">
            <div className="text-xl font-bold text-[#0F2744]">نظام إدارة الحاويات</div>
            <p className="text-xs text-slate-500 mt-1">
              منصة سطح مكتب لإدارة وتأجير الحاويات
            </p>
          </div>

          <h2 className="text-2xl font-bold text-slate-900 mb-2">تسجيل الدخول إلى النظام</h2>
          <p className="text-sm text-slate-600 mb-8 leading-relaxed">
            سجّل الدخول بحساب Google لحفظ كافة بيانات الحجوزات والعملاء والعقود والرجوع إليها من أي جهاز بأمان.
          </p>

          {error && (
            <div className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 leading-relaxed">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={onSignIn}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 px-5 py-3 bg-[#0F2744] text-white text-sm font-semibold rounded-md hover:bg-[#17385F] transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {loading ? (
              <span>جاري التحقق وتسجيل الدخول...</span>
            ) : (
              <>
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#ffffff"
                    d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.27-.96 2.34-2.05 3.06v2.54h3.32c1.94-1.79 3.06-4.42 3.06-7.55 0-.72-.06-1.42-.16-2.08z"
                  />
                  <path
                    fill="#E2E8F0"
                    d="M12.17 22c2.77 0 5.09-.92 6.79-2.49l-3.32-2.54c-.92.62-2.09.98-3.47.98-2.67 0-4.93-1.8-5.74-4.22H3v2.63C4.69 19.72 8.15 22 12.17 22z"
                  />
                  <path
                    fill="#CBD5E1"
                    d="M6.43 13.73c-.2-.62-.32-1.28-.32-1.96s.12-1.34.32-1.96V7.18H3C2.36 8.46 2 9.9 2 11.77s.36 3.31 1 4.59l3.43-2.63z"
                  />
                  <path
                    fill="#F8FAFC"
                    d="M12.17 5.59c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.25 2.55 14.93 1.54 12.17 1.54 8.15 1.54 4.69 3.82 3 7.18l3.43 2.63c.81-2.42 3.07-4.22 5.74-4.22z"
                  />
                </svg>
                <span>الدخول باستخدام حساب Google</span>
              </>
            )}
          </button>

          <div className="mt-8 pt-6 border-t border-slate-200 text-xs text-slate-500 leading-relaxed">
            بياناتك خاصة ومحمية بالكامل ولا يمكن لأي مستخدم آخر الاطلاع على سجلاتك أو أرقام عملائك.
          </div>
        </div>
      </div>
    </div>
  );
}
