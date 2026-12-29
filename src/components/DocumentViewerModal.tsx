import React, {useEffect, useState} from 'react';
import {
  Bell,
  Download,
  ExternalLink,
  FileText,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import type {DocumentRecord, DocumentReminderRecord} from '../types/models';
import {getStoredBlob} from '../services/db';
import {evaluateDocumentStatus} from '../services/reminders';
import {formatDateLong, formatDateShort, formatFileSize} from '../utils/format';

interface DocumentViewerModalProps {
  document: DocumentRecord | null;
  reminders: DocumentReminderRecord[];
  onClose: () => void;
  onEdit: (doc: DocumentRecord) => void;
  onDelete: (doc: DocumentRecord) => Promise<void>;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  document: doc,
  reminders,
  onClose,
  onEdit,
  onDelete,
}) => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [loadingBlob, setLoadingBlob] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
    if (!doc) {
      setObjectUrl(null);
      return;
    }

    let active = true;
    let createdUrl: string | null = null;
    setLoadingBlob(true);

    getStoredBlob(doc.fileBlobId)
      .then((stored) => {
        if (!active) return;
        if (stored?.blob) {
          createdUrl = URL.createObjectURL(stored.blob);
          setObjectUrl(createdUrl);
        } else {
          setObjectUrl(null);
        }
      })
      .finally(() => {
        if (active) setLoadingBlob(false);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [doc]);

  if (!doc) return null;

  const status = evaluateDocumentStatus(doc.expiryDate);
  const docReminders = reminders.filter((r) => r.documentId === doc.id);
  const isImage = doc.fileMime.startsWith('image/');
  const isPdf = doc.fileMime === 'application/pdf' || doc.fileName.toLowerCase().endsWith('.pdf');

  const statusColor =
    status.severity === 'danger'
      ? 'text-[#DC2626]'
      : status.severity === 'warning'
        ? 'text-[#D97706]'
        : status.severity === 'caution'
          ? 'text-[#0D9488]'
          : 'text-[#059669]';

  const handleDownload = () => {
    if (!objectUrl) return;
    const a = window.document.createElement('a');
    a.href = objectUrl;
    a.download = doc.fileName || `${doc.name}`;
    window.document.body.appendChild(a);
    a.click();
    window.document.body.removeChild(a);
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(doc);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#102A28]/50 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="viewer-title"
    >
      <div className="w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl space-y-5">
        {/* Top Bar */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0D9488]">{doc.category}</p>
            <h2 id="viewer-title" className="text-xl font-bold text-[#102A28] mt-0.5 break-words">
              {doc.name}
            </h2>
            <p className={`text-xs font-bold mt-1 ${statusColor}`}>
              {status.label} · {status.remainingText}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau dokumen"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#4A6663] hover:bg-[#F1F7F6] shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* File Preview Surface */}
        <div className="rounded-2xl bg-[#F1F7F6] overflow-hidden border border-[#DCECE9]">
          {loadingBlob ? (
            <div className="h-52 flex items-center justify-center text-xs text-[#4A6663]">
              Memuat berkas dari penyimpanan privat...
            </div>
          ) : objectUrl && isImage ? (
            <div className="p-3 flex items-center justify-center bg-[#E7F5F2]/50">
              <img
                src={objectUrl}
                alt={doc.name}
                className="max-h-[360px] w-auto rounded-xl object-contain"
              />
            </div>
          ) : objectUrl && isPdf ? (
            <iframe
              src={objectUrl}
              title={`Pratinjau ${doc.name}`}
              className="w-full h-[360px] bg-white"
            />
          ) : (
            <div className="p-8 text-center">
              <div className="w-12 h-12 rounded-2xl bg-white text-[#0D9488] flex items-center justify-center mx-auto shadow-xs">
                <FileText className="w-6 h-6" />
              </div>
              <p className="mt-3 text-sm font-semibold text-[#102A28] break-all">{doc.fileName}</p>
              <p className="mt-1 text-xs text-[#4A6663]">
                {formatFileSize(doc.fileSize)} · Gunakan tombol Buka / Unduh untuk membuka berkas ini di aplikasi perangkat Anda.
              </p>
            </div>
          )}

          {/* File Action Strip */}
          <div className="px-4 py-3 bg-white border-t border-[#E3F2EF] flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#102A28] truncate">{doc.fileName}</p>
              <p className="text-[11px] text-[#7B9693]">{formatFileSize(doc.fileSize)}</p>
            </div>
            <div className="flex items-center gap-2">
              {objectUrl && (
                <>
                  <a
                    href={objectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 rounded-xl bg-[#E3F2EF] text-[#0F766E] text-xs font-semibold hover:bg-[#C5E8E1] inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Buka Berkas
                  </a>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="min-h-[38px] px-3 rounded-xl bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Document Details Grid */}
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
          <div className="neu-surface-mint p-3.5">
            <dt className="text-xs text-[#4A6663]">Nomor Dokumen</dt>
            <dd className="mt-0.5 font-mono font-semibold text-[#102A28] break-all">
              {doc.documentNumber || '-'}
            </dd>
          </div>
          <div className="neu-surface-mint p-3.5">
            <dt className="text-xs text-[#4A6663]">Instansi Penerbit</dt>
            <dd className="mt-0.5 font-semibold text-[#102A28]">{doc.issuer || '-'}</dd>
          </div>
          <div className="neu-surface-mint p-3.5">
            <dt className="text-xs text-[#4A6663]">Tanggal Penerbitan</dt>
            <dd className="mt-0.5 font-semibold text-[#102A28]">
              {doc.issueDate ? formatDateLong(doc.issueDate) : '-'}
            </dd>
          </div>
          <div className="neu-surface-mint p-3.5">
            <dt className="text-xs text-[#4A6663]">Tanggal Mulai Berlaku</dt>
            <dd className="mt-0.5 font-semibold text-[#102A28]">
              {doc.validFrom ? formatDateLong(doc.validFrom) : '-'}
            </dd>
          </div>
          <div className="neu-surface-mint p-3.5 sm:col-span-2">
            <dt className="text-xs text-[#4A6663]">Tanggal Kedaluwarsa</dt>
            <dd className="mt-0.5 font-semibold text-[#102A28]">
              {doc.expiryDate ? formatDateLong(doc.expiryDate) : 'Berlaku Seumur Hidup / Tanpa Kedaluwarsa'}
            </dd>
          </div>
          {doc.notes && (
            <div className="neu-surface-mint p-3.5 sm:col-span-2">
              <dt className="text-xs text-[#4A6663]">Keterangan</dt>
              <dd className="mt-0.5 text-sm text-[#102A28] whitespace-pre-wrap">{doc.notes}</dd>
            </div>
          )}
        </dl>

        {/* Scheduled Reminders */}
        {docReminders.length > 0 && (
          <div className="pt-2 border-t border-[#EEF5F4]">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#102A28] mb-2">
              <Bell className="w-3.5 h-3.5 text-[#0D9488]" />
              Jadwal Pengingat Terdaftar ({docReminders.length})
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[#4A6663]">
              {docReminders.map((rem) => (
                <span key={rem.id} className="tabular-nums">
                  {rem.daysBefore === 0 ? 'Hari H' : `H-${rem.daysBefore}`} ({formatDateShort(rem.scheduledDate)})
                  {rem.status === 'triggered' ? ' · Aktif' : rem.status === 'dismissed' ? ' · Selesai' : ''}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="pt-2 border-t border-[#EEF5F4] flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onEdit(doc);
            }}
            className="flex-1 min-h-[46px] rounded-2xl bg-[#0D9488] text-white text-sm font-semibold hover:bg-[#0F766E] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Pencil className="w-4 h-4" />
            Edit / Ganti Lampiran
          </button>

          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="min-h-[46px] px-4 rounded-2xl bg-[#FEF2F2] text-[#DC2626] text-sm font-semibold hover:bg-[#FEE2E2] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Hapus
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[46px] px-3.5 rounded-2xl bg-[#F1F7F6] text-[#4A6663] text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="min-h-[46px] px-4 rounded-2xl bg-[#DC2626] text-white text-xs font-semibold cursor-pointer"
              >
                {deleting ? 'Menghapus...' : 'Konfirmasi Hapus'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
