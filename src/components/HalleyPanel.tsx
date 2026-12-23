import { X } from 'lucide-react';
import { HALLEY_INFO, type CometState } from '../data/ephemeris';

interface HalleyPanelProps {
  comet: CometState;
  onJumpToMs: (ms: number, speedId: string) => void;
  onResetNow: () => void;
  onClose: () => void;
}

export function HalleyPanel({
  comet,
  onJumpToMs,
  onResetNow,
  onClose,
}: HalleyPanelProps) {
  const isNearPerihelion = comet.distanceAU < 3.0;

  return (
    <aside
      aria-label="Halley's Comet ephemeris details"
      className="fixed top-[calc(3.5rem+env(safe-area-inset-top,0px))] right-0 bottom-[calc(3rem+env(safe-area-inset-bottom,0px))] w-full sm:w-[320px] z-20 flex flex-col border-l border-black/15 dark:border-white/15 bg-[#f7f6f2]/95 dark:bg-[#060606]/95 backdrop-blur-sm text-[#141414] dark:text-[#ededed] transition-transform duration-200"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4 border-b border-black/10 dark:border-white/12">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-medium tracking-tight text-black dark:text-white">
              {HALLEY_INFO.name}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-black/55 dark:text-white/55">
            {HALLEY_INFO.designation} · Periodic comet · retrograde
          </p>
        </div>
        <button
          onClick={onClose}
          title="Return to system view"
          className="p-1.5 -mr-1.5 text-black/60 hover:text-black dark:text-white/60 dark:hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto orrery-scroll px-5 py-4 space-y-5">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5 text-xs">
          <div>
            <dt className="text-black/45 dark:text-white/45">Distance from Sun</dt>
            <dd className="mt-0.5 font-mono text-sm tabular-nums">
              {comet.distanceAU.toFixed(2)}{' '}
              <span className="text-[11px] text-black/45 dark:text-white/45">AU</span>
            </dd>
          </div>
          <div>
            <dt className="text-black/45 dark:text-white/45">Ecliptic longitude</dt>
            <dd className="mt-0.5 font-mono text-sm tabular-nums">
              {comet.longitudeDeg.toFixed(2)}°
            </dd>
          </div>
          <div>
            <dt className="text-black/45 dark:text-white/45">Orbital period</dt>
            <dd className="mt-0.5 font-mono text-sm tabular-nums">
              {HALLEY_INFO.periodYears.toFixed(2)}{' '}
              <span className="text-[11px] text-black/45 dark:text-white/45">yr</span>
            </dd>
          </div>
          <div>
            <dt className="text-black/45 dark:text-white/45">Eccentricity</dt>
            <dd className="mt-0.5 font-mono text-sm tabular-nums">
              {HALLEY_INFO.eReal.toFixed(5)}
            </dd>
          </div>
          <div>
            <dt className="text-black/45 dark:text-white/45">Inclination</dt>
            <dd className="mt-0.5 font-mono text-sm tabular-nums">
              {HALLEY_INFO.inclinationDeg.toFixed(2)}°
            </dd>
          </div>
          <div>
            <dt className="text-black/45 dark:text-white/45">Coma activity</dt>
            <dd className="mt-0.5 font-mono text-sm tabular-nums">
              {isNearPerihelion ? 'High' : 'Dormant'}
            </dd>
          </div>
        </dl>

        <div className="pt-4 border-t border-black/10 dark:border-white/12 text-xs leading-relaxed text-black/65 dark:text-white/65">
          Orbits the Sun in reverse (retrograde). Its tail trails along its
          orbital path behind the nucleus and flares brightly inside 3 AU near
          perihelion. Next closest approach is July 2061.
        </div>

        <section className="pt-4 border-t border-black/10 dark:border-white/12 space-y-2">
          <div className="text-xs font-medium text-black dark:text-white">
            Epoch jumps
          </div>
          <div className="flex flex-col gap-2">
            <button
              onClick={() => onJumpToMs(Date.UTC(2061, 6, 10, 0, 0, 0), '1w')}
              className="w-full py-2 px-3 text-xs text-left border border-black/20 dark:border-white/20 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-colors cursor-pointer"
            >
              July 2061 perihelion (play 1w/s)
            </button>
            <button
              onClick={() => onJumpToMs(Date.UTC(1986, 1, 9, 0, 0, 0), '1w')}
              className="w-full py-2 px-3 text-xs text-left border border-black/20 dark:border-white/20 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-colors cursor-pointer"
            >
              February 1986 perihelion
            </button>
            <button
              onClick={onResetNow}
              className="w-full py-2 px-3 text-xs text-left text-black/65 dark:text-white/65 border border-black/12 dark:border-white/12 hover:border-black dark:hover:border-white hover:text-black dark:hover:text-white transition-colors cursor-pointer"
            >
              Return to live time
            </button>
          </div>
        </section>
      </div>
    </aside>
  );
}
