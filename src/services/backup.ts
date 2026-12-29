import type {
  BackupHistoryRecord,
  BackupPayload,
  EncryptedBackupEnvelope,
  StoredBlobRecord,
} from '../types/models';
import {
  base64ToBlob,
  blobToBase64,
  decryptBackupPayload,
  encryptBackupPayload,
} from './crypto';
import {
  DB_VERSION,
  atomicRestoreDatabase,
  exportRawDatabase,
  recordBackupHistory,
  syncAndDispatchReminders,
} from './db';
import {generateId, toLocalDateISO} from '../utils/format';

export interface VerifiedBackupPreview {
  payload: BackupPayload;
  checksum: string;
  exportedAt: string;
  transactionCount: number;
  documentCount: number;
  categoryCount: number;
  blobCount: number;
}

export async function createEncryptedBackup(password: string): Promise<{
  fileName: string;
  historyRecord: BackupHistoryRecord;
}> {
  if (!password || password.length < 6) {
    throw new Error('Kata sandi backup minimal 6 karakter.');
  }

  const raw = await exportRawDatabase();

  const serializedBlobs = await Promise.all(
    raw.blobs.map(async (item) => ({
      id: item.id,
      name: item.name,
      mimeType: item.mimeType,
      size: item.size,
      base64: await blobToBase64(item.blob),
      createdAt: item.createdAt,
    }))
  );

  const payload: BackupPayload = {
    exportedAt: new Date().toISOString(),
    appVersion: '1.0.0',
    schemaVersion: DB_VERSION,
    users: raw.users,
    categories: raw.categories,
    transactions: raw.transactions,
    documents: raw.documents,
    document_reminders: raw.document_reminders,
    settings: raw.settings,
    backups: raw.backups,
    blobs: serializedBlobs,
  };

  const plaintext = JSON.stringify(payload);
  const envelope = await encryptBackupPayload(plaintext, password);
  const archiveText = JSON.stringify(envelope, null, 2);
  const archiveBlob = new Blob([archiveText], {type: 'application/octet-stream'});

  const dateStamp = toLocalDateISO(new Date());
  const fileName = `MyPersonal-Backup-${dateStamp}.mypersonal`;

  // Trigger local offline download
  const url = URL.createObjectURL(archiveBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  const historyRecord: BackupHistoryRecord = {
    id: generateId('bkp'),
    fileName,
    createdAt: envelope.createdAt,
    sizeBytes: archiveBlob.size,
    transactionCount: raw.transactions.length,
    documentCount: raw.documents.length,
    checksum: envelope.checksum,
    encrypted: true,
  };

  await recordBackupHistory(historyRecord);

  return {fileName, historyRecord};
}

/**
 * Memverifikasi integritas & mendekripsi berkas backup TANPA mengubah data lokal yang ada.
 */
export async function verifyBackupArchive(
  file: File,
  password: string
): Promise<VerifiedBackupPreview> {
  if (!password) {
    throw new Error('Masukkan kata sandi untuk membuka berkas backup.');
  }

  const text = await file.text();
  let envelope: EncryptedBackupEnvelope;
  try {
    envelope = JSON.parse(text) as EncryptedBackupEnvelope;
  } catch {
    throw new Error('Berkas backup tidak dapat dibaca. Pastikan memilih berkas .mypersonal yang benar.');
  }

  const plaintext = await decryptBackupPayload(envelope, password);
  let payload: BackupPayload;
  try {
    payload = JSON.parse(plaintext) as BackupPayload;
  } catch {
    throw new Error('Isi arsip backup tidak valid.');
  }

  if (
    !Array.isArray(payload.categories) ||
    !Array.isArray(payload.transactions) ||
    !Array.isArray(payload.documents) ||
    !Array.isArray(payload.blobs)
  ) {
    throw new Error('Struktur database di dalam backup tidak lengkap.');
  }

  return {
    payload,
    checksum: envelope.checksum,
    exportedAt: payload.exportedAt || envelope.createdAt,
    transactionCount: payload.transactions.length,
    documentCount: payload.documents.length,
    categoryCount: payload.categories.length,
    blobCount: payload.blobs.length,
  };
}

/**
 * Memulihkan seluruh database dan dokumen setelah diverifikasi dan dikonfirmasi pengguna.
 */
export async function executeVerifiedRestore(preview: VerifiedBackupPreview): Promise<void> {
  const {payload} = preview;

  const restoredBlobs: StoredBlobRecord[] = payload.blobs.map((item) => ({
    id: item.id,
    name: item.name,
    mimeType: item.mimeType,
    size: item.size,
    blob: base64ToBlob(item.base64, item.mimeType),
    createdAt: item.createdAt,
  }));

  await atomicRestoreDatabase({
    users: payload.users || [],
    categories: payload.categories || [],
    transactions: payload.transactions || [],
    documents: payload.documents || [],
    document_reminders: payload.document_reminders || [],
    settings: payload.settings || [],
    backups: payload.backups || [],
    blobs: restoredBlobs,
  });

  await syncAndDispatchReminders(false);
}
