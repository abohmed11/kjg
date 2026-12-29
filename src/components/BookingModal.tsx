import { useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import type {
  Booking,
  BookingInput,
  BookingStatus,
  Driver,
  FleetContainer,
  PaymentMethod,
} from '../types';
import {
  addDaysISO,
  formatCurrency,
  formatDisplayDate,
  formatNumberInput,
  parseSafeNumber,
  roundMoney,
  sanitizeDecimalInput,
  sanitizeIntInput,
  sanitizePhoneInput,
  toEnglishDigits,
  todayISO,
} from '../utils/calculations';

interface BookingModalProps {
  open: boolean;
  initialBooking?: Booking | null;
  drivers: Driver[];
  containers: FleetContainer[];
  defaultRentalDays: number;
  defaultPrice: number;
  onClose: () => void;
  onSave: (input: BookingInput, existingId?: string) => Promise<void>;
}

const CONTAINER_SIZES = ['12 ياردة', '20 ياردة', '30 ياردة', 'صغيرة 6 ياردة'];
const QUICK_DAYS = [7, 11, 15, 30];

export function BookingModal({
  open,
  initialBooking,
  drivers,
  containers,
  defaultRentalDays,
  defaultPrice,
  onClose,
  onSave,
}: BookingModalProps) {
  const [containerNumber, setContainerNumber] = useState('');
  const [containerSize, setContainerSize] = useState('12 ياردة');
  const [deliveryDate, setDeliveryDate] = useState(todayISO());
  const [requiredDaysInput, setRequiredDaysInput] = useState(String(defaultRentalDays));
  const [pickupDate, setPickupDate] = useState('');
  const [status, setStatus] = useState<BookingStatus>('out');
  const [amountInput, setAmountInput] = useState(String(defaultPrice));
  const [collectedInput, setCollectedInput] = useState('0');
  const [transferDate, setTransferDate] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('transfer');
  const [paymentNote, setPaymentNote] = useState('تحويل');
  const [deliveryDriver, setDeliveryDriver] = useState('');
  const [deliveryTruck, setDeliveryTruck] = useState('');
  const [pickupDriver, setPickupDriver] = useState('');
  const [pickupTruck, setPickupTruck] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [city, setCity] = useState('الدمام');
  const [district, setDistrict] = useState('');
  const [landmark, setLandmark] = useState('');
  const [flagE, setFlagE] = useState('E');
  const [flagN, setFlagN] = useState('N');
  const [details, setDetails] = useState('');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setShowAdvanced(false);
    if (initialBooking) {
      setContainerNumber(initialBooking.containerNumber || '');
      setContainerSize(initialBooking.containerSize || '12 ياردة');
      setDeliveryDate(initialBooking.deliveryDate || todayISO());
      setRequiredDaysInput(formatNumberInput(initialBooking.requiredDays ?? defaultRentalDays));
      setPickupDate(initialBooking.pickupDate || '');
      setStatus(initialBooking.status || 'out');
      setAmountInput(formatNumberInput(initialBooking.amount ?? 0));
      setCollectedInput(formatNumberInput(initialBooking.collected ?? 0));
      setTransferDate(initialBooking.transferDate || '');
      setPaymentMethod(initialBooking.paymentMethod || 'transfer');
      setPaymentNote(initialBooking.paymentNote || '');
      setDeliveryDriver(initialBooking.deliveryDriver || '');
      setDeliveryTruck(initialBooking.deliveryTruck || '');
      setPickupDriver(initialBooking.pickupDriver || '');
      setPickupTruck(initialBooking.pickupTruck || '');
      setCustomerPhone(initialBooking.customerPhone || '');
      setCustomerName(initialBooking.customerName || '');
      setCity(initialBooking.city || 'الدمام');
      setDistrict(initialBooking.district || '');
      setLandmark(initialBooking.landmark || '');
      setFlagE(initialBooking.flagE || 'E');
      setFlagN(initialBooking.flagN || 'N');
      setDetails(initialBooking.details || '');
      setReceiptNumber(initialBooking.receiptNumber || '');
    } else {
      setContainerNumber('');
      setContainerSize('12 ياردة');
      setDeliveryDate(todayISO());
      setRequiredDaysInput(String(defaultRentalDays || 11));
      setPickupDate('');
      setStatus('out');
      setAmountInput(String(defaultPrice || 450));
      setCollectedInput('0');
      setTransferDate('');
      setPaymentMethod('transfer');
      setPaymentNote('تحويل');
      setDeliveryDriver(drivers[0]?.name || '');
      setDeliveryTruck(drivers[0]?.truckNumber || '');
      setPickupDriver('');
      setPickupTruck('');
      setCustomerPhone('');
      setCustomerName('');
      setCity('الدمام');
      setDistrict('');
      setLandmark('');
      setFlagE('E');
      setFlagN('N');
      setDetails('');
      setReceiptNumber(`REC-${String(Date.now()).slice(-4)}`);
    }
  }, [open, initialBooking, defaultRentalDays, defaultPrice, drivers]);

  if (!open) return null;

  const requiredDaysNum = Math.min(365, Math.floor(parseSafeNumber(requiredDaysInput, 0)));
  const amountNum = parseSafeNumber(amountInput, 0);
  const collectedNum = parseSafeNumber(collectedInput, 0);
  const calculatedPickup = addDaysISO(deliveryDate, requiredDaysNum);
  const unpaid = roundMoney(Math.max(0, amountNum - collectedNum));
  const overpaid = collectedNum > amountNum && amountNum > 0;

  const handleDeliveryDriverChange = (name: string) => {
    setDeliveryDriver(name);
    const found = drivers.find((d) => d.name === name);
    if (found) setDeliveryTruck(found.truckNumber);
  };

  const handlePickupDriverChange = (name: string) => {
    setPickupDriver(name);
    const found = drivers.find((d) => d.name === name);
    if (found) setPickupTruck(found.truckNumber);
  };

  const handleStatusChange = (nextStatus: BookingStatus) => {
    setStatus(nextStatus);
    if (nextStatus === 'returned' && !pickupDate) {
      setPickupDate(todayISO());
    }
  };

  const handlePayFull = () => {
    setCollectedInput(String(amountNum));
    if (!transferDate) setTransferDate(deliveryDate || todayISO());
    if (paymentMethod === 'pending') {
      setPaymentMethod('transfer');
      setPaymentNote('تحويل');
    }
  };

  const handlePayNone = () => {
    setCollectedInput('0');
    setTransferDate('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanedContainer = toEnglishDigits(containerNumber).trim();
    if (!cleanedContainer) {
      setError('يرجى إدخال رقم الحاوية.');
      return;
    }
    if (!deliveryDate) {
      setError('يرجى اختيار تاريخ التوصيل.');
      return;
    }
    const finalPickupDate = status === 'returned' ? pickupDate || todayISO() : pickupDate;
    if (finalPickupDate && finalPickupDate < deliveryDate) {
      setError('تاريخ التفريغ الفعلي لا يمكن أن يكون قبل تاريخ التوصيل.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const normalizedCollected = parseSafeNumber(collectedInput, 0);
      await onSave(
        {
          containerNumber: cleanedContainer,
          containerSize,
          deliveryDate,
          requiredDays: Math.min(365, Math.floor(parseSafeNumber(requiredDaysInput, 0))),
          pickupDate: finalPickupDate,
          status,
          amount: parseSafeNumber(amountInput, 0),
          collected: normalizedCollected,
          transferDate:
            normalizedCollected > 0 ? transferDate || deliveryDate || todayISO() : transferDate,
          paymentMethod,
          paymentNote:
            paymentNote.trim() ||
            (paymentMethod === 'transfer'
              ? 'تحويل'
              : paymentMethod === 'cash'
              ? 'كاش'
              : paymentMethod === 'contract'
              ? 'عقد آجل'
              : ''),
          deliveryDriver: deliveryDriver.trim(),
          deliveryTruck: toEnglishDigits(deliveryTruck).trim(),
          pickupDriver: pickupDriver.trim(),
          pickupTruck: toEnglishDigits(pickupTruck).trim(),
          customerPhone: sanitizePhoneInput(customerPhone),
          customerName: customerName.trim(),
          city: city.trim(),
          district: district.trim(),
          landmark: landmark.trim(),
          flagE: flagE.trim(),
          flagN: flagN.trim(),
          details: details.trim(),
          receiptNumber: toEnglishDigits(receiptNumber).trim(),
        },
        initialBooking?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ الحجز.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#0F2744] text-white shrink-0">
          <div>
            <h2 className="text-base font-bold">
              {initialBooking
                ? `تعديل بيانات الحاوية رقم ${initialBooking.containerNumber}`
                : 'تسجيل حجز حاوية جديد'}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              موعد السحب المتوقع:{' '}
              <span className="font-mono num-ltr text-white font-semibold">
                {formatDisplayDate(calculatedPickup)}
              </span>
              <span className="mx-2">·</span>
              المتبقي:{' '}
              <span className="font-mono num-ltr text-white font-semibold">
                {formatCurrency(unpaid)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-300 hover:text-white rounded cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          {/* Tip */}
          <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded px-3 py-2">
            يمكنك كتابة الأرقام بالعربي أو الإنجليزي وسيتم ضبطها تلقائياً بدون أخطاء.
          </div>

          {/* Section 1: Container & Dates */}
          <section>
            <h3 className="text-xs font-bold text-[#0F2744] pb-2 mb-3 border-b border-slate-200">
              1. الحاوية ومواعيد التوصيل والسحب
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  رقم الحاوية *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  required
                  list="fleet-container-options"
                  value={containerNumber}
                  onChange={(e) => setContainerNumber(toEnglishDigits(e.target.value))}
                  placeholder="مثال: 140"
                  className="w-full px-3 py-2 text-sm font-mono text-right border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
                <datalist id="fleet-container-options">
                  {containers.map((c) => (
                    <option key={c.id} value={c.containerNumber}>
                      {c.containerNumber} ({c.size})
                    </option>
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">المقاس</label>
                <select
                  value={containerSize}
                  onChange={(e) => setContainerSize(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2744]"
                >
                  {CONTAINER_SIZES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  تاريخ التوصيل *
                </label>
                <input
                  type="date"
                  required
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  مدة الإيجار (بالأيام)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={requiredDaysInput}
                  onChange={(e) => setRequiredDaysInput(sanitizeIntInput(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  placeholder="11"
                  className="w-full px-3 py-2 text-sm font-mono text-right border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
                <div className="flex items-center gap-1 mt-1.5">
                  {QUICK_DAYS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setRequiredDaysInput(String(d))}
                      className={`flex-1 py-0.5 text-[11px] font-semibold rounded border transition-colors cursor-pointer ${
                        requiredDaysNum === d
                          ? 'bg-[#0F2744] text-white border-[#0F2744]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  حالة الحاوية
                </label>
                <select
                  value={status}
                  onChange={(e) => handleStatusChange(e.target.value as BookingStatus)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2744]"
                >
                  <option value="out">خارج (موجودة عند العميل)</option>
                  <option value="returned">راجع (تم التفريغ والإرجاع)</option>
                  <option value="scheduled">مجدول</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  تاريخ التفريغ الفعلي
                </label>
                <input
                  type="date"
                  value={pickupDate}
                  onChange={(e) => setPickupDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  موعد السحب المحسوب
                </label>
                <div className="w-full px-3 py-2 text-sm font-mono font-semibold text-[#0F2744] bg-slate-50 border border-slate-200 rounded-md num-ltr text-right">
                  {formatDisplayDate(calculatedPickup)}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">رقم الإيصال</label>
                <input
                  type="text"
                  dir="ltr"
                  value={receiptNumber}
                  onChange={(e) => setReceiptNumber(toEnglishDigits(e.target.value))}
                  placeholder="REC-1066"
                  className="w-full px-3 py-2 text-sm font-mono text-right border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>
            </div>
          </section>

          {/* Section 2: Payment & Receipts */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-3 border-b border-slate-200">
              <h3 className="text-xs font-bold text-[#0F2744]">2. الحساب والتحصيل</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePayFull}
                  className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer"
                >
                  سداد المبلغ كامل
                </button>
                <button
                  type="button"
                  onClick={handlePayNone}
                  className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-slate-50 border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
                >
                  لم يُدفع بعد
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  المبلغ المطلوب (ر.س)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  value={amountInput}
                  onChange={(e) => setAmountInput(sanitizeDecimalInput(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  placeholder="450"
                  className="w-full px-3 py-2 text-sm font-mono text-right font-semibold border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  المبلغ المدفوع (ر.س)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  value={collectedInput}
                  onChange={(e) => setCollectedInput(sanitizeDecimalInput(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  placeholder="0"
                  className="w-full px-3 py-2 text-sm font-mono text-right font-semibold text-emerald-800 border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">طريقة الدفع</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => {
                    const v = e.target.value as PaymentMethod;
                    setPaymentMethod(v);
                    if (v === 'transfer') setPaymentNote('تحويل');
                    else if (v === 'cash') setPaymentNote('كاش');
                    else if (v === 'contract') setPaymentNote('عقد آجل');
                    else setPaymentNote('');
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2744]"
                >
                  <option value="transfer">تحويل بنكي</option>
                  <option value="cash">كاش / نقدي</option>
                  <option value="contract">عقد آجل</option>
                  <option value="pending">غير محدد</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  تاريخ الدفع
                </label>
                <input
                  type="date"
                  value={transferDate}
                  onChange={(e) => setTransferDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ملاحظة الدفع</label>
                <input
                  type="text"
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  placeholder="تحويل / كاش"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>
            </div>

            {/* Live clear payment summary */}
            <div
              className={`mt-3 px-3 py-2 rounded border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
                overpaid
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : unpaid === 0 && amountNum > 0
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <span>
                {overpaid
                  ? 'تنبيه: المبلغ المدفوع أكبر من المبلغ المطلوب، يرجى مراجعة الرقم.'
                  : unpaid === 0 && amountNum > 0
                  ? 'الحساب مدفوع بالكامل.'
                  : `المتبقي غير المسدد: ${formatCurrency(unpaid)}`}
              </span>
              {collectedNum > 0 && !transferDate && (
                <span className="text-[11px] font-normal text-slate-600">
                  عند الحفظ بدون تاريخ دفع سيتم اعتماده بتاريخ التوصيل ({formatDisplayDate(deliveryDate)}).
                </span>
              )}
            </div>
          </section>

          {/* Section 3: Customer & Location */}
          <section>
            <h3 className="text-xs font-bold text-[#0F2744] pb-2 mb-3 border-b border-slate-200">
              3. بيانات العميل والموقع
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">اسم العميل</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="اسم العميل أو المؤسسة"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">رقم الجوال</label>
                <input
                  type="tel"
                  inputMode="tel"
                  dir="ltr"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(sanitizePhoneInput(e.target.value))}
                  placeholder="0554080882"
                  className="w-full px-3 py-2 text-sm font-mono text-right border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">المدينة</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="الدمام / الخبر"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">الحي</label>
                <input
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="الجلوية / احد / العقربية"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">علامة قريبة للموقع</label>
                <input
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="مقابل مسجد / بالقرب من شارع..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">ملاحظات إضافية</label>
                <input
                  type="text"
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="أي تفاصيل خاصة بالتوصيل أو السحب"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>
            </div>
          </section>

          {/* Section 4: Drivers & Trucks */}
          <section>
            <h3 className="text-xs font-bold text-[#0F2744] pb-2 mb-3 border-b border-slate-200">
              4. السائقون والشاحنات
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">سائق التوصيل</label>
                <input
                  type="text"
                  list="driver-options"
                  value={deliveryDriver}
                  onChange={(e) => handleDeliveryDriverChange(e.target.value)}
                  placeholder="اختر أو اكتب الاسم"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  رقم شاحنة التوصيل
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={deliveryTruck}
                  onChange={(e) => setDeliveryTruck(toEnglishDigits(e.target.value))}
                  placeholder="9193"
                  className="w-full px-3 py-2 text-sm font-mono text-right border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">سائق التفريغ</label>
                <input
                  type="text"
                  list="driver-options"
                  value={pickupDriver}
                  onChange={(e) => handlePickupDriverChange(e.target.value)}
                  placeholder="اختر أو اكتب الاسم"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  رقم شاحنة التفريغ
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={pickupTruck}
                  onChange={(e) => setPickupTruck(toEnglishDigits(e.target.value))}
                  placeholder="3011"
                  className="w-full px-3 py-2 text-sm font-mono text-right border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>
            </div>
            <datalist id="driver-options">
              {drivers.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name} - {d.truckNumber}
                </option>
              ))}
            </datalist>
          </section>

          {/* Optional Advanced Excel Codes */}
          <section className="border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              {showAdvanced ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              خيارات إضافية — رموز الإكسيل (اختياري)
            </button>
            {showAdvanced && (
              <div className="mt-3 grid grid-cols-2 max-w-xs gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">رمز E</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={flagE}
                    onChange={(e) => setFlagE(e.target.value)}
                    placeholder="E"
                    className="w-full px-2.5 py-1.5 text-xs font-mono text-center border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">رمز N</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={flagN}
                    onChange={(e) => setFlagN(e.target.value)}
                    placeholder="N"
                    className="w-full px-2.5 py-1.5 text-xs font-mono text-center border border-slate-300 rounded-md"
                  />
                </div>
              </div>
            )}
          </section>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2 text-sm font-semibold text-white bg-[#0F2744] hover:bg-[#17385F] rounded-md transition-colors disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'جاري الحفظ...' : initialBooking ? 'حفظ التعديلات' : 'إضافة الحجز'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
