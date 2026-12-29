import { useState, type FormEvent } from 'react';
import { ChevronDown, ChevronUp, Eye, Pencil, Plus, Printer, Trash2, X } from 'lucide-react';
import type {
  CompanySettings,
  Contract,
  ContractInput,
  ContractStatus,
  ContractType,
} from '../types';
import {
  addDaysISO,
  calculateContractTotals,
  CONTRACT_STATUS_LABELS,
  DEFAULT_CONTRACT_CLAUSES,
  formatCurrency,
  formatDisplayDate,
  formatNumberInput,
  parseSafeNumber,
  sanitizeDecimalInput,
  sanitizeIntInput,
  sanitizePhoneInput,
  toEnglishDigits,
  todayISO,
} from '../utils/calculations';
import { ContractDocumentView } from './ContractDocumentView';

interface ContractsViewProps {
  contracts: Contract[];
  settings: CompanySettings;
  onSave: (input: ContractInput, existingId?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onPrint: (contract: Contract) => void;
}

export function ContractsView({
  contracts,
  settings,
  onSave,
  onDelete,
  onPrint,
}: ContractsViewProps) {
  const vatRate = settings.vatRate;
  const [filterType, setFilterType] = useState<'all' | ContractType>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [previewContract, setPreviewContract] = useState<Contract | null>(null);
  const [editing, setEditing] = useState<Contract | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showClauses, setShowClauses] = useState(false);

  // Form states
  const [contractNumber, setContractNumber] = useState('');
  const [contractType, setContractType] = useState<ContractType>('standard');
  const [customerName, setCustomerName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [commercialReg, setCommercialReg] = useState('');
  const [taxNumber, setTaxNumber] = useState('');
  const [telephone, setTelephone] = useState('');
  const [ext, setExt] = useState('');
  const [fax, setFax] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('الدمام');
  const [cityEn, setCityEn] = useState('DAMMAM');
  const [district, setDistrict] = useState('');
  const [address, setAddress] = useState('');
  const [addressEn, setAddressEn] = useState('');
  const [containerSize, setContainerSize] = useState('12 ياردة');
  const [containerCountInput, setContainerCountInput] = useState('1');
  const [tripPriceInput, setTripPriceInput] = useState('200');
  const [monthlyDumpingInput, setMonthlyDumpingInput] = useState('1');
  const [additionalTripInput, setAdditionalTripInput] = useState('100');
  const [contractPeriodDaysInput, setContractPeriodDaysInput] = useState('10');
  const [discountPercentInput, setDiscountPercentInput] = useState('0');
  const [includeVat, setIncludeVat] = useState(true);
  const [startDate, setStartDate] = useState(todayISO());
  const [endDate, setEndDate] = useState(addDaysISO(todayISO(), 365));
  const [status, setStatus] = useState<ContractStatus>('active');
  const [terms, setTerms] = useState('');
  const [agreementAr, setAgreementAr] = useState(DEFAULT_CONTRACT_CLAUSES.agreementAr);
  const [agreementEn, setAgreementEn] = useState(DEFAULT_CONTRACT_CLAUSES.agreementEn);
  const [materialAr, setMaterialAr] = useState(DEFAULT_CONTRACT_CLAUSES.materialAr);
  const [materialEn, setMaterialEn] = useState(DEFAULT_CONTRACT_CLAUSES.materialEn);
  const [saving, setSaving] = useState(false);

  const openNew = (type: ContractType) => {
    setEditing(null);
    setShowClauses(false);
    setContractNumber(String(1001 + contracts.length));
    setContractType(type);
    setCustomerName('');
    setContactPerson('');
    setCommercialReg('');
    setTaxNumber('');
    setTelephone('0');
    setExt('0');
    setFax('0');
    setPhone('');
    setCity('الدمام');
    setCityEn('DAMMAM');
    setDistrict('');
    setAddress('');
    setAddressEn('');
    setContainerSize('12 ياردة');
    setContainerCountInput('1');
    setTripPriceInput('200');
    setMonthlyDumpingInput('1');
    setAdditionalTripInput('100');
    setContractPeriodDaysInput('10');
    setDiscountPercentInput(type === 'discounted' ? '10' : '0');
    setIncludeVat(true);
    setStartDate(todayISO());
    setEndDate(addDaysISO(todayISO(), 365));
    setStatus('active');
    setTerms('');
    setAgreementAr(DEFAULT_CONTRACT_CLAUSES.agreementAr);
    setAgreementEn(DEFAULT_CONTRACT_CLAUSES.agreementEn);
    setMaterialAr(DEFAULT_CONTRACT_CLAUSES.materialAr);
    setMaterialEn(DEFAULT_CONTRACT_CLAUSES.materialEn);
    setModalOpen(true);
  };

  const openEdit = (c: Contract) => {
    setEditing(c);
    setShowClauses(false);
    setContractNumber(c.contractNumber);
    setContractType(c.contractType);
    setCustomerName(c.customerName);
    setContactPerson(c.contactPerson || '');
    setCommercialReg(c.commercialReg || '');
    setTaxNumber(c.taxNumber || '');
    setTelephone(c.telephone || '0');
    setExt(c.ext || '0');
    setFax(c.fax || '0');
    setPhone(c.phone || '');
    setCity(c.city || 'الدمام');
    setCityEn(c.cityEn || 'DAMMAM');
    setDistrict(c.district || '');
    setAddress(c.address || '');
    setAddressEn(c.addressEn || '');
    setContainerSize(c.containerSize || '12 ياردة');
    setContainerCountInput(formatNumberInput(c.containerCount || 1));
    setTripPriceInput(formatNumberInput(c.tripPrice));
    setMonthlyDumpingInput(formatNumberInput(c.monthlyDumpingPerCont ?? 1));
    setAdditionalTripInput(formatNumberInput(c.additionalTripPrice ?? 0));
    setContractPeriodDaysInput(formatNumberInput(c.contractPeriodDays ?? 10));
    setDiscountPercentInput(formatNumberInput(c.discountPercent));
    setIncludeVat(c.includeVat);
    setStartDate(c.startDate);
    setEndDate(c.endDate);
    setStatus(c.status);
    setTerms(c.terms || '');
    setAgreementAr(c.agreementAr || DEFAULT_CONTRACT_CLAUSES.agreementAr);
    setAgreementEn(c.agreementEn || DEFAULT_CONTRACT_CLAUSES.agreementEn);
    setMaterialAr(c.materialAr || DEFAULT_CONTRACT_CLAUSES.materialAr);
    setMaterialEn(c.materialEn || DEFAULT_CONTRACT_CLAUSES.materialEn);
    setModalOpen(true);
  };

  const containerCountNum = Math.max(1, Math.floor(parseSafeNumber(containerCountInput, 1)));
  const tripPriceNum = parseSafeNumber(tripPriceInput, 0);
  const monthlyDumpingNum = Math.max(1, Math.floor(parseSafeNumber(monthlyDumpingInput, 1)));
  const additionalTripNum = parseSafeNumber(additionalTripInput, 0);
  const contractPeriodDaysNum = Math.max(1, Math.floor(parseSafeNumber(contractPeriodDaysInput, 10)));
  const discountPercentNum =
    contractType === 'discounted'
      ? Math.min(100, parseSafeNumber(discountPercentInput, 0))
      : 0;

  const previewCalc = calculateContractTotals(
    {
      containerCount: containerCountNum,
      tripPrice: tripPriceNum,
      monthlyDumpingPerCont: monthlyDumpingNum,
      contractType,
      discountPercent: discountPercentNum,
      includeVat,
    },
    vatRate
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(
        {
          contractNumber: toEnglishDigits(contractNumber).trim(),
          contractType,
          customerName: customerName.trim(),
          contactPerson: contactPerson.trim(),
          commercialReg: toEnglishDigits(commercialReg).trim(),
          taxNumber: toEnglishDigits(taxNumber).trim(),
          telephone: sanitizePhoneInput(telephone) || '0',
          ext: sanitizeIntInput(ext) || '0',
          fax: sanitizePhoneInput(fax) || '0',
          phone: sanitizePhoneInput(phone),
          city: city.trim(),
          cityEn: cityEn.trim(),
          district: district.trim(),
          address: address.trim(),
          addressEn: addressEn.trim(),
          containerSize: containerSize.trim(),
          containerCount: containerCountNum,
          tripPrice: tripPriceNum,
          monthlyDumpingPerCont: monthlyDumpingNum,
          additionalTripPrice: additionalTripNum,
          contractPeriodDays: contractPeriodDaysNum,
          discountPercent: discountPercentNum,
          includeVat,
          startDate,
          endDate: endDate < startDate ? startDate : endDate,
          status,
          terms: terms.trim(),
          agreementAr: agreementAr.trim() || DEFAULT_CONTRACT_CLAUSES.agreementAr,
          agreementEn: agreementEn.trim() || DEFAULT_CONTRACT_CLAUSES.agreementEn,
          materialAr: materialAr.trim() || DEFAULT_CONTRACT_CLAUSES.materialAr,
          materialEn: materialEn.trim() || DEFAULT_CONTRACT_CLAUSES.materialEn,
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
            { id: 'standard', label: 'عقد بدون خصم' },
            { id: 'discounted', label: 'عقود مع خصم' },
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
            عقد جديد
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
          لا توجد عقود مسجلة حالياً. اضغط على «عقد جديد» لإنشاء عقد ثنائي اللغة (عربي / إنجليزي) مطابق لنموذجك الرسمي.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse whitespace-nowrap">
            <thead>
              <tr className="bg-[#595959] text-white">
                <th className="px-3 py-2.5 text-center border-l border-white/15">رقم العقد</th>
                <th className="px-3 py-2.5 text-right border-l border-white/15">اسم العميل</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">الجوال</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">المقاس / العدد</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">السعر</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">إجمالي التفريغات</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">الخصم</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">الإجمالي</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">التاريخ</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">الحالة</th>
                <th className="px-3 py-2.5 text-center">معاينة / طباعة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((c, idx) => {
                const calc = calculateContractTotals(c, vatRate);
                return (
                  <tr key={c.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                    <td className="px-3 py-2.5 text-center font-mono font-bold text-red-700 border-l border-slate-200">
                      {c.contractNumber}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-900 border-l border-slate-200">
                      {c.customerName}
                      {c.contactPerson && (
                        <div className="text-[10px] text-slate-500 font-normal">
                          المسؤول: {c.contactPerson}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono num-ltr text-slate-700 border-l border-slate-200">
                      {c.phone || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-center text-slate-700 border-l border-slate-200">
                      {calc.containers} × {c.containerSize || '12 ياردة'}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                      {formatCurrency(c.tripPrice)}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                      {calc.totalDumping}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                      {calc.discountPercent > 0 ? `${calc.discountPercent}%` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-900 border-l border-slate-200">
                      {formatCurrency(calc.grandTotal)}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono num-ltr text-slate-600 border-l border-slate-200">
                      {formatDisplayDate(c.startDate)}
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
                          onClick={() => setPreviewContract(c)}
                          title="معاينة العقد"
                          className="p-1 text-slate-700 hover:bg-slate-200 rounded cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrint(c)}
                          title="طباعة العقد"
                          className="p-1 text-[#0F2744] hover:bg-slate-100 rounded cursor-pointer"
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

      {/* Exact Bilingual Contract Preview Modal */}
      {previewContract && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 no-print">
          <div className="bg-slate-100 border border-slate-300 rounded-lg w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 bg-[#595959] text-white shrink-0">
              <div className="text-sm font-bold">
                معاينة عقد تأجير حاويات رقم{' '}
                <span className="font-mono num-ltr text-red-200">{previewContract.contractNumber}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onPrint(previewContract)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white text-black rounded hover:bg-slate-100 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  طباعة العقد
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewContract(null)}
                  className="p-1 text-white/80 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto p-5">
              <ContractDocumentView contract={previewContract} settings={settings} preview />
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Contract Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#595959] text-white shrink-0">
              <h3 className="text-sm font-bold">
                {editing
                  ? `تعديل عقد تأجير حاويات رقم ${editing.contractNumber}`
                  : 'إنشاء عقد تأجير حاويات (عربي / إنجليزي)'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-5">
              {/* Header Meta */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    رقم العقد
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={contractNumber}
                    onChange={(e) => setContractNumber(toEnglishDigits(e.target.value))}
                    className="w-full px-3 py-1.5 text-sm font-mono font-bold text-red-700 text-right border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">تاريخ العقد</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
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
                      if (t === 'standard') setDiscountPercentInput('0');
                    }}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option value="standard">بدون خصم</option>
                    <option value="discounted">مع خصم</option>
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
              </div>

              {/* Customer Info */}
              <section className="space-y-3">
                <h4 className="text-xs font-bold text-white bg-[#595959] px-3 py-1.5 rounded-sm">
                  بيانات العميل / Customer Information
                </h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      اسم العميل / Customer Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      الشخص المسؤول / Contact Person
                    </label>
                    <input
                      type="text"
                      value={contactPerson}
                      onChange={(e) => setContactPerson(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      الجوال / Mobile
                    </label>
                    <input
                      type="tel"
                      inputMode="tel"
                      dir="ltr"
                      value={phone}
                      onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                      className="w-full px-3 py-1.5 text-sm font-mono text-right border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      الهاتف / Telephone
                    </label>
                    <input
                      type="tel"
                      inputMode="tel"
                      dir="ltr"
                      value={telephone}
                      onChange={(e) => setTelephone(sanitizePhoneInput(e.target.value))}
                      className="w-full px-3 py-1.5 text-sm font-mono text-right border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      التحويلة / Ext
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={ext}
                      onChange={(e) => setExt(sanitizeIntInput(e.target.value))}
                      className="w-full px-3 py-1.5 text-sm font-mono text-right border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      الفاكس / FAX
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={fax}
                      onChange={(e) => setFax(sanitizePhoneInput(e.target.value))}
                      className="w-full px-3 py-1.5 text-sm font-mono text-right border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      المدينة (عربي)
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">City (EN)</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={cityEn}
                      onChange={(e) => setCityEn(e.target.value)}
                      placeholder="DAMMAM"
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      السجل التجاري
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={commercialReg}
                      onChange={(e) => setCommercialReg(sanitizeIntInput(e.target.value))}
                      className="w-full px-3 py-1.5 text-sm font-mono text-right border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      الرقم الضريبي
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={taxNumber}
                      onChange={(e) => setTaxNumber(sanitizeIntInput(e.target.value))}
                      className="w-full px-3 py-1.5 text-sm font-mono text-right border border-slate-300 rounded-md"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      العنوان (عربي) — الحي / الصناعية
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="مثال: الدمام الصناعية الثانية"
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Address (EN)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={addressEn}
                      onChange={(e) => setAddressEn(e.target.value)}
                      placeholder="second dammam industrial city"
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                </div>
              </section>

              {/* Service Details */}
              <section className="space-y-3">
                <h4 className="text-xs font-bold text-white bg-[#595959] px-3 py-1.5 rounded-sm">
                  تفاصيل الخدمة / Service Details
                </h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      مقاس الحاوية (ياردة)
                    </label>
                    <input
                      type="text"
                      value={containerSize}
                      onChange={(e) => setContainerSize(e.target.value)}
                      placeholder="12 ياردة"
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      سعر الحاوية / ريال
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      dir="ltr"
                      value={tripPriceInput}
                      onChange={(e) => setTripPriceInput(sanitizeDecimalInput(e.target.value))}
                      onFocus={(e) => e.target.select()}
                      className="w-full px-3 py-1.5 text-sm font-mono text-right border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      عدد الحاويات
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={containerCountInput}
                      onChange={(e) => setContainerCountInput(sanitizeIntInput(e.target.value))}
                      onFocus={(e) => e.target.select()}
                      className="w-full px-3 py-1.5 text-sm font-mono text-right border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      التفريغات الشهرية / للحاوية
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={monthlyDumpingInput}
                      onChange={(e) => setMonthlyDumpingInput(sanitizeIntInput(e.target.value))}
                      onFocus={(e) => e.target.select()}
                      className="w-full px-3 py-1.5 text-sm font-mono text-right border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      سعر الردود الإضافية (ريال)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      dir="ltr"
                      value={additionalTripInput}
                      onChange={(e) => setAdditionalTripInput(sanitizeDecimalInput(e.target.value))}
                      onFocus={(e) => e.target.select()}
                      className="w-full px-3 py-1.5 text-sm font-mono text-right border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      مدة العقد (يوم)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={contractPeriodDaysInput}
                      onChange={(e) => setContractPeriodDaysInput(sanitizeIntInput(e.target.value))}
                      onFocus={(e) => e.target.select()}
                      className="w-full px-3 py-1.5 text-sm font-mono text-right border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      انتهاء العقد
                    </label>
                    <input
                      type="date"
                      required
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                  {contractType === 'discounted' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        نسبة الخصم %
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        dir="ltr"
                        value={discountPercentInput}
                        onChange={(e) => setDiscountPercentInput(sanitizeDecimalInput(e.target.value))}
                        onFocus={(e) => e.target.select()}
                        className="w-full px-3 py-1.5 text-sm font-mono text-right border border-slate-300 rounded-md"
                      />
                    </div>
                  )}
                </div>

                {/* Live Calculation Summary matching Image 1 */}
                <div className="bg-[#E7E7E7] border border-[#595959] rounded-sm p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-4">
                    <span>
                      إجمالي التفريغات:{' '}
                      <strong className="font-mono">{previewCalc.totalDumping}</strong>
                    </span>
                    <span>
                      الإجمالي الشهري:{' '}
                      <strong className="font-mono">
                        {formatCurrency(previewCalc.totalMonthlyPrice)}
                      </strong>
                    </span>
                    <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeVat}
                        onChange={(e) => setIncludeVat(e.target.checked)}
                      />
                      شامل الضريبة ({vatRate}%)
                    </label>
                  </div>
                  <div className="text-sm font-bold text-black">
                    الإجمالي النهائي:{' '}
                    <span className="font-mono">{formatCurrency(previewCalc.grandTotal)}</span>
                  </div>
                </div>
              </section>

              {/* Optional Editable Bilingual Clauses */}
              <section className="border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setShowClauses((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-black cursor-pointer"
                >
                  {showClauses ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  تعديل بنود الاتفاقية والمواد والشروط الإضافية (اختياري)
                </button>
                {showClauses && (
                  <div className="mt-3 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          الاتفاقية (عربي)
                        </label>
                        <textarea
                          rows={3}
                          value={agreementAr}
                          onChange={(e) => setAgreementAr(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1" dir="ltr">
                          Agreement (EN)
                        </label>
                        <textarea
                          rows={3}
                          dir="ltr"
                          value={agreementEn}
                          onChange={(e) => setAgreementEn(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          المواد المسموح بها (عربي)
                        </label>
                        <textarea
                          rows={3}
                          value={materialAr}
                          onChange={(e) => setMaterialAr(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1" dir="ltr">
                          Material (EN)
                        </label>
                        <textarea
                          rows={3}
                          dir="ltr"
                          value={materialEn}
                          onChange={(e) => setMaterialEn(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        شروط إضافية (اختياري)
                      </label>
                      <textarea
                        rows={2}
                        value={terms}
                        onChange={(e) => setTerms(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                      />
                    </div>
                  </div>
                )}
              </section>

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
                  className="px-6 py-2 text-xs font-semibold text-white bg-[#595959] hover:bg-[#404040] rounded-md disabled:opacity-60 cursor-pointer"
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
