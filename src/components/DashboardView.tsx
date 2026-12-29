import React, {useMemo} from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  BellRing,
  Check,
  ChevronRight,
  Clock,
  FilePlus2,
  FileText,
  Plus,
  ReceiptText,
} from 'lucide-react';
import type {
  CategoryRecord,
  DocumentRecord,
  DocumentReminderRecord,
  NavTab,
  TransactionRecord,
  TransactionType,
} from '../types/models';
import {evaluateDocumentStatus} from '../services/reminders';
import {
  formatCurrency,
  formatDateShort,
  formatMonthLabel,
  getCurrentYearMonth,
} from '../utils/format';
import {CategoryIcon} from './CategoryIcon';

interface DashboardViewProps {
  ownerName: string;
  transactions: TransactionRecord[];
  categories: CategoryRecord[];
  documents: DocumentRecord[];
  reminders: DocumentReminderRecord[];
  onNavigate: (tab: NavTab) => void;
  onQuickAddTransaction: (type: TransactionType) => void;
  onQuickAddDocument: () => void;
  onEditTransaction: (tx: TransactionRecord) => void;
  onOpenDocument: (doc: DocumentRecord) => void;
  onDismissReminder: (reminderId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  ownerName,
  transactions,
  categories,
  documents,
  reminders,
  onNavigate,
  onQuickAddTransaction,
  onQuickAddDocument,
  onEditTransaction,
  onOpenDocument,
  onDismissReminder,
}) => {
  const currentMonth = getCurrentYearMonth();
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const financeStats = useMemo(() => {
    let totalBalance = 0;
    let monthIncome = 0;
    let monthExpense = 0;

    for (const tx of transactions) {
      const signed = tx.type === 'income' ? tx.amount : -tx.amount;
      totalBalance += signed;
      if (tx.date.startsWith(currentMonth)) {
        if (tx.type === 'income') monthIncome += tx.amount;
        else monthExpense += tx.amount;
      }
    }

    return {totalBalance, monthIncome, monthExpense, totalCount: transactions.length};
  }, [transactions, currentMonth]);

  const docStats = useMemo(() => {
    let expiringSoon = 0;
    let expired = 0;
    const docStatusList = documents.map((doc) => ({
      doc,
      status: evaluateDocumentStatus(doc.expiryDate),
    }));

    for (const item of docStatusList) {
      if (item.status.tier === 'expired') {
        expired++;
      } else if (
        item.status.tier !== 'active' &&
        item.status.tier !== 'no_expiry'
      ) {
        expiringSoon++;
      }
    }

    const upcomingDocs = docStatusList
      .filter((item) => item.status.daysRemaining !== null && item.status.daysRemaining <= 90)
      .sort((a, b) => (a.status.daysRemaining ?? 9999) - (b.status.daysRemaining ?? 9999))
      .slice(0, 5);

    return {
      totalDocuments: documents.length,
      expiringSoon,
      expired,
      upcomingDocs,
    };
  }, [documents]);

  const activeAlerts = useMemo(() => {
    return reminders
      .filter((r) => r.status === 'triggered')
      .slice(0, 4);
  }, [reminders]);

  const recentTransactions = useMemo(() => transactions.slice(0, 5), [transactions]);

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-[#4A6663]">
            Ringkasan {formatMonthLabel(currentMonth)}
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#102A28] tracking-tight">
            Halo, {ownerName}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onQuickAddTransaction('income')}
            className="min-h-[42px] px-3.5 rounded-2xl bg-white text-[#059669] text-xs font-semibold shadow-xs hover:bg-[#E7F5F2] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Pemasukan
          </button>
          <button
            type="button"
            onClick={() => onQuickAddTransaction('expense')}
            className="min-h-[42px] px-3.5 rounded-2xl bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Pengeluaran
          </button>
          <button
            type="button"
            onClick={onQuickAddDocument}
            className="min-h-[42px] px-3.5 rounded-2xl bg-[#E3F2EF] text-[#0F766E] text-xs font-semibold hover:bg-[#C5E8E1] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            Dokumen
          </button>
        </div>
      </div>

      {/* Hero Mint-Teal Balance Card + 4 KPI Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-7 hero-teal-card rounded-3xl p-6 sm:p-7 text-white flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-white/80">Total Saldo Saat Ini</p>
            <p className="mt-1.5 text-3xl sm:text-4xl font-bold tracking-tight tabular-nums">
              {formatCurrency(financeStats.totalBalance)}
            </p>
          </div>

          <div className="mt-6 pt-5 border-t border-white/20 grid grid-cols-2 gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-white/18 flex items-center justify-center shrink-0">
                <ArrowDownLeft className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-white/80">Pemasukan Bulan Ini</p>
                <p className="mt-0.5 text-base sm:text-lg font-bold tabular-nums truncate">
                  {formatCurrency(financeStats.monthIncome)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-white/18 flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-white/80">Pengeluaran Bulan Ini</p>
                <p className="mt-0.5 text-base sm:text-lg font-bold tabular-nums truncate">
                  {formatCurrency(financeStats.monthExpense)}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 4 Summary Metric Cards */}
        <section className="lg:col-span-5 grid grid-cols-2 gap-3.5">
          <button
            type="button"
            onClick={() => onNavigate('aktivitas')}
            className="neu-card p-4 sm:p-5 text-left hover:translate-y-[-2px] transition-transform cursor-pointer flex flex-col justify-between"
          >
            <div className="w-10 h-10 rounded-2xl bg-[#E3F2EF] text-[#0D9488] flex items-center justify-center">
              <ReceiptText className="w-5 h-5" />
            </div>
            <div className="mt-4">
              <p className="text-2xl font-bold text-[#102A28] tabular-nums">
                {financeStats.totalCount}
              </p>
              <p className="text-xs text-[#4A6663] mt-0.5">Jumlah Transaksi</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('dokumen')}
            className="neu-card p-4 sm:p-5 text-left hover:translate-y-[-2px] transition-transform cursor-pointer flex flex-col justify-between"
          >
            <div className="w-10 h-10 rounded-2xl bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div className="mt-4">
              <p className="text-2xl font-bold text-[#102A28] tabular-nums">
                {docStats.totalDocuments}
              </p>
              <p className="text-xs text-[#4A6663] mt-0.5">Dokumen Tersimpan</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('dokumen')}
            className="neu-card p-4 sm:p-5 text-left hover:translate-y-[-2px] transition-transform cursor-pointer flex flex-col justify-between"
          >
            <div className="w-10 h-10 rounded-2xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
            <div className="mt-4">
              <p className="text-2xl font-bold text-[#102A28] tabular-nums">
                {docStats.expiringSoon}
              </p>
              <p className="text-xs text-[#4A6663] mt-0.5">Segera Kedaluwarsa</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('dokumen')}
            className="neu-card p-4 sm:p-5 text-left hover:translate-y-[-2px] transition-transform cursor-pointer flex flex-col justify-between"
          >
            <div className="w-10 h-10 rounded-2xl bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="mt-4">
              <p className="text-2xl font-bold text-[#102A28] tabular-nums">
                {docStats.expired}
              </p>
              <p className="text-xs text-[#4A6663] mt-0.5">Sudah Kedaluwarsa</p>
            </div>
          </button>
        </section>
      </div>

      {/* Active Triggered In-App Reminders (Fallback & In-App Alert Center) */}
      {activeAlerts.length > 0 && (
        <section className="neu-card p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 text-[#0F766E]">
              <BellRing className="w-4 h-4 shrink-0" />
              <h3 className="text-sm font-bold text-[#102A28]">
                Notifikasi Pengingat Aktif ({activeAlerts.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('dokumen')}
              className="text-xs font-semibold text-[#0D9488] hover:underline cursor-pointer"
            >
              Kelola Dokumen
            </button>
          </div>
          <div className="divide-y divide-[#EEF5F4]">
            {activeAlerts.map((alert) => (
              <div
                key={alert.id}
                className="py-3 first:pt-1 last:pb-0 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#102A28]">{alert.message}</p>
                  <p className="text-xs text-[#7B9693] mt-0.5">
                    Jadwal pengingat · {formatDateShort(alert.scheduledDate)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDismissReminder(alert.id)}
                  className="min-h-[38px] px-3 rounded-xl bg-[#E7F5F2] text-[#0F766E] text-xs font-semibold hover:bg-[#C5E8E1] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  Tandai Dibaca
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Two-Column Lower Section: Pengingat Terdekat & Transaksi Terakhir */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pengingat Terdekat */}
        <section className="neu-card p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-base font-bold text-[#102A28]">Pengingat Terdekat</h3>
            <button
              type="button"
              onClick={() => onNavigate('dokumen')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:text-[#0F766E] min-h-[36px] cursor-pointer"
            >
              Lihat semua
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {docStats.upcomingDocs.length === 0 ? (
            <div className="neu-surface-mint p-6 text-center my-auto">
              <p className="text-sm font-semibold text-[#102A28]">Belum ada pengingat mendesak</p>
              <p className="text-xs text-[#4A6663] mt-1">
                Simpan dokumen seperti SIM, STNK, atau Paspor untuk memantau masa berlakunya secara otomatis.
              </p>
              <button
                type="button"
                onClick={onQuickAddDocument}
                className="mt-4 min-h-[40px] px-4 rounded-xl bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E] transition-colors cursor-pointer"
              >
                Tambah Dokumen Pertama
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#EEF5F4]">
              {docStats.upcomingDocs.map(({doc, status}) => {
                const statusColor =
                  status.severity === 'danger'
                    ? 'text-[#DC2626]'
                    : status.severity === 'warning'
                      ? 'text-[#D97706]'
                      : 'text-[#0D9488]';
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onOpenDocument(doc)}
                    className="w-full py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-left hover:bg-[#F7FBFA] -mx-2 px-2 rounded-xl transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#102A28] truncate">{doc.name}</p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#4A6663] mt-0.5">
                        <span>{doc.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>Berlaku s/d {formatDateShort(doc.expiryDate)}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className={`text-xs font-bold tabular-nums ${statusColor}`}>
                        {status.remainingText}
                      </p>
                      <p className="text-[11px] text-[#7B9693] mt-0.5">{status.label}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Transaksi Terakhir */}
        <section className="neu-card p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-base font-bold text-[#102A28]">Transaksi Terakhir</h3>
            <button
              type="button"
              onClick={() => onNavigate('aktivitas')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:text-[#0F766E] min-h-[36px] cursor-pointer"
            >
              Lihat semua
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="neu-surface-mint p-6 text-center my-auto">
              <p className="text-sm font-semibold text-[#102A28]">Belum ada catatan transaksi</p>
              <p className="text-xs text-[#4A6663] mt-1">
                Catat pemasukan atau pengeluaran harian Anda. Semua data tersimpan 100% di perangkat ini.
              </p>
              <button
                type="button"
                onClick={() => onQuickAddTransaction('expense')}
                className="mt-4 min-h-[40px] px-4 rounded-xl bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E] transition-colors cursor-pointer"
              >
                Catat Transaksi Pertama
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#EEF5F4]">
              {recentTransactions.map((tx) => {
                const cat = catMap.get(tx.categoryId);
                const isIncome = tx.type === 'income';
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => onEditTransaction(tx)}
                    className="w-full py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-left hover:bg-[#F7FBFA] -mx-2 px-2 rounded-xl transition-colors cursor-pointer"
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
                        <div className="flex items-center gap-2 text-xs text-[#4A6663] mt-0.5">
                          <span className="truncate">{cat?.name || 'Lainnya'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="whitespace-nowrap">{formatDateShort(tx.date)}</span>
                        </div>
                      </div>
                    </div>
                    <p
                      className={`text-sm font-bold tabular-nums whitespace-nowrap shrink-0 ${
                        isIncome ? 'text-[#059669]' : 'text-[#DC2626]'
                      }`}
                    >
                      {isIncome ? '+' : '-'} {formatCurrency(tx.amount)}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
