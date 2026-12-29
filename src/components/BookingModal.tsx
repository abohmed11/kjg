import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type {
  Booking,
  BookingInput,
  BookingStatus,
  Driver,
  FleetContainer,
  PaymentMethod,
} from '../types';
import { addDaysISO, formatDisplayDate, todayISO } from '../utils/calculations';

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
  const [requiredDays, setRequiredDays] = useState(defaultRentalDays);
  const [pickupDate, setPickupDate] = useState('');
  const [status, setStatus] = useState<BookingStatus>('out');
  const [amount, setAmount] = useState<number>(defaultPrice);
  const [collected, setCollected] = useState<number>(0);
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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialBooking) {
      setContainerNumber(initialBooking.containerNumber || '');
      setContainerSize(initialBooking.containerSize || '12 ياردة');
      setDeliveryDate(initialBooking.deliveryDate || todayISO());
      setRequiredDays(initialBooking.requiredDays ?? defaultRentalDays);
      setPickupDate(initialBooking.pickupDate || '');
      setStatus(initialBooking.status || 'out');
      setAmount(initialBooking.amount ?? 0);
      setCollected(initialBooking.collected ?? 0);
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
      setRequiredDays(defaultRentalDays);
      setPickupDate('');
      setStatus('out');
      setAmount(defaultPrice);
      setCollected(0);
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

  const calculatedPickup = addDaysISO(deliveryDate, Number(requiredDays) || 0);
  const unpaid = Math.max(0, Number(amount || 0) - Number(collected || 0));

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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!containerNumber.trim()) {
      setError('يرجى إدخال رقم الحاوية.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          containerNumber: containerNumber.trim(),
          containerSize,
          deliveryDate,
          requiredDays: Number(requiredDays) || 0,
          pickupDate: status === 'returned' ? pickupDate || todayISO() : pickupDate,
          status,
          amount: Number(amount) || 0,
          collected: Number(collected) || 0,
          transferDate,
          paymentMethod,
          paymentNote:
            paymentNote ||
            (paymentMethod === 'transfer'
              ? 'تحويل'
              : paymentMethod === 'cash'
              ? 'كاش'
              : ''),
          deliveryDriver,
          deliveryTruck,
          pickupDriver,
          pickupTruck,
          customerPhone,
          customerName,
          city,
          district,
          landmark,
          flagE,
          flagN,
          details,
          receiptNumber,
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
              {initialBooking ? `تعديل بيانات الحاوية رقم ${initialBooking.containerNumber}` : 'تسجيل حجز حاوية جديد'}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              تاريخ التفريغ الحسابي:{' '}
              <span className="font-mono num-ltr text-white">{formatDisplayDate(calculatedPickup)}</span>
              <span className="mx-2">·</span>
              المتبقي غير المسدد:{' '}
              <span className="font-mono num-ltr text-white">{unpaid.toLocaleString('en-US')}</span> ر.س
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
            <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700">
              {error}
            </div>
          )}

          {/* Section 1: Container & Dates */}
          <section>
            <h3 className="text-xs font-bold text-[#0F2744] pb-2 mb-3 border-b border-slate-200">
              1. بيانات الحاوية والتواريخ
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  رقم الحاوية *
                </label>
                <input
                  type="text"
                  required
                  list="fleet-container-options"
                  value={containerNumber}
                  onChange={(e) => setContainerNumber(e.target.value)}
                  placeholder="مثال: 140"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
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
                  الأيام المطلوبة
                </label>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={requiredDays}
                  onChange={(e) => setRequiredDays(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  الحالة (خارج / راجع)
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as BookingStatus)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2744]"
                >
                  <option value="out">خارج (بالموقع)</option>
                  <option value="returned">راجع (تم التفريغ)</option>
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
                  رمز E / N
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    maxLength={10}
                    value={flagE}
                    onChange={(e) => setFlagE(e.target.value)}
                    placeholder="E"
                    className="w-full px-2 py-2 text-sm font-mono text-center border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                  />
                  <input
                    type="text"
                    maxLength={10}
                    value={flagN}
                    onChange={(e) => setFlagN(e.target.value)}
                    placeholder="N"
                    className="w-full px-2 py-2 text-sm font-mono text-center border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">رقم الإيصال</label>
                <input
                  type="text"
                  value={receiptNumber}
                  onChange={(e) => setReceiptNumber(e.target.value)}
                  placeholder="REC-1066"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>
            </div>
          </section>

          {/* Section 2: Customer & Location */}
          <section>
            <h3 className="text-xs font-bold text-[#0F2744] pb-2 mb-3 border-b border-slate-200">
              2. بيانات العميل والموقع
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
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
                  type="text"
                  dir="ltr"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="554080882"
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

              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">معلم واضح</label>
                <input
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="مقابل مسجد / بالقرب من شارع..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">تفاصيل إضافية</label>
                <input
                  type="text"
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="ملاحظات التشغيل أو الموقع"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>
            </div>
          </section>

          {/* Section 3: Payment & Receipts */}
          <section>
            <h3 className="text-xs font-bold text-[#0F2744] pb-2 mb-3 border-b border-slate-200">
              3. البيانات المالية والتحصيل
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  المبلغ (ر.س)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  التحصيل (ر.س)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={collected}
                  onChange={(e) => setCollected(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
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
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2744]"
                >
                  <option value="transfer">تحويل</option>
                  <option value="cash">كاش</option>
                  <option value="contract">عقد آجل</option>
                  <option value="pending">غير محدد</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  تاريخ التحويل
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
          </section>

          {/* Section 4: Drivers & Trucks */}
          <section>
            <h3 className="text-xs font-bold text-[#0F2744] pb-2 mb-3 border-b border-slate-200">
              4. السائقون والشاحنات
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">سائق التوصيل</label>
                <input
                  type="text"
                  list="driver-options"
                  value={deliveryDriver}
                  onChange={(e) => handleDeliveryDriverChange(e.target.value)}
                  placeholder="مثال: شعيب"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  شاحنة التوصيل
                </label>
                <input
                  type="text"
                  value={deliveryTruck}
                  onChange={(e) => setDeliveryTruck(e.target.value)}
                  placeholder="مثال: 9193"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">سائق التفريغ</label>
                <input
                  type="text"
                  list="driver-options"
                  value={pickupDriver}
                  onChange={(e) => handlePickupDriverChange(e.target.value)}
                  placeholder="مثال: بلال"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  شاحنة التفريغ
                </label>
                <input
                  type="text"
                  value={pickupTruck}
                  onChange={(e) => setPickupTruck(e.target.value)}
                  placeholder="مثال: 3011"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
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
