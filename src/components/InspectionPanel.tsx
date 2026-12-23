import { X } from 'lucide-react';
import type { MoonState, PlanetState } from '../data/ephemeris';

interface InspectionPanelProps {
  planet: PlanetState;
  moons: MoonState[];
  trueMoonSpacing: boolean;
  isTrueScale?: boolean;
  onToggleMoonSpacing: (useTrue: boolean) => void;
  onSelectMoon: (moonId: string) => void;
  onClose: () => void;
}

function phaseName(frac: number): string {
  if (frac < 0.06) return 'New';
  if (frac < 0.44) return 'Crescent';
  if (frac < 0.56) return 'Quarter';
  if (frac < 0.94) return 'Gibbous';
  return 'Full';
}

export function InspectionPanel({
  planet,
  moons,
  trueMoonSpacing,
  isTrueScale = false,
  onToggleMoonSpacing,
  onSelectMoon,
  onClose,
}: InspectionPanelProps) {
  const { def } = planet;

  return (
    <aside
      aria-label={`${def.name} ephemeris details`}
      className="fixed top-[calc(3.5rem+env(safe-area-inset-top,0px))] right-0 bottom-[calc(3rem+env(safe-area-inset-bottom,0px))] w-full sm:w-[320px] z-20 flex flex-col border-l border-black/15 dark:border-white/15 bg-[#f7f6f2]/95 dark:bg-[#060606]/95 backdrop-blur-sm text-[#141414] dark:text-[#ededed] transition-transform duration-200"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4 border-b border-black/10 dark:border-white/12">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-medium tracking-tight text-black dark:text-white">
              {def.name}
            </span>
            <span className="text-sm font-mono text-black/45 dark:text-white/45">
              {def.symbol}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-black/55 dark:text-white/55">
            {def.classification} · {moons.length}{' '}
            {moons.length === 1 ? 'major moon' : 'major moons'}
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
        {/* Core real-time metrics */}
        <section>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5 text-xs">
            <div>
              <dt className="text-black/45 dark:text-white/45">Distance from Sun</dt>
              <dd className="mt-0.5 font-mono text-sm tabular-nums">
                {planet.distanceAU.toFixed(3)}{' '}
                <span className="text-[11px] text-black/45 dark:text-white/45">AU</span>
              </dd>
            </div>
            <div>
              <dt className="text-black/45 dark:text-white/45">Ecliptic longitude</dt>
              <dd className="mt-0.5 font-mono text-sm tabular-nums">
                {planet.longitudeDeg.toFixed(2)}°
              </dd>
            </div>
            <div>
              <dt className="text-black/45 dark:text-white/45">Equatorial radius</dt>
              <dd className="mt-0.5 font-mono text-sm tabular-nums">
                {def.equatorialRadiusKm.toLocaleString()}{' '}
                <span className="text-[11px] text-black/45 dark:text-white/45">km</span>
              </dd>
            </div>
            <div>
              <dt className="text-black/45 dark:text-white/45">Axial tilt</dt>
              <dd className="mt-0.5 font-mono text-sm tabular-nums">
                {def.axialTiltDeg.toFixed(2)}°
              </dd>
            </div>
            <div>
              <dt className="text-black/45 dark:text-white/45">Orbital period</dt>
              <dd className="mt-0.5 font-mono text-sm tabular-nums">
                {def.orbitalPeriodDays >= 1000
                  ? `${(def.orbitalPeriodDays / 365.256).toFixed(1)} yr`
                  : `${def.orbitalPeriodDays.toFixed(1)} d`}
              </dd>
            </div>
            <div>
              <dt className="text-black/45 dark:text-white/45">Sidereal day</dt>
              <dd className="mt-0.5 font-mono text-sm tabular-nums">
                {Math.abs(def.rotationHours).toFixed(1)}{' '}
                <span className="text-[11px] text-black/45 dark:text-white/45">
                  h{def.rotationHours < 0 ? ' (R)' : ''}
                </span>
              </dd>
            </div>
          </dl>
        </section>

        {/* Earth note about Dec solstice / real-time rotation */}
        {def.id === 'earth' && (
          <div className="pt-4 border-t border-black/10 dark:border-white/12 text-xs leading-relaxed text-black/65 dark:text-white/65">
            Projected orthographically from the North Ecliptic Pole using live
            Greenwich Mean Sidereal Time. The Arctic Circle tilts with the
            seasons relative to the solar terminator.
          </div>
        )}

        {/* Moon spacing toggle */}
        {moons.length > 0 && (
          <section className="pt-4 border-t border-black/10 dark:border-white/12">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-medium text-black dark:text-white">
                Moon spacing
              </span>
              {isTrueScale ? (
                <span className="text-[11px] font-mono text-black/55 dark:text-white/55">
                  Locked to 1:1
                </span>
              ) : (
                <div className="flex items-center border border-black/20 dark:border-white/20">
                  <button
                    onClick={() => onToggleMoonSpacing(false)}
                    className={`px-2.5 py-1 text-[11px] whitespace-nowrap cursor-pointer transition-colors ${
                      !trueMoonSpacing
                        ? 'bg-black text-white dark:bg-white dark:text-black'
                        : 'text-black/60 hover:text-black dark:text-white/60 dark:hover:text-white'
                    }`}
                  >
                    Compact
                  </button>
                  <button
                    onClick={() => onToggleMoonSpacing(true)}
                    className={`px-2.5 py-1 text-[11px] whitespace-nowrap cursor-pointer transition-colors ${
                      trueMoonSpacing
                        ? 'bg-black text-white dark:bg-white dark:text-black'
                        : 'text-black/60 hover:text-black dark:text-white/60 dark:hover:text-white'
                    }`}
                  >
                    True distance
                  </button>
                </div>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-black/50 dark:text-white/50">
              All moons are rendered at exact radius scale relative to {def.name}.
              {isTrueScale || trueMoonSpacing
                ? ' Scroll out to inspect exact orbital distances.'
                : ' Orbits are compressed cleanly for comparison.'}
            </p>
          </section>
        )}

        {/* Moons table */}
        {moons.length > 0 ? (
          <section className="pt-4 border-t border-black/10 dark:border-white/12">
            <h2 className="text-xs font-medium text-black dark:text-white mb-2.5">
              Major moons
            </h2>
            <div className="divide-y divide-black/8 dark:divide-white/10">
              {moons.map((m) => (
                <button
                  key={m.def.id}
                  onClick={() => onSelectMoon(m.def.id)}
                  className="w-full py-2.5 text-left flex items-center justify-between gap-3 group cursor-pointer hover:opacity-100 transition-opacity"
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-xs font-medium text-black dark:text-white group-hover:underline underline-offset-2 truncate">
                        {m.def.name}
                      </span>
                      {m.retrograde && (
                        <span className="text-[10px] font-mono text-black/45 dark:text-white/45">
                          retrograde
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono tabular-nums text-black/50 dark:text-white/50">
                      {(m.def.radiusRatio * 100).toFixed(m.def.radiusRatio < 0.01 ? 2 : 1)}% of{' '}
                      {def.name} · {Math.abs(m.def.periodDays).toFixed(2)}d
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-[11px] font-mono tabular-nums text-black/80 dark:text-white/80">
                      {Math.round(m.phaseFraction * 100)}% lit
                    </div>
                    <div className="text-[10px] text-black/45 dark:text-white/45">
                      {phaseName(m.phaseFraction)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        ) : (
          <div className="pt-4 border-t border-black/10 dark:border-white/12 text-xs text-black/50 dark:text-white/50">
            No natural satellites.
          </div>
        )}
      </div>
    </aside>
  );
}
