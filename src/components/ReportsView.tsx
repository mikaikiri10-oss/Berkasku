import React, {useMemo, useState} from 'react';
import {
  AlertCircle,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  ShieldCheck,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {CategoryRecord, DocumentRecord, TransactionRecord} from '../types/models';
import {evaluateDocumentStatus} from '../services/reminders';
import {exportMonthlyReportCSV, exportMonthlyReportPDF} from '../services/reports';
import {
  formatCompactCurrency,
  formatCurrency,
  formatDateShort,
  formatMonthLabel,
  getCurrentYearMonth,
} from '../utils/format';

interface ReportsViewProps {
  ownerName: string;
  transactions: TransactionRecord[];
  categories: CategoryRecord[];
  documents: DocumentRecord[];
  onOpenDocument: (doc: DocumentRecord) => void;
}

function getLastNMonths(baseYearMonth: string, count = 6): string[] {
  const [y, m] = baseYearMonth.split('-').map(Number);
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const dt = new Date(y, m - 1 - i, 1);
    const yy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    result.push(`${yy}-${mm}`);
  }
  return result;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  ownerName,
  transactions,
  categories,
  documents,
  onOpenDocument,
}) => {
  const [selectedMonth, setSelectedMonth] = useState(getCurrentYearMonth());
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const monthStats = useMemo(() => {
    const monthTx = transactions.filter((t) => t.date.startsWith(selectedMonth));
    let income = 0;
    let expense = 0;
    const catTotals = new Map<string, number>();

    for (const tx of monthTx) {
      if (tx.type === 'income') {
        income += tx.amount;
      } else {
        expense += tx.amount;
        catTotals.set(tx.categoryId, (catTotals.get(tx.categoryId) || 0) + tx.amount);
      }
    }

    const expenseByCategory = [...catTotals.entries()]
      .map(([catId, amount]) => ({
        catId,
        name: catMap.get(catId)?.name || 'Lainnya',
        color: catMap.get(catId)?.color || '#0D9488',
        amount,
        pct: expense > 0 ? Math.round((amount / expense) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    return {
      income,
      expense,
      balance: income - expense,
      count: monthTx.length,
      expenseByCategory,
    };
  }, [transactions, selectedMonth, catMap]);

  // 6-Month Financial Trend
  const trendData = useMemo(() => {
    const months = getLastNMonths(selectedMonth, 6);
    return months.map((ym) => {
      const monthTx = transactions.filter((t) => t.date.startsWith(ym));
      const pemasukan = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
      const pengeluaran = monthTx
        .filter((t) => t.type === 'expense')
        .reduce((s, t) => s + t.amount, 0);
      const [y, m] = ym.split('-').map(Number);
      const shortLabel = new Intl.DateTimeFormat('id-ID', {month: 'short'}).format(
        new Date(y, m - 1, 1)
      );
      return {
        label: shortLabel,
        pemasukan,
        pengeluaran,
        saldo: pemasukan - pengeluaran,
      };
    });
  }, [transactions, selectedMonth]);

  // Document Status Lists
  const docGroups = useMemo(() => {
    const active: Array<{doc: DocumentRecord; status: ReturnType<typeof evaluateDocumentStatus>}> = [];
    const expiring: Array<{doc: DocumentRecord; status: ReturnType<typeof evaluateDocumentStatus>}> = [];
    const expired: Array<{doc: DocumentRecord; status: ReturnType<typeof evaluateDocumentStatus>}> = [];

    for (const doc of documents) {
      const status = evaluateDocumentStatus(doc.expiryDate);
      if (status.tier === 'expired') {
        expired.push({doc, status});
      } else if (status.tier === 'active' || status.tier === 'no_expiry') {
        active.push({doc, status});
      } else {
        expiring.push({doc, status});
      }
    }

    return {active, expiring, expired};
  }, [documents]);

  return (
    <div className="space-y-6">
      {/* Header & Offline Export Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#102A28]">Laporan Offline</h2>
          <p className="text-xs text-[#4A6663] mt-0.5">
            Rekap keuangan periode {formatMonthLabel(selectedMonth)} serta audit masa berlaku dokumen
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            aria-label="Pilih bulan laporan"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="min-h-[42px] px-3.5 rounded-2xl bg-white text-xs font-semibold text-[#102A28] shadow-xs focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
          />
          <button
            type="button"
            onClick={() =>
              exportMonthlyReportPDF(selectedMonth, ownerName, transactions, categories, documents)
            }
            className="min-h-[42px] px-4 rounded-2xl bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Ekspor PDF
          </button>
          <button
            type="button"
            onClick={() => exportMonthlyReportCSV(selectedMonth, transactions, categories, documents)}
            className="min-h-[42px] px-4 rounded-2xl bg-white text-[#0F766E] text-xs font-semibold shadow-xs hover:bg-[#E7F5F2] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Ekspor CSV
          </button>
        </div>
      </div>

      {/* Monthly KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="neu-card p-5">
          <p className="text-xs text-[#4A6663]">Pemasukan Bulanan</p>
          <p className="mt-1.5 text-2xl font-bold text-[#059669] tabular-nums">
            {formatCurrency(monthStats.income)}
          </p>
        </div>
        <div className="neu-card p-5">
          <p className="text-xs text-[#4A6663]">Pengeluaran Bulanan</p>
          <p className="mt-1.5 text-2xl font-bold text-[#DC2626] tabular-nums">
            {formatCurrency(monthStats.expense)}
          </p>
        </div>
        <div className="neu-card p-5">
          <p className="text-xs text-[#4A6663]">Saldo Bulanan</p>
          <p
            className={`mt-1.5 text-2xl font-bold tabular-nums ${
              monthStats.balance >= 0 ? 'text-[#0F766E]' : 'text-[#DC2626]'
            }`}
          >
            {formatCurrency(monthStats.balance)}
          </p>
        </div>
      </div>

      {/* Trend Chart + Category Expense Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 neu-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-base font-bold text-[#102A28]">Perkembangan Keuangan (6 Bulan)</h3>
            <div className="flex items-center gap-3 text-xs text-[#4A6663]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0D9488]" />
                Pemasukan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#F43F5E]" />
                Pengeluaran
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{top: 8, right: 8, left: -14, bottom: 0}}>
                <defs>
                  <linearGradient id="gradInc" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D9488" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#0D9488" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradExp" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F43F5E" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#F43F5E" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E3F2EF" vertical={false} />
                <XAxis dataKey="label" tick={{fontSize: 11, fill: '#4A6663'}} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatCompactCurrency(Number(v)).replace('Rp ', '')}
                  tick={{fontSize: 11, fill: '#4A6663'}}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value))}
                  contentStyle={{
                    borderRadius: '14px',
                    border: '1px solid #DCECE9',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="pemasukan"
                  name="Pemasukan"
                  stroke="#0D9488"
                  strokeWidth={2.5}
                  fill="url(#gradInc)"
                />
                <Area
                  type="monotone"
                  dataKey="pengeluaran"
                  name="Pengeluaran"
                  stroke="#F43F5E"
                  strokeWidth={2.5}
                  fill="url(#gradExp)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 neu-card p-5 sm:p-6">
          <h3 className="text-base font-bold text-[#102A28] mb-4">Rekap Kategori Pengeluaran</h3>
          {monthStats.expenseByCategory.length === 0 ? (
            <div className="neu-surface-mint p-6 text-center">
              <p className="text-xs text-[#4A6663]">
                Belum ada pengeluaran tercatat pada {formatMonthLabel(selectedMonth)}.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {monthStats.expenseByCategory.map((item) => (
                <div key={item.catId}>
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <span className="font-semibold text-[#102A28] truncate">{item.name}</span>
                    <span className="tabular-nums text-[#4A6663] whitespace-nowrap">
                      <strong className="text-[#102A28]">{formatCurrency(item.amount)}</strong> · {item.pct}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#E7F5F2] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{width: `${Math.max(4, item.pct)}%`, backgroundColor: item.color}}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Document Status Audit Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Dokumen Aktif */}
        <section className="neu-card p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-bold text-[#102A28] inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#059669]" />
              Dokumen Aktif
            </h3>
            <span className="text-xs font-bold text-[#059669] tabular-nums">{docGroups.active.length}</span>
          </div>
          {docGroups.active.length === 0 ? (
            <p className="text-xs text-[#7B9693]">Belum ada dokumen aktif.</p>
          ) : (
            <div className="divide-y divide-[#EEF5F4]">
              {docGroups.active.map(({doc, status}) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onOpenDocument(doc)}
                  className="w-full py-2.5 text-left hover:bg-[#F7FBFA] -mx-1.5 px-1.5 rounded-lg cursor-pointer"
                >
                  <p className="text-xs font-semibold text-[#102A28] truncate">{doc.name}</p>
                  <p className="text-[11px] text-[#4A6663] mt-0.5">
                    {doc.category} · {doc.expiryDate ? formatDateShort(doc.expiryDate) : status.remainingText}
                  </p>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Akan Kedaluwarsa */}
        <section className="neu-card p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-bold text-[#102A28] inline-flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#D97706]" />
              Akan Kedaluwarsa
            </h3>
            <span className="text-xs font-bold text-[#D97706] tabular-nums">{docGroups.expiring.length}</span>
          </div>
          {docGroups.expiring.length === 0 ? (
            <p className="text-xs text-[#7B9693]">Tidak ada dokumen yang segera kedaluwarsa.</p>
          ) : (
            <div className="divide-y divide-[#EEF5F4]">
              {docGroups.expiring.map(({doc, status}) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onOpenDocument(doc)}
                  className="w-full py-2.5 text-left hover:bg-[#F7FBFA] -mx-1.5 px-1.5 rounded-lg cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#102A28] truncate">{doc.name}</p>
                    <span className="text-[11px] font-bold text-[#D97706] tabular-nums shrink-0">
                      {status.remainingText}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#4A6663] mt-0.5">
                    {doc.category} · {formatDateShort(doc.expiryDate)}
                  </p>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Sudah Kedaluwarsa */}
        <section className="neu-card p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-bold text-[#102A28] inline-flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#DC2626]" />
              Sudah Kedaluwarsa
            </h3>
            <span className="text-xs font-bold text-[#DC2626] tabular-nums">{docGroups.expired.length}</span>
          </div>
          {docGroups.expired.length === 0 ? (
            <p className="text-xs text-[#7B9693]">Tidak ada dokumen yang kedaluwarsa.</p>
          ) : (
            <div className="divide-y divide-[#EEF5F4]">
              {docGroups.expired.map(({doc, status}) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onOpenDocument(doc)}
                  className="w-full py-2.5 text-left hover:bg-[#F7FBFA] -mx-1.5 px-1.5 rounded-lg cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#102A28] truncate">{doc.name}</p>
                    <span className="text-[11px] font-bold text-[#DC2626] tabular-nums shrink-0">
                      {status.remainingText}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#4A6663] mt-0.5">
                    {doc.category} · {formatDateShort(doc.expiryDate)}
                  </p>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Offline Guarantee Footnote */}
      <div className="neu-surface-mint p-4 flex items-center gap-3 text-xs text-[#4A6663]">
        <FileText className="w-4 h-4 text-[#0D9488] shrink-0" />
        <span>
          Seluruh laporan PDF dan CSV diproses sepenuhnya di perangkat Anda tanpa mengirim data ke server mana pun.
        </span>
      </div>
    </div>
  );
};
