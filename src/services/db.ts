import {
  DEFAULT_CATEGORIES,
  DEFAULT_REMINDER_DAYS,
  type BackupHistoryRecord,
  type CategoryRecord,
  type DocumentRecord,
  type DocumentReminderRecord,
  type SettingsRecord,
  type StoredBlobRecord,
  type TransactionRecord,
  type UserRecord,
} from '../types/models';
import {buildDocumentReminders, showLocalNotification} from './reminders';
import {toLocalDateISO} from '../utils/format';

export const DB_NAME = 'MyPersonalOfflineDB';
export const DB_VERSION = 2;

export const STORES = {
  users: 'users',
  categories: 'categories',
  transactions: 'transactions',
  documents: 'documents',
  document_reminders: 'document_reminders',
  settings: 'settings',
  backups: 'backups',
  blobs: 'blobs',
} as const;

let dbInstance: IDBDatabase | null = null;

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Operasi database gagal.'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Transaksi database gagal.'));
    tx.onabort = () => reject(tx.error || new Error('Transaksi database dibatalkan.'));
  });
}

/**
 * Membuka IndexedDB dengan mekanisme migrasi non-destruktif sehingga
 * data tidak pernah hilang ketika aplikasi diperbarui.
 */
export async function openDatabase(): Promise<IDBDatabase> {
  if (dbInstance) {
    return dbInstance;
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = request.result;
      const oldVersion = event.oldVersion;

      // Migrasi v0 -> v1: buat 7 tabel inti + penyimpanan blob privat
      if (oldVersion < 1) {
        if (!db.objectStoreNames.contains(STORES.users)) {
          db.createObjectStore(STORES.users, {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains(STORES.categories)) {
          const catStore = db.createObjectStore(STORES.categories, {keyPath: 'id'});
          catStore.createIndex('by_type', 'type', {unique: false});
        }
        if (!db.objectStoreNames.contains(STORES.transactions)) {
          const txStore = db.createObjectStore(STORES.transactions, {keyPath: 'id'});
          txStore.createIndex('by_date', 'date', {unique: false});
          txStore.createIndex('by_category', 'categoryId', {unique: false});
          txStore.createIndex('by_type', 'type', {unique: false});
        }
        if (!db.objectStoreNames.contains(STORES.documents)) {
          const docStore = db.createObjectStore(STORES.documents, {keyPath: 'id'});
          docStore.createIndex('by_category', 'category', {unique: false});
          docStore.createIndex('by_expiry', 'expiryDate', {unique: false});
        }
        if (!db.objectStoreNames.contains(STORES.document_reminders)) {
          const remStore = db.createObjectStore(STORES.document_reminders, {keyPath: 'id'});
          remStore.createIndex('by_document', 'documentId', {unique: false});
          remStore.createIndex('by_scheduled', 'scheduledDate', {unique: false});
        }
        if (!db.objectStoreNames.contains(STORES.settings)) {
          db.createObjectStore(STORES.settings, {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains(STORES.backups)) {
          db.createObjectStore(STORES.backups, {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains(STORES.blobs)) {
          db.createObjectStore(STORES.blobs, {keyPath: 'id'});
        }
      }

      // Migrasi v1 -> v2: pastikan index status reminder tersedia tanpa menghapus data lama
      if (oldVersion >= 1 && oldVersion < 2) {
        const tx = request.transaction;
        if (tx && db.objectStoreNames.contains(STORES.document_reminders)) {
          const remStore = tx.objectStore(STORES.document_reminders);
          if (!remStore.indexNames.contains('by_status')) {
            remStore.createIndex('by_status', 'status', {unique: false});
          }
        }
      }
      if (oldVersion < 1 && db.objectStoreNames.contains(STORES.document_reminders)) {
        const tx = request.transaction;
        if (tx) {
          const remStore = tx.objectStore(STORES.document_reminders);
          if (!remStore.indexNames.contains('by_status')) {
            remStore.createIndex('by_status', 'status', {unique: false});
          }
        }
      }
    };

    request.onsuccess = () => {
      dbInstance = request.result;
      dbInstance.onversionchange = () => {
        dbInstance?.close();
        dbInstance = null;
      };
      resolve(dbInstance);
    };

    request.onerror = () => {
      reject(request.error || new Error('Gagal membuka database lokal MyPersonal.'));
    };
  });
}

export async function initializeDefaults(): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction([STORES.categories, STORES.settings], 'readwrite');
  const catStore = tx.objectStore(STORES.categories);
  const settingsStore = tx.objectStore(STORES.settings);

  const existingCats = await requestToPromise(catStore.getAll());
  if (existingCats.length === 0) {
    const now = new Date().toISOString();
    for (const cat of DEFAULT_CATEGORIES) {
      catStore.put({...cat, createdAt: now});
    }
  }

  const existingSettings = await requestToPromise(settingsStore.get('app_settings'));
  if (!existingSettings) {
    const defaultSettings: SettingsRecord = {
      id: 'app_settings',
      ownerName: 'Pengguna MyPersonal',
      autoLockMinutes: 5,
      lockOnBackground: true,
      notificationsEnabled: true,
      defaultReminderDays: [...DEFAULT_REMINDER_DAYS],
      lastBackupAt: null,
      lastReminderCheckDate: null,
      schemaVersion: DB_VERSION,
    };
    settingsStore.put(defaultSettings);
  } else if ((existingSettings as SettingsRecord).schemaVersion !== DB_VERSION) {
    settingsStore.put({
      ...(existingSettings as SettingsRecord),
      schemaVersion: DB_VERSION,
    });
  }

  await transactionDone(tx);
}

// --- Users ---
export async function getLocalUser(): Promise<UserRecord | null> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.users, 'readonly');
  const user = await requestToPromise(tx.objectStore(STORES.users).get('local_user'));
  return (user as UserRecord) || null;
}

export async function saveLocalUser(user: UserRecord): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.users, 'readwrite');
  tx.objectStore(STORES.users).put(user);
  await transactionDone(tx);
}

// --- Settings ---
export async function getSettings(): Promise<SettingsRecord> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.settings, 'readonly');
  const found = (await requestToPromise(tx.objectStore(STORES.settings).get('app_settings'))) as
    | SettingsRecord
    | undefined;

  return (
    found || {
      id: 'app_settings',
      ownerName: 'Pengguna MyPersonal',
      autoLockMinutes: 5,
      lockOnBackground: true,
      notificationsEnabled: true,
      defaultReminderDays: [...DEFAULT_REMINDER_DAYS],
      lastBackupAt: null,
      lastReminderCheckDate: null,
      schemaVersion: DB_VERSION,
    }
  );
}

export async function saveSettings(settings: SettingsRecord): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.settings, 'readwrite');
  tx.objectStore(STORES.settings).put(settings);
  await transactionDone(tx);
}

// --- Categories ---
export async function getAllCategories(): Promise<CategoryRecord[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.categories, 'readonly');
  const rows = (await requestToPromise(tx.objectStore(STORES.categories).getAll())) as CategoryRecord[];
  return rows.sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name, 'id'));
}

export async function saveCategory(category: CategoryRecord): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.categories, 'readwrite');
  tx.objectStore(STORES.categories).put(category);
  await transactionDone(tx);
}

export async function deleteCategory(categoryId: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction([STORES.categories, STORES.transactions], 'readwrite');
  const txStore = tx.objectStore(STORES.transactions);
  const transactions = (await requestToPromise(txStore.getAll())) as TransactionRecord[];

  // Pindahkan transaksi yang menggunakan kategori terhapus ke kategori "Lainnya" agar relasi tetap terjaga
  for (const item of transactions) {
    if (item.categoryId === categoryId) {
      txStore.put({...item, categoryId: 'cat_lainnya', updatedAt: new Date().toISOString()});
    }
  }
  tx.objectStore(STORES.categories).delete(categoryId);
  await transactionDone(tx);
}

// --- Blobs (Private App File Storage) ---
export async function getStoredBlob(blobId: string): Promise<StoredBlobRecord | null> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.blobs, 'readonly');
  const record = await requestToPromise(tx.objectStore(STORES.blobs).get(blobId));
  return (record as StoredBlobRecord) || null;
}

export async function getAllStoredBlobs(): Promise<StoredBlobRecord[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.blobs, 'readonly');
  return (await requestToPromise(tx.objectStore(STORES.blobs).getAll())) as StoredBlobRecord[];
}

// --- Transactions ---
export async function getAllTransactions(): Promise<TransactionRecord[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.transactions, 'readonly');
  const rows = (await requestToPromise(tx.objectStore(STORES.transactions).getAll())) as TransactionRecord[];
  return rows.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

export async function saveTransactionWithAttachment(
  record: TransactionRecord,
  newBlob?: StoredBlobRecord,
  oldBlobIdToDelete?: string
): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction([STORES.transactions, STORES.blobs], 'readwrite');
  if (oldBlobIdToDelete && oldBlobIdToDelete !== newBlob?.id) {
    tx.objectStore(STORES.blobs).delete(oldBlobIdToDelete);
  }
  if (newBlob) {
    tx.objectStore(STORES.blobs).put(newBlob);
  }
  tx.objectStore(STORES.transactions).put(record);
  await transactionDone(tx);
}

export async function deleteTransaction(record: TransactionRecord): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction([STORES.transactions, STORES.blobs], 'readwrite');
  tx.objectStore(STORES.transactions).delete(record.id);
  if (record.attachmentBlobId) {
    tx.objectStore(STORES.blobs).delete(record.attachmentBlobId);
  }
  await transactionDone(tx);
}

// --- Documents & Automated Reminders ---
export async function getAllDocuments(): Promise<DocumentRecord[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.documents, 'readonly');
  const rows = (await requestToPromise(tx.objectStore(STORES.documents).getAll())) as DocumentRecord[];
  return rows.sort((a, b) => {
    if (!a.expiryDate && !b.expiryDate) return a.name.localeCompare(b.name, 'id');
    if (!a.expiryDate) return 1;
    if (!b.expiryDate) return -1;
    return a.expiryDate.localeCompare(b.expiryDate);
  });
}

export async function getAllReminders(): Promise<DocumentReminderRecord[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.document_reminders, 'readonly');
  const rows = (await requestToPromise(
    tx.objectStore(STORES.document_reminders).getAll()
  )) as DocumentReminderRecord[];
  return rows.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
}

export async function saveDocumentWithFile(
  doc: DocumentRecord,
  newBlob?: StoredBlobRecord,
  oldBlobIdToDelete?: string
): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(
    [STORES.documents, STORES.blobs, STORES.document_reminders],
    'readwrite'
  );
  const docStore = tx.objectStore(STORES.documents);
  const blobStore = tx.objectStore(STORES.blobs);
  const remStore = tx.objectStore(STORES.document_reminders);

  if (oldBlobIdToDelete && oldBlobIdToDelete !== newBlob?.id) {
    blobStore.delete(oldBlobIdToDelete);
  }
  if (newBlob) {
    blobStore.put(newBlob);
  }
  docStore.put(doc);

  // Jadwalkan ulang notifikasi secara atomik saat dokumen ditambah/diedit
  const allExistingReminders = (await requestToPromise(remStore.getAll())) as DocumentReminderRecord[];
  for (const rem of allExistingReminders) {
    if (rem.documentId === doc.id) {
      remStore.delete(rem.id);
    }
  }

  const nextReminders = buildDocumentReminders(doc, allExistingReminders);
  for (const rem of nextReminders) {
    remStore.put(rem);
  }

  await transactionDone(tx);
}

export async function deleteDocument(doc: DocumentRecord): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(
    [STORES.documents, STORES.blobs, STORES.document_reminders],
    'readwrite'
  );
  tx.objectStore(STORES.documents).delete(doc.id);
  if (doc.fileBlobId) {
    tx.objectStore(STORES.blobs).delete(doc.fileBlobId);
  }
  // Batalkan seluruh pengingat terkait dokumen yang dihapus
  const remStore = tx.objectStore(STORES.document_reminders);
  const allReminders = (await requestToPromise(remStore.getAll())) as DocumentReminderRecord[];
  for (const rem of allReminders) {
    if (rem.documentId === doc.id) {
      remStore.delete(rem.id);
    }
  }
  await transactionDone(tx);
}

export async function dismissReminder(reminderId: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.document_reminders, 'readwrite');
  const store = tx.objectStore(STORES.document_reminders);
  const existing = (await requestToPromise(store.get(reminderId))) as DocumentReminderRecord | undefined;
  if (existing) {
    store.put({...existing, status: 'dismissed'});
  }
  await transactionDone(tx);
}

/**
 * Menyinkronkan & memicu pengingat jatuh tempo saat aplikasi dibuka, direstart,
 * atau saat tanggal/zona waktu perangkat berubah tanpa mengirim notifikasi duplikat.
 */
export async function syncAndDispatchReminders(
  allowSystemNotification: boolean
): Promise<{reminders: DocumentReminderRecord[]; newlyTriggered: DocumentReminderRecord[]}> {
  const db = await openDatabase();
  const todayISO = toLocalDateISO(new Date());

  const [docs, existingReminders, settings] = await Promise.all([
    getAllDocuments(),
    getAllReminders(),
    getSettings(),
  ]);

  const tx = db.transaction([STORES.document_reminders, STORES.settings], 'readwrite');
  const remStore = tx.objectStore(STORES.document_reminders);

  const validDocIds = new Set(docs.map((d) => d.id));
  const rebuilt: DocumentReminderRecord[] = [];
  const newlyTriggered: DocumentReminderRecord[] = [];

  for (const old of existingReminders) {
    if (!validDocIds.has(old.documentId)) {
      remStore.delete(old.id);
    }
  }

  for (const doc of docs) {
    const docReminders = buildDocumentReminders(doc, existingReminders);
    for (const rem of docReminders) {
      if (rem.status === 'pending' && rem.scheduledDate <= todayISO) {
        const triggered: DocumentReminderRecord = {
          ...rem,
          status: 'triggered',
          triggeredAt: new Date().toISOString(),
        };
        remStore.put(triggered);
        rebuilt.push(triggered);
        newlyTriggered.push(triggered);
      } else {
        remStore.put(rem);
        rebuilt.push(rem);
      }
    }
  }

  tx.objectStore(STORES.settings).put({
    ...settings,
    lastReminderCheckDate: todayISO,
  });

  await transactionDone(tx);

  if (allowSystemNotification && settings.notificationsEnabled) {
    for (const item of newlyTriggered) {
      await showLocalNotification('Pengingat MyPersonal', item.message, item.id);
    }
  }

  return {
    reminders: rebuilt.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate)),
    newlyTriggered,
  };
}

// --- Backups History ---
export async function getAllBackupHistory(): Promise<BackupHistoryRecord[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.backups, 'readonly');
  const rows = (await requestToPromise(tx.objectStore(STORES.backups).getAll())) as BackupHistoryRecord[];
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function recordBackupHistory(record: BackupHistoryRecord): Promise<void> {
  const db = await openDatabase();
  const settings = await getSettings();
  const tx = db.transaction([STORES.backups, STORES.settings], 'readwrite');
  tx.objectStore(STORES.backups).put(record);
  tx.objectStore(STORES.settings).put({
    ...settings,
    lastBackupAt: record.createdAt,
  });
  await transactionDone(tx);
}

// --- Full Dump & Atomic Restore ---
export async function exportRawDatabase() {
  const db = await openDatabase();
  const tx = db.transaction(Object.values(STORES), 'readonly');
  const [users, categories, transactions, documents, document_reminders, settings, backups, blobs] =
    await Promise.all([
      requestToPromise(tx.objectStore(STORES.users).getAll()) as Promise<UserRecord[]>,
      requestToPromise(tx.objectStore(STORES.categories).getAll()) as Promise<CategoryRecord[]>,
      requestToPromise(tx.objectStore(STORES.transactions).getAll()) as Promise<TransactionRecord[]>,
      requestToPromise(tx.objectStore(STORES.documents).getAll()) as Promise<DocumentRecord[]>,
      requestToPromise(tx.objectStore(STORES.document_reminders).getAll()) as Promise<
        DocumentReminderRecord[]
      >,
      requestToPromise(tx.objectStore(STORES.settings).getAll()) as Promise<SettingsRecord[]>,
      requestToPromise(tx.objectStore(STORES.backups).getAll()) as Promise<BackupHistoryRecord[]>,
      requestToPromise(tx.objectStore(STORES.blobs).getAll()) as Promise<StoredBlobRecord[]>,
    ]);

  return {
    users,
    categories,
    transactions,
    documents,
    document_reminders,
    settings,
    backups,
    blobs,
  };
}

export async function atomicRestoreDatabase(data: {
  users: UserRecord[];
  categories: CategoryRecord[];
  transactions: TransactionRecord[];
  documents: DocumentRecord[];
  document_reminders: DocumentReminderRecord[];
  settings: SettingsRecord[];
  backups: BackupHistoryRecord[];
  blobs: StoredBlobRecord[];
}): Promise<void> {
  const db = await openDatabase();
  const allStoreNames = Object.values(STORES);
  const tx = db.transaction(allStoreNames, 'readwrite');

  // Bersihkan & tulis ulang secara atomik di dalam satu transaksi IndexedDB
  for (const name of allStoreNames) {
    tx.objectStore(name).clear();
  }

  for (const row of data.users) tx.objectStore(STORES.users).put(row);
  for (const row of data.categories) tx.objectStore(STORES.categories).put(row);
  for (const row of data.transactions) tx.objectStore(STORES.transactions).put(row);
  for (const row of data.documents) tx.objectStore(STORES.documents).put(row);
  for (const row of data.document_reminders) tx.objectStore(STORES.document_reminders).put(row);
  for (const row of data.settings) tx.objectStore(STORES.settings).put({...row, schemaVersion: DB_VERSION});
  for (const row of data.backups) tx.objectStore(STORES.backups).put(row);
  for (const row of data.blobs) tx.objectStore(STORES.blobs).put(row);

  await transactionDone(tx);
}

export async function wipeAllData(): Promise<void> {
  const db = await openDatabase();
  const allStoreNames = Object.values(STORES);
  const tx = db.transaction(allStoreNames, 'readwrite');
  for (const name of allStoreNames) {
    tx.objectStore(name).clear();
  }
  await transactionDone(tx);
  await initializeDefaults();
}
