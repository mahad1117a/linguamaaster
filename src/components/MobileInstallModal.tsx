import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileArchive,
  Smartphone,
  X,
} from 'lucide-react';
import { APP_VERSION } from '../constants/version';

export async function downloadAndroidApkWrapperZip(appUrl: string): Promise<void> {
  const [{ default: JSZip }, { buildAndroidApkWrapperFiles }] = await Promise.all([
    import('jszip'),
    import('../data/androidApkWrapper'),
  ]);
  const zip = new JSZip();
  const files = buildAndroidApkWrapperFiles(appUrl);
  for (const file of files) {
    zip.file(file.path, file.content);
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `LinguaMaster-v${APP_VERSION}-Android-APK-Wrapper.zip`;
  a.click();
  URL.revokeObjectURL(url);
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
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  if (!open) return null;

  const currentOrigin =
    typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin)
      ? window.location.origin
      : 'https://ais-pre-y6pj3sct6jgf5i2a5yms4b-991338881939.asia-southeast1.run.app';

  const handleCopyUrl = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(currentOrigin).catch(() => {});
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    }
  };

  const handleDownloadWrapper = async () => {
    setDownloadingZip(true);
    try {
      await downloadAndroidApkWrapperZip(currentOrigin);
    } finally {
      setDownloadingZip(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 min-h-dvh"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobile-install-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        <div className="px-6 py-4 bg-[#0F294A] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-5 h-5 text-teal-300 shrink-0" />
            <div>
              <h2 id="mobile-install-title" className="text-base font-semibold">
                Install LinguaMaster on Mobile / Get APK
              </h2>
              <p className="text-xs text-teal-100/85">
                Offline-ready app on Android &amp; iPhone · v{APP_VERSION}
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

        <div className="p-6 space-y-5 text-sm">
          {/* Method 1: Instant Phone Install (WebAPK / PWA) */}
          <div className="p-4 rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/50 dark:bg-teal-950/20 space-y-3">
            <div className="font-semibold text-slate-900 dark:text-white">
              1. Instant Install on Your Phone (No Computer Needed)
            </div>
            {isInstalled ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-300">
                LinguaMaster is already installed in standalone app mode on this device.
              </p>
            ) : isInstallable ? (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Your browser is ready to install LinguaMaster onto your phone&apos;s home screen and Android app drawer (works offline with all 15 languages).
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await onInstallPwa();
                    if (ok) onClose();
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Install App on This Device
                </button>
              </div>
            ) : isIOS ? (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                On iPhone/iPad Safari: tap the <strong>Share</strong> button in the bottom bar, then choose <strong>Add to Home Screen</strong>.
              </p>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Open this app link in <strong>Android Chrome</strong>, tap the <strong>⋮</strong> menu in the top-right corner, and choose <strong>Install app</strong> (or <strong>Add to Home screen</strong>). Chrome installs it as a standalone offline Android app automatically.
              </p>
            )}
          </div>

          {/* Method 2: Standalone .APK Build Options */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="font-semibold text-slate-900 dark:text-white">
              2. Build a Sideloadable .APK File
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              This web environment does not ship the Android SDK to compile binary <code>.apk</code> files directly inside the browser. Use either option below to produce your signed/debug <code>app-debug.apk</code>:
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={downloadingZip}
                onClick={handleDownloadWrapper}
                className="min-h-[44px] px-3.5 py-2 rounded-lg bg-[#0F294A] hover:bg-[#173B69] disabled:opacity-50 text-white text-xs font-medium flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <FileArchive className="w-4 h-4" />
                {downloadingZip ? 'Packaging ZIP...' : 'Download APK Wrapper Project (.zip)'}
              </button>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedUrl ? 'App URL Copied' : 'Copy App URL for PWABuilder'}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              The ZIP includes a complete Android Studio / Gradle WebView project plus a GitHub Actions workflow (<code>build-apk.yml</code>) to build <code>app-debug.apk</code> in the cloud. Alternatively, paste the copied URL into <strong>pwabuilder.com</strong> to generate an Android APK package in your browser.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
