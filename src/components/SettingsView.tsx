import React, {useState} from 'react';
import {
  AlertTriangle,
  Archive,
  Bell,
  CheckCircle2,
  Download,
  KeyRound,
  Lock,
  RefreshCw,
  Shield,
  Upload,
  User,
} from 'lucide-react';
import {
  DEFAULT_REMINDER_DAYS,
  type BackupHistoryRecord,
  type SettingsRecord,
  type UserRecord,
} from '../types/models';
import {generateSalt, hashSecret, verifySecret} from '../services/crypto';
import {saveLocalUser, saveSettings} from '../services/db';
import {
  createEncryptedBackup,
  executeVerifiedRestore,
  verifyBackupArchive,
  type VerifiedBackupPreview,
} from '../services/backup';
import {
  getNotificationPermissionState,
  requestLocalNotificationPermission,
  showLocalNotification,
} from '../services/reminders';
import {formatDateTime, formatFileSize} from '../utils/format';
import {PWAInstallButton} from './PWAInstallButton';

interface SettingsViewProps {
  user: UserRecord;
  settings: SettingsRecord;
  backupHistory: BackupHistoryRecord[];
  onRefreshAll: () => Promise<void>;
  onLockNow: () => void;
  onResyncReminders: () => Promise<void>;
}

const REMINDER_DAY_LABELS: Record<number, string> = {
  90: '90 hari',
  30: '30 hari',
  14: '14 hari',
  7: '7 hari',
  3: '3 hari',
  1: '1 hari',
  0: 'Hari H',
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  settings,
  backupHistory,
  onRefreshAll,
  onLockNow,
  onResyncReminders,
}) => {
  // Profile & Auto-lock
  const [ownerName, setOwnerName] = useState(settings.ownerName);
  const [profileFeedback, setProfileFeedback] = useState('');

  // Change PIN
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinFeedback, setPinFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);
  const [savingPin, setSavingPin] = useState(false);

  // Notifications
  const [notifPerm, setNotifPerm] = useState(() => getNotificationPermissionState());
  const [notifFeedback, setNotifFeedback] = useState('');

  // Backup
  const [backupPassword, setBackupPassword] = useState('');
  const [backupPasswordConfirm, setBackupPasswordConfirm] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupFeedback, setBackupFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(
    null
  );

  // Restore
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restorePassword, setRestorePassword] = useState('');
  const [verifiedPreview, setVerifiedPreview] = useState<VerifiedBackupPreview | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreFeedback, setRestoreFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(
    null
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = ownerName.trim() || 'Pengguna MyPersonal';
    await saveSettings({...settings, ownerName: cleaned});
    await saveLocalUser({...user, name: cleaned, updatedAt: new Date().toISOString()});
    await onRefreshAll();
    setProfileFeedback('Profil lokal diperbarui.');
    setTimeout(() => setProfileFeedback(''), 2500);
  };

  const handleUpdateAutoLock = async (autoLockMinutes: number) => {
    await saveSettings({...settings, autoLockMinutes});
    await onRefreshAll();
  };

  const handleToggleLockOnBg = async () => {
    await saveSettings({...settings, lockOnBackground: !settings.lockOnBackground});
    await onRefreshAll();
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinFeedback(null);

    if (!/^\d{6}$/.test(oldPin) || !/^\d{6}$/.test(newPin)) {
      setPinFeedback({type: 'err', text: 'PIN harus terdiri dari tepat 6 digit angka.'});
      return;
    }
    if (newPin !== confirmNewPin) {
      setPinFeedback({type: 'err', text: 'Konfirmasi PIN baru tidak cocok.'});
      return;
    }

    setSavingPin(true);
    try {
      const validOld = await verifySecret(oldPin, user.pinHash, user.pinSalt);
      if (!validOld) {
        setPinFeedback({type: 'err', text: 'PIN saat ini tidak sesuai.'});
        return;
      }

      const newSalt = generateSalt();
      const newHash = await hashSecret(newPin, newSalt);
      await saveLocalUser({
        ...user,
        pinHash: newHash,
        pinSalt: newSalt,
        failedAttempts: 0,
        lockoutUntil: null,
        updatedAt: new Date().toISOString(),
      });
      await onRefreshAll();
      setOldPin('');
      setNewPin('');
      setConfirmNewPin('');
      setPinFeedback({type: 'ok', text: 'PIN keamanan berhasil diganti dan di-hash ulang.'});
    } catch {
      setPinFeedback({type: 'err', text: 'Gagal mengganti PIN.'});
    } finally {
      setSavingPin(false);
    }
  };

  const handleToggleDefaultReminderDay = async (day: number) => {
    const current = settings.defaultReminderDays || DEFAULT_REMINDER_DAYS;
    const next = current.includes(day)
      ? current.filter((d) => d !== day)
      : [...current, day].sort((a, b) => b - a);
    if (next.length === 0) return;
    await saveSettings({...settings, defaultReminderDays: next});
    await onRefreshAll();
  };

  const handleRequestNotifPermission = async () => {
    const result = await requestLocalNotificationPermission();
    setNotifPerm(result);
    if (result === 'granted') {
      setNotifFeedback('Izin notifikasi perangkat diaktifkan.');
      await showLocalNotification(
        'MyPersonal Offline',
        'Pengingat kedaluwarsa dokumen lokal siap digunakan.',
        'mypersonal_test_notif'
      );
    } else if (result === 'denied') {
      setNotifFeedback(
        'Izin notifikasi ditolak browser. Anda tetap dapat melihat semua pengingat di Pusat Pengingat dalam aplikasi.'
      );
    } else {
      setNotifFeedback('Browser ini tidak mendukung notifikasi sistem; daftar pengingat dalam aplikasi tetap aktif.');
    }
  };

  const handleTestNotification = async () => {
    const sent = await showLocalNotification(
      'Pengingat MyPersonal',
      'Contoh notifikasi: SIM A Anda akan kedaluwarsa dalam 7 hari.',
      `test_${Date.now()}`
    );
    setNotifFeedback(
      sent
        ? 'Notifikasi lokal berhasil dikirim ke perangkat.'
        : 'Aktifkan izin notifikasi terlebih dahulu atau lihat pengingat di dalam aplikasi.'
    );
  };

  const handleCreateBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBackupFeedback(null);
    if (backupPassword.length < 6) {
      setBackupFeedback({type: 'err', text: 'Kata sandi enkripsi backup minimal 6 karakter.'});
      return;
    }
    if (backupPassword !== backupPasswordConfirm) {
      setBackupFeedback({type: 'err', text: 'Konfirmasi kata sandi backup tidak cocok.'});
      return;
    }

    setBackupBusy(true);
    try {
      const {fileName} = await createEncryptedBackup(backupPassword);
      await onRefreshAll();
      setBackupPassword('');
      setBackupPasswordConfirm('');
      setBackupFeedback({
        type: 'ok',
        text: `Arsip terenkripsi "${fileName}" berhasil diunduh ke perangkat Anda.`,
      });
    } catch (err) {
      setBackupFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membuat arsip backup.',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleVerifyRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    setRestoreFeedback(null);
    setVerifiedPreview(null);

    if (!restoreFile) {
      setRestoreFeedback({type: 'err', text: 'Pilih berkas arsip .mypersonal terlebih dahulu.'});
      return;
    }
    if (!restorePassword) {
      setRestoreFeedback({type: 'err', text: 'Masukkan kata sandi enkripsi backup.'});
      return;
    }

    setRestoreBusy(true);
    try {
      const preview = await verifyBackupArchive(restoreFile, restorePassword);
      setVerifiedPreview(preview);
      setRestoreFeedback({
        type: 'ok',
        text: 'Integritas arsip & checksum SHA-256 valid. Data lama belum diubah hingga Anda menekan konfirmasi.',
      });
    } catch (err) {
      setRestoreFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Verifikasi backup gagal.',
      });
    } finally {
      setRestoreBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!verifiedPreview) return;
    setRestoreBusy(true);
    setRestoreFeedback(null);
    try {
      await executeVerifiedRestore(verifiedPreview);
      await onRefreshAll();
      setVerifiedPreview(null);
      setRestoreFile(null);
      setRestorePassword('');
      setRestoreFeedback({
        type: 'ok',
        text: 'Pemulihan database dan seluruh dokumen berhasil diselesaikan.',
      });
    } catch (err) {
      setRestoreFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memulihkan data dari backup.',
      });
    } finally {
      setRestoreBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#102A28]">Pengaturan</h2>
          <p className="text-xs text-[#4A6663] mt-0.5">
            Keamanan PIN, pengingat lokal, backup & restore terenkripsi, serta instalasi offline
          </p>
        </div>
        <PWAInstallButton />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1. Profil Lokal & Auto-Lock */}
        <section className="neu-card p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E3F2EF] text-[#0D9488] flex items-center justify-center">
              <User className="w-4 h-4" />
            </div>
            <h3 className="text-base font-bold text-[#102A28]">Profil Lokal & Penguncian</h3>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-3">
            <div>
              <label htmlFor="owner-name" className="block text-xs font-semibold text-[#4A6663] mb-1.5">
                Nama Pengguna (Tersimpan Lokal)
              </label>
              <div className="flex gap-2">
                <input
                  id="owner-name"
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="flex-1 min-h-[44px] px-4 rounded-2xl bg-[#F1F7F6] text-sm text-[#102A28] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-2xl bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E] cursor-pointer"
                >
                  Simpan
                </button>
              </div>
              {profileFeedback && <p className="text-xs text-[#059669] mt-1">{profileFeedback}</p>}
            </div>
          </form>

          <div className="pt-4 border-t border-[#EEF5F4] space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#4A6663] mb-2">
                Kunci Otomatis Saat Tidak Aktif
              </label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  {val: 1, label: '1 menit'},
                  {val: 3, label: '3 menit'},
                  {val: 5, label: '5 menit'},
                  {val: 15, label: '15 menit'},
                  {val: 0, label: 'Nonaktif'},
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => handleUpdateAutoLock(opt.val)}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      settings.autoLockMinutes === opt.val
                        ? 'bg-[#0D9488] text-white'
                        : 'bg-[#F1F7F6] text-[#4A6663] hover:bg-[#E3F2EF]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#102A28]">Kunci Saat Aplikasi Ditutup / Ditinggalkan</p>
                <p className="text-xs text-[#4A6663]">
                  Meminta PIN kembali ketika Anda berpindah dari aplikasi
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.lockOnBackground}
                onClick={handleToggleLockOnBg}
                className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 cursor-pointer ${
                  settings.lockOnBackground ? 'bg-[#0D9488]' : 'bg-[#CBD5E1]'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    settings.lockOnBackground ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <button
              type="button"
              onClick={onLockNow}
              className="w-full min-h-[44px] rounded-2xl bg-[#E3F2EF] text-[#0F766E] text-xs font-semibold hover:bg-[#C5E8E1] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              Kunci Aplikasi Sekarang
            </button>
          </div>
        </section>

        {/* 2. Ganti PIN 6 Digit */}
        <section className="neu-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E3F2EF] text-[#0D9488] flex items-center justify-center">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#102A28]">Ganti PIN Keamanan</h3>
              <p className="text-xs text-[#4A6663]">PIN diverifikasi dengan PBKDF2-SHA256 & salt unik</p>
            </div>
          </div>

          <form onSubmit={handleChangePin} className="space-y-3">
            <div>
              <label htmlFor="old-pin" className="block text-xs font-semibold text-[#4A6663] mb-1">
                PIN Saat Ini (6 digit)
              </label>
              <input
                id="old-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={oldPin}
                onChange={(e) => setOldPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••••"
                className="w-full min-h-[44px] px-4 rounded-2xl bg-[#F1F7F6] text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="new-pin" className="block text-xs font-semibold text-[#4A6663] mb-1">
                  PIN Baru (6 digit)
                </label>
                <input
                  id="new-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="w-full min-h-[44px] px-4 rounded-2xl bg-[#F1F7F6] text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>
              <div>
                <label htmlFor="confirm-pin" className="block text-xs font-semibold text-[#4A6663] mb-1">
                  Konfirmasi PIN Baru
                </label>
                <input
                  id="confirm-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={confirmNewPin}
                  onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="w-full min-h-[44px] px-4 rounded-2xl bg-[#F1F7F6] text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>
            </div>

            {pinFeedback && (
              <p
                className={`text-xs font-medium ${
                  pinFeedback.type === 'ok' ? 'text-[#059669]' : 'text-[#DC2626]'
                }`}
              >
                {pinFeedback.text}
              </p>
            )}

            <button
              type="submit"
              disabled={savingPin}
              className="w-full min-h-[46px] rounded-2xl bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E] disabled:opacity-50 cursor-pointer"
            >
              {savingPin ? 'Memperbarui PIN...' : 'Perbarui PIN 6 Digit'}
            </button>
          </form>
        </section>

        {/* 3. Notifikasi & Jadwal Pengingat Bawaan */}
        <section className="neu-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E3F2EF] text-[#0D9488] flex items-center justify-center">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#102A28]">Pengingat Kedaluwarsa Dokumen</h3>
              <p className="text-xs text-[#4A6663]">
                Status izin notifikasi perangkat:{' '}
                <strong className="text-[#102A28]">
                  {notifPerm === 'granted'
                    ? 'Diizinkan'
                    : notifPerm === 'denied'
                      ? 'Ditolak (gunakan daftar dalam aplikasi)'
                      : notifPerm === 'unsupported'
                        ? 'Tidak didukung browser'
                        : 'Belum diminta'}
                </strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleRequestNotifPermission}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E] cursor-pointer"
            >
              Aktifkan Izin Notifikasi
            </button>
            <button
              type="button"
              onClick={handleTestNotification}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#E3F2EF] text-[#0F766E] text-xs font-semibold hover:bg-[#C5E8E1] cursor-pointer"
            >
              Uji Notifikasi Lokal
            </button>
            <button
              type="button"
              onClick={async () => {
                await onResyncReminders();
                setNotifFeedback('Jadwal pengingat seluruh dokumen telah disinkronkan ulang.');
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#F1F7F6] text-[#102A28] text-xs font-semibold hover:bg-[#E3F2EF] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sinkronkan Ulang
            </button>
          </div>

          {notifFeedback && <p className="text-xs text-[#0F766E]">{notifFeedback}</p>}

          <div className="pt-3 border-t border-[#EEF5F4]">
            <p className="text-xs font-semibold text-[#4A6663] mb-2">
              Jadwal Pengingat Bawaan untuk Dokumen Baru
            </p>
            <div className="flex flex-wrap gap-1.5">
              {DEFAULT_REMINDER_DAYS.map((day) => {
                const active = (settings.defaultReminderDays || DEFAULT_REMINDER_DAYS).includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => handleToggleDefaultReminderDay(day)}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      active ? 'bg-[#0D9488] text-white' : 'bg-[#F1F7F6] text-[#4A6663]'
                    }`}
                  >
                    {REMINDER_DAY_LABELS[day]}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Backup Offline Terenkripsi */}
        <section className="neu-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#E3F2EF] text-[#0D9488] flex items-center justify-center">
                <Archive className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#102A28]">Backup Lokal Terenkripsi</h3>
                <p className="text-xs text-[#4A6663]">
                  Backup terakhir: <strong className="text-[#102A28]">{formatDateTime(settings.lastBackupAt)}</strong>
                </p>
              </div>
            </div>
          </div>

          <p className="text-xs text-[#4A6663] leading-relaxed">
            Mengekspor seluruh 7 tabel database beserta semua berkas dokumen ke satu arsip{' '}
            <span className="font-mono font-semibold text-[#102A28]">.mypersonal</span> terenkripsi AES-256-GCM + checksum SHA-256.
          </p>

          <form onSubmit={handleCreateBackup} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="bkp-pass" className="block text-xs font-semibold text-[#4A6663] mb-1">
                  Kata Sandi Backup
                </label>
                <input
                  id="bkp-pass"
                  type="password"
                  value={backupPassword}
                  onChange={(e) => setBackupPassword(e.target.value)}
                  placeholder="Min. 6 karakter"
                  className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#F1F7F6] text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>
              <div>
                <label htmlFor="bkp-pass2" className="block text-xs font-semibold text-[#4A6663] mb-1">
                  Ulangi Kata Sandi
                </label>
                <input
                  id="bkp-pass2"
                  type="password"
                  value={backupPasswordConfirm}
                  onChange={(e) => setBackupPasswordConfirm(e.target.value)}
                  placeholder="Konfirmasi sandi"
                  className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#F1F7F6] text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>
            </div>

            {backupFeedback && (
              <p
                className={`text-xs font-medium ${
                  backupFeedback.type === 'ok' ? 'text-[#059669]' : 'text-[#DC2626]'
                }`}
              >
                {backupFeedback.text}
              </p>
            )}

            <button
              type="submit"
              disabled={backupBusy}
              className="w-full min-h-[46px] rounded-2xl bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {backupBusy ? 'Mengenkripsi & Membuat Arsip...' : 'Buat & Unduh Backup Terenkripsi'}
            </button>
          </form>

          {backupHistory.length > 0 && (
            <div className="pt-3 border-t border-[#EEF5F4]">
              <p className="text-xs font-semibold text-[#4A6663] mb-2">Riwayat Pencadangan</p>
              <div className="space-y-1.5 max-h-28 overflow-y-auto">
                {backupHistory.slice(0, 5).map((b) => (
                  <div key={b.id} className="flex items-center justify-between text-xs text-[#4A6663]">
                    <span className="truncate font-medium text-[#102A28]">{b.fileName}</span>
                    <span className="tabular-nums whitespace-nowrap shrink-0 ml-2">
                      {formatFileSize(b.sizeBytes)} · {formatDateTime(b.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* 5. Restore Offline Terverifikasi */}
      <section className="neu-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#E3F2EF] text-[#0D9488] flex items-center justify-center">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#102A28]">Impor & Pulihkan Backup (Restore)</h3>
            <p className="text-xs text-[#4A6663]">
              Arsip diverifikasi integritasnya terlebih dahulu sebelum data lama ditimpa
            </p>
          </div>
        </div>

        <form onSubmit={handleVerifyRestore} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label className="block text-xs font-semibold text-[#4A6663] mb-1.5">
              Pilih Berkas Arsip (.mypersonal)
            </label>
            <label className="flex items-center justify-between gap-2 min-h-[46px] px-4 rounded-2xl border border-dashed border-[#99DAD0] bg-[#F7FBFA] hover:bg-[#E7F5F2] cursor-pointer">
              <span className="text-xs font-medium text-[#102A28] truncate">
                {restoreFile ? restoreFile.name : 'Pilih berkas backup dari perangkat'}
              </span>
              <Upload className="w-4 h-4 text-[#0D9488] shrink-0" />
              <input
                type="file"
                accept=".mypersonal,application/json,application/octet-stream"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setRestoreFile(f);
                  setVerifiedPreview(null);
                  setRestoreFeedback(null);
                }}
              />
            </label>
          </div>

          <div className="md:col-span-4">
            <label htmlFor="restore-pass" className="block text-xs font-semibold text-[#4A6663] mb-1.5">
              Kata Sandi Arsip Backup
            </label>
            <input
              id="restore-pass"
              type="password"
              value={restorePassword}
              onChange={(e) => {
                setRestorePassword(e.target.value);
                setVerifiedPreview(null);
              }}
              placeholder="Masukkan sandi backup"
              className="w-full min-h-[46px] px-4 rounded-2xl bg-[#F1F7F6] text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            />
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={restoreBusy}
              className="w-full min-h-[46px] rounded-2xl bg-[#E3F2EF] text-[#0F766E] text-xs font-semibold hover:bg-[#C5E8E1] disabled:opacity-50 cursor-pointer"
            >
              {restoreBusy ? 'Memverifikasi...' : 'Verifikasi Arsip'}
            </button>
          </div>
        </form>

        {restoreFeedback && (
          <p
            className={`text-xs font-medium ${
              restoreFeedback.type === 'ok' ? 'text-[#059669]' : 'text-[#DC2626]'
            }`}
          >
            {restoreFeedback.text}
          </p>
        )}

        {/* Verified Backup Confirmation Box (No overwrite until explicit confirmation!) */}
        {verifiedPreview && (
          <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" />
              <div className="text-xs text-[#102A28] space-y-1">
                <p className="font-bold">Arsip Backup Terverifikasi (SHA-256 Cocok)</p>
                <p className="text-[#4A6663]">
                  Dibuat pada {formatDateTime(verifiedPreview.exportedAt)} ·{' '}
                  {verifiedPreview.transactionCount} transaksi · {verifiedPreview.documentCount} dokumen ·{' '}
                  {verifiedPreview.blobCount} berkas lampiran.
                </p>
                <p className="text-[#92400E] flex items-center gap-1.5 pt-1 font-medium">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  Perhatian: Memulihkan arsip ini akan menimpa seluruh data lokal saat ini.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={restoreBusy}
                onClick={handleConfirmRestore}
                className="min-h-[42px] px-4 rounded-xl bg-[#D97706] text-white text-xs font-semibold hover:bg-[#B45309] cursor-pointer"
              >
                {restoreBusy ? 'Memulihkan...' : 'Konfirmasi & Timpa Data Lokal'}
              </button>
              <button
                type="button"
                onClick={() => setVerifiedPreview(null)}
                className="min-h-[42px] px-4 rounded-xl bg-white text-[#4A6663] text-xs font-semibold hover:bg-[#F1F7F6] cursor-pointer"
              >
                Batalkan
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
