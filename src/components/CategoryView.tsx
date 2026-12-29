import React, {useMemo, useState} from 'react';
import {FileText, Pencil, Plus, Trash2, X} from 'lucide-react';
import {
  DOCUMENT_CATEGORIES,
  type CategoryRecord,
  type CategoryScope,
  type DocumentCategory,
  type DocumentRecord,
  type TransactionRecord,
} from '../types/models';
import {formatCurrency, generateId} from '../utils/format';
import {
  CATEGORY_COLOR_OPTIONS,
  CATEGORY_ICON_OPTIONS,
  CategoryIcon,
} from './CategoryIcon';

interface CategoryViewProps {
  categories: CategoryRecord[];
  transactions: TransactionRecord[];
  documents: DocumentRecord[];
  onSaveCategory: (cat: CategoryRecord) => Promise<void>;
  onDeleteCategory: (categoryId: string) => Promise<void>;
  onSelectDocumentCategory: (category: DocumentCategory) => void;
}

export const CategoryView: React.FC<CategoryViewProps> = ({
  categories,
  transactions,
  documents,
  onSaveCategory,
  onDeleteCategory,
  onSelectDocumentCategory,
}) => {
  const [subTab, setSubTab] = useState<'keuangan' | 'dokumen'>('keuangan');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryRecord | null>(null);
  const [name, setName] = useState('');
  const [scope, setScope] = useState<CategoryScope>('expense');
  const [icon, setIcon] = useState<string>('ShoppingBag');
  const [color, setColor] = useState<string>('#0D9488');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const txStatsByCat = useMemo(() => {
    const map = new Map<string, {count: number; total: number}>();
    for (const tx of transactions) {
      const prev = map.get(tx.categoryId) || {count: 0, total: 0};
      prev.count += 1;
      prev.total += tx.amount;
      map.set(tx.categoryId, prev);
    }
    return map;
  }, [transactions]);

  const docCountByCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of documents) {
      map.set(d.category, (map.get(d.category) || 0) + 1);
    }
    return map;
  }, [documents]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setScope('expense');
    setIcon('ShoppingBag');
    setColor('#0D9488');
    setError('');
    setModalOpen(true);
  };

  const openEdit = (cat: CategoryRecord) => {
    setEditing(cat);
    setName(cat.name);
    setScope(cat.type);
    setIcon(cat.icon);
    setColor(cat.color);
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Nama kategori wajib diisi.');
      return;
    }

    const duplicate = categories.find(
      (c) => c.name.toLowerCase() === trimmed.toLowerCase() && c.id !== editing?.id
    );
    if (duplicate) {
      setError('Kategori dengan nama tersebut sudah ada.');
      return;
    }

    const record: CategoryRecord = {
      id: editing?.id || generateId('cat'),
      name: trimmed,
      type: scope,
      icon,
      color,
      isDefault: editing?.isDefault ?? false,
      createdAt: editing?.createdAt || new Date().toISOString(),
    };

    await onSaveCategory(record);
    setModalOpen(false);
  };

  const scopeLabel = (s: CategoryScope) =>
    s === 'income' ? 'Pemasukan' : s === 'expense' ? 'Pengeluaran' : 'Pemasukan & Pengeluaran';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#102A28]">Kategori</h2>
          <p className="text-xs text-[#4A6663] mt-0.5">
            Kelola kategori transaksi keuangan dan lihat ringkasan kategori dokumen
          </p>
        </div>
        {subTab === 'keuangan' && (
          <button
            type="button"
            onClick={openCreate}
            className="min-h-[42px] px-4 rounded-2xl bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E] inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Kategori
          </button>
        )}
      </div>

      {/* Sub-navigation Switcher */}
      <div className="inline-flex p-1.5 rounded-2xl bg-white shadow-xs gap-1">
        <button
          type="button"
          onClick={() => setSubTab('keuangan')}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            subTab === 'keuangan' ? 'bg-[#0D9488] text-white' : 'text-[#4A6663] hover:text-[#102A28]'
          }`}
        >
          Kategori Keuangan ({categories.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('dokumen')}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            subTab === 'dokumen' ? 'bg-[#0D9488] text-white' : 'text-[#4A6663] hover:text-[#102A28]'
          }`}
        >
          Kategori Dokumen ({DOCUMENT_CATEGORIES.length})
        </button>
      </div>

      {/* Finance Categories Grid */}
      {subTab === 'keuangan' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((cat) => {
            const stats = txStatsByCat.get(cat.id) || {count: 0, total: 0};
            const isDeleting = confirmDeleteId === cat.id;

            return (
              <div key={cat.id} className="neu-card p-5 flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                      style={{backgroundColor: `${cat.color}1A`, color: cat.color}}
                    >
                      <CategoryIcon name={cat.icon} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[#102A28] truncate">{cat.name}</h3>
                      <p className="text-xs text-[#4A6663] mt-0.5">
                        {scopeLabel(cat.type)}
                        {cat.isDefault ? ' · Bawaan' : ' · Kustom'}
                      </p>
                    </div>
                  </div>

                  {!cat.isDefault && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(cat)}
                        aria-label={`Edit kategori ${cat.name}`}
                        className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-[#4A6663] hover:bg-[#E7F5F2] hover:text-[#0F766E] cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(isDeleting ? null : cat.id)}
                        aria-label={`Hapus kategori ${cat.name}`}
                        className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-[#4A6663] hover:bg-[#FEF2F2] hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {isDeleting ? (
                  <div className="rounded-xl bg-[#FEF2F2] p-3 flex items-center justify-between gap-2">
                    <span className="text-xs text-[#991B1B]">Hapus kategori ini?</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 rounded-lg bg-white text-xs font-semibold text-[#4A6663] cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteCategory(cat.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#DC2626] text-xs font-semibold text-white cursor-pointer"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-3 border-t border-[#EEF5F4] flex items-center justify-between text-xs">
                    <span className="text-[#4A6663] tabular-nums">{stats.count} transaksi</span>
                    <span className="font-bold text-[#102A28] tabular-nums">
                      {formatCurrency(stats.total)}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Document Categories Overview */}
      {subTab === 'dokumen' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {DOCUMENT_CATEGORIES.map((docCat) => {
            const count = docCountByCat.get(docCat) || 0;
            return (
              <button
                key={docCat}
                type="button"
                onClick={() => onSelectDocumentCategory(docCat)}
                className="neu-card p-4 text-left flex items-center justify-between gap-3 hover:translate-y-[-2px] transition-transform cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-[#E3F2EF] text-[#0D9488] flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#102A28] truncate">{docCat}</p>
                    <p className="text-xs text-[#4A6663] tabular-nums">{count} dokumen tersimpan</p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#0D9488] shrink-0">Buka</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Add / Edit Custom Category Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#102A28]/45 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cat-modal-title"
        >
          <div className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h3 id="cat-modal-title" className="text-lg font-bold text-[#102A28]">
                {editing ? 'Edit Kategori' : 'Kategori Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#4A6663] hover:bg-[#F1F7F6] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="cat-name" className="block text-xs font-semibold text-[#4A6663] mb-1.5">
                  Nama Kategori
                </label>
                <input
                  id="cat-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Olahraga, Hiburan, Freelance"
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[#F1F7F6] text-sm text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A6663] mb-1.5">
                  Jenis Kategori
                </label>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#F1F7F6]">
                  {(
                    [
                      {id: 'expense', label: 'Pengeluaran'},
                      {id: 'income', label: 'Pemasukan'},
                      {id: 'both', label: 'Keduanya'},
                    ] as Array<{id: CategoryScope; label: string}>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setScope(opt.id)}
                      className={`min-h-[38px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        scope === opt.id ? 'bg-white text-[#0F766E] shadow-xs' : 'text-[#4A6663]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A6663] mb-2">Warna Aksen</label>
                <div className="flex flex-wrap gap-2">
                  {CATEGORY_COLOR_OPTIONS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      aria-label={`Pilih warna ${c}`}
                      className={`w-9 h-9 rounded-xl transition-transform cursor-pointer ${
                        color === c ? 'scale-110 ring-2 ring-offset-2 ring-[#102A28]' : ''
                      }`}
                      style={{backgroundColor: c}}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A6663] mb-2">Ikon</label>
                <div className="grid grid-cols-6 gap-2">
                  {CATEGORY_ICON_OPTIONS.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setIcon(ic)}
                      aria-label={`Pilih ikon ${ic}`}
                      className={`min-h-[42px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                        icon === ic
                          ? 'bg-[#0D9488] text-white'
                          : 'bg-[#F1F7F6] text-[#4A6663] hover:bg-[#E3F2EF]'
                      }`}
                    >
                      <CategoryIcon name={ic} className="w-5 h-5" />
                    </button>
                  ))}
                </div>
              </div>

              {error && <p className="text-xs font-medium text-[#DC2626]">{error}</p>}

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-2xl bg-[#0D9488] text-white text-sm font-semibold hover:bg-[#0F766E] transition-colors cursor-pointer"
              >
                {editing ? 'Simpan Perubahan' : 'Simpan Kategori'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
