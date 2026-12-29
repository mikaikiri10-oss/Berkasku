import React, {useEffect, useMemo, useState} from 'react';
import {Paperclip, Trash2, Upload, X} from 'lucide-react';
import type {
  CategoryRecord,
  StoredBlobRecord,
  TransactionRecord,
  TransactionType,
} from '../types/models';
import {formatCurrency, formatFileSize, generateId, toLocalDateISO} from '../utils/format';

interface TransactionModalProps {
  open: boolean;
  initialType: TransactionType;
  editingTransaction: TransactionRecord | null;
  categories: CategoryRecord[];
  onClose: () => void;
  onSave: (
    record: TransactionRecord,
    newBlob?: StoredBlobRecord,
    oldBlobIdToDelete?: string
  ) => Promise<void>;
  onDelete?: (record: TransactionRecord) => Promise<void>;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  open,
  initialType,
  editingTransaction,
  categories,
  onClose,
  onSave,
  onDelete,
}) => {
  const [type, setType] = useState<TransactionType>(initialType);
  const [title, setTitle] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(toLocalDateISO());
  const [notes, setNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [removeExistingAttachment, setRemoveExistingAttachment] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === type || c.type === 'both'),
    [categories, type]
  );

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirmDelete(false);
    setSelectedFile(null);
    setRemoveExistingAttachment(false);

    if (editingTransaction) {
      setType(editingTransaction.type);
      setTitle(editingTransaction.title);
      setAmountInput(String(editingTransaction.amount));
      setCategoryId(editingTransaction.categoryId);
      setDate(editingTransaction.date);
      setNotes(editingTransaction.notes || '');
    } else {
      setType(initialType);
      setTitle('');
      setAmountInput('');
      setDate(toLocalDateISO());
      setNotes('');
      const firstCat = categories.find((c) => c.type === initialType || c.type === 'both');
      setCategoryId(firstCat?.id || 'cat_lainnya');
    }
  }, [open, editingTransaction, initialType, categories]);

  // Keep category valid when switching income/expense
  useEffect(() => {
    if (!open) return;
    if (!filteredCategories.some((c) => c.id === categoryId)) {
      setCategoryId(filteredCategories[0]?.id || 'cat_lainnya');
    }
  }, [type, filteredCategories, categoryId, open]);

  if (!open) return null;

  const parsedAmount = Number(amountInput.replace(/[^\d]/g, ''));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) {
      setError('Nama transaksi wajib diisi.');
      return;
    }
    if (!parsedAmount || parsedAmount <= 0) {
      setError('Nominal transaksi harus lebih dari Rp 0.');
      return;
    }
    if (!date) {
      setError('Tanggal transaksi wajib dipilih.');
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      let newBlob: StoredBlobRecord | undefined;
      let oldBlobIdToDelete: string | undefined;

      let attachmentName = editingTransaction?.attachmentName;
      let attachmentMime = editingTransaction?.attachmentMime;
      let attachmentSize = editingTransaction?.attachmentSize;
      let attachmentBlobId = editingTransaction?.attachmentBlobId;

      if (selectedFile) {
        const blobId = generateId('blob');
        newBlob = {
          id: blobId,
          name: selectedFile.name,
          mimeType: selectedFile.type || 'application/octet-stream',
          size: selectedFile.size,
          blob: selectedFile,
          createdAt: now,
        };
        oldBlobIdToDelete = editingTransaction?.attachmentBlobId;
        attachmentName = selectedFile.name;
        attachmentMime = newBlob.mimeType;
        attachmentSize = selectedFile.size;
        attachmentBlobId = blobId;
      } else if (removeExistingAttachment) {
        oldBlobIdToDelete = editingTransaction?.attachmentBlobId;
        attachmentName = undefined;
        attachmentMime = undefined;
        attachmentSize = undefined;
        attachmentBlobId = undefined;
      }

      const record: TransactionRecord = {
        id: editingTransaction?.id || generateId('tx'),
        title: title.trim(),
        amount: parsedAmount,
        type,
        categoryId: categoryId || 'cat_lainnya',
        date,
        notes: notes.trim(),
        attachmentName,
        attachmentMime,
        attachmentSize,
        attachmentBlobId,
        createdAt: editingTransaction?.createdAt || now,
        updatedAt: now,
      };

      await onSave(record, newBlob, oldBlobIdToDelete);
      onClose();
    } catch {
      setError('Gagal menyimpan transaksi ke database lokal.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingTransaction || !onDelete) return;
    setSaving(true);
    try {
      await onDelete(editingTransaction);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#102A28]/45 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl">
        <div className="w-10 h-1.5 bg-[#DCECE9] rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between gap-3 mb-5">
          <h2 id="tx-modal-title" className="text-lg font-bold text-[#102A28]">
            {editingTransaction ? 'Edit Transaksi' : 'Tambah Transaksi'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form transaksi"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#4A6663] hover:bg-[#F1F7F6] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Jenis Transaksi Segmented Selector */}
          <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[#F1F7F6]">
            <button
              type="button"
              onClick={() => setType('expense')}
              className={`min-h-[42px] rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                type === 'expense'
                  ? 'bg-white text-[#DC2626] shadow-xs'
                  : 'text-[#4A6663] hover:text-[#102A28]'
              }`}
            >
              Pengeluaran
            </button>
            <button
              type="button"
              onClick={() => setType('income')}
              className={`min-h-[42px] rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                type === 'income'
                  ? 'bg-white text-[#059669] shadow-xs'
                  : 'text-[#4A6663] hover:text-[#102A28]'
              }`}
            >
              Pemasukan
            </button>
          </div>

          {/* Nama Transaksi */}
          <div>
            <label htmlFor="tx-title" className="block text-xs font-semibold text-[#4A6663] mb-1.5">
              Nama Transaksi
            </label>
            <input
              id="tx-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={type === 'income' ? 'Contoh: Gaji Bulanan' : 'Contoh: Belanja Mingguan'}
              className="w-full min-h-[46px] px-4 rounded-2xl bg-[#F1F7F6] text-sm text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              required
            />
          </div>

          {/* Nominal */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="tx-amount" className="text-xs font-semibold text-[#4A6663]">
                Nominal (Rp)
              </label>
              {parsedAmount > 0 && (
                <span className="text-xs font-bold text-[#0D9488] tabular-nums">
                  {formatCurrency(parsedAmount)}
                </span>
              )}
            </div>
            <input
              id="tx-amount"
              type="text"
              inputMode="numeric"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value.replace(/[^\d]/g, ''))}
              placeholder="0"
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F1F7F6] text-base font-bold text-[#102A28] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              required
            />
          </div>

          {/* Kategori & Tanggal */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="tx-cat" className="block text-xs font-semibold text-[#4A6663] mb-1.5">
                Kategori
              </label>
              <select
                id="tx-cat"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#F1F7F6] text-sm text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              >
                {filteredCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="tx-date" className="block text-xs font-semibold text-[#4A6663] mb-1.5">
                Tanggal
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#F1F7F6] text-sm text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                required
              />
            </div>
          </div>

          {/* Keterangan */}
          <div>
            <label htmlFor="tx-notes" className="block text-xs font-semibold text-[#4A6663] mb-1.5">
              Keterangan (Opsional)
            </label>
            <textarea
              id="tx-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan tambahan transaksi..."
              className="w-full px-4 py-3 rounded-2xl bg-[#F1F7F6] text-sm text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488] resize-none"
            />
          </div>

          {/* Lampiran Opsional */}
          <div>
            <label className="block text-xs font-semibold text-[#4A6663] mb-1.5">
              Lampiran Struk / Bukti (Opsional · Disimpan Privat)
            </label>
            <label className="flex items-center justify-between gap-3 min-h-[48px] px-4 py-2.5 rounded-2xl border border-dashed border-[#99DAD0] bg-[#F7FBFA] hover:bg-[#E7F5F2] transition-colors cursor-pointer">
              <div className="flex items-center gap-2.5 min-w-0">
                <Upload className="w-4 h-4 text-[#0D9488] shrink-0" />
                <span className="text-xs font-medium text-[#102A28] truncate">
                  {selectedFile
                    ? `${selectedFile.name} (${formatFileSize(selectedFile.size)})`
                    : editingTransaction?.attachmentName && !removeExistingAttachment
                      ? `${editingTransaction.attachmentName} (${formatFileSize(editingTransaction.attachmentSize || 0)})`
                      : 'Pilih gambar atau PDF struk'}
                </span>
              </div>
              <span className="text-xs font-semibold text-[#0D9488] whitespace-nowrap">Pilih</span>
              <input
                type="file"
                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  if (f) {
                    setSelectedFile(f);
                    setRemoveExistingAttachment(false);
                  }
                }}
              />
            </label>

            {(selectedFile || (editingTransaction?.attachmentName && !removeExistingAttachment)) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedFile(null);
                  setRemoveExistingAttachment(true);
                }}
                className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#DC2626] hover:underline cursor-pointer"
              >
                <Paperclip className="w-3.5 h-3.5" />
                Hapus lampiran
              </button>
            )}
          </div>

          {error && <p className="text-xs font-medium text-[#DC2626]">{error}</p>}

          {/* Action Buttons */}
          <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[48px] rounded-2xl bg-[#0D9488] text-white text-sm font-semibold hover:bg-[#0F766E] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {saving ? 'Menyimpan...' : editingTransaction ? 'Simpan Perubahan' : 'Simpan Transaksi'}
            </button>

            {editingTransaction && onDelete && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-[48px] px-4 rounded-2xl bg-[#FEF2F2] text-[#DC2626] text-sm font-semibold hover:bg-[#FEE2E2] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Hapus
              </button>
            )}
          </div>

          {confirmDelete && editingTransaction && onDelete && (
            <div className="rounded-2xl bg-[#FEF2F2] p-3.5 flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-[#991B1B]">
                Hapus transaksi ini secara permanen?
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[36px] px-3 rounded-xl bg-white text-[#4A6663] text-xs font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDelete}
                  className="min-h-[36px] px-3 rounded-xl bg-[#DC2626] text-white text-xs font-semibold cursor-pointer"
                >
                  Ya, Hapus
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
