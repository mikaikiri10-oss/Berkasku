export type TransactionType = 'income' | 'expense';

export type CategoryScope = 'income' | 'expense' | 'both';

export interface UserRecord {
  id: 'local_user';
  name: string;
  pinHash: string;
  pinSalt: string;
  recoveryHash: string;
  recoverySalt: string;
  failedAttempts: number;
  lockoutUntil: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryRecord {
  id: string;
  name: string;
  type: CategoryScope;
  icon: string;
  color: string;
  isDefault: boolean;
  createdAt: string;
}

export interface TransactionRecord {
  id: string;
  title: string;
  amount: number;
  type: TransactionType;
  categoryId: string;
  date: string; // YYYY-MM-DD local device date
  notes: string;
  attachmentName?: string;
  attachmentMime?: string;
  attachmentSize?: number;
  attachmentBlobId?: string;
  createdAt: string;
  updatedAt: string;
}

export type DocumentCategory =
  | 'KTP'
  | 'Kartu Keluarga'
  | 'SIM'
  | 'STNK'
  | 'Pajak Kendaraan'
  | 'Paspor'
  | 'BPJS'
  | 'Asuransi'
  | 'Sertifikat'
  | 'Dokumen Pekerjaan'
  | 'Dokumen Pendidikan'
  | 'Dokumen Rumah dan Tanah'
  | 'Dokumen Lainnya';

export const DOCUMENT_CATEGORIES: DocumentCategory[] = [
  'KTP',
  'Kartu Keluarga',
  'SIM',
  'STNK',
  'Pajak Kendaraan',
  'Paspor',
  'BPJS',
  'Asuransi',
  'Sertifikat',
  'Dokumen Pekerjaan',
  'Dokumen Pendidikan',
  'Dokumen Rumah dan Tanah',
  'Dokumen Lainnya',
];

export const DEFAULT_REMINDER_DAYS: number[] = [90, 30, 14, 7, 3, 1, 0];

export interface DocumentRecord {
  id: string;
  name: string;
  category: DocumentCategory;
  documentNumber: string;
  issuer: string;
  issueDate: string; // YYYY-MM-DD or ''
  validFrom: string; // YYYY-MM-DD or ''
  expiryDate: string; // YYYY-MM-DD or '' (blank means no expiry)
  notes: string;
  fileName: string;
  fileMime: string;
  fileSize: number;
  fileBlobId: string;
  reminderDays: number[];
  createdAt: string;
  updatedAt: string;
}

export type ReminderStatus = 'pending' | 'triggered' | 'dismissed';

export interface DocumentReminderRecord {
  id: string;
  documentId: string;
  documentName: string;
  daysBefore: number;
  scheduledDate: string; // YYYY-MM-DD
  status: ReminderStatus;
  message: string;
  triggeredAt?: string;
  createdAt: string;
}

export interface SettingsRecord {
  id: 'app_settings';
  ownerName: string;
  autoLockMinutes: number; // 0 = disabled, otherwise 1, 3, 5, 15
  lockOnBackground: boolean;
  notificationsEnabled: boolean;
  defaultReminderDays: number[];
  lastBackupAt: string | null;
  lastReminderCheckDate: string | null;
  schemaVersion: number;
}

export interface BackupHistoryRecord {
  id: string;
  fileName: string;
  createdAt: string;
  sizeBytes: number;
  transactionCount: number;
  documentCount: number;
  checksum: string;
  encrypted: boolean;
}

export interface StoredBlobRecord {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  blob: Blob;
  createdAt: string;
}

export type DocumentExpiryTier =
  | 'expired'
  | 'today'
  | 'tomorrow'
  | 'within_3'
  | 'within_7'
  | 'within_14'
  | 'within_30'
  | 'within_90'
  | 'active'
  | 'no_expiry';

export interface DocumentStatusInfo {
  tier: DocumentExpiryTier;
  label: string;
  daysRemaining: number | null;
  severity: 'danger' | 'warning' | 'caution' | 'safe' | 'neutral';
  remainingText: string;
}

export interface EncryptedBackupEnvelope {
  format: 'MYPERSONAL_BACKUP';
  version: number;
  createdAt: string;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  cipher: 'AES-256-GCM';
  salt: string;
  iv: string;
  ciphertext: string;
  checksum: string; // SHA-256 of plaintext payload
}

export interface BackupPayload {
  exportedAt: string;
  appVersion: string;
  schemaVersion: number;
  users: UserRecord[];
  categories: CategoryRecord[];
  transactions: TransactionRecord[];
  documents: DocumentRecord[];
  document_reminders: DocumentReminderRecord[];
  settings: SettingsRecord[];
  backups: BackupHistoryRecord[];
  blobs: Array<{
    id: string;
    name: string;
    mimeType: string;
    size: number;
    base64: string;
    createdAt: string;
  }>;
}

export const DEFAULT_CATEGORIES: Omit<CategoryRecord, 'createdAt'>[] = [
  {id: 'cat_transportasi', name: 'Transportasi', type: 'expense', icon: 'Car', color: '#0D9488', isDefault: true},
  {id: 'cat_konsumsi', name: 'Konsumsi Pribadi', type: 'expense', icon: 'Utensils', color: '#14B8A6', isDefault: true},
  {id: 'cat_rumah_tangga', name: 'Rumah Tangga', type: 'expense', icon: 'Home', color: '#0F766E', isDefault: true},
  {id: 'cat_tagihan', name: 'Tagihan', type: 'expense', icon: 'Receipt', color: '#D97706', isDefault: true},
  {id: 'cat_kesehatan', name: 'Kesehatan', type: 'expense', icon: 'HeartPulse', color: '#E11D48', isDefault: true},
  {id: 'cat_anak', name: 'Anak', type: 'expense', icon: 'Baby', color: '#0284C7', isDefault: true},
  {id: 'cat_pendidikan', name: 'Pendidikan', type: 'expense', icon: 'GraduationCap', color: '#4F46E5', isDefault: true},
  {id: 'cat_lainnya', name: 'Lainnya', type: 'both', icon: 'Layers', color: '#475569', isDefault: true},
  {id: 'cat_gaji', name: 'Gaji', type: 'income', icon: 'Briefcase', color: '#059669', isDefault: true},
  {id: 'cat_usaha', name: 'Usaha & Jasa', type: 'income', icon: 'Store', color: '#10B981', isDefault: true},
  {id: 'cat_investasi', name: 'Investasi & Bonus', type: 'income', icon: 'TrendingUp', color: '#0D9488', isDefault: true},
];

export type NavTab = 'beranda' | 'aktivitas' | 'kategori' | 'dokumen' | 'laporan' | 'pengaturan';
