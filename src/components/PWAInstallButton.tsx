import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  Monitor,
  Share,
  SquarePlus,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showGuide]);

  // Hide completely once launched as an installed standalone app
  if (isInstalled) return null;

  const isInIframe =
    typeof window !== 'undefined' && window.self !== window.top;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        onClick={handleClick}
        title="Install Heliocentric Orrery"
        className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0 border border-black/15 text-black/75 hover:border-black dark:border-white/15 dark:text-white/75 dark:hover:border-white transition-colors cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Install</span>
      </button>

      {showGuide &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={isIOS ? 'Add to Home Screen' : 'Install Desktop App'}
            onClick={() => setShowGuide(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-5 overflow-y-auto"
          >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm border border-black/20 dark:border-white/20 bg-[#f7f6f2] dark:bg-[#080808] text-[#141414] dark:text-[#ededed] p-6"
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-black/10 dark:border-white/12">
              <div>
                <h2 className="text-base font-medium tracking-tight text-black dark:text-white">
                  {isIOS ? 'Add to Home Screen' : 'Install on Desktop'}
                </h2>
                <p className="mt-1 text-xs text-black/55 dark:text-white/55">
                  {isIOS
                    ? 'Run full-screen and offline on iPhone or iPad'
                    : 'Run full-screen and offline in its own window'}
                </p>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="p-1 -mr-1 text-black/55 hover:text-black dark:text-white/55 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="py-5 space-y-4 text-xs leading-relaxed text-black/80 dark:text-white/80">
                <li className="flex items-start gap-3">
                  <span className="font-mono text-[11px] text-black/45 dark:text-white/45 pt-0.5">
                    01
                  </span>
                  <div className="flex-1">
                    Open this page in{' '}
                    <strong className="font-medium text-black dark:text-white">
                      Safari
                    </strong>{' '}
                    and tap the{' '}
                    <span className="inline-flex items-center gap-1 font-medium text-black dark:text-white">
                      <Share className="w-3.5 h-3.5 inline -mt-0.5" />
                      Share
                    </span>{' '}
                    button in the toolbar.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono text-[11px] text-black/45 dark:text-white/45 pt-0.5">
                    02
                  </span>
                  <div className="flex-1">
                    Scroll down and tap{' '}
                    <span className="inline-flex items-center gap-1 font-medium text-black dark:text-white">
                      <SquarePlus className="w-3.5 h-3.5 inline -mt-0.5" />
                      Add to Home Screen
                    </span>
                    .
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono text-[11px] text-black/45 dark:text-white/45 pt-0.5">
                    03
                  </span>
                  <div className="flex-1">
                    Tap{' '}
                    <strong className="font-medium text-black dark:text-white">
                      Add
                    </strong>
                    . It launches full-screen and continues working offline.
                  </div>
                </li>
              </ol>
            ) : (
              <ol className="py-5 space-y-4 text-xs leading-relaxed text-black/80 dark:text-white/80">
                <li className="flex items-start gap-3">
                  <span className="font-mono text-[11px] text-black/45 dark:text-white/45 pt-0.5">
                    01
                  </span>
                  <div className="flex-1">
                    {isInIframe ? (
                      <>
                        Open this app directly in its own{' '}
                        <strong className="font-medium text-black dark:text-white">
                          Chrome or Edge
                        </strong>{' '}
                        tab (browser install is blocked inside a preview frame).
                      </>
                    ) : (
                      <>
                        In{' '}
                        <strong className="font-medium text-black dark:text-white">
                          Chrome or Edge
                        </strong>
                        , look for the install icon on the right side of the
                        address bar.
                      </>
                    )}
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono text-[11px] text-black/45 dark:text-white/45 pt-0.5">
                    02
                  </span>
                  <div className="flex-1">
                    Or open the browser menu and choose{' '}
                    <span className="inline-flex items-center gap-1 font-medium text-black dark:text-white">
                      <Monitor className="w-3.5 h-3.5 inline -mt-0.5" />
                      Install Heliocentric Orrery
                    </span>{' '}
                    (Edge: <em>Apps → Install this site as an app</em>).
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono text-[11px] text-black/45 dark:text-white/45 pt-0.5">
                    03
                  </span>
                  <div className="flex-1">
                    For a true standalone Windows{' '}
                    <span className="font-mono text-[11px]">.exe</span>, export
                    this project and run{' '}
                    <span className="font-mono text-[11px]">
                      desktop\build-windows.bat
                    </span>
                    .
                  </div>
                </li>
              </ol>
            )}

            <div className="flex items-center gap-2">
              {!isIOS && (
                <button
                  onClick={handleCopyLink}
                  className="flex items-center justify-center gap-1.5 flex-1 py-2 text-xs border border-black/20 dark:border-white/20 text-black dark:text-white hover:border-black dark:hover:border-white cursor-pointer transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy link</span>
                    </>
                  )}
                </button>
              )}
              <button
                onClick={() => setShowGuide(false)}
                className="flex-1 py-2 text-xs font-medium border border-black dark:border-white bg-black text-white dark:bg-white dark:text-black cursor-pointer transition-opacity hover:opacity-85"
              >
                Done
              </button>
            </div>
          </div>
          </div>,
          document.body
        )}
    </>
  );
}
