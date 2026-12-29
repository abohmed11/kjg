import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Printer, Trash2, X } from 'lucide-react';
import type { Contract, ContractInput, ContractStatus, ContractType } from '../types';
import {
  addDaysISO,
  CONTRACT_STATUS_LABELS,
  formatCurrency,
  formatDisplayDate,
  todayISO,
} from '../utils/calculations';

interface ContractsViewProps {
  contracts: Contract[];
  vatRate: number;
  onSave: (input: ContractInput, existingId?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onPrint: (contract: Contract) => void;
}

export function ContractsView({ contracts, vatRate, onSave, onDelete, onPrint }: ContractsViewProps) {
  const [filterType, setFilterType] = useState<'all' | ContractType>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Contract | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form states
  const [contractNumber, setContractNumber] = useState('');
  const [contractType, setContractType] = useState<ContractType>('discounted');
  const [customerName, setCustomerName] = useState('');
  const [commercialReg, setCommercialReg] = useState('');
  const [taxNumber, setTaxNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('الدمام');
  const [district, setDistrict] = useState('');
  const [containerSize, setContainerSize] = useState('20 ياردة');
  const [containerCount, setContainerCount] = useState(1);
  const [tripPrice, setTripPrice] = useState(460);
  const [discountPercent, setDiscountPercent] = useState(10);
  const [includeVat, setIncludeVat] = useState(true);
  const [startDate, setStartDate] = useState(todayISO());
  const [endDate, setEndDate] = useState(addDaysISO(todayISO(), 365));
  const [status, setStatus] = useState<ContractStatus>('active');
  const [terms, setTerms] = useState('');
  const [saving, setSaving] = useState(false);

  const openNew = (type: ContractType) => {
    setEditing(null);
    setContractNumber(`CNT-${new Date().getFullYear()}-${String(contracts.length + 1).padStart(3, '0')}`);
    setContractType(type);
    setCustomerName('');
    setCommercialReg('');
    setTaxNumber('');
    setPhone('');
    setCity('الدمام');
    setDistrict('');
    setContainerSize('20 ياردة');
    setContainerCount(1);
    setTripPrice(460);
    setDiscountPercent(type === 'discounted' ? 10 : 0);
    setIncludeVat(true);
    setStartDate(todayISO());
    setEndDate(addDaysISO(todayISO(), 365));
    setStatus('active');
    setTerms('يشمل العقد التوصيل والتفريغ وإزالة المخلفات خلال 24 ساعة من إشعار العميل.');
    setModalOpen(true);
  };

  const openEdit = (c: Contract) => {
    setEditing(c);
    setContractNumber(c.contractNumber);
    setContractType(c.contractType);
    setCustomerName(c.customerName);
    setCommercialReg(c.commercialReg || '');
    setTaxNumber(c.taxNumber || '');
    setPhone(c.phone || '');
    setCity(c.city || 'الدمام');
    setDistrict(c.district || '');
    setContainerSize(c.containerSize || '20 ياردة');
    setContainerCount(c.containerCount);
    setTripPrice(c.tripPrice);
    setDiscountPercent(c.discountPercent);
    setIncludeVat(c.includeVat);
    setStartDate(c.startDate);
    setEndDate(c.endDate);
    setStatus(c.status);
    setTerms(c.terms || '');
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(
        {
          contractNumber,
          contractType,
          customerName,
          commercialReg,
          taxNumber,
          phone,
          city,
          district,
          containerSize,
          containerCount: Number(containerCount) || 1,
          tripPrice: Number(tripPrice) || 0,
          discountPercent: contractType === 'discounted' ? Number(discountPercent) || 0 : 0,
          includeVat,
          startDate,
          endDate,
          status,
          terms,
        },
        editing?.id
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const filtered = contracts.filter((c) => filterType === 'all' || c.contractType === filterType);

  return (
    <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
      <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
        <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md">
          {[
            { id: 'all', label: 'جميع العقود' },
            { id: 'discounted', label: 'عقود مع خصم' },
            { id: 'standard', label: 'عقد بدون خصم' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterType(tab.id as typeof filterType)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                filterType === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openNew('standard')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            عقد بدون خصم
          </button>
          <button
            type="button"
            onClick={() => openNew('discounted')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F2744] rounded-md hover:bg-[#17385F] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            عقد مع خصم
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-14 text-center text-xs text-slate-500">
          لا توجد عقود مسجلة في هذا التصنيف. اضغط على إضافة عقد جديد للبدء.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse whitespace-nowrap">
            <thead>
              <tr className="bg-[#0F2744] text-white">
                <th className="px-3 py-2.5 text-center border-l border-white/15">رقم العقد</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">نوع العقد</th>
                <th className="px-3 py-2.5 text-right border-l border-white/15">العميل / الشركة</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">الجوال</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">الحاويات</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">سعر الرد</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">الخصم</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">الإجمالي التقديري</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">الفترة</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">الحالة</th>
                <th className="px-3 py-2.5 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((c, idx) => {
                const sub = c.containerCount * c.tripPrice;
                const afterDisc =
                  c.contractType === 'discounted' ? sub * (1 - c.discountPercent / 100) : sub;
                const total = c.includeVat ? afterDisc * (1 + vatRate / 100) : afterDisc;
                return (
                  <tr key={c.id} className={idx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'}>
                    <td className="px-3 py-2.5 text-center font-mono font-semibold text-[#0F2744] border-l border-slate-200">
                      {c.contractNumber}
                    </td>
                    <td className="px-3 py-2.5 text-center border-l border-slate-200">
                      {c.contractType === 'discounted' ? 'مع خصم' : 'بدون خصم'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-900 border-l border-slate-200">
                      {c.customerName}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono num-ltr text-slate-700 border-l border-slate-200">
                      {c.phone || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-center text-slate-700 border-l border-slate-200">
                      {c.containerCount} × {c.containerSize || '12 ياردة'}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                      {formatCurrency(c.tripPrice)}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                      {c.contractType === 'discounted' ? `${c.discountPercent}%` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono font-semibold text-slate-900 border-l border-slate-200">
                      {formatCurrency(total)}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono num-ltr text-slate-600 border-l border-slate-200">
                      {formatDisplayDate(c.startDate)} – {formatDisplayDate(c.endDate)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-center font-semibold border-l border-slate-200 ${
                        c.status === 'active'
                          ? 'text-emerald-700'
                          : c.status === 'expired'
                          ? 'text-amber-700'
                          : 'text-red-700'
                      }`}
                    >
                      {CONTRACT_STATUS_LABELS[c.status]}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onPrint(c)}
                          title="طباعة العقد"
                          className="p-1 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          title="تعديل"
                          className="p-1 text-sky-800 hover:bg-sky-50 rounded cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteId === c.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              void onDelete(c.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-1.5 py-0.5 text-[10px] font-bold bg-red-700 text-white rounded cursor-pointer"
                          >
                            تأكيد
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(c.id)}
                            title="حذف"
                            className="p-1 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0F2744] text-white">
              <h3 className="text-sm font-bold">
                {editing ? 'تعديل العقد' : contractType === 'discounted' ? 'إنشاء عقد مع خصم' : 'إنشاء عقد بدون خصم'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-white/80 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">رقم العقد</label>
                  <input
                    type="text"
                    required
                    value={contractNumber}
                    onChange={(e) => setContractNumber(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">نوع العقد</label>
                  <select
                    value={contractType}
                    onChange={(e) => {
                      const t = e.target.value as ContractType;
                      setContractType(t);
                      if (t === 'standard') setDiscountPercent(0);
                    }}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option value="discounted">عقد مع خصم</option>
                    <option value="standard">عقد بدون خصم</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">الحالة</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ContractStatus)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option value="active">ساري</option>
                    <option value="expired">منتهي</option>
                    <option value="cancelled">ملغي</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">اسم العميل / الشركة *</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">رقم الجوال</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm font-mono text-right border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">السجل التجاري</label>
                  <input
                    type="text"
                    value={commercialReg}
                    onChange={(e) => setCommercialReg(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">الرقم الضريبي</label>
                  <input
                    type="text"
                    value={taxNumber}
                    onChange={(e) => setTaxNumber(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">المدينة / الحي</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="المدينة"
                      className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md"
                    />
                    <input
                      type="text"
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      placeholder="الحي"
                      className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">مقاس الحاوية</label>
                  <input
                    type="text"
                    value={containerSize}
                    onChange={(e) => setContainerSize(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">عدد الحاويات</label>
                  <input
                    type="number"
                    min={1}
                    value={containerCount}
                    onChange={(e) => setContainerCount(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">سعر الرد (ر.س)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={tripPrice}
                    onChange={(e) => setTripPrice(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
                {contractType === 'discounted' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">نسبة الخصم %</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={discountPercent}
                      onChange={(e) => setDiscountPercent(Number(e.target.value))}
                      className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">تاريخ البداية</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">تاريخ الانتهاء</label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeVat}
                  onChange={(e) => setIncludeVat(e.target.checked)}
                />
                إضافة ضريبة القيمة المضافة ({vatRate}%)
              </label>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">شروط وأحكام العقد</label>
                <textarea
                  rows={3}
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-md cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-md disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ العقد'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
