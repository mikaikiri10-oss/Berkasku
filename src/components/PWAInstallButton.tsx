import React, {useState} from 'react';
import {Download, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({compact = false}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-[#E3F2EF] text-[#0F766E] text-xs font-semibold hover:bg-[#C5E8E1] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#0D9488] text-white text-sm font-semibold hover:bg-[#0F766E] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{isInstallable ? 'Pasang di Perangkat' : 'Pasang Aplikasi Offline'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#102A28]/45 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#E3F2EF] text-[#0D9488] flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="pwa-guide-title" className="text-base font-bold text-[#102A28]">
                    Pasang MyPersonal Offline
                  </h3>
                  <p className="text-xs text-[#4A6663]">Akses langsung dari layar utama tanpa internet</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#4A6663] hover:bg-[#F1F7F6] cursor-pointer"
                aria-label="Tutup panduan"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-sm text-[#102A28] leading-relaxed">
              {isIOS ? (
                <ol className="list-decimal list-inside space-y-2 text-[#4A6663]">
                  <li>
                    Ketuk tombol <strong className="text-[#102A28]">Bagikan (Share)</strong> pada bilah Safari.
                  </li>
                  <li>
                    Gulir ke bawah lalu pilih <strong className="text-[#102A28]">Tambahkan ke Layar Utama</strong>.
                  </li>
                  <li>
                    Ketuk <strong className="text-[#102A28]">Tambah</strong> untuk menjalankan MyPersonal dalam mode mandiri offline.
                  </li>
                </ol>
              ) : (
                <ol className="list-decimal list-inside space-y-2 text-[#4A6663]">
                  <li>
                    Buka menu browser Chrome Android (<strong className="text-[#102A28]">ikon tiga titik</strong> di kanan atas).
                  </li>
                  <li>
                    Pilih <strong className="text-[#102A28]">Tambahkan ke layar utama</strong> atau{' '}
                    <strong className="text-[#102A28]">Instal aplikasi</strong>.
                  </li>
                  <li>
                    Setelah terpasang, seluruh database, dokumen, dan laporan dapat digunakan 100% tanpa internet.
                  </li>
                </ol>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full min-h-[44px] rounded-2xl bg-[#0D9488] text-white text-sm font-semibold hover:bg-[#0F766E] transition-colors cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
};
