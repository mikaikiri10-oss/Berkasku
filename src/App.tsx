import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  deleteCategory,
  deleteDocument,
  deleteTransaction,
  dismissReminder,
  getAllBackupHistory,
  getAllCategories,
  getAllDocuments,
  getAllReminders,
  getAllTransactions,
  getLocalUser,
  getSettings,
  initializeDefaults,
  saveCategory,
  saveDocumentWithFile,
  saveTransactionWithAttachment,
  syncAndDispatchReminders,
} from './services/db';
import type {
  BackupHistoryRecord,
  CategoryRecord,
  DocumentCategory,
  DocumentRecord,
  DocumentReminderRecord,
  NavTab,
  SettingsRecord,
  StoredBlobRecord,
  TransactionRecord,
  TransactionType,
  UserRecord,
} from './types/models';
import {toLocalDateISO} from './utils/format';
import {PinAuthScreen} from './components/PinAuthScreen';
import {AppShell} from './components/AppShell';
import {DashboardView} from './components/DashboardView';
import {ActivityView} from './components/ActivityView';
import {CategoryView} from './components/CategoryView';
import {DocumentsView} from './components/DocumentsView';
import {ReportsView} from './components/ReportsView';
import {SettingsView} from './components/SettingsView';
import {TransactionModal} from './components/TransactionModal';
import {DocumentModal} from './components/DocumentModal';
import {DocumentViewerModal} from './components/DocumentViewerModal';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserRecord | null>(null);
  const [unlocked, setUnlocked] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>('beranda');
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [reminders, setReminders] = useState<DocumentReminderRecord[]>([]);
  const [settings, setSettings] = useState<SettingsRecord | null>(null);
  const [backupHistory, setBackupHistory] = useState<BackupHistoryRecord[]>([]);

  // Modals
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txInitialType, setTxInitialType] = useState<TransactionType>('expense');
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);

  const [docModalOpen, setDocModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<DocumentRecord | null>(null);
  const [viewingDoc, setViewingDoc] = useState<DocumentRecord | null>(null);
  const [initialDocCat, setInitialDocCat] = useState<DocumentCategory | 'all'>('all');

  const lastActivityRef = useRef<number>(Date.now());
  const lastCheckedDateRef = useRef<string>(toLocalDateISO());

  const loadAllData = useCallback(async () => {
    const [u, cats, txs, docs, rems, st, bkps] = await Promise.all([
      getLocalUser(),
      getAllCategories(),
      getAllTransactions(),
      getAllDocuments(),
      getAllReminders(),
      getSettings(),
      getAllBackupHistory(),
    ]);
    setUser(u);
    setCategories(cats);
    setTransactions(txs);
    setDocuments(docs);
    setReminders(rems);
    setSettings(st);
    setBackupHistory(bkps);
  }, []);

  // Boot offline database & non-destructive schema migrations
  useEffect(() => {
    let active = true;
    (async () => {
      await initializeDefaults();
      if (active) {
        await loadAllData();
        setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadAllData]);

  // Sync & dispatch due document reminders upon unlock and when local date/timezone changes
  const runReminderSync = useCallback(async () => {
    const {reminders: synced} = await syncAndDispatchReminders(true);
    setReminders(synced);
    lastCheckedDateRef.current = toLocalDateISO();
  }, []);

  useEffect(() => {
    if (!unlocked) return;
    void runReminderSync();

    // Check every minute for local date rollover or timezone change
    const interval = window.setInterval(() => {
      const today = toLocalDateISO();
      if (today !== lastCheckedDateRef.current) {
        void runReminderSync();
      }
    }, 60_000);

    return () => window.clearInterval(interval);
  }, [unlocked, runReminderSync]);

  // Auto-lock on inactivity & background visibility change
  useEffect(() => {
    if (!unlocked || !settings) return;

    const markActivity = () => {
      lastActivityRef.current = Date.now();
    };

    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, markActivity, {passive: true}));

    const checkInactivity = window.setInterval(() => {
      if (settings.autoLockMinutes > 0) {
        const idleMs = Date.now() - lastActivityRef.current;
        if (idleMs >= settings.autoLockMinutes * 60_000) {
          setUnlocked(false);
        }
      }
    }, 10_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && settings.lockOnBackground) {
        setUnlocked(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActivity));
      window.clearInterval(checkInactivity);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [unlocked, settings]);

  const urgentReminderCount = useMemo(
    () => reminders.filter((r) => r.status === 'triggered').length,
    [reminders]
  );

  // Handlers
  const handleAuthenticated = useCallback(
    async (authedUser: UserRecord) => {
      setUser(authedUser);
      lastActivityRef.current = Date.now();
      await loadAllData();
      setUnlocked(true);
    },
    [loadAllData]
  );

  const handleDataWiped = useCallback(async () => {
    setUnlocked(false);
    await loadAllData();
  }, [loadAllData]);

  const handleSaveTransaction = async (
    record: TransactionRecord,
    newBlob?: StoredBlobRecord,
    oldBlobIdToDelete?: string
  ) => {
    await saveTransactionWithAttachment(record, newBlob, oldBlobIdToDelete);
    setTransactions(await getAllTransactions());
  };

  const handleDeleteTransaction = async (record: TransactionRecord) => {
    await deleteTransaction(record);
    setTransactions(await getAllTransactions());
  };

  const handleSaveCategory = async (cat: CategoryRecord) => {
    await saveCategory(cat);
    setCategories(await getAllCategories());
  };

  const handleDeleteCategory = async (categoryId: string) => {
    await deleteCategory(categoryId);
    const [cats, txs] = await Promise.all([getAllCategories(), getAllTransactions()]);
    setCategories(cats);
    setTransactions(txs);
  };

  const handleSaveDocument = async (
    doc: DocumentRecord,
    newBlob?: StoredBlobRecord,
    oldBlobIdToDelete?: string
  ) => {
    await saveDocumentWithFile(doc, newBlob, oldBlobIdToDelete);
    const [docs, {reminders: synced}] = await Promise.all([
      getAllDocuments(),
      syncAndDispatchReminders(true),
    ]);
    setDocuments(docs);
    setReminders(synced);
  };

  const handleDeleteDocument = async (doc: DocumentRecord) => {
    await deleteDocument(doc);
    const [docs, rems] = await Promise.all([getAllDocuments(), getAllReminders()]);
    setDocuments(docs);
    setReminders(rems);
  };

  const handleDismissReminder = async (reminderId: string) => {
    await dismissReminder(reminderId);
    setReminders(await getAllReminders());
  };

  if (booting) {
    return (
      <div className="min-h-dvh bg-[#F1F7F6] flex items-center justify-center p-6">
        <div className="neu-card px-8 py-6 text-center">
          <p className="text-sm font-bold text-[#0F766E]">MyPersonal</p>
          <p className="text-xs text-[#4A6663] mt-1">Membuka database lokal offline...</p>
        </div>
      </div>
    );
  }

  if (!unlocked || !user) {
    return (
      <PinAuthScreen
        user={user}
        onAuthenticated={handleAuthenticated}
        onDataWiped={handleDataWiped}
      />
    );
  }

  const activeSettings = settings || {
    id: 'app_settings' as const,
    ownerName: user.name,
    autoLockMinutes: 5,
    lockOnBackground: true,
    notificationsEnabled: true,
    defaultReminderDays: [90, 30, 14, 7, 3, 1, 0],
    lastBackupAt: null,
    lastReminderCheckDate: null,
    schemaVersion: 2,
  };

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onLockNow={() => setUnlocked(false)}
        ownerName={activeSettings.ownerName}
        urgentReminderCount={urgentReminderCount}
      >
        {activeTab === 'beranda' && (
          <DashboardView
            ownerName={activeSettings.ownerName}
            transactions={transactions}
            categories={categories}
            documents={documents}
            reminders={reminders}
            onNavigate={setActiveTab}
            onQuickAddTransaction={(type) => {
              setEditingTx(null);
              setTxInitialType(type);
              setTxModalOpen(true);
            }}
            onQuickAddDocument={() => {
              setEditingDoc(null);
              setDocModalOpen(true);
            }}
            onEditTransaction={(tx) => {
              setEditingTx(tx);
              setTxInitialType(tx.type);
              setTxModalOpen(true);
            }}
            onOpenDocument={(doc) => setViewingDoc(doc)}
            onDismissReminder={handleDismissReminder}
          />
        )}

        {activeTab === 'aktivitas' && (
          <ActivityView
            transactions={transactions}
            categories={categories}
            onAddTransaction={(type) => {
              setEditingTx(null);
              setTxInitialType(type);
              setTxModalOpen(true);
            }}
            onEditTransaction={(tx) => {
              setEditingTx(tx);
              setTxInitialType(tx.type);
              setTxModalOpen(true);
            }}
          />
        )}

        {activeTab === 'kategori' && (
          <CategoryView
            categories={categories}
            transactions={transactions}
            documents={documents}
            onSaveCategory={handleSaveCategory}
            onDeleteCategory={handleDeleteCategory}
            onSelectDocumentCategory={(docCat) => {
              setInitialDocCat(docCat);
              setActiveTab('dokumen');
            }}
          />
        )}

        {activeTab === 'dokumen' && (
          <DocumentsView
            documents={documents}
            reminders={reminders}
            initialCategoryFilter={initialDocCat}
            onClearInitialCategory={() => setInitialDocCat('all')}
            onAddDocument={() => {
              setEditingDoc(null);
              setDocModalOpen(true);
            }}
            onOpenDocument={(doc) => setViewingDoc(doc)}
            onDismissReminder={handleDismissReminder}
          />
        )}

        {activeTab === 'laporan' && (
          <ReportsView
            ownerName={activeSettings.ownerName}
            transactions={transactions}
            categories={categories}
            documents={documents}
            onOpenDocument={(doc) => setViewingDoc(doc)}
          />
        )}

        {activeTab === 'pengaturan' && (
          <SettingsView
            user={user}
            settings={activeSettings}
            backupHistory={backupHistory}
            onRefreshAll={loadAllData}
            onLockNow={() => setUnlocked(false)}
            onResyncReminders={runReminderSync}
          />
        )}
      </AppShell>

      {/* Modals */}
      <TransactionModal
        open={txModalOpen}
        initialType={txInitialType}
        editingTransaction={editingTx}
        categories={categories}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
        }}
        onSave={handleSaveTransaction}
        onDelete={handleDeleteTransaction}
      />

      <DocumentModal
        open={docModalOpen}
        editingDocument={editingDoc}
        defaultReminderDays={activeSettings.defaultReminderDays}
        onClose={() => {
          setDocModalOpen(false);
          setEditingDoc(null);
        }}
        onSave={handleSaveDocument}
      />

      <DocumentViewerModal
        document={viewingDoc}
        reminders={reminders}
        onClose={() => setViewingDoc(null)}
        onEdit={(doc) => {
          setEditingDoc(doc);
          setDocModalOpen(true);
        }}
        onDelete={handleDeleteDocument}
      />
    </>
  );
}
