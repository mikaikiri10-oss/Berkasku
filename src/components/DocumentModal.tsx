import React, {useEffect, useState} from 'react';
import {Bell, FileUp, X} from 'lucide-react';
import {
  DEFAULT_REMINDER_DAYS,
  DOCUMENT_CATEGORIES,
  type DocumentCategory,
  type DocumentRecord,
  type StoredBlobRecord,
} from '../types/models';
import {evaluateDocumentStatus} from '../services/reminders';
import {formatFileSize, generateId} from '../utils/format';

interface DocumentModalProps {
  open: boolean;
  editingDocument: DocumentRecord | null;
  defaultReminderDays: number[];
  onClose: () => void;
  onSave: (
    doc: DocumentRecord,
    newBlob?: StoredBlobRecord,
    oldBlobIdToDelete?: string
  ) => Promise<void>;
}

const REMINDER_LABELS: Record<number, string> = {
  90: '90 hari',
  30: '30 hari',
  14: '14 hari',
  7: '7 hari',
  3: '3 hari',
  1: '1 hari',
  0: 'Hari H',
};

export const DocumentModal: React.FC<DocumentModalProps> = ({
  open,
  editingDocument,
  defaultReminderDays,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('KTP');
  const [documentNumber, setDocumentNumber] = useState('');
  const [issuer, setIssuer] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [validFrom, setValidFrom] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [notes, setNotes] = useState('');
  const [reminderDays, setReminderDays] = useState<number[]>(DEFAULT_REMINDER_DAYS);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSelectedFile(null);

    if (editingDocument) {
      setName(editingDocument.name);
      setCategory(editingDocument.category);
      setDocumentNumber(editingDocument.documentNumber);
      setIssuer(editingDocument.issuer);
      setIssueDate(editingDocument.issueDate);
      setValidFrom(editingDocument.validFrom);
      setExpiryDate(editingDocument.expiryDate);
      setNotes(editingDocument.notes);
      setReminderDays(
        editingDocument.reminderDays?.length
          ? editingDocument.reminderDays
          : [...defaultReminderDays]
      );
    } else {
      setName('');
      setCategory('SIM');
      setDocumentNumber('');
      setIssuer('');
      setIssueDate('');
      setValidFrom('');
      setExpiryDate('');
      setNotes('');
      setReminderDays(
        defaultReminderDays.length ? [...defaultReminderDays] : [...DEFAULT_REMINDER_DAYS]
      );
    }
  }, [open, editingDocument, defaultReminderDays]);

  if (!open) return null;

  const liveStatus = expiryDate ? evaluateDocumentStatus(expiryDate) : null;

  const toggleReminderDay = (day: number) => {
    setReminderDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => b - a)
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('Nama dokumen wajib diisi.');
      return;
    }

    if (!editingDocument && !selectedFile) {
      setError('Silakan unggah berkas dokumen (PDF, gambar, Word, Excel, dll).');
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      let newBlob: StoredBlobRecord | undefined;
      let oldBlobIdToDelete: string | undefined;

      let fileName = editingDocument?.fileName || '';
      let fileMime = editingDocument?.fileMime || '';
      let fileSize = editingDocument?.fileSize || 0;
      let fileBlobId = editingDocument?.fileBlobId || '';

      if (selectedFile) {
        const blobId = generateId('docblob');
        // Salin berkas ke penyimpanan privat aplikasi (IndexedDB Blob)
        const arrayBuf = await selectedFile.arrayBuffer();
        const privateCopy = new Blob([arrayBuf], {
          type: selectedFile.type || 'application/octet-stream',
        });
        newBlob = {
          id: blobId,
          name: selectedFile.name,
          mimeType: privateCopy.type,
          size: privateCopy.size,
          blob: privateCopy,
          createdAt: now,
        };
        oldBlobIdToDelete = editingDocument?.fileBlobId;
        fileName = selectedFile.name;
        fileMime = privateCopy.type;
        fileSize = privateCopy.size;
        fileBlobId = blobId;
      }

      const doc: DocumentRecord = {
        id: editingDocument?.id || generateId('doc'),
        name: name.trim(),
        category,
        documentNumber: documentNumber.trim(),
        issuer: issuer.trim(),
        issueDate,
        validFrom,
        expiryDate,
        notes: notes.trim(),
        fileName,
        fileMime,
        fileSize,
        fileBlobId,
        reminderDays: reminderDays.length ? reminderDays : [...DEFAULT_REMINDER_DAYS],
        createdAt: editingDocument?.createdAt || now,
        updatedAt: now,
      };

      await onSave(doc, newBlob, oldBlobIdToDelete);
      onClose();
    } catch {
      setError('Gagal menyimpan dokumen ke penyimpanan lokal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#102A28]/45 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-modal-title"
    >
      <div className="w-full sm:max-w-xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl">
        <div className="w-10 h-1.5 bg-[#DCECE9] rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between gap-3 mb-5">
          <h2 id="doc-modal-title" className="text-lg font-bold text-[#102A28]">
            {editingDocument ? 'Edit Informasi Dokumen' : 'Simpan Dokumen Baru'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form dokumen"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#4A6663] hover:bg-[#F1F7F6] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Nama & Kategori */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="doc-name" className="block text-xs font-semibold text-[#4A6663] mb-1.5">
                Nama Dokumen
              </label>
              <input
                id="doc-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: SIM A Pribadi"
                className="w-full min-h-[46px] px-4 rounded-2xl bg-[#F1F7F6] text-sm text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                required
              />
            </div>

            <div>
              <label htmlFor="doc-cat" className="block text-xs font-semibold text-[#4A6663] mb-1.5">
                Kategori Dokumen
              </label>
              <select
                id="doc-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#F1F7F6] text-sm text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              >
                {DOCUMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Nomor Dokumen & Instansi Penerbit */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="doc-num" className="block text-xs font-semibold text-[#4A6663] mb-1.5">
                Nomor Dokumen
              </label>
              <input
                id="doc-num"
                type="text"
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                placeholder="Nomor identitas / sertifikat"
                className="w-full min-h-[46px] px-4 rounded-2xl bg-[#F1F7F6] text-sm text-[#102A28] font-mono focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              />
            </div>

            <div>
              <label htmlFor="doc-issuer" className="block text-xs font-semibold text-[#4A6663] mb-1.5">
                Instansi Penerbit
              </label>
              <input
                id="doc-issuer"
                type="text"
                value={issuer}
                onChange={(e) => setIssuer(e.target.value)}
                placeholder="Contoh: Polri, Imigrasi, Disdukcapil"
                className="w-full min-h-[46px] px-4 rounded-2xl bg-[#F1F7F6] text-sm text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              />
            </div>
          </div>

          {/* 3 Tanggal: Penerbitan, Mulai Berlaku, Kedaluwarsa */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="doc-issue" className="block text-xs font-semibold text-[#4A6663] mb-1.5">
                Tgl. Penerbitan
              </label>
              <input
                id="doc-issue"
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-2xl bg-[#F1F7F6] text-xs text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              />
            </div>

            <div>
              <label htmlFor="doc-valid" className="block text-xs font-semibold text-[#4A6663] mb-1.5">
                Mulai Berlaku
              </label>
              <input
                id="doc-valid"
                type="date"
                value={validFrom}
                onChange={(e) => setValidFrom(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-2xl bg-[#F1F7F6] text-xs text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              />
            </div>

            <div>
              <label htmlFor="doc-expiry" className="block text-xs font-semibold text-[#4A6663] mb-1.5">
                Tgl. Kedaluwarsa
              </label>
              <input
                id="doc-expiry"
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-2xl bg-[#F1F7F6] text-xs text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              />
            </div>
          </div>

          {liveStatus && (
            <div className="neu-surface-mint px-4 py-3 flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#4A6663]">Status otomatis: {liveStatus.label}</span>
              <span className="font-bold text-[#0F766E] tabular-nums">{liveStatus.remainingText}</span>
            </div>
          )}

          {/* Jadwal Pengingat Kustom */}
          {expiryDate && (
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <Bell className="w-3.5 h-3.5 text-[#0D9488]" />
                <span className="text-xs font-semibold text-[#4A6663]">
                  Jadwal Pengingat Otomatis Sebelum Kedaluwarsa
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DEFAULT_REMINDER_DAYS.map((day) => {
                  const active = reminderDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleReminderDay(day)}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0D9488] text-white'
                          : 'bg-[#F1F7F6] text-[#4A6663] hover:bg-[#E3F2EF]'
                      }`}
                    >
                      {REMINDER_LABELS[day]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Unggah / Ganti Berkas Asli */}
          <div>
            <label className="block text-xs font-semibold text-[#4A6663] mb-1.5">
              {editingDocument ? 'Ganti Lampiran Berkas (Opsional)' : 'Lampiran Berkas Asli (Wajib)'}
            </label>
            <label className="flex items-center justify-between gap-3 min-h-[54px] px-4 py-3 rounded-2xl border border-dashed border-[#99DAD0] bg-[#F7FBFA] hover:bg-[#E7F5F2] transition-colors cursor-pointer">
              <div className="flex items-center gap-3 min-w-0">
                <FileUp className="w-5 h-5 text-[#0D9488] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#102A28] truncate">
                    {selectedFile
                      ? selectedFile.name
                      : editingDocument
                        ? `Tersimpan: ${editingDocument.fileName}`
                        : 'Pilih PDF, JPG, PNG, DOC/DOCX, XLS/XLSX, dll.'}
                  </p>
                  <p className="text-[11px] text-[#7B9693] mt-0.5">
                    {selectedFile
                      ? `${formatFileSize(selectedFile.size)} · Akan disalin ke penyimpanan privat`
                      : editingDocument
                        ? `${formatFileSize(editingDocument.fileSize)} · Ketuk untuk mengganti berkas`
                        : 'Berkas disalin penuh ke perangkat, bukan sekadar tautan sementara'}
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-[#0D9488] whitespace-nowrap">Pilih Berkas</span>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx,image/*,application/pdf,*/*"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  if (f) setSelectedFile(f);
                }}
              />
            </label>
          </div>

          {/* Keterangan */}
          <div>
            <label htmlFor="doc-notes" className="block text-xs font-semibold text-[#4A6663] mb-1.5">
              Keterangan (Opsional)
            </label>
            <textarea
              id="doc-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Lokasi penyimpanan fisik, catatan perpanjangan, dll."
              className="w-full px-4 py-3 rounded-2xl bg-[#F1F7F6] text-sm text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488] resize-none"
            />
          </div>

          {error && <p className="text-xs font-medium text-[#DC2626]">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] rounded-2xl bg-[#0D9488] text-white text-sm font-semibold hover:bg-[#0F766E] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {saving ? 'Menyimpan Berkas...' : editingDocument ? 'Simpan Perubahan' : 'Simpan Dokumen'}
          </button>
        </form>
      </div>
    </div>
  );
};
