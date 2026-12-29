import type { CompanySettings, Contract } from '../types';
import {
  calculateContractTotals,
  DEFAULT_CONTRACT_CLAUSES,
  extractContainerSizeNumber,
  formatDisplayDate,
  formatPlainNumber,
} from '../utils/calculations';

interface ContractDocumentViewProps {
  contract: Contract;
  settings: CompanySettings;
  preview?: boolean;
}

/**
 * Exact formal bilingual Arabic/English Dumpster Rental Contract layout
 * matching the user's attached reference contract (image_76f67b38.png).
 */
export function ContractDocumentView({
  contract: c,
  settings,
  preview = false,
}: ContractDocumentViewProps) {
  const sizeNum = extractContainerSizeNumber(c.containerSize);
  const calc = calculateContractTotals(c, settings.vatRate);
  const periodDays = c.contractPeriodDays ?? 10;
  const additionalTrips = c.additionalTripPrice ?? 0;

  const agreementAr = c.agreementAr?.trim() || DEFAULT_CONTRACT_CLAUSES.agreementAr;
  const agreementEn = c.agreementEn?.trim() || DEFAULT_CONTRACT_CLAUSES.agreementEn;
  const materialAr = c.materialAr?.trim() || DEFAULT_CONTRACT_CLAUSES.materialAr;
  const materialEn = c.materialEn?.trim() || DEFAULT_CONTRACT_CLAUSES.materialEn;

  const serviceRows: Array<{
    arLabel: string;
    value: string;
    arUnit: string;
    enUnit: string;
    enLabel: string;
    highlight?: boolean;
  }> = [
    {
      arLabel: 'مقاس الحاوية',
      value: sizeNum,
      arUnit: 'ياردة',
      enUnit: 'Yards',
      enLabel: 'Container Size',
    },
    {
      arLabel: 'سعر الحاوية / الرد',
      value: formatPlainNumber(calc.pricePerContainer),
      arUnit: 'ريال',
      enUnit: 'SAR',
      enLabel: 'Price/Container',
    },
    {
      arLabel: 'عدد الحاويات',
      value: formatPlainNumber(calc.containers),
      arUnit: 'حاوية',
      enUnit: 'Container',
      enLabel: 'No. of Containers',
    },
    {
      arLabel: 'عدد التفريغات الشهري / للحاوية',
      value: formatPlainNumber(calc.monthlyDumpingPerCont),
      arUnit: 'تفريغ',
      enUnit: 'Dumping',
      enLabel: 'Monthly Dumping/Cont.',
    },
    {
      arLabel: 'إجمالي التفريغات',
      value: formatPlainNumber(calc.totalDumping),
      arUnit: 'تفريغ',
      enUnit: 'Dumping',
      enLabel: 'Total Dumping',
    },
    {
      arLabel: 'إجمالي السعر الشهري',
      value: formatPlainNumber(calc.totalMonthlyPrice),
      arUnit: 'ريال',
      enUnit: 'SAR',
      enLabel: 'Total Monthly Price',
    },
    {
      arLabel: 'الردود الإضافية',
      value: formatPlainNumber(additionalTrips),
      arUnit: 'ريال',
      enUnit: 'SAR',
      enLabel: 'Additional Trips',
    },
    {
      arLabel: 'مدة العقد',
      value: formatPlainNumber(periodDays),
      arUnit: 'يوم',
      enUnit: 'Days',
      enLabel: 'Contract Period',
    },
  ];

  if (calc.discountPercent > 0) {
    serviceRows.push({
      arLabel: `الخصم (${calc.discountPercent}%)`,
      value: `- ${formatPlainNumber(calc.discountAmount)}`,
      arUnit: 'ريال',
      enUnit: 'SAR',
      enLabel: `Discount (${calc.discountPercent}%)`,
    });
  }

  if (c.includeVat) {
    serviceRows.push({
      arLabel: `ضريبة القيمة المضافة (${settings.vatRate}%)`,
      value: formatPlainNumber(calc.vatAmount),
      arUnit: 'ريال',
      enUnit: 'SAR',
      enLabel: `VAT (${settings.vatRate}%)`,
    });
  }

  return (
    <div
      className={`bg-white text-black ${
        preview ? 'p-5 border border-slate-300 shadow-sm' : 'p-6'
      }`}
      dir="rtl"
      style={{ fontFamily: 'Tahoma, Arial, sans-serif' }}
    >
      {/* Top 3-Column Formal Header Bar */}
      <table className="w-full border-collapse border border-[#595959] text-xs">
        <tbody>
          <tr className="bg-[#BFBFBF] text-black font-bold">
            <td className="border border-[#595959] px-3 py-1.5 text-center w-[28%]">
              السجل التجاري
            </td>
            <td className="border border-[#595959] px-3 py-1.5 text-center w-[44%] text-sm">
              عقد تأجير حاويات
            </td>
            <td className="border border-[#595959] px-3 py-1.5 text-center w-[28%]">
              الرقم الضريبي
            </td>
          </tr>
          <tr className="bg-[#E7E7E7] font-bold">
            <td className="border border-[#595959] px-3 py-1.5 text-center font-mono num-ltr">
              {settings.commercialReg || '—'}
            </td>
            <td className="border border-[#595959] px-3 py-1.5 text-center" dir="ltr">
              Dumpster Rental Contract
            </td>
            <td className="border border-[#595959] px-3 py-1.5 text-center font-mono num-ltr">
              {settings.taxNumber || '—'}
            </td>
          </tr>
        </tbody>
      </table>

      {/* Company Name + Contract No & Date Row */}
      <div className="flex items-stretch justify-between gap-4 my-3">
        <div className="flex items-stretch border border-[#595959]">
          <div className="bg-[#595959] text-white px-3 py-1.5 text-center flex flex-col justify-center leading-tight">
            <span className="text-[11px] font-bold">رقم العقد</span>
            <span className="text-[10px]" dir="ltr">Contract No.</span>
          </div>
          <div className="px-5 py-1.5 flex items-center justify-center text-red-700 font-bold text-base font-mono num-ltr min-w-[90px]">
            {c.contractNumber}
          </div>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center text-center px-2">
          <div className="text-sm font-bold text-black">{settings.companyName}</div>
          <div className="text-[11px] text-[#404040]">
            {settings.city || ''}
            {settings.address ? ` — ${settings.address}` : ''}
            {settings.phone ? ` · ${settings.phone}` : ''}
          </div>
        </div>

        <div className="flex items-stretch border border-[#595959]">
          <div className="px-4 py-1.5 flex items-center justify-center font-bold text-xs font-mono num-ltr min-w-[100px]">
            {formatDisplayDate(c.startDate)}
          </div>
          <div className="bg-[#595959] text-white px-3 py-1.5 text-center flex flex-col justify-center leading-tight">
            <span className="text-[11px] font-bold">التاريخ</span>
            <span className="text-[10px]" dir="ltr">Date</span>
          </div>
        </div>
      </div>

      {/* Thick Solid Divider */}
      <div className="h-2 bg-black w-full mb-3" />

      {/* Section 1: Customer Information */}
      <table className="w-full border-collapse border border-[#595959] text-[11px] mb-3">
        <thead>
          <tr className="bg-[#595959] text-white">
            <th className="border border-[#595959] px-2.5 py-1.5 text-right w-1/2 font-bold">
              بيانات العميل
            </th>
            <th className="border border-[#595959] px-2.5 py-1.5 text-left w-1/2 font-bold" dir="ltr">
              Customer Information
            </th>
          </tr>
        </thead>
        <tbody>
          {[
            {
              arLabel: 'اسم العميل',
              arVal: c.customerName || '—',
              enLabel: 'Customer Name',
              enVal: c.customerName || '—',
            },
            {
              arLabel: 'الشخص المسؤول',
              arVal: c.contactPerson || '—',
              enLabel: 'Contact Person',
              enVal: c.contactPerson || '—',
            },
            {
              arLabel: 'الهاتف',
              arVal: c.telephone || '0',
              enLabel: 'Telephone',
              enVal: c.telephone || '0',
              mono: true,
            },
            {
              arLabel: 'التحويلة',
              arVal: c.ext || '0',
              enLabel: 'Ext',
              enVal: c.ext || '0',
              mono: true,
            },
            {
              arLabel: 'الفاكس',
              arVal: c.fax || '0',
              enLabel: 'FAX',
              enVal: c.fax || '0',
              mono: true,
            },
            {
              arLabel: 'الجوال',
              arVal: c.phone || '0',
              enLabel: 'Mobile',
              enVal: c.phone || '0',
              mono: true,
            },
            {
              arLabel: 'المدينة',
              arVal: c.city || 'الدمام',
              enLabel: 'City',
              enVal: c.cityEn || c.city || 'DAMMAM',
            },
            {
              arLabel: 'العنوان',
              arVal: [c.district, c.address].filter(Boolean).join(' — ') || '—',
              enLabel: 'Address',
              enVal: c.addressEn || [c.district, c.address].filter(Boolean).join(' - ') || '—',
            },
          ].map((row, idx) => (
            <tr key={row.enLabel} className={idx % 2 === 1 ? 'bg-[#F2F2F2]' : 'bg-white'}>
              <td className="border border-[#595959] p-0">
                <div className="flex">
                  <div className="w-[34%] bg-[#D9D9D9] px-2 py-1 font-bold border-l border-[#595959]">
                    {row.arLabel}
                  </div>
                  <div
                    className={`flex-1 px-2 py-1 font-semibold ${
                      row.mono ? 'font-mono num-ltr text-right' : 'text-right'
                    }`}
                  >
                    {row.arVal}
                  </div>
                </div>
              </td>
              <td className="border border-[#595959] p-0" dir="ltr">
                <div className="flex">
                  <div className="w-[34%] bg-[#D9D9D9] px-2 py-1 font-bold border-r border-[#595959] text-left">
                    {row.enLabel}
                  </div>
                  <div
                    className={`flex-1 px-2 py-1 font-semibold text-left ${
                      row.mono ? 'font-mono' : ''
                    }`}
                  >
                    {row.enVal}
                  </div>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Section 2: Service Details (Symmetric Bilingual Table) */}
      <table className="w-full border-collapse border border-[#595959] text-[11px] mb-3">
        <thead>
          <tr className="bg-[#595959] text-white">
            <th colSpan={3} className="border border-[#595959] px-2.5 py-1.5 text-right font-bold">
              تفاصيل الخدمة
            </th>
            <th
              colSpan={3}
              className="border border-[#595959] px-2.5 py-1.5 text-left font-bold"
              dir="ltr"
            >
              Service Details
            </th>
          </tr>
        </thead>
        <tbody>
          {serviceRows.map((row, idx) => (
            <tr key={row.enLabel} className={idx % 2 === 1 ? 'bg-[#E7E7E7]' : 'bg-white'}>
              <td className="border border-[#595959] px-2.5 py-1.5 font-bold text-right w-[24%]">
                {row.arLabel}
              </td>
              <td className="border border-[#595959] px-2 py-1.5 text-center font-mono font-bold num-ltr w-[14%]">
                {row.value}
              </td>
              <td className="border border-[#595959] px-2 py-1.5 text-center font-semibold w-[12%]">
                {row.arUnit}
              </td>
              <td className="border border-[#595959] px-2 py-1.5 text-center font-semibold w-[12%]" dir="ltr">
                {row.enUnit}
              </td>
              <td className="border border-[#595959] px-2 py-1.5 text-center font-mono font-bold num-ltr w-[14%]" dir="ltr">
                {row.value}
              </td>
              <td className="border border-[#595959] px-2.5 py-1.5 font-bold text-left w-[24%]" dir="ltr">
                {row.enLabel}
              </td>
            </tr>
          ))}

          {/* Bold Total Row matching Image 1 */}
          <tr className="bg-[#BFBFBF] text-black font-bold text-xs">
            <td className="border border-[#595959] px-2.5 py-2 text-right">
              {c.includeVat ? 'الإجمالي شامل الضريبة' : 'السعر الإجمالي'}
            </td>
            <td className="border border-[#595959] px-2 py-2 text-center font-mono num-ltr text-sm">
              {formatPlainNumber(calc.grandTotal)}
            </td>
            <td className="border border-[#595959] px-2 py-2 text-center">ريال</td>
            <td className="border border-[#595959] px-2 py-2 text-center" dir="ltr">SAR</td>
            <td className="border border-[#595959] px-2 py-2 text-center font-mono num-ltr text-sm" dir="ltr">
              {formatPlainNumber(calc.grandTotal)}
            </td>
            <td className="border border-[#595959] px-2.5 py-2 text-left" dir="ltr">
              Total Price
            </td>
          </tr>
        </tbody>
      </table>

      {/* Contract Validity Strip */}
      <div className="flex items-center justify-between text-[11px] border border-[#595959] bg-[#F2F2F2] px-3 py-1 mb-3 font-semibold">
        <span>
          فترة العقد: من{' '}
          <span className="font-mono num-ltr">{formatDisplayDate(c.startDate)}</span> إلى{' '}
          <span className="font-mono num-ltr">{formatDisplayDate(c.endDate)}</span>
        </span>
        <span dir="ltr">
          Validity: {formatDisplayDate(c.startDate)} – {formatDisplayDate(c.endDate)}
        </span>
      </div>

      {/* Section 3: Agreement & Material Clauses */}
      <div className="space-y-2.5 text-[11px]">
        <table className="w-full border-collapse border border-[#595959]">
          <thead>
            <tr className="bg-[#595959] text-white">
              <th className="border border-[#595959] px-2.5 py-1 text-right w-1/2 font-bold">
                الاتفاقية
              </th>
              <th className="border border-[#595959] px-2.5 py-1 text-left w-1/2 font-bold" dir="ltr">
                Agreement
              </th>
            </tr>
          </thead>
          <tbody>
            <tr className="bg-[#E7E7E7]">
              <td className="border border-[#595959] p-2.5 text-right leading-relaxed font-semibold align-top">
                {agreementAr}
              </td>
              <td className="border border-[#595959] p-2.5 text-left leading-relaxed font-semibold align-top" dir="ltr">
                {agreementEn}
              </td>
            </tr>
          </tbody>
        </table>

        <table className="w-full border-collapse border border-[#595959]">
          <thead>
            <tr className="bg-[#595959] text-white">
              <th className="border border-[#595959] px-2.5 py-1 text-right w-1/2 font-bold">
                المواد المسموح بها
              </th>
              <th className="border border-[#595959] px-2.5 py-1 text-left w-1/2 font-bold" dir="ltr">
                Material
              </th>
            </tr>
          </thead>
          <tbody>
            <tr className="bg-[#E7E7E7]">
              <td className="border border-[#595959] p-2.5 text-right leading-relaxed font-semibold align-top">
                {materialAr}
              </td>
              <td className="border border-[#595959] p-2.5 text-left leading-relaxed font-semibold align-top" dir="ltr">
                {materialEn}
              </td>
            </tr>
          </tbody>
        </table>

        {c.terms && (
          <div className="border border-[#595959] bg-white px-3 py-2">
            <div className="font-bold text-black mb-0.5">شروط إضافية / Additional Terms:</div>
            <p className="whitespace-pre-line text-[#262626] leading-relaxed">{c.terms}</p>
          </div>
        )}
      </div>

      {/* Signatures */}
      <div className="grid grid-cols-2 gap-10 mt-8 pt-2 text-[11px] text-center">
        <div>
          <div className="font-bold text-black mb-10">
            الطرف الأول / Company — {settings.companyName}
          </div>
          <div className="border-t border-[#595959] pt-1 text-[#404040]">
            التوقيع والختم / Signature &amp; Stamp
          </div>
        </div>
        <div>
          <div className="font-bold text-black mb-10">
            الطرف الثاني / Customer — {c.customerName}
          </div>
          <div className="border-t border-[#595959] pt-1 text-[#404040]">
            التوقيع والختم / Signature &amp; Stamp
          </div>
        </div>
      </div>
    </div>
  );
}
