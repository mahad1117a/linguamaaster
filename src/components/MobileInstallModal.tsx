import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Smartphone,
  X,
} from 'lucide-react';
import { APP_VERSION } from '../constants/version';

interface HostedApkStatus {
  available: boolean;
  downloadUrl: string;
  fileName: string;
  sizeBytes?: number;
}

interface MobileInstallModalProps {
  open: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstallPwa: () => Promise<boolean>;
}

export const MobileInstallModal: React.FC<MobileInstallModalProps> = ({
  open,
  onClose,
  isInstallable,
  isInstalled,
  isIOS,
  onInstallPwa,
}) => {
  const [apkStatus, setApkStatus] = useState<HostedApkStatus | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch('/api/android-apk-status')
      .then((res) => (res.ok ? (res.json() as Promise<HostedApkStatus>) : null))
      .then((data) => {
        if (active && data) setApkStatus(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 min-h-dvh"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobile-install-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        <div className="px-6 py-4 bg-[#0F294A] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-5 h-5 text-teal-300 shrink-0" />
            <div>
              <h2 id="mobile-install-title" className="text-base font-semibold">
                Install LinguaMaster App
              </h2>
              <p className="text-xs text-teal-100/85">
                Offline-ready Android &amp; Mobile App · v{APP_VERSION}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mobile install dialog"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-white/15"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-sm">
          {apkStatus?.available && (
            <div className="p-4 rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/60 dark:bg-teal-950/20 space-y-3">
              <div className="font-semibold text-slate-900 dark:text-white">
                Direct Android APK Install
              </div>
              <a
                href={apkStatus.downloadUrl}
                download={apkStatus.fileName}
                className="min-h-[44px] w-full px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                Download &amp; Install APK ({apkStatus.fileName})
              </a>
            </div>
          )}

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-3">
            <div className="font-semibold text-slate-900 dark:text-white">
              Install Directly on Your Device
            </div>
            {isInstalled ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                LinguaMaster is already installed in standalone app mode on this device.
              </p>
            ) : isInstallable ? (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Tap below to install LinguaMaster directly onto your Android home screen and App Drawer with full offline access.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await onInstallPwa();
                    if (ok) onClose();
                  }}
                  className="min-h-[44px] w-full px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Install App on This Device
                </button>
              </div>
            ) : isIOS ? (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                On iPhone/iPad Safari: tap the <strong>Share</strong> button, then tap{' '}
                <strong>Add to Home Screen</strong>.
              </p>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Open this page in <strong>Android Chrome</strong>, tap the <strong>⋮</strong> menu
                in the top-right corner, and choose <strong>Install app</strong> to install it
                directly on your phone as a standalone Android app.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
