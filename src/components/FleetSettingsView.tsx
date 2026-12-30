import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Database, Download, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import type { CompanySettings, ContainerStatus, Driver, FleetContainer } from '../types';
import {
  CONTAINER_STATUS_LABELS,
  parseSafeNumber,
  sanitizeDecimalInput,
  sanitizeIntInput,
  sanitizePhoneInput,
  toEnglishDigits,
} from '../utils/calculations';

interface FleetSettingsViewProps {
  containers: FleetContainer[];
  drivers: Driver[];
  settings: CompanySettings;
  onAddContainer: (data: { containerNumber: string; size: string; status: ContainerStatus; notes?: string }) => Promise<void>;
  onBulkGenerateContainers: (startNum: number, count: number, size: string) => Promise<void>;
  onUpdateContainerStatus: (id: string, status: ContainerStatus) => Promise<void>;
  onDeleteContainer: (id: string) => Promise<void>;
  onAddDriver: (data: { name: string; truckNumber: string; phone?: string; active: boolean }) => Promise<void>;
  onDeleteDriver: (id: string) => Promise<void>;
  onSaveSettings: (data: Omit<CompanySettings, 'ownerId' | 'updatedAt'>) => Promise<void>;
  onSeedSample: () => Promise<void>;
  onRequestReset: () => void;
  onExportBackup: () => void;
  onImportBackup: (fileText: string) => void;
  seeding: boolean;
}

export function FleetSettingsView({
  containers,
  drivers,
  settings,
  onAddContainer,
  onBulkGenerateContainers,
  onUpdateContainerStatus,
  onDeleteContainer,
  onAddDriver,
  onDeleteDriver,
  onSaveSettings,
  onSeedSample,
  onRequestReset,
  onExportBackup,
  onImportBackup,
  seeding,
}: FleetSettingsViewProps) {
  const [subTab, setSubTab] = useState<'containers' | 'drivers' | 'company'>('containers');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleBackupFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportBackup(reader.result);
      }
    };
    reader.readAsText(file, 'utf8');
    e.target.value = '';
  };

  // Container form
  const [cntNumber, setCntNumber] = useState('');
  const [cntSize, setCntSize] = useState('12 ياردة');
  const [bulkStartInput, setBulkStartInput] = useState('101');
  const [bulkCountInput, setBulkCountInput] = useState('50');
  const [bulking, setBulking] = useState(false);

  // Driver form
  const [drvName, setDrvName] = useState('');
  const [drvTruck, setDrvTruck] = useState('');
  const [drvPhone, setDrvPhone] = useState('');

  // Company form
  const [companyName, setCompanyName] = useState(settings.companyName);
  const [commercialReg, setCommercialReg] = useState(settings.commercialReg || '');
  const [taxNumber, setTaxNumber] = useState(settings.taxNumber || '');
  const [phone, setPhone] = useState(settings.phone || '');
  const [city, setCity] = useState(settings.city || '');
  const [address, setAddress] = useState(settings.address || '');
  const [defaultRentalDaysInput, setDefaultRentalDaysInput] = useState(String(settings.defaultRentalDays));
  const [defaultContainerPriceInput, setDefaultContainerPriceInput] = useState(String(settings.defaultContainerPrice));
  const [defaultTotalContainersInput, setDefaultTotalContainersInput] = useState(String(settings.defaultTotalContainers));
  const [vatRateInput, setVatRateInput] = useState(String(settings.vatRate));
  const [savingSettings, setSavingSettings] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleAddCnt = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = toEnglishDigits(cntNumber).trim();
    if (!cleaned) return;
    await onAddContainer({ containerNumber: cleaned, size: cntSize, status: 'available' });
    setCntNumber('');
  };

  const handleBulk = async () => {
    setBulking(true);
    try {
      const startNum = Math.max(1, Math.floor(parseSafeNumber(bulkStartInput, 1)));
      const countNum = Math.min(100, Math.max(1, Math.floor(parseSafeNumber(bulkCountInput, 1))));
      await onBulkGenerateContainers(startNum, countNum, cntSize);
    } finally {
      setBulking(false);
    }
  };

  const handleAddDrv = async (e: FormEvent) => {
    e.preventDefault();
    if (!drvName.trim() || !drvTruck.trim()) return;
    await onAddDriver({
      name: drvName.trim(),
      truckNumber: toEnglishDigits(drvTruck).trim(),
      phone: sanitizePhoneInput(drvPhone),
      active: true,
    });
    setDrvName('');
    setDrvTruck('');
    setDrvPhone('');
  };

  const handleCompanySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSavedNotice(false);
    try {
      await onSaveSettings({
        companyName: companyName.trim(),
        commercialReg: toEnglishDigits(commercialReg).trim(),
        taxNumber: toEnglishDigits(taxNumber).trim(),
        phone: sanitizePhoneInput(phone),
        city: city.trim(),
        address: address.trim(),
        defaultRentalDays: Math.max(1, Math.floor(parseSafeNumber(defaultRentalDaysInput, 11))),
        defaultContainerPrice: parseSafeNumber(defaultContainerPriceInput, 0),
        defaultTotalContainers: Math.max(1, Math.floor(parseSafeNumber(defaultTotalContainersInput, 50))),
        vatRate: Math.min(100, parseSafeNumber(vatRateInput, 15)),
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
      <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
        <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md">
          {[
            { id: 'containers', label: `أسطول الحاويات (${containers.length})` },
            { id: 'drivers', label: `السائقون والشاحنات (${drivers.length})` },
            { id: 'company', label: 'بيانات المنشأة والإعدادات' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as typeof subTab)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                subTab === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleBackupFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            حفظ نسخة على الجهاز
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            استعادة نسخة
          </button>
          <button
            type="button"
            onClick={() => void onSeedSample()}
            disabled={seeding}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F2744] bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Database className="w-3.5 h-3.5" />
            {seeding ? 'جاري الإضافة...' : 'إضافة بيانات تجريبية'}
          </button>
          <button
            type="button"
            onClick={onRequestReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-md hover:bg-red-100 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            مسح وتصفير البيانات
          </button>
        </div>
      </div>

      {subTab === 'containers' && (
        <div className="p-5 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pb-5 border-b border-slate-200">
            <form onSubmit={handleAddCnt} className="flex flex-wrap items-end gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">رقم الحاوية</label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  required
                  value={cntNumber}
                  onChange={(e) => setCntNumber(toEnglishDigits(e.target.value))}
                  placeholder="مثال: 151"
                  className="w-28 px-3 py-1.5 text-xs font-mono text-right border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">المقاس</label>
                <select
                  value={cntSize}
                  onChange={(e) => setCntSize(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="12 ياردة">12 ياردة</option>
                  <option value="20 ياردة">20 ياردة</option>
                  <option value="30 ياردة">30 ياردة</option>
                </select>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F2744] rounded-md cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                إضافة حاوية
              </button>
            </form>

            <div className="flex flex-wrap items-end gap-2 lg:justify-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">توليد من رقم</label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={bulkStartInput}
                  onChange={(e) => setBulkStartInput(sanitizeIntInput(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  className="w-24 px-2.5 py-1.5 text-xs font-mono text-right border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">العدد</label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={bulkCountInput}
                  onChange={(e) => setBulkCountInput(sanitizeIntInput(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  className="w-20 px-2.5 py-1.5 text-xs font-mono text-right border border-slate-300 rounded-md"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleBulk()}
                disabled={bulking}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 disabled:opacity-60 cursor-pointer"
              >
                {bulking ? 'جاري التوليد...' : 'توليد دفعة حاويات'}
              </button>
            </div>
          </div>

          {containers.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              لم يتم تسجيل أرقام حاويات مفصلة بعد. يمكنك توليد 50 حاوية تلقائياً (مثلاً من 101 إلى 150) أو إضافتها واحدة تلو الأخرى.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5">
              {containers.map((c) => (
                <div
                  key={c.id}
                  className={`border rounded-md p-2.5 text-center space-y-2 ${
                    c.status === 'maintenance'
                      ? 'bg-amber-50 border-amber-200'
                      : c.status === 'out'
                      ? 'bg-red-50 border-red-200'
                      : 'bg-emerald-50/60 border-emerald-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-500">{c.size}</span>
                    <button
                      type="button"
                      onClick={() => void onDeleteContainer(c.id)}
                      className="text-slate-400 hover:text-red-700 cursor-pointer"
                      title="حذف"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="font-mono text-base font-bold text-slate-900">{c.containerNumber}</div>
                  <select
                    value={c.status}
                    onChange={(e) => void onUpdateContainerStatus(c.id, e.target.value as ContainerStatus)}
                    className="w-full text-[11px] py-1 px-1 bg-white border border-slate-300 rounded"
                  >
                    {Object.entries(CONTAINER_STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'drivers' && (
        <div className="p-5 space-y-5">
          <form onSubmit={handleAddDrv} className="flex flex-wrap items-end gap-3 pb-5 border-b border-slate-200">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">اسم السائق *</label>
              <input
                type="text"
                required
                value={drvName}
                onChange={(e) => setDrvName(e.target.value)}
                placeholder="مثال: شعيب"
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">رقم الشاحنة *</label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                required
                value={drvTruck}
                onChange={(e) => setDrvTruck(toEnglishDigits(e.target.value))}
                placeholder="مثال: 9193"
                className="px-3 py-1.5 text-xs font-mono text-right border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">رقم الجوال</label>
              <input
                type="tel"
                inputMode="tel"
                dir="ltr"
                value={drvPhone}
                onChange={(e) => setDrvPhone(sanitizePhoneInput(e.target.value))}
                placeholder="0501239193"
                className="px-3 py-1.5 text-xs font-mono text-right border border-slate-300 rounded-md"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-4 py-1.5 text-xs font-semibold text-white bg-[#0F2744] rounded-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              إضافة سائق
            </button>
          </form>

          {drivers.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">لا يوجد سائقون مسجلون حالياً.</div>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#0F2744] text-white">
                  <th className="px-3 py-2.5 text-right border-l border-white/15">اسم السائق</th>
                  <th className="px-3 py-2.5 text-center border-l border-white/15">رقم الشاحنة</th>
                  <th className="px-3 py-2.5 text-center border-l border-white/15">الجوال</th>
                  <th className="px-3 py-2.5 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {drivers.map((d) => (
                  <tr key={d.id}>
                    <td className="px-3 py-2.5 font-semibold text-slate-900 border-l border-slate-200">{d.name}</td>
                    <td className="px-3 py-2.5 text-center font-mono text-sky-900 border-l border-slate-200">{d.truckNumber}</td>
                    <td className="px-3 py-2.5 text-center font-mono num-ltr text-slate-600 border-l border-slate-200">{d.phone || '—'}</td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => void onDeleteDriver(d.id)}
                        className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                        title="حذف"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {subTab === 'company' && (
        <form onSubmit={handleCompanySubmit} className="p-5 max-w-2xl space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">اسم المؤسسة / الشركة (يظهر في الإيصالات والعقود)</label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">السجل التجاري</label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={commercialReg}
                onChange={(e) => setCommercialReg(sanitizeIntInput(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono text-right border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">الرقم الضريبي</label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={taxNumber}
                onChange={(e) => setTaxNumber(sanitizeIntInput(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono text-right border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">رقم الهاتف</label>
              <input
                type="tel"
                inputMode="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono text-right border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">المدينة</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">العنوان الوطني / التفصيلي</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">أيام الإيجار الافتراضية</label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={defaultRentalDaysInput}
                onChange={(e) => setDefaultRentalDaysInput(sanitizeIntInput(e.target.value))}
                onFocus={(e) => e.target.select()}
                className="w-full px-3 py-2 text-sm font-mono text-right border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">السعر الافتراضي للرد (ر.س)</label>
              <input
                type="text"
                inputMode="decimal"
                dir="ltr"
                value={defaultContainerPriceInput}
                onChange={(e) => setDefaultContainerPriceInput(sanitizeDecimalInput(e.target.value))}
                onFocus={(e) => e.target.select()}
                className="w-full px-3 py-2 text-sm font-mono text-right border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">عدد الحاويات الافتراضي (في حال عدم التوليد)</label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={defaultTotalContainersInput}
                onChange={(e) => setDefaultTotalContainersInput(sanitizeIntInput(e.target.value))}
                onFocus={(e) => e.target.select()}
                className="w-full px-3 py-2 text-sm font-mono text-right border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">نسبة الضريبة %</label>
              <input
                type="text"
                inputMode="decimal"
                dir="ltr"
                value={vatRateInput}
                onChange={(e) => setVatRateInput(sanitizeDecimalInput(e.target.value))}
                onFocus={(e) => e.target.select()}
                className="w-full px-3 py-2 text-sm font-mono text-right border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={savingSettings}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-md disabled:opacity-60 cursor-pointer"
            >
              {savingSettings ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
            </button>
            {savedNotice && (
              <span className="text-xs font-semibold text-emerald-700">تم حفظ الإعدادات بنجاح</span>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
