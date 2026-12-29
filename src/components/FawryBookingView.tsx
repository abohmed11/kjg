import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, CheckCircle2, Clock, Copy, CreditCard, RefreshCw } from 'lucide-react';
import { todayISO } from '../utils/calculations';

interface PublicService {
  id: string;
  name: string;
  price: number;
  description: string;
}

interface PublicMerchant {
  merchantId: string;
  businessName: string;
  fawryConfigured: boolean;
  fawryEnvironment: 'sandbox' | 'production';
  services: PublicService[];
}

interface CreatedFawryBooking {
  merchantRefNum: string;
  referenceNumber: string;
  amount: number;
  currency: string;
  status: 'pending_payment' | 'confirmed' | 'expired' | 'cancelled' | 'failed';
  serviceName: string;
  businessName: string;
  bookingDate: string;
  bookingTime: string;
  paymentExpiry: string;
  message?: string;
  paidAt?: string;
}

const TIME_SLOTS = ['09:00', '10:00', '11:00', '12:00', '14:00', '16:00', '18:00', '20:00'];

interface FawryBookingViewProps {
  onGoToMerchantSettings: () => void;
}

export function FawryBookingView({ onGoToMerchantSettings }: FawryBookingViewProps) {
  const [merchants, setMerchants] = useState<PublicMerchant[]>([]);
  const [loadingMerchants, setLoadingMerchants] = useState(true);

  const [selectedMerchantId, setSelectedMerchantId] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [bookingDate, setBookingDate] = useState(todayISO());
  const [bookingTime, setBookingTime] = useState('10:00');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeBooking, setActiveBooking] = useState<CreatedFawryBooking | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  const loadMerchants = useCallback(async () => {
    setLoadingMerchants(true);
    try {
      const res = await fetch('/api/public/merchants');
      const data = (await res.json()) as { merchants?: PublicMerchant[] };
      const list = Array.isArray(data.merchants) ? data.merchants : [];
      setMerchants(list);
      if (list.length > 0 && !selectedMerchantId) {
        const ready = list.find((m) => m.fawryConfigured) || list[0];
        setSelectedMerchantId(ready.merchantId);
        if (ready.services.length > 0) setSelectedServiceId(ready.services[0].id);
      }
    } finally {
      setLoadingMerchants(false);
    }
  }, [selectedMerchantId]);

  useEffect(() => {
    void loadMerchants();
  }, [loadMerchants]);

  const selectedMerchant = merchants.find((m) => m.merchantId === selectedMerchantId) || null;
  const selectedService =
    selectedMerchant?.services.find((s) => s.id === selectedServiceId) || null;

  const checkBookingStatus = useCallback(async (merchantRefNum: string) => {
    try {
      const res = await fetch(`/api/fawry/booking/${encodeURIComponent(merchantRefNum)}`);
      if (!res.ok) return;
      const data = (await res.json()) as { booking?: CreatedFawryBooking };
      if (data.booking) {
        setActiveBooking(data.booking);
      }
    } catch {
      // Ignore transient poll errors
    }
  }, []);

  // Poll booking status automatically while pending_payment
  useEffect(() => {
    if (!activeBooking || activeBooking.status !== 'pending_payment') return;
    const timer = setInterval(() => {
      void checkBookingStatus(activeBooking.merchantRefNum);
    }, 5000);
    return () => clearInterval(timer);
  }, [activeBooking, checkBookingStatus]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/fawry/create-charge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          merchantId: selectedMerchantId,
          serviceId: selectedServiceId,
          bookingDate,
          bookingTime,
          customerName,
          customerPhone,
        }),
      });
      const data = (await res.json()) as { booking?: CreatedFawryBooking; error?: string };
      if (!res.ok || !data.booking) {
        setError(data.error || 'تعذر إنشاء طلب الدفع لدى فوري.');
        return;
      }
      setActiveBooking(data.booking);
    } catch {
      setError('تعذر الاتصال بالخادم.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyRef = () => {
    if (!activeBooking) return;
    void navigator.clipboard.writeText(activeBooking.referenceNumber);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
  };

  if (activeBooking) {
    const isConfirmed = activeBooking.status === 'confirmed';
    return (
      <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-md overflow-hidden mt-4">
        <div
          className={`px-6 py-4 text-white flex items-center justify-between ${
            isConfirmed ? 'bg-emerald-700' : 'bg-[#0F2744]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {isConfirmed ? <CheckCircle2 className="w-5 h-5" /> : <Clock className="w-5 h-5 text-amber-300" />}
            <div>
              <h2 className="text-base font-bold">
                {isConfirmed ? 'تم تأكيد الحجز والدفع بنجاح' : 'تم إنشاء الحجز — بانتظار الدفع في فوري'}
              </h2>
              <p className="text-xs text-white/80">
                الحالة: <span className="font-mono">{activeBooking.status}</span>
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5 text-center">
          {!isConfirmed ? (
            <>
              <p className="text-base font-bold text-slate-900">
                روح ادفع الرقم ده في أي منفذ فوري
              </p>

              <div className="bg-slate-50 border border-slate-300 rounded-md p-5">
                <div className="text-xs text-slate-500 mb-1">الرقم المرجعي لفوري (Reference Number)</div>
                <div className="font-mono text-3xl font-bold tracking-wider text-[#0F2744] num-ltr mb-3">
                  {activeBooking.referenceNumber}
                </div>
                <button
                  type="button"
                  onClick={handleCopyRef}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer"
                >
                  {copiedRef ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedRef ? 'تم نسخ الرقم المرجعي' : 'نسخ الرقم المرجعي'}
                </button>
              </div>
            </>
          ) : (
            <div className="bg-emerald-50 border border-emerald-200 rounded-md p-5 text-emerald-900">
              <div className="text-lg font-bold mb-1">تم استلام تأكيد الدفع من فوري</div>
              <div className="text-xs">
                حجزك مؤكد الآن برقم مرجعي{' '}
                <strong className="font-mono num-ltr">{activeBooking.referenceNumber}</strong>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 text-xs text-right border border-slate-200 rounded-md p-4 bg-slate-50/60">
            <div>
              التاجر: <strong className="text-slate-900">{activeBooking.businessName}</strong>
            </div>
            <div>
              الخدمة: <strong className="text-slate-900">{activeBooking.serviceName}</strong>
            </div>
            <div>
              الموعد:{' '}
              <strong className="font-mono num-ltr text-slate-900">
                {activeBooking.bookingDate} · {activeBooking.bookingTime}
              </strong>
            </div>
            <div>
              المبلغ المطلوب:{' '}
              <strong className="font-mono text-slate-900">
                {activeBooking.amount.toFixed(2)} {activeBooking.currency}
              </strong>
            </div>
          </div>

          <div className="flex items-center justify-center gap-3 pt-2">
            {!isConfirmed && (
              <button
                type="button"
                onClick={() => void checkBookingStatus(activeBooking.merchantRefNum)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                تحقق من حالة الدفع
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveBooking(null)}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-md hover:bg-[#17385F] cursor-pointer"
            >
              حجز جديد
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-md overflow-hidden mt-2">
      <div className="px-6 py-4 bg-[#0F2744] text-white flex items-center gap-2.5">
        <CreditCard className="w-5 h-5 text-sky-300" />
        <div>
          <h2 className="text-base font-bold">حجز خدمة والدفع عبر فوري</h2>
          <p className="text-xs text-slate-300">
            اختر الخدمة واليوم والساعة واحصل فوراً على رقم مرجعي للدفع من أي منفذ فوري
          </p>
        </div>
      </div>

      {loadingMerchants ? (
        <div className="p-10 text-center text-xs text-slate-500">جاري تحميل الخدمات المتاحة...</div>
      ) : merchants.length === 0 ? (
        <div className="p-10 text-center space-y-3">
          <div className="text-sm font-bold text-slate-900">لم يتم إعداد حساب تاجر فوري بعد</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            لكي يتمكن العملاء من الحجز والدفع باستخدام Merchant Code الخاص بك، افتح صفحة إعدادات فوري وأنشئ حساب التاجر وأدخل بياناتك المشفرة.
          </p>
          <button
            type="button"
            onClick={onGoToMerchantSettings}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-md cursor-pointer"
          >
            الذهاب إلى إعدادات فوري للتاجر
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700 leading-relaxed">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              1. اختر صاحب الخدمة / التاجر
            </label>
            <select
              value={selectedMerchantId}
              onChange={(e) => {
                const id = e.target.value;
                setSelectedMerchantId(id);
                const found = merchants.find((m) => m.merchantId === id);
                setSelectedServiceId(found?.services[0]?.id || '');
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              {merchants.map((m) => (
                <option key={m.merchantId} value={m.merchantId}>
                  {m.businessName} {m.fawryConfigured ? '' : '(بانتظار إكمال إعدادات فوري)'}
                </option>
              ))}
            </select>
          </div>

          {selectedMerchant && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                2. اختر الخدمة
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {selectedMerchant.services.map((srv) => {
                  const active = srv.id === selectedServiceId;
                  return (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={() => setSelectedServiceId(srv.id)}
                      className={`text-right p-3.5 border rounded-md transition-colors cursor-pointer ${
                        active
                          ? 'border-[#0F2744] bg-sky-50/70'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900">{srv.name}</span>
                        <span className="font-mono text-sm font-bold text-[#0F2744]">
                          {srv.price} ج.م
                        </span>
                      </div>
                      {srv.description && (
                        <div className="text-[11px] text-slate-500 mt-1">{srv.description}</div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                3. اختر اليوم
              </label>
              <input
                type="date"
                required
                value={bookingDate}
                onChange={(e) => setBookingDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                4. اختر الساعة
              </label>
              <select
                value={bookingTime}
                onChange={(e) => setBookingTime(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md bg-white"
              >
                {TIME_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                5. اسم العميل *
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="الاسم بالكامل"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                6. رقم الموبايل *
              </label>
              <input
                type="tel"
                dir="ltr"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="01012345678"
                className="w-full px-3 py-2 text-sm font-mono text-right border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-4 flex-wrap">
            <div className="text-xs text-slate-600">
              المبلغ المطلوب:{' '}
              <strong className="font-mono text-base text-[#0F2744]">
                {selectedService ? `${selectedService.price.toFixed(2)} ج.م` : '—'}
              </strong>
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedMerchant?.fawryConfigured || !selectedService}
              className="px-6 py-2.5 bg-[#0F2744] text-white text-sm font-semibold rounded-md hover:bg-[#17385F] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'جاري إصدار الرقم المرجعي من فوري...' : 'تأكيد الحجز وإصدار رقم فوري'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
