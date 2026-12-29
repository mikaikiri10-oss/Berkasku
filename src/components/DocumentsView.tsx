import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  Bell,
  Check,
  Clock,
  FilePlus2,
  FileText,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  DOCUMENT_CATEGORIES,
  type DocumentCategory,
  type DocumentRecord,
  type DocumentReminderRecord,
} from '../types/models';
import {evaluateDocumentStatus} from '../services/reminders';
import {formatDateLong, formatDateShort, formatFileSize} from '../utils/format';

interface DocumentsViewProps {
  documents: DocumentRecord[];
  reminders: DocumentReminderRecord[];
  initialCategoryFilter: DocumentCategory | 'all';
  onClearInitialCategory: () => void;
  onAddDocument: () => void;
  onOpenDocument: (doc: DocumentRecord) => void;
  onDismissReminder: (reminderId: string) => void;
}

type StatusFilter = 'all' | 'active' | 'expiring' | 'expired';
type SortMode = 'expiry_asc' | 'expiry_desc' | 'name_asc';

export const DocumentsView: React.FC<DocumentsViewProps> = ({
  documents,
  reminders,
  initialCategoryFilter,
  onClearInitialCategory,
  onAddDocument,
  onOpenDocument,
  onDismissReminder,
}) => {
  const [subTab, setSubTab] = useState<'brankas' | 'pengingat'>('brankas');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>(initialCategoryFilter);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortMode>('expiry_asc');

  useEffect(() => {
    if (initialCategoryFilter !== 'all') {
      setCategoryFilter(initialCategoryFilter);
      setSubTab('brankas');
      onClearInitialCategory();
    }
  }, [initialCategoryFilter, onClearInitialCategory]);

  const enrichedDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const mapped = documents.map((doc) => ({
      doc,
      status: evaluateDocumentStatus(doc.expiryDate),
    }));

    const filtered = mapped.filter(({doc, status}) => {
      if (categoryFilter !== 'all' && doc.category !== categoryFilter) return false;
      if (statusFilter === 'active' && status.tier !== 'active' && status.tier !== 'no_expiry') {
        return false;
      }
      if (
        statusFilter === 'expiring' &&
        (status.tier === 'active' || status.tier === 'no_expiry' || status.tier === 'expired')
      ) {
        return false;
      }
      if (statusFilter === 'expired' && status.tier !== 'expired') return false;

      if (q) {
        const hay = `${doc.name} ${doc.category} ${doc.documentNumber} ${doc.issuer} ${doc.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'name_asc') return a.doc.name.localeCompare(b.doc.name, 'id');
      const da = a.status.daysRemaining ?? 999_999;
      const db = b.status.daysRemaining ?? 999_999;
      return sortBy === 'expiry_asc' ? da - db : db - da;
    });
  }, [documents, searchQuery, categoryFilter, statusFilter, sortBy]);

  const visibleReminders = useMemo(() => {
    return reminders
      .filter((r) => r.status !== 'dismissed')
      .sort((a, b) => {
        if (a.status === 'triggered' && b.status !== 'triggered') return -1;
        if (b.status === 'triggered' && a.status !== 'triggered') return 1;
        return a.scheduledDate.localeCompare(b.scheduledDate);
      });
  }, [reminders]);

  const docById = useMemo(() => new Map(documents.map((d) => [d.id, d])), [documents]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#102A28]">Dokumen Pribadi</h2>
          <p className="text-xs text-[#4A6663] mt-0.5">
            Penyimpanan berkas privat offline beserta pengingat kedaluwarsa otomatis
          </p>
        </div>
        <button
          type="button"
          onClick={onAddDocument}
          className="min-h-[44px] px-4 rounded-2xl bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E] inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          <FilePlus2 className="w-4 h-4" />
          Tambah Dokumen
        </button>
      </div>

      {/* Sub-Tabs */}
      <div className="inline-flex p-1.5 rounded-2xl bg-white shadow-xs gap-1">
        <button
          type="button"
          onClick={() => setSubTab('brankas')}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            subTab === 'brankas' ? 'bg-[#0D9488] text-white' : 'text-[#4A6663] hover:text-[#102A28]'
          }`}
        >
          Brankas Dokumen ({documents.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('pengingat')}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            subTab === 'pengingat' ? 'bg-[#0D9488] text-white' : 'text-[#4A6663] hover:text-[#102A28]'
          }`}
        >
          Pusat Pengingat ({visibleReminders.length})
        </button>
      </div>

      {subTab === 'brankas' && (
        <>
          {/* Filter Bar */}
          <div className="neu-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[#7B9693] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, nomor, instansi..."
                className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl bg-[#F1F7F6] text-xs text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              />
            </div>

            <select
              aria-label="Filter kategori dokumen"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#F1F7F6] text-xs font-medium text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            >
              <option value="all">Semua Kategori Dokumen</option>
              {DOCUMENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter status masa berlaku"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#F1F7F6] text-xs font-medium text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            >
              <option value="all">Semua Status</option>
              <option value="active">Aktif</option>
              <option value="expiring">Segera Kedaluwarsa (&le; 90 hari)</option>
              <option value="expired">Sudah Kedaluwarsa</option>
            </select>

            <select
              aria-label="Urutkan dokumen"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#F1F7F6] text-xs font-medium text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            >
              <option value="expiry_asc">Kedaluwarsa Terdekat</option>
              <option value="expiry_desc">Kedaluwarsa Terjauh</option>
              <option value="name_asc">Nama Dokumen (A–Z)</option>
            </select>
          </div>

          {/* Document Cards List */}
          {enrichedDocuments.length === 0 ? (
            <div className="neu-card p-8 text-center">
              <div className="w-12 h-12 rounded-2xl bg-[#E3F2EF] text-[#0D9488] flex items-center justify-center mx-auto">
                <FileText className="w-6 h-6" />
              </div>
              <h3 className="mt-3 text-base font-bold text-[#102A28]">
                {documents.length === 0 ? 'Brankas Dokumen Masih Kosong' : 'Tidak Ada Dokumen yang Cocok'}
              </h3>
              <p className="mt-1 text-xs text-[#4A6663] max-w-sm mx-auto">
                Simpan salinan KTP, SIM, STNK, Paspor, BPJS, atau Sertifikat Anda secara privat dan offline di perangkat ini.
              </p>
              {documents.length === 0 && (
                <button
                  type="button"
                  onClick={onAddDocument}
                  className="mt-4 min-h-[44px] px-5 rounded-2xl bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E] cursor-pointer"
                >
                  Unggah Dokumen Pertama
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {enrichedDocuments.map(({doc, status}) => {
                const StatusIcon =
                  status.severity === 'danger'
                    ? AlertCircle
                    : status.severity === 'warning' || status.severity === 'caution'
                      ? Clock
                      : ShieldCheck;

                const statusTextClass =
                  status.severity === 'danger'
                    ? 'text-[#DC2626]'
                    : status.severity === 'warning'
                      ? 'text-[#D97706]'
                      : status.severity === 'caution'
                        ? 'text-[#0D9488]'
                        : 'text-[#059669]';

                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onOpenDocument(doc)}
                    className="neu-card p-5 text-left hover:translate-y-[-2px] transition-transform cursor-pointer flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-2xl bg-[#E3F2EF] text-[#0D9488] flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-[#102A28] truncate">{doc.name}</h3>
                          <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#4A6663] mt-0.5">
                            <span>{doc.category}</span>
                            {doc.documentNumber && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono">{doc.documentNumber}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#EEF5F4] space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#4A6663]">
                          Kedaluwarsa:{' '}
                          <strong className="text-[#102A28]">
                            {doc.expiryDate ? formatDateLong(doc.expiryDate) : 'Seumur hidup'}
                          </strong>
                        </span>
                        <span className="text-[11px] text-[#7B9693] tabular-nums">
                          {formatFileSize(doc.fileSize)}
                        </span>
                      </div>

                      <div className={`flex items-center justify-between gap-2 text-xs font-semibold ${statusTextClass}`}>
                        <span className="inline-flex items-center gap-1.5">
                          <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                          {status.label}
                        </span>
                        <span className="tabular-nums font-bold">{status.remainingText}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* In-App Reminder List (Works even if system OS notifications are denied) */}
      {subTab === 'pengingat' && (
        <section className="neu-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#102A28]">Daftar Pengingat Kedaluwarsa</h3>
              <p className="text-xs text-[#4A6663]">
                Pengingat dijadwalkan otomatis untuk 90, 30, 14, 7, 3, 1 hari sebelumnya dan hari kedaluwarsa.
              </p>
            </div>
          </div>

          {visibleReminders.length === 0 ? (
            <div className="neu-surface-mint p-6 text-center">
              <Bell className="w-6 h-6 text-[#0D9488] mx-auto" />
              <p className="mt-2 text-sm font-semibold text-[#102A28]">Tidak ada pengingat aktif</p>
              <p className="text-xs text-[#4A6663] mt-1">
                Tambahkan tanggal kedaluwarsa pada dokumen Anda untuk mengaktifkan pengingat otomatis.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EEF5F4]">
              {visibleReminders.map((rem) => {
                const doc = docById.get(rem.documentId);
                const isTriggered = rem.status === 'triggered';
                return (
                  <div
                    key={rem.id}
                    className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#102A28]">{rem.message}</p>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#4A6663] mt-0.5">
                        <span className={isTriggered ? 'font-bold text-[#DC2626]' : 'text-[#0D9488]'}>
                          {isTriggered ? 'Jatuh Tempo' : 'Terjadwal'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Tanggal pengingat: {formatDateShort(rem.scheduledDate)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{rem.daysBefore === 0 ? 'Hari H' : `H-${rem.daysBefore}`}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {doc && (
                        <button
                          type="button"
                          onClick={() => onOpenDocument(doc)}
                          className="min-h-[38px] px-3 rounded-xl bg-[#F1F7F6] text-[#102A28] text-xs font-semibold hover:bg-[#E3F2EF] cursor-pointer"
                        >
                          Buka Dokumen
                        </button>
                      )}
                      {isTriggered && (
                        <button
                          type="button"
                          onClick={() => onDismissReminder(rem.id)}
                          className="min-h-[38px] px-3 rounded-xl bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Selesai
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
