import React, {useMemo, useState} from 'react';
import {
  Download,
  Paperclip,
  Plus,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {CategoryRecord, TransactionRecord, TransactionType} from '../types/models';
import {getStoredBlob} from '../services/db';
import {
  addDaysToISO,
  formatCompactCurrency,
  formatCurrency,
  formatDateShort,
  getCurrentYearMonth,
  toLocalDateISO,
} from '../utils/format';
import {CategoryIcon} from './CategoryIcon';

interface ActivityViewProps {
  transactions: TransactionRecord[];
  categories: CategoryRecord[];
  onAddTransaction: (type: TransactionType) => void;
  onEditTransaction: (tx: TransactionRecord) => void;
}

type PeriodMode = 'harian' | 'mingguan' | 'bulanan' | 'semua' | 'rentang';

export const ActivityView: React.FC<ActivityViewProps> = ({
  transactions,
  categories,
  onAddTransaction,
  onEditTransaction,
}) => {
  const [period, setPeriod] = useState<PeriodMode>('bulanan');
  const [selectedMonth, setSelectedMonth] = useState(getCurrentYearMonth());
  const [selectedDay, setSelectedDay] = useState(toLocalDateISO());
  const [rangeStart, setRangeStart] = useState(addDaysToISO(toLocalDateISO(), -30));
  const [rangeEnd, setRangeEnd] = useState(toLocalDateISO());
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filteredTransactions = useMemo(() => {
    const today = toLocalDateISO();
    const weekStart = addDaysToISO(today, -6);
    const q = searchQuery.trim().toLowerCase();

    return transactions.filter((tx) => {
      if (period === 'harian' && tx.date !== selectedDay) return false;
      if (period === 'mingguan' && (tx.date < weekStart || tx.date > today)) return false;
      if (period === 'bulanan' && !tx.date.startsWith(selectedMonth)) return false;
      if (period === 'rentang' && (tx.date < rangeStart || tx.date > rangeEnd)) return false;

      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && tx.categoryId !== categoryFilter) return false;

      if (q) {
        const catName = (catMap.get(tx.categoryId)?.name || '').toLowerCase();
        const hay = `${tx.title} ${tx.notes} ${catName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [
    transactions,
    period,
    selectedDay,
    selectedMonth,
    rangeStart,
    rangeEnd,
    typeFilter,
    categoryFilter,
    searchQuery,
    catMap,
  ]);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filteredTransactions) {
      if (tx.type === 'income') income += tx.amount;
      else expense += tx.amount;
    }
    return {income, expense, net: income - expense};
  }, [filteredTransactions]);

  // Chart data grouped by date (or month when viewing 'semua')
  const chartData = useMemo(() => {
    const bucket = new Map<string, {label: string; pemasukan: number; pengeluaran: number}>();
    const groupByMonth = period === 'semua';

    const sorted = [...filteredTransactions].sort((a, b) => a.date.localeCompare(b.date));
    for (const tx of sorted) {
      const key = groupByMonth ? tx.date.slice(0, 7) : tx.date;
      const label = groupByMonth
        ? tx.date.slice(5, 7) + '/' + tx.date.slice(2, 4)
        : tx.date.slice(8, 10) + '/' + tx.date.slice(5, 7);
      const cur = bucket.get(key) || {label, pemasukan: 0, pengeluaran: 0};
      if (tx.type === 'income') cur.pemasukan += tx.amount;
      else cur.pengeluaran += tx.amount;
      bucket.set(key, cur);
    }

    return [...bucket.values()].slice(-14);
  }, [filteredTransactions, period]);

  const handleOpenAttachment = async (e: React.MouseEvent, tx: TransactionRecord) => {
    e.stopPropagation();
    if (!tx.attachmentBlobId) return;
    const stored = await getStoredBlob(tx.attachmentBlobId);
    if (!stored) return;
    const url = URL.createObjectURL(stored.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = tx.attachmentName || stored.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-5">
      {/* Header & Quick Add */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#102A28]">Aktivitas Keuangan</h2>
          <p className="text-xs text-[#4A6663] mt-0.5">
            Rekap harian, mingguan, bulanan, pencarian, dan riwayat transaksi lokal
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onAddTransaction('income')}
            className="min-h-[42px] px-3.5 rounded-2xl bg-white text-[#059669] text-xs font-semibold shadow-xs hover:bg-[#E7F5F2] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Pemasukan
          </button>
          <button
            type="button"
            onClick={() => onAddTransaction('expense')}
            className="min-h-[42px] px-3.5 rounded-2xl bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Pengeluaran
          </button>
        </div>
      </div>

      {/* Period Segmented Controls */}
      <div className="neu-card p-4 space-y-3.5">
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-[#F1F7F6]">
          {(
            [
              {id: 'harian', label: 'Harian'},
              {id: 'mingguan', label: '7 Hari'},
              {id: 'bulanan', label: 'Bulanan'},
              {id: 'rentang', label: 'Rentang'},
              {id: 'semua', label: 'Semua'},
            ] as Array<{id: PeriodMode; label: string}>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPeriod(tab.id)}
              className={`flex-1 min-w-[68px] min-h-[38px] px-3 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                period === tab.id
                  ? 'bg-white text-[#0F766E] shadow-xs'
                  : 'text-[#4A6663] hover:text-[#102A28]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Date Pickers + Search + Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#7B9693] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari transaksi atau catatan..."
              className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl bg-[#F1F7F6] text-xs text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            />
          </div>

          <select
            aria-label="Filter jenis transaksi"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | TransactionType)}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#F1F7F6] text-xs font-medium text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
          >
            <option value="all">Semua Jenis</option>
            <option value="income">Hanya Pemasukan</option>
            <option value="expense">Hanya Pengeluaran</option>
          </select>

          <select
            aria-label="Filter kategori"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#F1F7F6] text-xs font-medium text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
          >
            <option value="all">Semua Kategori</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          {period === 'bulanan' && (
            <input
              type="month"
              aria-label="Pilih bulan"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#F1F7F6] text-xs font-medium text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            />
          )}

          {period === 'harian' && (
            <input
              type="date"
              aria-label="Pilih tanggal"
              value={selectedDay}
              onChange={(e) => setSelectedDay(e.target.value)}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#F1F7F6] text-xs font-medium text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            />
          )}

          {period === 'rentang' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                aria-label="Tanggal mulai"
                value={rangeStart}
                onChange={(e) => setRangeStart(e.target.value)}
                className="flex-1 min-w-0 min-h-[42px] px-2.5 rounded-xl bg-[#F1F7F6] text-xs text-[#102A28]"
              />
              <span className="text-xs text-[#7B9693]">-</span>
              <input
                type="date"
                aria-label="Tanggal selesai"
                value={rangeEnd}
                onChange={(e) => setRangeEnd(e.target.value)}
                className="flex-1 min-w-0 min-h-[42px] px-2.5 rounded-xl bg-[#F1F7F6] text-xs text-[#102A28]"
              />
            </div>
          )}

          {(period === 'mingguan' || period === 'semua') && (
            <div className="min-h-[42px] px-3.5 rounded-xl bg-[#F1F7F6] text-xs text-[#4A6663] flex items-center gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#0D9488]" />
              <span>{filteredTransactions.length} transaksi ditemukan</span>
            </div>
          )}
        </div>
      </div>

      {/* Period Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="neu-card p-4">
          <p className="text-xs text-[#4A6663]">Total Pemasukan</p>
          <p className="mt-1 text-xl font-bold text-[#059669] tabular-nums">
            {formatCurrency(summary.income)}
          </p>
        </div>
        <div className="neu-card p-4">
          <p className="text-xs text-[#4A6663]">Total Pengeluaran</p>
          <p className="mt-1 text-xl font-bold text-[#DC2626] tabular-nums">
            {formatCurrency(summary.expense)}
          </p>
        </div>
        <div className="neu-card p-4">
          <p className="text-xs text-[#4A6663]">Selisih Periode</p>
          <p
            className={`mt-1 text-xl font-bold tabular-nums ${
              summary.net >= 0 ? 'text-[#0F766E]' : 'text-[#DC2626]'
            }`}
          >
            {formatCurrency(summary.net)}
          </p>
        </div>
      </div>

      {/* Interactive Chart */}
      {chartData.length > 0 && (
        <section className="neu-card p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-bold text-[#102A28]">Grafik Pemasukan & Pengeluaran</h3>
            <div className="flex items-center gap-4 text-xs text-[#4A6663]">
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
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{top: 4, right: 8, left: -16, bottom: 0}}>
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
                    boxShadow: '0 8px 20px rgba(15,118,110,0.08)',
                  }}
                />
                <Bar dataKey="pemasukan" name="Pemasukan" fill="#0D9488" radius={[6, 6, 0, 0]} maxBarSize={28} />
                <Bar dataKey="pengeluaran" name="Pengeluaran" fill="#F43F5E" radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Transaction Ledger List */}
      <section className="neu-card p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-[#102A28]">
            Riwayat Transaksi ({filteredTransactions.length})
          </h3>
          <span className="text-xs text-[#7B9693]">Ketuk baris untuk mengedit</span>
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="neu-surface-mint p-8 text-center">
            <p className="text-sm font-semibold text-[#102A28]">Tidak ada transaksi pada filter ini</p>
            <p className="text-xs text-[#4A6663] mt-1">
              Ubah rentang tanggal atau tambahkan transaksi baru untuk mulai mencatat keuangan Anda.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#EEF5F4]">
            {filteredTransactions.map((tx) => {
              const cat = catMap.get(tx.categoryId);
              const isIncome = tx.type === 'income';
              return (
                <div
                  key={tx.id}
                  onClick={() => onEditTransaction(tx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onEditTransaction(tx);
                    }
                  }}
                  className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3 hover:bg-[#F7FBFA] -mx-2 px-2 rounded-xl transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: `${cat?.color || '#0D9488'}18`,
                        color: cat?.color || '#0D9488',
                      }}
                    >
                      <CategoryIcon name={cat?.icon || 'Layers'} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#102A28] truncate">{tx.title}</p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#4A6663] mt-0.5">
                        <span>{cat?.name || 'Lainnya'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateShort(tx.date)}</span>
                        {tx.notes && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-[180px] text-[#7B9693]">{tx.notes}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {tx.attachmentBlobId && (
                      <button
                        type="button"
                        onClick={(e) => void handleOpenAttachment(e, tx)}
                        title={`Unduh lampiran: ${tx.attachmentName}`}
                        aria-label={`Unduh lampiran ${tx.attachmentName}`}
                        className="min-w-[36px] min-h-[36px] rounded-xl bg-[#E7F5F2] text-[#0F766E] flex items-center justify-center hover:bg-[#C5E8E1] cursor-pointer"
                      >
                        {tx.attachmentMime?.startsWith('image/') ? (
                          <Paperclip className="w-4 h-4" />
                        ) : (
                          <Download className="w-4 h-4" />
                        )}
                      </button>
                    )}
                    <p
                      className={`text-sm font-bold tabular-nums whitespace-nowrap ${
                        isIncome ? 'text-[#059669]' : 'text-[#DC2626]'
                      }`}
                    >
                      {isIncome ? '+' : '-'} {formatCurrency(tx.amount)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
