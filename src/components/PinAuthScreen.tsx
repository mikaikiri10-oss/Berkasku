import React, {useCallback, useEffect, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Delete,
  Download,
  KeyRound,
  Lock,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {UserRecord} from '../types/models';
import {
  generateRecoveryKey,
  generateSalt,
  hashSecret,
  normalizeRecoveryKey,
  verifySecret,
} from '../services/crypto';
import {saveLocalUser, wipeAllData} from '../services/db';

interface PinAuthScreenProps {
  user: UserRecord | null;
  onAuthenticated: (user: UserRecord) => void;
  onDataWiped: () => void;
}

type AuthMode =
  | 'setup_enter'
  | 'setup_confirm'
  | 'setup_recovery_show'
  | 'unlock'
  | 'recover_key'
  | 'recover_new_pin'
  | 'recover_confirm_pin'
  | 'wipe_confirm';

const PIN_LENGTH = 6;

export const PinAuthScreen: React.FC<PinAuthScreenProps> = ({
  user,
  onAuthenticated,
  onDataWiped,
}) => {
  const [mode, setMode] = useState<AuthMode>(user ? 'unlock' : 'setup_enter');
  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [generatedRecovery, setGeneratedRecovery] = useState('');
  const [pendingUser, setPendingUser] = useState<UserRecord | null>(null);
  const [copied, setCopied] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState('');
  const [wipeConfirmText, setWipeConfirmText] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setMode(user ? 'unlock' : 'setup_enter');
    setPin('');
    setFirstPin('');
    setError('');
  }, [user?.id]);

  // Cooldown countdown ticker when locked out
  const lockoutRemainingSec =
    user?.lockoutUntil && user.lockoutUntil > nowMs
      ? Math.ceil((user.lockoutUntil - nowMs) / 1000)
      : 0;

  useEffect(() => {
    if (!user?.lockoutUntil || user.lockoutUntil <= Date.now()) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(timer);
  }, [user?.lockoutUntil]);

  const completePinSetup = useCallback(
    async (finalPin: string, isRecoveryReset: boolean) => {
      setBusy(true);
      setError('');
      try {
        const pinSalt = generateSalt();
        const pinHash = await hashSecret(finalPin, pinSalt);

        const newRecoveryKey = generateRecoveryKey();
        const recoverySalt = generateSalt();
        const recoveryHash = await hashSecret(normalizeRecoveryKey(newRecoveryKey), recoverySalt);

        const nowISO = new Date().toISOString();
        const record: UserRecord = {
          id: 'local_user',
          name: user?.name || 'Pengguna MyPersonal',
          pinHash,
          pinSalt,
          recoveryHash,
          recoverySalt,
          failedAttempts: 0,
          lockoutUntil: null,
          createdAt: isRecoveryReset && user ? user.createdAt : nowISO,
          updatedAt: nowISO,
        };

        await saveLocalUser(record);
        setGeneratedRecovery(newRecoveryKey);
        setPendingUser(record);
        setPin('');
        setFirstPin('');
        setMode('setup_recovery_show');
      } catch {
        setError('Gagal menyimpan PIN secara aman. Coba lagi.');
        setPin('');
      } finally {
        setBusy(false);
      }
    },
    [user]
  );

  const verifyUnlockPin = useCallback(
    async (enteredPin: string) => {
      if (!user) return;
      if (user.lockoutUntil && user.lockoutUntil > Date.now()) {
        setPin('');
        return;
      }

      setBusy(true);
      setError('');
      try {
        const valid = await verifySecret(enteredPin, user.pinHash, user.pinSalt);
        if (valid) {
          const resetUser: UserRecord = {
            ...user,
            failedAttempts: 0,
            lockoutUntil: null,
            updatedAt: new Date().toISOString(),
          };
          await saveLocalUser(resetUser);
          setPin('');
          onAuthenticated(resetUser);
        } else {
          const nextAttempts = (user.failedAttempts || 0) + 1;
          let lockoutUntil: number | null = null;
          let msg = `PIN salah. Percobaan gagal ke-${nextAttempts}.`;

          if (nextAttempts >= 10) {
            lockoutUntil = Date.now() + 300_000;
            msg = 'Terlalu banyak percobaan gagal. Terkunci selama 5 menit.';
          } else if (nextAttempts >= 8) {
            lockoutUntil = Date.now() + 60_000;
            msg = 'Terlalu banyak percobaan gagal. Coba lagi dalam 60 detik.';
          } else if (nextAttempts >= 5) {
            lockoutUntil = Date.now() + 30_000;
            msg = '5 kali PIN salah. Jeda keamanan aktif selama 30 detik.';
          }

          const updatedUser: UserRecord = {
            ...user,
            failedAttempts: nextAttempts,
            lockoutUntil,
            updatedAt: new Date().toISOString(),
          };
          await saveLocalUser(updatedUser);
          setNowMs(Date.now());
          setError(msg);
          setPin('');
          // Sync updated lockout state in parent via callback? We store directly in DB and reflect locally
          user.failedAttempts = nextAttempts;
          user.lockoutUntil = lockoutUntil;
        }
      } catch {
        setError('Terjadi kesalahan saat memverifikasi PIN.');
        setPin('');
      } finally {
        setBusy(false);
      }
    },
    [user, onAuthenticated]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (busy || lockoutRemainingSec > 0) return;
      if (pin.length >= PIN_LENGTH) return;
      setError('');
      const next = pin + digit;
      setPin(next);

      if (next.length === PIN_LENGTH) {
        if (mode === 'setup_enter') {
          setFirstPin(next);
          setPin('');
          setMode('setup_confirm');
        } else if (mode === 'setup_confirm') {
          if (next !== firstPin) {
            setError('Konfirmasi PIN tidak cocok. Silakan buat ulang PIN 6 digit.');
            setPin('');
            setFirstPin('');
            setMode('setup_enter');
          } else {
            void completePinSetup(next, false);
          }
        } else if (mode === 'unlock') {
          void verifyUnlockPin(next);
        } else if (mode === 'recover_new_pin') {
          setFirstPin(next);
          setPin('');
          setMode('recover_confirm_pin');
        } else if (mode === 'recover_confirm_pin') {
          if (next !== firstPin) {
            setError('Konfirmasi PIN baru tidak cocok. Ulangi pengisian.');
            setPin('');
            setFirstPin('');
            setMode('recover_new_pin');
          } else {
            void completePinSetup(next, true);
          }
        }
      }
    },
    [busy, lockoutRemainingSec, pin, mode, firstPin, completePinSetup, verifyUnlockPin]
  );

  const handleBackspace = useCallback(() => {
    if (busy || lockoutRemainingSec > 0) return;
    setPin((prev) => prev.slice(0, -1));
  }, [busy, lockoutRemainingSec]);

  // Keyboard support for desktop & hardware keyboards
  const isKeypadMode =
    mode === 'setup_enter' ||
    mode === 'setup_confirm' ||
    mode === 'unlock' ||
    mode === 'recover_new_pin' ||
    mode === 'recover_confirm_pin';

  useEffect(() => {
    if (!isKeypadMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isKeypadMode, handleDigit, handleBackspace]);

  const handleVerifyRecoveryKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setError('');
    try {
      const normalized = normalizeRecoveryKey(recoveryInput);
      const valid = await verifySecret(normalized, user.recoveryHash, user.recoverySalt);
      if (!valid) {
        setError('Kode pemulihan tidak cocok. Periksa kembali huruf dan angka Anda.');
      } else {
        setRecoveryInput('');
        setPin('');
        setFirstPin('');
        setMode('recover_new_pin');
      }
    } catch {
      setError('Gagal memverifikasi kode pemulihan.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyRecovery = async () => {
    try {
      await navigator.clipboard.writeText(generatedRecovery);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadRecovery = () => {
    const content = [
      'KODE PEMULIHAN PIN — MYPERSONAL (OFFLINE)',
      '========================================',
      `Kode Pemulihan: ${generatedRecovery}`,
      `Dibuat pada: ${new Date().toLocaleString('id-ID')}`,
      '',
      'Simpan berkas ini di tempat yang aman.',
      'Kode ini digunakan jika Anda lupa PIN 6 digit untuk memulihkan akses tanpa menghapus data.',
    ].join('\n');
    const blob = new Blob([content], {type: 'text/plain;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Kode-Pemulihan-MyPersonal.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleWipeAll = async () => {
    if (wipeConfirmText.trim().toUpperCase() !== 'HAPUS') {
      setError('Ketik HAPUS untuk mengonfirmasi reset aplikasi.');
      return;
    }
    setBusy(true);
    try {
      await wipeAllData();
      setWipeConfirmText('');
      onDataWiped();
    } finally {
      setBusy(false);
    }
  };

  const headingMap: Record<AuthMode, {title: string; subtitle: string}> = {
    setup_enter: {
      title: 'Buat PIN Keamanan',
      subtitle: 'Masukkan 6 digit angka untuk mengunci data keuangan dan dokumen pribadi Anda secara offline.',
    },
    setup_confirm: {
      title: 'Konfirmasi PIN Anda',
      subtitle: 'Masukkan kembali 6 digit PIN yang sama untuk memastikan tidak ada salah ketik.',
    },
    setup_recovery_show: {
      title: 'Simpan Kode Pemulihan',
      subtitle: 'Catat kode ini secara offline. Kode ini adalah satu-satunya cara mereset PIN tanpa menghapus data.',
    },
    unlock: {
      title: 'Buka MyPersonal',
      subtitle: 'Masukkan PIN 6 digit untuk mengakses keuangan dan brankas dokumen lokal Anda.',
    },
    recover_key: {
      title: 'Pemulihan Lupa PIN',
      subtitle: 'Masukkan Kode Pemulihan (format MP-XXXX-XXXX-XXXX) yang Anda simpan saat membuat PIN.',
    },
    recover_new_pin: {
      title: 'Buat PIN Baru',
      subtitle: 'Kode pemulihan valid. Tentukan PIN 6 digit baru untuk akun lokal Anda.',
    },
    recover_confirm_pin: {
      title: 'Konfirmasi PIN Baru',
      subtitle: 'Masukkan kembali PIN 6 digit baru untuk menyelesaikan pemulihan.',
    },
    wipe_confirm: {
      title: 'Reset Seluruh Data Lokal',
      subtitle: 'Jika PIN dan Kode Pemulihan hilang, Anda hanya dapat memulai ulang dengan menghapus semua data lokal.',
    },
  };

  const currentHeading = headingMap[mode];

  return (
    <div className="min-h-dvh w-full bg-[#F1F7F6] flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md neu-card p-6 sm:p-8">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <div className="w-16 h-16 rounded-2xl hero-teal-card flex items-center justify-center text-white mb-4">
            {mode === 'setup_recovery_show' ? (
              <ShieldCheck className="w-8 h-8" />
            ) : mode === 'recover_key' ? (
              <KeyRound className="w-8 h-8" />
            ) : mode === 'wipe_confirm' ? (
              <AlertTriangle className="w-8 h-8" />
            ) : (
              <Lock className="w-7 h-7" />
            )}
          </div>
          <p className="text-xs font-semibold text-[#0D9488] tracking-wide">MyPersonal Offline</p>
          <h1 className="mt-1 text-2xl font-bold text-[#102A28] text-balance">
            {currentHeading.title}
          </h1>
          <p className="mt-2 text-sm text-[#4A6663] leading-relaxed max-w-xs">
            {currentHeading.subtitle}
          </p>
        </div>

        {/* Recovery Key One-Time Display */}
        {mode === 'setup_recovery_show' && pendingUser && (
          <div className="mt-6 space-y-5">
            <div className="neu-surface-mint p-5 text-center">
              <p className="text-xs text-[#4A6663] mb-2">Kode Pemulihan Pribadi</p>
              <p className="font-mono text-xl font-bold tracking-wider text-[#0F766E] select-all">
                {generatedRecovery}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleCopyRecovery}
                className="min-h-[44px] flex items-center justify-center gap-2 rounded-2xl bg-[#E3F2EF] text-[#0F766E] text-sm font-semibold hover:bg-[#C5E8E1] transition-colors cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Tersalin' : 'Salin Kode'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadRecovery}
                className="min-h-[44px] flex items-center justify-center gap-2 rounded-2xl bg-[#E3F2EF] text-[#0F766E] text-sm font-semibold hover:bg-[#C5E8E1] transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Simpan .TXT</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onAuthenticated(pendingUser)}
              className="w-full min-h-[48px] rounded-2xl bg-[#0D9488] text-white text-sm font-semibold hover:bg-[#0F766E] transition-colors cursor-pointer"
            >
              Saya Sudah Menyimpan Kode — Masuk Aplikasi
            </button>
          </div>
        )}

        {/* Recovery Key Input Form */}
        {mode === 'recover_key' && (
          <form onSubmit={handleVerifyRecoveryKey} className="mt-6 space-y-4">
            <div>
              <label htmlFor="recovery-key-input" className="block text-xs font-semibold text-[#4A6663] mb-1.5">
                Kode Pemulihan
              </label>
              <input
                id="recovery-key-input"
                type="text"
                value={recoveryInput}
                onChange={(e) => setRecoveryInput(e.target.value)}
                placeholder="MP-XXXX-XXXX-XXXX"
                autoComplete="off"
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F1F7F6] text-[#102A28] font-mono text-base tracking-wider uppercase focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              />
            </div>

            {error && <p className="text-xs font-medium text-[#DC2626]">{error}</p>}

            <button
              type="submit"
              disabled={busy || !recoveryInput.trim()}
              className="w-full min-h-[48px] rounded-2xl bg-[#0D9488] text-white text-sm font-semibold hover:bg-[#0F766E] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {busy ? 'Memverifikasi...' : 'Verifikasi Kode Pemulihan'}
            </button>

            <div className="pt-2 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMode('unlock');
                }}
                className="inline-flex items-center gap-1.5 min-h-[40px] text-[#0F766E] font-medium hover:underline cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Kembali ke PIN
              </button>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMode('wipe_confirm');
                }}
                className="min-h-[40px] text-[#DC2626] font-medium hover:underline cursor-pointer"
              >
                Kehilangan Kode?
              </button>
            </div>
          </form>
        )}

        {/* Data Wipe Fallback Confirmation */}
        {mode === 'wipe_confirm' && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl bg-[#FEF2F2] p-4 text-xs text-[#991B1B] leading-relaxed">
              Karena seluruh data terenkripsi secara lokal tanpa server cloud, reset aplikasi akan menghapus seluruh transaksi, dokumen, kategori kustom, dan PIN secara permanen.
            </div>
            <div>
              <label htmlFor="wipe-confirm" className="block text-xs font-semibold text-[#4A6663] mb-1.5">
                Ketik <strong>HAPUS</strong> untuk melanjutkan
              </label>
              <input
                id="wipe-confirm"
                type="text"
                value={wipeConfirmText}
                onChange={(e) => setWipeConfirmText(e.target.value)}
                placeholder="HAPUS"
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F1F7F6] text-[#102A28] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#DC2626]"
              />
            </div>
            {error && <p className="text-xs font-medium text-[#DC2626]">{error}</p>}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMode('recover_key');
                }}
                className="min-h-[44px] rounded-2xl bg-[#E3F2EF] text-[#0F766E] text-sm font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleWipeAll}
                className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-2xl bg-[#DC2626] text-white text-sm font-semibold hover:bg-[#B91C1C] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Reset Semua
              </button>
            </div>
          </div>
        )}

        {/* 6-Digit PIN Dots & Soft Neumorphic Keypad */}
        {isKeypadMode && (
          <div className="mt-7">
            {/* 6 PIN Dots */}
            <div className="flex items-center justify-center gap-3.5 mb-5" aria-label={`PIN ${pin.length} dari 6 digit`}>
              {Array.from({length: PIN_LENGTH}).map((_, idx) => {
                const filled = idx < pin.length;
                return (
                  <div
                    key={idx}
                    className={`w-4 h-4 rounded-full transition-all duration-150 ${
                      filled
                        ? 'bg-[#0D9488] scale-110 shadow-[0_0_0_4px_rgba(13,148,136,0.16)]'
                        : 'bg-[#DCECE9]'
                    }`}
                  />
                );
              })}
            </div>

            {/* Error or Lockout Banner */}
            <div className="min-h-[28px] text-center mb-4">
              {lockoutRemainingSec > 0 ? (
                <p className="text-xs font-semibold text-[#DC2626] tabular-nums">
                  Akses dijeda demi keamanan. Coba lagi dalam {lockoutRemainingSec} detik.
                </p>
              ) : error ? (
                <p className="text-xs font-medium text-[#DC2626]">{error}</p>
              ) : (
                <p className="text-xs text-[#7B9693]">
                  {mode === 'setup_confirm' || mode === 'recover_confirm_pin'
                    ? 'Langkah 2 dari 2 · Konfirmasi PIN'
                    : 'PIN disimpan menggunakan hash kriptografi PBKDF2'}
                </p>
              )}
            </div>

            {/* Numeric Keypad */}
            <div className="grid grid-cols-3 gap-3.5 max-w-[280px] mx-auto">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  disabled={busy || lockoutRemainingSec > 0}
                  onClick={() => handleDigit(digit)}
                  className="neu-key h-15 rounded-2xl text-xl font-bold text-[#102A28] tabular-nums disabled:opacity-45 cursor-pointer flex items-center justify-center"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                disabled={busy || pin.length === 0}
                onClick={() => setPin('')}
                className="h-15 rounded-2xl text-xs font-semibold text-[#4A6663] hover:text-[#102A28] disabled:opacity-35 cursor-pointer flex items-center justify-center"
              >
                Bersihkan
              </button>
              <button
                type="button"
                disabled={busy || lockoutRemainingSec > 0}
                onClick={() => handleDigit('0')}
                className="neu-key h-15 rounded-2xl text-xl font-bold text-[#102A28] tabular-nums disabled:opacity-45 cursor-pointer flex items-center justify-center"
              >
                0
              </button>
              <button
                type="button"
                disabled={busy || pin.length === 0}
                onClick={handleBackspace}
                aria-label="Hapus satu digit"
                className="neu-key h-15 rounded-2xl text-[#0F766E] disabled:opacity-35 cursor-pointer flex items-center justify-center"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>

            {/* Secondary action link */}
            {mode === 'unlock' && (
              <div className="mt-6 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setPin('');
                    setMode('recover_key');
                  }}
                  className="min-h-[40px] px-3 text-xs font-semibold text-[#0D9488] hover:text-[#0F766E] hover:underline cursor-pointer"
                >
                  Lupa PIN? Pulihkan dengan Kode Pemulihan
                </button>
              </div>
            )}

            {mode === 'setup_confirm' && (
              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setPin('');
                    setFirstPin('');
                    setMode('setup_enter');
                  }}
                  className="min-h-[40px] px-3 text-xs font-semibold text-[#4A6663] hover:text-[#102A28] cursor-pointer"
                >
                  Ulangi PIN Pertama
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
