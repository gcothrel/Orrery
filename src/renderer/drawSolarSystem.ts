import { EARTH_CONTINENTS } from '../data/earthContinents';
import {
  PLANETS,
  SUN_ARTISTIC_RADIUS,
  SUN_TRUE_RADIUS,
  TRUE_AU_UNITS,
  getGMSTDeg,
  getHalleyState,
  getMoonStates,
  getPlanetState,
  halleyPointAtNu,
  sampleHalleyOrbit,
  sampleOrbitEllipse,
  type CometState,
  type MoonState,
  type PlanetId,
  type PlanetState,
  type ScaleMode,
} from '../data/ephemeris';

export type ThemeMode = 'dark' | 'light';

export interface RenderOptions {
  theme: ThemeMode;
  scaleMode: ScaleMode;
  showOrbits: boolean;
  showLabels: boolean;
  showCompass: boolean;
  showAsteroidBelt: boolean;
  showKuiperBelt: boolean;
  showHalley: boolean;
  showMoonReticles: boolean;
  showEarthGraticule: boolean;
  trueMoonSpacing: boolean;
  focusedPlanetId: PlanetId | null;
  focusedHalley: boolean;
  hoveredTarget: HoveredTarget | null;
}

export interface CameraState {
  /** World X coordinate at screen center */
  x: number;
  /** World Y coordinate at screen center (mathematical +Y up) */
  y: number;
  /** Pixels per world unit */
  zoom: number;
}

export interface HoveredTarget {
  type: 'sun' | 'planet' | 'moon' | 'halley';
  planetId?: PlanetId;
  moonId?: string;
  screenX: number;
  screenY: number;
}

export interface SceneSnapshot {
  planets: PlanetState[];
  moonsByPlanet: Record<PlanetId, MoonState[]>;
  halley: CometState;
  jd: number;
  gmstDeg: number;
}

const DEG = Math.PI / 180;
const OBLIQUITY = 23.4392911 * DEG;
const COS_E = Math.cos(OBLIQUITY);
const SIN_E = Math.sin(OBLIQUITY);

interface Palette {
  bg: string;
  ink: string;
  inkStrong: string;
  inkMuted: string;
  inkFaint: string;
  grid: string;
  axis: string;
  orbit: string;
  orbitActive: string;
  moonOrbit: string;
  sunFill: string;
  sunStroke: string;
  litFill: string;
  darkFill: string;
  rimStroke: string;
  earthLandLit: string;
  earthCoastLit: string;
  earthLandDark: string;
  earthCoastDark: string;
  earthGratLit: string;
  earthGratDark: string;
  ringLit: string;
  ringDark: string;
  labelBg: string;
  crosshair: string;
}

const DARK_PALETTE: Palette = {
  bg: '#060606',
  ink: '#e8e8e8',
  inkStrong: '#ffffff',
  inkMuted: 'rgba(255,255,255,0.52)',
  inkFaint: 'rgba(255,255,255,0.22)',
  grid: 'rgba(255,255,255,0.06)',
  axis: 'rgba(255,255,255,0.13)',
  orbit: 'rgba(255,255,255,0.18)',
  orbitActive: 'rgba(255,255,255,0.62)',
  moonOrbit: 'rgba(255,255,255,0.22)',
  sunFill: '#ffffff',
  sunStroke: 'rgba(255,255,255,0.85)',
  litFill: '#f5f5f5',
  darkFill: '#0a0a0a',
  rimStroke: 'rgba(255,255,255,0.58)',
  earthLandLit: '#121212',
  earthCoastLit: '#050505',
  earthLandDark: '#1b1b1b',
  earthCoastDark: 'rgba(255,255,255,0.34)',
  earthGratLit: 'rgba(0,0,0,0.16)',
  earthGratDark: 'rgba(255,255,255,0.10)',
  ringLit: '#eaeaea',
  ringDark: '#1a1a1a',
  labelBg: 'rgba(6,6,6,0.72)',
  crosshair: 'rgba(255,255,255,0.45)',
};

const LIGHT_PALETTE: Palette = {
  bg: '#f7f6f2',
  ink: '#141414',
  inkStrong: '#050505',
  inkMuted: 'rgba(15,15,15,0.56)',
  inkFaint: 'rgba(15,15,15,0.24)',
  grid: 'rgba(15,15,15,0.06)',
  axis: 'rgba(15,15,15,0.14)',
  orbit: 'rgba(15,15,15,0.20)',
  orbitActive: 'rgba(15,15,15,0.72)',
  moonOrbit: 'rgba(15,15,15,0.24)',
  sunFill: '#ffffff',
  sunStroke: '#111111',
  litFill: '#ffffff',
  darkFill: '#111111',
  rimStroke: '#111111',
  earthLandLit: '#181818',
  earthCoastLit: '#0a0a0a',
  earthLandDark: '#262626',
  earthCoastDark: 'rgba(255,255,255,0.38)',
  earthGratLit: 'rgba(0,0,0,0.14)',
  earthGratDark: 'rgba(255,255,255,0.12)',
  ringLit: '#222222',
  ringDark: '#dad8d2',
  labelBg: 'rgba(247,246,242,0.78)',
  crosshair: 'rgba(15,15,15,0.48)',
};

// Precomputed orbit ellipses per planet ID & Halley's Comet (separate caches per scale mode)
const orbitCacheArtistic = new Map<PlanetId, Array<[number, number]>>();
const orbitCacheTrue = new Map<PlanetId, Array<[number, number]>>();
const halleyOrbitArtistic = sampleHalleyOrbit(260, 'artistic');
const halleyOrbitTrue = sampleHalleyOrbit(360, 'true');

// Deterministic seeded main asteroid belt (between Mars r=262 and Jupiter r=356)
interface AsteroidParticle {
  r: number;
  angle0: number;
  /** Angular velocity (rad/day) following Kepler's 3rd law approx */
  omega: number;
  size: number;
  alpha: number;
}

const ASTEROID_BELT: AsteroidParticle[] = (() => {
  let seed = 421987;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const items: AsteroidParticle[] = [];
  let attempts = 0;
  while (items.length < 440 && attempts < 2000) {
    attempts++;
    // Soft bell-shaped distribution peaking around r = 301 (between ~2.1 AU and ~3.3 AU)
    const u = (rand() + rand()) * 0.5;
    const r = 285 + u * 34;
    // Carve subtle realistic Kirkwood gaps (3:1 and 2:1 resonances)
    if (Math.abs(r - 295.5) < 1.1 || Math.abs(r - 310.5) < 1.2) continue;
    const aNorm = (r - 285) / 34;
    const periodDays = 1160 + aNorm * 980; // ~3.2 yr to ~5.9 yr
    items.push({
      r,
      angle0: rand() * Math.PI * 2,
      omega: (Math.PI * 2) / periodDays,
      size: 0.55 + Math.pow(rand(), 2.6) * 1.15,
      alpha: 0.20 + Math.pow(rand(), 1.4) * 0.45,
    });
  }
  return items;
})();

// Deterministic seeded Kuiper Belt beyond Neptune (r=690), spanning ~30.5 AU to ~52 AU
const KUIPER_BELT: AsteroidParticle[] = (() => {
  let seed = 918273;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const items: AsteroidParticle[] = [];
  for (let i = 0; i < 760; i++) {
    // Classical belt concentrated between r=720 and r=990 with sparse scattered-disc halo out to ~1080
    const isScattered = rand() < 0.14;
    const r = isScattered
      ? 960 + Math.pow(rand(), 1.4) * 125
      : 712 + ((rand() + rand()) * 0.5) * 280;
    const aNorm = (r - 712) / 370;
    const periodDays = (168 + aNorm * 205) * 365.256; // ~168 yr to ~373 yr
    items.push({
      r,
      angle0: rand() * Math.PI * 2,
      omega: (Math.PI * 2) / periodDays,
      size: 0.5 + Math.pow(rand(), 2.8) * 1.1,
      alpha: isScattered
        ? 0.08 + rand() * 0.14
        : 0.12 + Math.pow(rand(), 1.5) * 0.28,
    });
  }
  return items;
})();

// True-scale main asteroid belt (2.15 AU to 3.28 AU) with real Kirkwood gaps
const TRUE_ASTEROID_BELT: AsteroidParticle[] = (() => {
  let seed = 731542;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const items: AsteroidParticle[] = [];
  let attempts = 0;
  while (items.length < 480 && attempts < 2400) {
    attempts++;
    const u = (rand() + rand()) * 0.5;
    const aAU = 2.15 + u * 1.13;
    // Real Kirkwood resonance gaps: 3:1 (2.50 AU), 5:2 (2.82 AU), 7:3 (2.96 AU)
    if (
      Math.abs(aAU - 2.5) < 0.035 ||
      Math.abs(aAU - 2.82) < 0.03 ||
      Math.abs(aAU - 2.96) < 0.025
    ) {
      continue;
    }
    const periodDays = Math.pow(aAU, 1.5) * 365.256;
    items.push({
      r: aAU * TRUE_AU_UNITS,
      angle0: rand() * Math.PI * 2,
      omega: (Math.PI * 2) / periodDays,
      size: 0.6 + Math.pow(rand(), 2.6) * 1.1,
      alpha: 0.22 + Math.pow(rand(), 1.4) * 0.42,
    });
  }
  return items;
})();

// True-scale Kuiper Belt (30.2 AU to 50.0 AU, scattered halo to 56 AU)
const TRUE_KUIPER_BELT: AsteroidParticle[] = (() => {
  let seed = 883921;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const items: AsteroidParticle[] = [];
  for (let i = 0; i < 820; i++) {
    const isScattered = rand() < 0.14;
    const aAU = isScattered
      ? 48 + Math.pow(rand(), 1.4) * 8.5
      : 30.2 + ((rand() + rand()) * 0.5) * 19.8;
    const periodDays = Math.pow(aAU, 1.5) * 365.256;
    items.push({
      r: aAU * TRUE_AU_UNITS,
      angle0: rand() * Math.PI * 2,
      omega: (Math.PI * 2) / periodDays,
      size: 0.55 + Math.pow(rand(), 2.8) * 1.1,
      alpha: isScattered
        ? 0.09 + rand() * 0.14
        : 0.13 + Math.pow(rand(), 1.5) * 0.28,
    });
  }
  return items;
})();

export function computeScene(
  jd: number,
  scaleMode: ScaleMode = 'artistic'
): SceneSnapshot {
  const planets = PLANETS.map((def) => getPlanetState(def, jd, scaleMode));
  const moonsByPlanet = {} as Record<PlanetId, MoonState[]>;
  for (const ps of planets) {
    moonsByPlanet[ps.def.id] = getMoonStates(ps, jd, scaleMode);
  }
  return {
    planets,
    moonsByPlanet,
    halley: getHalleyState(jd, scaleMode),
    jd,
    gmstDeg: getGMSTDeg(jd),
  };
}

export function worldToScreen(
  wx: number,
  wy: number,
  cam: CameraState,
  width: number,
  height: number
): [number, number] {
  const sx = width * 0.5 + (wx - cam.x) * cam.zoom;
  const sy = height * 0.5 - (wy - cam.y) * cam.zoom;
  return [sx, sy];
}

export function screenToWorld(
  sx: number,
  sy: number,
  cam: CameraState,
  width: number,
  height: number
): [number, number] {
  const wx = (sx - width * 0.5) / cam.zoom + cam.x;
  const wy = -(sy - height * 0.5) / cam.zoom + cam.y;
  return [wx, wy];
}

/** Hit-test mouse pointer against Sun, planets, and moons in screen coordinates. */
export function hitTestScene(
  sx: number,
  sy: number,
  scene: SceneSnapshot,
  cam: CameraState,
  width: number,
  height: number,
  opts: Pick<RenderOptions, 'focusedPlanetId' | 'trueMoonSpacing' | 'showHalley' | 'scaleMode'>
): HoveredTarget | null {
  const isTrueScale = opts.scaleMode === 'true';

  // 1. Check moons first (smaller targets)
  for (const ps of scene.planets) {
    const moons = scene.moonsByPlanet[ps.def.id];
    const useTrue =
      isTrueScale || (opts.trueMoonSpacing && opts.focusedPlanetId === ps.def.id);
    for (const m of moons) {
      const mx = ps.worldX + (useTrue ? m.trueOffsetX : m.compactOffsetX);
      const my = ps.worldY + (useTrue ? m.trueOffsetY : m.compactOffsetY);
      const [msx, msy] = worldToScreen(mx, my, cam, width, height);
      const mr = Math.max(8, m.radius * cam.zoom + 4);
      if (Math.hypot(sx - msx, sy - msy) <= mr) {
        return {
          type: 'moon',
          planetId: ps.def.id,
          moonId: m.def.id,
          screenX: msx,
          screenY: msy,
        };
      }
    }
  }

  // 2. Check planets & Pluto
  for (const ps of scene.planets) {
    const [psx, psy] = worldToScreen(ps.worldX, ps.worldY, cam, width, height);
    const pr = Math.max(12, ps.radius * cam.zoom + 3);
    if (Math.hypot(sx - psx, sy - psy) <= pr) {
      return {
        type: 'planet',
        planetId: ps.def.id,
        screenX: psx,
        screenY: psy,
      };
    }
  }

  // 3. Check Halley's Comet
  if (opts.showHalley) {
    const [hsx, hsy] = worldToScreen(
      scene.halley.worldX,
      scene.halley.worldY,
      cam,
      width,
      height
    );
    if (Math.hypot(sx - hsx, sy - hsy) <= 14) {
      return {
        type: 'halley',
        screenX: hsx,
        screenY: hsy,
      };
    }
  }

  // 4. Check Sun
  const [ssx, ssy] = worldToScreen(0, 0, cam, width, height);
  const sunWorldR = isTrueScale ? SUN_TRUE_RADIUS : SUN_ARTISTIC_RADIUS;
  const sr = Math.max(16, sunWorldR * cam.zoom);
  if (Math.hypot(sx - ssx, sy - ssy) <= sr) {
    return {
      type: 'sun',
      screenX: ssx,
      screenY: ssy,
    };
  }

  return null;
}

/** Draw clean monochrome astronomical compass / AU range rings. */
function drawCompass(
  ctx: CanvasRenderingContext2D,
  cam: CameraState,
  w: number,
  h: number,
  p: Palette,
  scaleMode: ScaleMode
) {
  const [cx, cy] = worldToScreen(0, 0, cam, w, h);

  if (scaleMode === 'true') {
    const auRings = [1, 5, 10, 20, 30, 40, 50];
    ctx.save();
    for (const au of auRings) {
      const r = au * TRUE_AU_UNITS * cam.zoom;
      if (r < 28 || r > 22000) continue;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = p.grid;
      ctx.lineWidth = au === 30 || au === 50 ? 0.9 : 0.65;
      ctx.setLineDash([2, 6]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Quiet AU label along +X axis
      const lx = cx + r + 4;
      const ly = cy - 6;
      if (lx > 12 && lx < w - 40 && ly > 56 && ly < h - 56 && r > 55) {
        ctx.font = '400 9.5px "IBM Plex Mono", monospace';
        ctx.fillStyle = p.inkFaint;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${au} AU`, lx, ly);
      }
    }

    // Subtle cardinal crosshair axes through origin
    const maxR = 52 * TRUE_AU_UNITS * cam.zoom;
    if (maxR > 60 && maxR < 35000) {
      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(Math.max(-20, cx - maxR), cy);
      ctx.lineTo(Math.min(w + 20, cx + maxR), cy);
      ctx.moveTo(cx, Math.max(-20, cy - maxR));
      ctx.lineTo(cx, Math.min(h + 20, cy + maxR));
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  const outerR = 745 * cam.zoom;
  if (outerR < 40 || outerR > 16000) return;

  ctx.save();
  ctx.strokeStyle = p.axis;
  ctx.lineWidth = 0.75;

  // Cardinal crosshair lines (0° Vernal Equinox, 90°, 180°, 270°)
  const innerGap = (SUN_ARTISTIC_RADIUS + 26) * cam.zoom;
  const lineEnd = outerR + 18;
  for (let k = 0; k < 4; k++) {
    const ang = k * Math.PI * 0.5;
    const dx = Math.cos(ang);
    const dy = -Math.sin(ang);
    ctx.beginPath();
    ctx.moveTo(cx + dx * innerGap, cy + dy * innerGap);
    ctx.lineTo(cx + dx * lineEnd, cy + dy * lineEnd);
    ctx.stroke();
  }

  // Outer graduated ecliptic circle
  ctx.strokeStyle = p.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.stroke();

  // Inner reference circle
  ctx.beginPath();
  ctx.arc(cx, cy, outerR - 10, 0, Math.PI * 2);
  ctx.stroke();

  // Degree ticks every 5°, medium every 15°, major every 30°
  ctx.strokeStyle = p.axis;
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = deg * DEG;
    const isMajor = deg % 30 === 0;
    const isMed = deg % 15 === 0;
    const len = isMajor ? 11 : isMed ? 7 : 3.5;
    const c = Math.cos(rad);
    const s = -Math.sin(rad);
    ctx.lineWidth = isMajor ? 1.0 : 0.65;
    ctx.beginPath();
    ctx.moveTo(cx + c * (outerR - len), cy + s * (outerR - len));
    ctx.lineTo(cx + c * outerR, cy + s * outerR);
    ctx.stroke();
  }

  // Quiet degree & equinox labels
  if (outerR > 160) {
    ctx.font = '400 10px "IBM Plex Mono", monospace';
    ctx.fillStyle = p.inkMuted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labels: Array<[number, string]> = [
      [0, '0° ♈'],
      [90, '90°'],
      [180, '180°'],
      [270, '270°'],
    ];
    for (const [deg, text] of labels) {
      const rad = deg * DEG;
      const lr = outerR + 28;
      ctx.fillText(text, cx + Math.cos(rad) * lr, cy - Math.sin(rad) * lr);
    }

    if (outerR > 320) {
      ctx.fillStyle = p.inkFaint;
      ctx.font = '400 9px "IBM Plex Mono", monospace';
      for (let deg = 30; deg < 360; deg += 30) {
        if (deg % 90 === 0) continue;
        const rad = deg * DEG;
        const lr = outerR + 22;
        ctx.fillText(`${deg}°`, cx + Math.cos(rad) * lr, cy - Math.sin(rad) * lr);
      }
    }
  }

  ctx.restore();
}

/** Draw clean architectural line-art Sun at origin (supports pinpoint reticle in True Scale). */
function drawSun(
  ctx: CanvasRenderingContext2D,
  cam: CameraState,
  w: number,
  h: number,
  p: Palette,
  theme: ThemeMode,
  scaleMode: ScaleMode,
  isHovered: boolean
) {
  const [sx, sy] = worldToScreen(0, 0, cam, w, h);
  const sunWorldR = scaleMode === 'true' ? SUN_TRUE_RADIUS : SUN_ARTISTIC_RADIUS;
  const r = sunWorldR * cam.zoom;
  const margin = Math.max(80, r * 2.5);
  if (sx + margin < 0 || sx - margin > w || sy + margin < 0 || sy - margin > h) {
    return;
  }

  ctx.save();

  // In True Scale when the Sun is sub-pixel/tiny, render an honest pinpoint + drafting locator
  if (scaleMode === 'true' && r < 4) {
    const rr = isHovered ? 12 : 9;
    ctx.strokeStyle = isHovered ? p.inkStrong : p.crosshair;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(sx, sy, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx - rr - 4, sy);
    ctx.lineTo(sx - rr + 2, sy);
    ctx.moveTo(sx + rr - 2, sy);
    ctx.lineTo(sx + rr + 4, sy);
    ctx.moveTo(sx, sy - rr - 4);
    ctx.lineTo(sx, sy - rr + 2);
    ctx.moveTo(sx, sy + rr - 2);
    ctx.lineTo(sx, sy + rr + 4);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(1.5, r), 0, Math.PI * 2);
    ctx.fillStyle = p.inkStrong;
    ctx.fill();
    ctx.restore();
    return;
  }

  // Concentric hairline corona rings (clean drafting aesthetic — zero blur/glow)
  const ringMults = [1.16, 1.34, 1.56];
  ringMults.forEach((m, i) => {
    if (r * m > 12000) return;
    ctx.beginPath();
    ctx.arc(sx, sy, r * m, 0, Math.PI * 2);
    ctx.strokeStyle =
      theme === 'dark'
        ? `rgba(255,255,255,${0.32 - i * 0.09})`
        : `rgba(15,15,15,${0.28 - i * 0.08})`;
    ctx.lineWidth = i === 0 ? 0.9 : 0.65;
    if (i === 2) ctx.setLineDash([2, 5]);
    else ctx.setLineDash([]);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // Fine radial solar drafting ticks
  if (r > 8 && r < 2400) {
    const tickCount = 36;
    ctx.strokeStyle =
      theme === 'dark' ? 'rgba(255,255,255,0.28)' : 'rgba(15,15,15,0.34)';
    ctx.lineWidth = 0.7;
    for (let i = 0; i < tickCount; i++) {
      const a = (i / tickCount) * Math.PI * 2;
      const isLong = i % 3 === 0;
      const r0 = r * 1.07;
      const r1 = r * (isLong ? 1.46 : 1.24);
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(a) * r0, sy + Math.sin(a) * r0);
      ctx.lineTo(sx + Math.cos(a) * r1, sy + Math.sin(a) * r1);
      ctx.stroke();
    }
  }

  // Sun body
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fillStyle = p.sunFill;
  ctx.fill();
  ctx.strokeStyle = p.sunStroke;
  ctx.lineWidth = theme === 'light' ? 1.5 : isHovered ? 2 : 1.1;
  ctx.stroke();

  // Delicate engraved inner limb ring for archival print quality
  if (r > 12 && r < 4000) {
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.88, 0, Math.PI * 2);
    ctx.strokeStyle =
      theme === 'dark' ? 'rgba(0,0,0,0.12)' : 'rgba(15,15,15,0.14)';
    ctx.lineWidth = 0.75;
    ctx.stroke();
  }

  ctx.restore();
}

/** Draw subtle elliptical planetary orbit paths. */
function drawOrbits(
  ctx: CanvasRenderingContext2D,
  scene: SceneSnapshot,
  cam: CameraState,
  w: number,
  h: number,
  p: Palette,
  opts: RenderOptions
) {
  const cache = opts.scaleMode === 'true' ? orbitCacheTrue : orbitCacheArtistic;
  ctx.save();
  for (const ps of scene.planets) {
    // Skip ultra-distant planet ellipses when deeply zoomed inside a moon system
    if (ps.orbitSemiMajor * cam.zoom > 45000) continue;

    let pts = cache.get(ps.def.id);
    if (!pts) {
      pts = sampleOrbitEllipse(ps, opts.scaleMode === 'true' ? 280 : 200);
      cache.set(ps.def.id, pts);
    }
    const isHighlighted =
      opts.focusedPlanetId === ps.def.id ||
      opts.hoveredTarget?.planetId === ps.def.id;

    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const [sx, sy] = worldToScreen(pts[i][0], pts[i][1], cam, w, h);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.strokeStyle = isHighlighted ? p.orbitActive : p.orbit;
    ctx.lineWidth = isHighlighted ? 1.2 : ps.def.isDwarf ? 0.8 : 0.75;
    if (ps.def.isDwarf) {
      ctx.setLineDash([5, 5]);
    } else {
      ctx.setLineDash([]);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

/** Draw deterministic monochrome main asteroid belt between Mars and Jupiter. */
function drawAsteroidBelt(
  ctx: CanvasRenderingContext2D,
  jd: number,
  cam: CameraState,
  w: number,
  h: number,
  theme: ThemeMode,
  scaleMode: ScaleMode
) {
  const daysSinceJ2000 = jd - 2451545.0;
  const [cx, cy] = worldToScreen(0, 0, cam, w, h);
  const belt = scaleMode === 'true' ? TRUE_ASTEROID_BELT : ASTEROID_BELT;
  const innerWorld = scaleMode === 'true' ? 2.15 * TRUE_AU_UNITS : 285;
  const outerWorld = scaleMode === 'true' ? 3.28 * TRUE_AU_UNITS : 319;

  // Subtle belt envelope check (skip huge arcs at extreme zoom)
  const innerScreen = innerWorld * cam.zoom;
  const outerScreen = outerWorld * cam.zoom;
  if (
    outerScreen < 14 ||
    outerScreen > 24000 ||
    cx + outerScreen < -20 ||
    cx - outerScreen > w + 20 ||
    cy + outerScreen < -20 ||
    cy - outerScreen > h + 20
  ) {
    return;
  }

  ctx.save();

  // Whisper-thin faint guide boundary hairlines for the main belt
  if (innerScreen > 48 && outerScreen < 12000) {
    ctx.strokeStyle =
      theme === 'dark' ? 'rgba(255,255,255,0.045)' : 'rgba(15,15,15,0.05)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.arc(cx, cy, innerScreen, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, outerScreen, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Individual micro-stipple asteroids drifting with real differential Keplerian speed
  const sizeScale =
    scaleMode === 'true'
      ? Math.min(1.4, Math.max(0.8, 0.9 + Math.log10(Math.max(1, cam.zoom * 2)) * 0.25))
      : Math.min(1.45, Math.max(0.75, cam.zoom * 1.1));
  for (let i = 0; i < belt.length; i++) {
    const a = belt[i];
    const theta = a.angle0 + a.omega * daysSinceJ2000;
    const sx = cx + Math.cos(theta) * a.r * cam.zoom;
    const sy = cy - Math.sin(theta) * a.r * cam.zoom;
    if (sx < -4 || sx > w + 4 || sy < -4 || sy > h + 4) continue;

    ctx.fillStyle =
      theme === 'dark'
        ? `rgba(255,255,255,${a.alpha})`
        : `rgba(15,15,15,${a.alpha * 0.85})`;
    const d = a.size * sizeScale;
    ctx.fillRect(sx - d * 0.5, sy - d * 0.5, d, d);
  }

  ctx.restore();
}

/** Draw distant monochrome Kuiper Belt beyond Neptune (~30.5–52 AU). */
function drawKuiperBelt(
  ctx: CanvasRenderingContext2D,
  jd: number,
  cam: CameraState,
  w: number,
  h: number,
  p: Palette,
  theme: ThemeMode,
  showLabels: boolean,
  scaleMode: ScaleMode
) {
  const daysSinceJ2000 = jd - 2451545.0;
  const [cx, cy] = worldToScreen(0, 0, cam, w, h);
  const belt = scaleMode === 'true' ? TRUE_KUIPER_BELT : KUIPER_BELT;
  const innerWorld = scaleMode === 'true' ? 30.2 * TRUE_AU_UNITS : 712;
  const outerWorld = scaleMode === 'true' ? 50.0 * TRUE_AU_UNITS : 995;

  const innerScreen = innerWorld * cam.zoom;
  const outerScreen = outerWorld * cam.zoom;
  if (outerScreen < 30 || outerScreen > 35000) return;

  ctx.save();

  // Whisper-thin dashed outer/inner guide circles framing the icy classical belt
  if (innerScreen > 100 && outerScreen < 16000) {
    ctx.strokeStyle =
      theme === 'dark' ? 'rgba(255,255,255,0.045)' : 'rgba(15,15,15,0.05)';
    ctx.lineWidth = 0.65;
    ctx.setLineDash([2, 8]);
    ctx.beginPath();
    ctx.arc(cx, cy, innerScreen, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, outerScreen, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Individual icy micro-stipple objects drifting slowly with Keplerian differential speed
  const sizeScale =
    scaleMode === 'true'
      ? Math.min(1.45, Math.max(0.8, 0.9))
      : Math.min(1.5, Math.max(0.75, cam.zoom * 1.15));
  for (let i = 0; i < belt.length; i++) {
    const a = belt[i];
    const theta = a.angle0 + a.omega * daysSinceJ2000;
    const sx = cx + Math.cos(theta) * a.r * cam.zoom;
    const sy = cy - Math.sin(theta) * a.r * cam.zoom;
    if (sx < -4 || sx > w + 4 || sy < -4 || sy > h + 4) continue;

    ctx.fillStyle =
      theme === 'dark'
        ? `rgba(255,255,255,${a.alpha})`
        : `rgba(15,15,15,${a.alpha * 0.85})`;
    const d = a.size * sizeScale;
    ctx.fillRect(sx - d * 0.5, sy - d * 0.5, d, d);
  }

  // Quiet outer region label in overview view
  const labelWorldY = scaleMode === 'true' ? -41 * TRUE_AU_UNITS : -860;
  if (showLabels && (scaleMode === 'true' ? cam.zoom < 0.25 : cam.zoom < 0.72)) {
    const [lx, ly] = worldToScreen(0, labelWorldY, cam, w, h);
    if (ly > 40 && ly < h - 40) {
      drawLabel(ctx, 'Kuiper Belt', lx, ly, p, 'secondary', 'center');
    }
  }

  ctx.restore();
}

/** Draw Halley's Comet retrograde dashed orbit, direction chevron, coma, and anti-solar tail. */
function drawHalleyComet(
  ctx: CanvasRenderingContext2D,
  scene: SceneSnapshot,
  cam: CameraState,
  w: number,
  h: number,
  p: Palette,
  theme: ThemeMode,
  showOrbits: boolean,
  showLabels: boolean,
  isFocused: boolean,
  isHovered: boolean,
  scaleMode: ScaleMode
) {
  const { halley } = scene;
  const active = isFocused || isHovered;
  const orbitPts = scaleMode === 'true' ? halleyOrbitTrue : halleyOrbitArtistic;

  // 1. Halley's sweeping retrograde orbit ellipse (skip huge offscreen ellipses at deep zoom)
  const ellipseSpanPx = (scaleMode === 'true' ? 3500 : 750) * cam.zoom;
  if ((showOrbits || active) && ellipseSpanPx < 45000) {
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < orbitPts.length; i++) {
      const [sx, sy] = worldToScreen(
        orbitPts[i][0],
        orbitPts[i][1],
        cam,
        w,
        h
      );
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.strokeStyle = active
      ? p.orbitActive
      : theme === 'dark'
        ? 'rgba(255,255,255,0.20)'
        : 'rgba(15,15,15,0.22)';
    ctx.lineWidth = active ? 1.15 : 0.7;
    ctx.setLineDash([2, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Small retrograde direction arrow on the ellipse curve (near inbound/outbound limb)
    const idx = Math.floor(orbitPts.length * 0.28);
    const p0 = orbitPts[idx];
    const p1 = orbitPts[idx + 2];
    const [x0, y0] = worldToScreen(p0[0], p0[1], cam, w, h);
    const [x1, y1] = worldToScreen(p1[0], p1[1], cam, w, h);
    if (x0 > 0 && x0 < w && y0 > 0 && y0 < h) {
      const ang = Math.atan2(y1 - y0, x1 - x0);
      const len = 5;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 - Math.cos(ang - 0.45) * len, y0 - Math.sin(ang - 0.45) * len);
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 - Math.cos(ang + 0.45) * len, y0 - Math.sin(ang + 0.45) * len);
      ctx.strokeStyle = active ? p.inkStrong : p.inkMuted;
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Comet nucleus, coma, and tail trailing smoothly behind along its retrograde orbit
  const [hsx, hsy] = worldToScreen(halley.worldX, halley.worldY, cam, w, h);
  if (hsx < -160 || hsx > w + 160 || hsy < -160 || hsy > h + 160) return;

  // Tail length scales with solar proximity (subtle icy trail at 35 AU, sweeping fan near perihelion)
  const targetTailPx =
    (28 + halley.activity * 115) * Math.min(1.5, Math.max(0.75, cam.zoom * 1.15));
  const comaR = Math.max(
    3.2,
    (3.2 + halley.activity * 4.5) * Math.min(1.8, Math.max(0.8, cam.zoom))
  );

  // Sample exact past points behind Halley along its retrograde ellipse until arc length hits targetTailPx
  const spine: Array<[number, number]> = [[hsx, hsy]];
  let accumLen = 0;
  let stepNu = halley.trueAnomalyRad;
  let prevX = hsx;
  let prevY = hsy;
  const maxSteps = 28;
  for (let i = 0; i < maxSteps && accumLen < targetTailPx; i++) {
    // Adaptive angular step so arc length stays balanced at both perihelion and aphelion
    const [wx0, wy0] = halleyPointAtNu(stepNu, scaleMode);
    const rDist = Math.hypot(wx0, wy0) || 1;
    const dNu = Math.min(0.08, Math.max(0.008, (6 / Math.max(0.03, cam.zoom)) / rDist));
    stepNu -= dNu;
    const [wx1, wy1] = halleyPointAtNu(stepNu, scaleMode);
    const [sx1, sy1] = worldToScreen(wx1, wy1, cam, w, h);
    const seg = Math.hypot(sx1 - prevX, sy1 - prevY);
    if (accumLen + seg >= targetTailPx && seg > 0.001) {
      const f = (targetTailPx - accumLen) / seg;
      spine.push([prevX + (sx1 - prevX) * f, prevY + (sy1 - prevY) * f]);
      accumLen = targetTailPx;
      break;
    }
    spine.push([sx1, sy1]);
    accumLen += seg;
    prevX = sx1;
    prevY = sy1;
  }

  const endPt = spine[spine.length - 1];

  ctx.save();

  // Build tapering curved ribbon along the trailing orbital spine
  if (spine.length >= 2) {
    const leftEdge: Array<[number, number]> = [];
    const rightEdge: Array<[number, number]> = [];
    for (let i = 0; i < spine.length; i++) {
      const frac = i / (spine.length - 1);
      const curr = spine[i];
      const next = spine[Math.min(spine.length - 1, i + 1)];
      const prev = spine[Math.max(0, i - 1)];
      const tx = next[0] - prev[0];
      const ty = next[1] - prev[1];
      const tLen = Math.hypot(tx, ty) || 1;
      const nx = -ty / tLen;
      const ny = tx / tLen;
      const halfW = comaR * 0.55 + frac * comaR * (1.25 + halley.activity * 1.45);
      leftEdge.push([curr[0] + nx * halfW, curr[1] + ny * halfW]);
      rightEdge.push([curr[0] - nx * halfW, curr[1] - ny * halfW]);
    }

    const tailGrad = ctx.createLinearGradient(hsx, hsy, endPt[0], endPt[1]);
    if (theme === 'dark') {
      tailGrad.addColorStop(0, `rgba(255,255,255,${0.36 + halley.activity * 0.48})`);
      tailGrad.addColorStop(0.55, `rgba(255,255,255,${0.13 + halley.activity * 0.22})`);
      tailGrad.addColorStop(1, 'rgba(255,255,255,0)');
    } else {
      tailGrad.addColorStop(0, `rgba(15,15,15,${0.32 + halley.activity * 0.46})`);
      tailGrad.addColorStop(0.55, `rgba(15,15,15,${0.11 + halley.activity * 0.20})`);
      tailGrad.addColorStop(1, 'rgba(15,15,15,0)');
    }

    ctx.beginPath();
    ctx.moveTo(leftEdge[0][0], leftEdge[0][1]);
    for (let i = 1; i < leftEdge.length; i++) {
      ctx.lineTo(leftEdge[i][0], leftEdge[i][1]);
    }
    for (let i = rightEdge.length - 1; i >= 0; i--) {
      ctx.lineTo(rightEdge[i][0], rightEdge[i][1]);
    }
    ctx.closePath();
    ctx.fillStyle = tailGrad;
    ctx.fill();

    // Crisp trailing center spine hairline following the orbit behind Halley
    ctx.beginPath();
    ctx.moveTo(spine[0][0], spine[0][1]);
    for (let i = 1; i < spine.length; i++) {
      ctx.lineTo(spine[i][0], spine[i][1]);
    }
    ctx.strokeStyle =
      theme === 'dark'
        ? `rgba(255,255,255,${0.36 + halley.activity * 0.45})`
        : `rgba(15,15,15,${0.36 + halley.activity * 0.45})`;
    ctx.lineWidth = 0.85;
    ctx.stroke();
  }

  // Coma hairline ring
  ctx.beginPath();
  ctx.arc(hsx, hsy, comaR, 0, Math.PI * 2);
  ctx.strokeStyle = active ? p.inkStrong : p.rimStroke;
  ctx.lineWidth = active ? 1.0 : 0.65;
  ctx.stroke();

  // Bright crisp nucleus dot
  ctx.beginPath();
  ctx.arc(hsx, hsy, Math.max(1.8, comaR * 0.36), 0, Math.PI * 2);
  ctx.fillStyle = theme === 'dark' ? '#ffffff' : '#111111';
  ctx.fill();

  ctx.restore();

  // Selection ring when focused or hovered
  if (active) {
    ctx.save();
    ctx.strokeStyle = p.inkStrong;
    ctx.lineWidth = 0.85;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(hsx, hsy, comaR + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Label
  if (showLabels || active) {
    drawLabel(ctx, '1P/Halley', hsx + comaR + 8, hsy, p, 'secondary', 'left');
  }
}

/**
 * Project a geographic [lonDeg, latDeg] point on Earth into top-down ecliptic
 * orthographic coordinates (relative to Earth center, unit sphere radius = 1).
 */
function projectEarthPoint(
  lonDeg: number,
  latDeg: number,
  gmstDeg: number
): [number, number, number] {
  const lambda = (lonDeg + gmstDeg) * DEG;
  const phi = latDeg * DEG;
  const cosPhi = Math.cos(phi);
  const eqX = cosPhi * Math.cos(lambda);
  const eqY = cosPhi * Math.sin(lambda);
  const eqZ = Math.sin(phi);
  // Rotate around X-axis (Vernal Equinox) into ecliptic frame:
  // North Celestial Pole (0,0,1)_eq -> (0, +sinE, +cosE)_ecl
  const eclX = eqX;
  const eclY = eqY * COS_E + eqZ * SIN_E;
  const eclZ = -eqY * SIN_E + eqZ * COS_E;
  return [eclX, eclY, eclZ];
}

/** Trace a polygon on Earth's visible top hemisphere, clamping limb crossings smoothly. */
function traceEarthPolygon(
  ctx: CanvasRenderingContext2D,
  poly: Array<[number, number]>,
  cx: number,
  cy: number,
  r: number,
  gmstDeg: number
) {
  const proj: Array<[number, number, number]> = poly.map(([lon, lat]) =>
    projectEarthPoint(lon, lat, gmstDeg)
  );

  let anyVisible = false;
  for (let i = 0; i < proj.length; i++) {
    if (proj[i][2] > -0.02) {
      anyVisible = true;
      break;
    }
  }
  if (!anyVisible) return false;

  ctx.beginPath();
  let started = false;

  const pushPt = (x: number, y: number) => {
    const sx = cx + x * r;
    const sy = cy - y * r;
    if (!started) {
      ctx.moveTo(sx, sy);
      started = true;
    } else {
      ctx.lineTo(sx, sy);
    }
  };

  for (let i = 0; i < proj.length; i++) {
    const a = proj[i];
    const b = proj[(i + 1) % proj.length];
    const aVis = a[2] >= 0;
    const bVis = b[2] >= 0;

    if (aVis) {
      pushPt(a[0], a[1]);
    } else {
      const len = Math.hypot(a[0], a[1]) || 1;
      pushPt(a[0] / len, a[1] / len);
    }

    // Interpolate exact limb crossing if visibility toggles
    if (aVis !== bVis) {
      const t = a[2] / (a[2] - b[2]);
      const mx = a[0] + (b[0] - a[0]) * t;
      const my = a[1] + (b[1] - a[1]) * t;
      const len = Math.hypot(mx, my) || 1;
      pushPt(mx / len, my / len);
    } else if (!aVis && !bVis) {
      // Smooth arc along unit limb circle when staying on far side
      const angA = Math.atan2(a[1], a[0]);
      const angB = Math.atan2(b[1], b[0]);
      let diff = angB - angA;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const steps = Math.max(1, Math.floor(Math.abs(diff) / 0.14));
      for (let s = 1; s < steps; s++) {
        const ang = angA + (diff * s) / steps;
        pushPt(Math.cos(ang), Math.sin(ang));
      }
    }
  }
  ctx.closePath();
  return true;
}

/** Trace latitude/longitude graticule lines for Earth. */
function drawEarthGraticule(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  gmstDeg: number,
  strokeStyle: string
) {
  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = r > 50 ? 0.65 : 0.45;

  // Parallels: Equator (0°), Tropic of Cancer (23.4°), Arctic Circle (66.6°), 30°, 60°
  const lats = [
    { deg: 0, dashed: false },
    { deg: 23.44, dashed: true },
    { deg: 66.56, dashed: true },
    { deg: 30, dashed: false },
    { deg: 60, dashed: false },
    { deg: -23.44, dashed: true },
  ];

  for (const lat of lats) {
    if (r < 28 && lat.deg !== 0 && lat.deg !== 66.56) continue;
    ctx.setLineDash(lat.dashed ? [2.5, 3.5] : []);
    ctx.beginPath();
    let penDown = false;
    for (let lon = 0; lon <= 360; lon += 4) {
      const [ex, ey, ez] = projectEarthPoint(lon, lat.deg, gmstDeg);
      if (ez >= 0) {
        const sx = cx + ex * r;
        const sy = cy - ey * r;
        if (!penDown) {
          ctx.moveTo(sx, sy);
          penDown = true;
        } else {
          ctx.lineTo(sx, sy);
        }
      } else {
        penDown = false;
      }
    }
    ctx.stroke();
  }

  // Meridians every 30° (every 60° when small)
  ctx.setLineDash([]);
  const step = r > 45 ? 30 : 60;
  for (let lon = 0; lon < 360; lon += step) {
    ctx.beginPath();
    let penDown = false;
    for (let lat = -90; lat <= 90; lat += 4) {
      const [ex, ey, ez] = projectEarthPoint(lon, lat, gmstDeg);
      if (ez >= 0) {
        const sx = cx + ex * r;
        const sy = cy - ey * r;
        if (!penDown) {
          ctx.moveTo(sx, sy);
          penDown = true;
        } else {
          ctx.lineTo(sx, sy);
        }
      } else {
        penDown = false;
      }
    }
    ctx.stroke();
  }

  ctx.restore();
}

/** Render Earth with real-time orthographic continents, axial tilt, and crisp day/night terminator. */
function drawEarth(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  sunAngleScreen: number,
  gmstDeg: number,
  p: Palette,
  showGraticule: boolean
) {
  ctx.save();

  // Base clipping disc
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  // --- 1. NIGHT HEMISPHERE (full circle base) ---
  ctx.fillStyle = p.darkFill;
  ctx.fillRect(cx - r - 1, cy - r - 1, r * 2 + 2, r * 2 + 2);

  if (showGraticule && r > 18) {
    drawEarthGraticule(ctx, cx, cy, r, gmstDeg, p.earthGratDark);
  }

  // Faint continents on night side so geography remains traceable around the terminator
  ctx.fillStyle = p.earthLandDark;
  ctx.strokeStyle = p.earthCoastDark;
  ctx.lineWidth = r > 60 ? 0.85 : r > 22 ? 0.65 : 0.45;
  ctx.lineJoin = 'round';
  for (const poly of EARTH_CONTINENTS) {
    if (traceEarthPolygon(ctx, poly, cx, cy, r, gmstDeg)) {
      ctx.fill();
      ctx.stroke();
    }
  }

  // --- 2. SUNLIT HEMISPHERE (exact top-down half-disc facing Sun) ---
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r + 0.5, sunAngleScreen - Math.PI * 0.5, sunAngleScreen + Math.PI * 0.5);
  ctx.closePath();
  ctx.clip();

  ctx.fillStyle = p.litFill;
  ctx.fillRect(cx - r - 1, cy - r - 1, r * 2 + 2, r * 2 + 2);

  if (showGraticule && r > 18) {
    drawEarthGraticule(ctx, cx, cy, r, gmstDeg, p.earthGratLit);
  }

  ctx.fillStyle = p.earthLandLit;
  ctx.strokeStyle = p.earthCoastLit;
  ctx.lineWidth = r > 60 ? 0.9 : r > 22 ? 0.55 : 0.3;
  ctx.lineJoin = 'round';
  for (const poly of EARTH_CONTINENTS) {
    if (traceEarthPolygon(ctx, poly, cx, cy, r, gmstDeg)) {
      ctx.fill();
      if (r > 13) ctx.stroke();
    }
  }
  ctx.restore();

  // North Pole crosshair marker when zoomed in
  if (r > 32) {
    const [npx, npy, npz] = projectEarthPoint(0, 90, gmstDeg);
    if (npz > 0) {
      const px = cx + npx * r;
      const py = cy - npy * r;
      const npSunDot =
        npx * Math.cos(sunAngleScreen) - npy * Math.sin(sunAngleScreen);
      ctx.strokeStyle = npSunDot >= 0 ? 'rgba(0,0,0,0.65)' : 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(px - 4, py);
      ctx.lineTo(px + 4, py);
      ctx.moveTo(px, py - 4);
      ctx.lineTo(px, py + 4);
      ctx.stroke();
    }
  }

  // Crisp terminator dividing line
  const tx = -Math.sin(sunAngleScreen) * r;
  const ty = Math.cos(sunAngleScreen) * r;
  ctx.strokeStyle = p.rimStroke;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(cx - tx, cy - ty);
  ctx.lineTo(cx + tx, cy + ty);
  ctx.stroke();

  ctx.restore();

  // Crisp outer rim circle
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = p.rimStroke;
  ctx.lineWidth = r > 40 ? 1.15 : 0.85;
  ctx.stroke();
}

/**
 * Draw Saturn or Uranus rings with exact radii relative to parent planet,
 * real ecliptic pole orientation, AND geometric planet umbra shadow cut out behind planet!
 */
function drawPlanetaryRings(
  ctx: CanvasRenderingContext2D,
  ps: PlanetState,
  cx: number,
  cy: number,
  r: number,
  sunAngleScreen: number,
  p: Palette,
  theme: ThemeMode
) {
  const bands = ps.def.rings;
  if (!bands || bands.length === 0) return;

  // Screen-space ring orientation: note mathematical Y is inverted in canvas
  const nodeScreenRad = -ps.ringNodeRad;
  // Saturn's real axial tilt is 26.7°, so viewed from ecliptic pole cos(26.7°) ≈ 0.893 (nearly open!).
  // Uranus's tilt is 97.77°, so viewed from ecliptic pole it's strongly foreshortened (~0.14–0.32).
  const aspect =
    ps.def.id === 'uranus' ? Math.max(0.28, ps.ringAspect) : Math.max(0.84, ps.ringAspect);

  ctx.save();

  // Compute exact shadow direction (away from Sun) in screen coordinates
  const antiSunX = -Math.cos(sunAngleScreen);
  const antiSunY = -Math.sin(sunAngleScreen);

  // Use an offscreen path with a crisp planet-shadow clipping mask
  const drawBands = (isShadowed: boolean) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(nodeScreenRad);
    ctx.scale(1, aspect);

    for (const b of bands) {
      const rIn = b.innerRp * r;
      const rOut = b.outerRp * r;
      if (rOut - rIn < 0.35) continue;

      ctx.beginPath();
      ctx.arc(0, 0, rOut, 0, Math.PI * 2);
      ctx.arc(0, 0, rIn, 0, Math.PI * 2, true);
      ctx.closePath();

      if (isShadowed) {
        ctx.fillStyle =
          theme === 'dark'
            ? `rgba(255,255,255,${b.density * 0.09})`
            : `rgba(15,15,15,${b.density * 0.14})`;
      } else {
        ctx.fillStyle =
          theme === 'dark'
            ? `rgba(240,240,240,${b.density * 0.56})`
            : `rgba(20,20,20,${b.density * 0.42})`;
      }
      ctx.fill('evenodd');

      // Clean engraving border lines along major ring edges
      if (r > 12 && b.density >= 0.35) {
        ctx.strokeStyle = isShadowed
          ? theme === 'dark'
            ? 'rgba(255,255,255,0.14)'
            : 'rgba(15,15,15,0.16)'
          : theme === 'dark'
            ? 'rgba(255,255,255,0.55)'
            : 'rgba(15,15,15,0.55)';
        ctx.lineWidth = Math.max(0.45, 0.7 / Math.sqrt(Math.max(aspect, 0.3)));
        ctx.beginPath();
        ctx.arc(0, 0, rOut, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, rIn, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  // First draw shadowed ring pass inside planet's cylindrical umbra strip away from Sun
  ctx.save();
  const maxR = bands[bands.length - 1].outerRp * r * 1.4;
  const perpX = -antiSunY;
  const perpY = antiSunX;
  ctx.beginPath();
  ctx.moveTo(cx + perpX * r, cy + perpY * r);
  ctx.lineTo(cx + perpX * r + antiSunX * maxR, cy + perpY * r + antiSunY * maxR);
  ctx.lineTo(cx - perpX * r + antiSunX * maxR, cy - perpY * r + antiSunY * maxR);
  ctx.lineTo(cx - perpX * r, cy - perpY * r);
  ctx.closePath();
  ctx.clip();
  drawBands(true);
  ctx.restore();

  // Then draw fully sunlit ring pass outside planet's umbra strip
  ctx.save();
  const box = maxR * 2;
  ctx.beginPath();
  ctx.rect(cx - box, cy - box, box * 2, box * 2);
  ctx.moveTo(cx + perpX * r, cy + perpY * r);
  ctx.lineTo(cx - perpX * r, cy - perpY * r);
  ctx.lineTo(cx - perpX * r + antiSunX * maxR, cy - perpY * r + antiSunY * maxR);
  ctx.lineTo(cx + perpX * r + antiSunX * maxR, cy + perpY * r + antiSunY * maxR);
  ctx.closePath();
  ctx.clip('evenodd');
  drawBands(false);
  ctx.restore();

  ctx.restore();

  // Quiet Cassini division shadow outline on crisp dark/light print
  if (ps.def.id === 'saturn' && r > 45) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(nodeScreenRad);
    ctx.scale(1, aspect);
    ctx.beginPath();
    ctx.arc(0, 0, 1.988 * r, 0, Math.PI * 2);
    ctx.strokeStyle = p.bg;
    ctx.lineWidth = Math.max(0.8, 0.045 * r);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Draw subtle artistic monochrome surface linework for Mercury, Venus, Mars,
 * Jupiter, Saturn, Uranus, and Neptune, respecting day/night solar terminator.
 */
function drawStylizedPlanet(
  ctx: CanvasRenderingContext2D,
  ps: PlanetState,
  cx: number,
  cy: number,
  r: number,
  sunAngleScreen: number,
  p: Palette,
  theme: ThemeMode
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  // 1. Night hemisphere base
  ctx.fillStyle = p.darkFill;
  ctx.fillRect(cx - r - 1, cy - r - 1, r * 2 + 2, r * 2 + 2);

  // Subtle surface detail helper (drawn both on lit & dark side with inverted contrast)
  const drawFeatures = (onLit: boolean) => {
    const stroke = onLit
      ? theme === 'dark'
        ? 'rgba(0,0,0,0.42)'
        : 'rgba(15,15,15,0.45)'
      : 'rgba(255,255,255,0.16)';
    const fill = onLit
      ? theme === 'dark'
        ? 'rgba(0,0,0,0.22)'
        : 'rgba(15,15,15,0.22)'
      : 'rgba(255,255,255,0.08)';

    ctx.save();
    ctx.translate(cx, cy);
    // Rotate slowly with real planetary sidereal rotation (scaled subtly for polar look)
    ctx.rotate(-ps.rotationRad * 0.45);
    ctx.strokeStyle = stroke;
    ctx.fillStyle = fill;
    ctx.lineWidth = r > 40 ? 1.1 : 0.7;

    if (ps.def.id === 'jupiter') {
      // Concentric polar zonal atmospheric bands + Great Red Spot contour
      const bandRadii = [0.22, 0.36, 0.50, 0.64, 0.77, 0.89];
      for (let i = 0; i < bandRadii.length; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, r * bandRadii[i], 0, Math.PI * 2);
        ctx.lineWidth = r > 40 ? (i % 2 === 0 ? 1.5 : 0.8) : 0.65;
        ctx.stroke();
      }
      // Subtle Great Red Spot (oval contour rotating with Jupiter)
      ctx.beginPath();
      ctx.ellipse(r * 0.68, r * 0.14, r * 0.085, r * 0.14, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (ps.def.id === 'saturn') {
      const bandRadii = [0.28, 0.46, 0.64, 0.80, 0.92];
      for (const f of bandRadii) {
        ctx.beginPath();
        ctx.arc(0, 0, r * f, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Iconic north polar hexagon contour
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const hx = Math.cos(a) * r * 0.19;
        const hy = Math.sin(a) * r * 0.19;
        if (k === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.stroke();
    } else if (ps.def.id === 'mars') {
      // Subtle dark basaltic albedo markings + North Polar Ice Cap
      ctx.beginPath();
      ctx.arc(r * 0.18, r * 0.28, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-r * 0.35, -r * 0.12, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      // North polar cap ring
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.20, 0, Math.PI * 2);
      ctx.fillStyle = onLit ? '#ffffff' : 'rgba(255,255,255,0.22)';
      ctx.fill();
      ctx.stroke();
    } else if (ps.def.id === 'venus') {
      // Sweeping retrograde atmospheric cloud spirals
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.35 + k * 0.22), k * 1.1, k * 1.1 + Math.PI * 1.35);
        ctx.stroke();
      }
    } else if (ps.def.id === 'mercury') {
      // Subtle engraved crater circles
      const craters: Array<[number, number, number]> = [
        [-0.3, -0.25, 0.18],
        [0.32, 0.22, 0.15],
        [-0.1, 0.42, 0.12],
        [0.24, -0.42, 0.11],
      ];
      for (const [cxF, cyF, crF] of craters) {
        ctx.beginPath();
        ctx.arc(r * cxF, r * cyF, r * crF, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (ps.def.id === 'uranus') {
      // Soft faint polar banding
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
      ctx.stroke();
    } else if (ps.def.id === 'neptune') {
      const bandRadii = [0.35, 0.62, 0.84];
      for (const f of bandRadii) {
        ctx.beginPath();
        ctx.arc(0, 0, r * f, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(-r * 0.45, r * 0.18, r * 0.14, r * 0.08, 0.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (ps.def.id === 'pluto') {
      // Subtle Tombaugh Regio heart-shaped nitrogen plain contour
      ctx.beginPath();
      ctx.ellipse(r * 0.14, r * 0.08, r * 0.24, r * 0.28, -0.35, 0, Math.PI * 2);
      ctx.ellipse(-r * 0.08, r * 0.12, r * 0.16, r * 0.22, 0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-r * 0.28, -r * 0.28, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  drawFeatures(false);

  // 2. Lit hemisphere facing Sun
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r + 0.5, sunAngleScreen - Math.PI * 0.5, sunAngleScreen + Math.PI * 0.5);
  ctx.closePath();
  ctx.clip();

  ctx.fillStyle = p.litFill;
  ctx.fillRect(cx - r - 1, cy - r - 1, r * 2 + 2, r * 2 + 2);
  drawFeatures(true);
  ctx.restore();

  ctx.restore();

  // Crisp outer rim circle
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = p.rimStroke;
  ctx.lineWidth = r > 40 ? 1.15 : 0.85;
  ctx.stroke();
}

/** Draw a crisp moon lit from the exact Sun direction, strictly to scale with its parent planet. */
function drawMoon(
  ctx: CanvasRenderingContext2D,
  m: MoonState,
  msx: number,
  msy: number,
  moonScreenR: number,
  p: Palette,
  theme: ThemeMode,
  showReticle: boolean,
  isHovered: boolean
) {
  const sunAngleScreen = Math.atan2(-m.sunDirY, m.sunDirX);

  // Draw crisp locator reticle when moon is truly sub-pixel/tiny at current zoom
  // so it remains honestly to scale while still discoverable!
  if ((showReticle && moonScreenR < 2.6) || isHovered) {
    const rr = Math.max(5.5, moonScreenR + 4.5);
    ctx.save();
    ctx.strokeStyle = isHovered ? p.inkStrong : p.crosshair;
    ctx.lineWidth = isHovered ? 1.0 : 0.65;
    ctx.beginPath();
    ctx.moveTo(msx - rr, msy);
    ctx.lineTo(msx - rr + 2.5, msy);
    ctx.moveTo(msx + rr - 2.5, msy);
    ctx.lineTo(msx + rr, msy);
    ctx.moveTo(msx, msy - rr);
    ctx.lineTo(msx, msy - rr + 2.5);
    ctx.moveTo(msx, msy + rr - 2.5);
    ctx.lineTo(msx, msy + rr);
    ctx.stroke();
    ctx.restore();
  }

  // Ensure at least a razor-sharp 0.6px speck so real-scale tiny moons (Phobos/Mimas) exist visually
  const drawR = Math.max(0.65, moonScreenR);

  ctx.save();
  if (drawR < 1.3) {
    // Sub-pixel scale moon: render clean bright ink/white dot
    ctx.beginPath();
    ctx.arc(msx, msy, drawR, 0, Math.PI * 2);
    ctx.fillStyle = p.inkStrong;
    ctx.fill();
  } else {
    // Lit & dark hemispheres oriented strictly toward the Sun!
    ctx.beginPath();
    ctx.arc(msx, msy, drawR, 0, Math.PI * 2);
    ctx.fillStyle = p.darkFill;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(
      msx,
      msy,
      drawR,
      sunAngleScreen - Math.PI * 0.5,
      sunAngleScreen + Math.PI * 0.5
    );
    ctx.closePath();
    ctx.fillStyle = p.litFill;
    ctx.fill();

    // Subtle lunar mare shading on Earth's Moon when zoomed in
    if (m.def.id === 'moon' && drawR > 7) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(msx, msy, drawR, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle =
        theme === 'dark' ? 'rgba(0,0,0,0.22)' : 'rgba(15,15,15,0.20)';
      ctx.beginPath();
      ctx.arc(msx - drawR * 0.25, msy - drawR * 0.12, drawR * 0.28, 0, Math.PI * 2);
      ctx.arc(msx + drawR * 0.22, msy + drawR * 0.18, drawR * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Crisp rim outline
    ctx.beginPath();
    ctx.arc(msx, msy, drawR, 0, Math.PI * 2);
    ctx.strokeStyle = isHovered ? p.inkStrong : p.rimStroke;
    ctx.lineWidth = isHovered ? 1.1 : 0.7;
    ctx.stroke();
  }
  ctx.restore();
}

/** Draw moon orbit ring + tiny directional chevron for retrograde Triton. */
function drawMoonOrbitRing(
  ctx: CanvasRenderingContext2D,
  ps: PlanetState,
  m: MoonState,
  psx: number,
  psy: number,
  cam: CameraState,
  p: Palette,
  useTrueSpacing: boolean
) {
  const orbitR = (useTrueSpacing ? m.trueOrbitR : m.compactOrbitR) * cam.zoom;
  if (orbitR < 8) return;

  const isUranus = ps.def.id === 'uranus';
  const nodeScreenRad = isUranus ? -ps.ringNodeRad : 0;
  const aspect = isUranus ? Math.max(0.28, ps.ringAspect) : 1.0;

  ctx.save();
  ctx.translate(psx, psy);
  ctx.rotate(nodeScreenRad);
  ctx.scale(1, aspect);

  ctx.beginPath();
  ctx.arc(0, 0, orbitR, 0, Math.PI * 2);
  ctx.strokeStyle = m.retrograde ? p.inkMuted : p.moonOrbit;
  ctx.lineWidth = m.retrograde ? 0.85 : 0.65;
  ctx.setLineDash(m.retrograde ? [3, 4] : [1.5, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/** Render a crisp quiet label offset with zero overlap background scrim. */
function drawLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  p: Palette,
  size: 'primary' | 'secondary' = 'primary',
  align: CanvasTextAlign = 'left'
) {
  ctx.save();
  ctx.font =
    size === 'primary'
      ? '500 11px "IBM Plex Sans", sans-serif'
      : '400 9.5px "IBM Plex Mono", monospace';
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';

  const metrics = ctx.measureText(text);
  const padX = 4;
  const h = size === 'primary' ? 14 : 12;
  const bx =
    align === 'center'
      ? x - metrics.width * 0.5 - padX
      : align === 'right'
        ? x - metrics.width - padX
        : x - padX;

  ctx.fillStyle = p.labelBg;
  ctx.fillRect(bx, y - h * 0.5, metrics.width + padX * 2, h);

  ctx.fillStyle = size === 'primary' ? p.ink : p.inkMuted;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** Main entry point: render the entire real-time solar system scene to a Canvas 2D context. */
export function renderSolarSystem(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: SceneSnapshot,
  cam: CameraState,
  opts: RenderOptions
) {
  const p = opts.theme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
  const isTrueScale = opts.scaleMode === 'true';

  // Clear background
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, width, height);

  // Distant Kuiper Belt (drawn beneath compass & orbits for calm visual depth)
  if (opts.showKuiperBelt) {
    drawKuiperBelt(
      ctx,
      scene.jd,
      cam,
      width,
      height,
      p,
      opts.theme,
      opts.showLabels,
      opts.scaleMode
    );
  }

  // Subtle ecliptic degree compass / AU range rings
  if (opts.showCompass) {
    drawCompass(ctx, cam, width, height, p, opts.scaleMode);
  }

  // Planetary orbits (includes Pluto dashed eccentric ellipse)
  if (opts.showOrbits) {
    drawOrbits(ctx, scene, cam, width, height, p, opts);
  }

  // Main asteroid belt between Mars and Jupiter
  if (opts.showAsteroidBelt) {
    drawAsteroidBelt(
      ctx,
      scene.jd,
      cam,
      width,
      height,
      opts.theme,
      opts.scaleMode
    );
  }

  // Sun at heliocentric origin
  drawSun(
    ctx,
    cam,
    width,
    height,
    p,
    opts.theme,
    opts.scaleMode,
    opts.hoveredTarget?.type === 'sun'
  );

  // Halley's Comet (retrograde sweeping ellipse + trailing tail)
  if (opts.showHalley) {
    drawHalleyComet(
      ctx,
      scene,
      cam,
      width,
      height,
      p,
      opts.theme,
      opts.showOrbits,
      opts.showLabels,
      opts.focusedHalley,
      opts.hoveredTarget?.type === 'halley',
      opts.scaleMode
    );
  }

  // Planets + Rings + Moons
  for (const ps of scene.planets) {
    const [psx, psy] = worldToScreen(ps.worldX, ps.worldY, cam, width, height);
    const pr = ps.radius * cam.zoom;
    const isFocused = opts.focusedPlanetId === ps.def.id;
    const moons = scene.moonsByPlanet[ps.def.id];
    const useTrue = isTrueScale || (opts.trueMoonSpacing && isFocused);

    // Quick visibility cull (generous margin for Saturn rings and moon orbits)
    const cullMargin = Math.max(240, pr * 8);
    if (
      psx + cullMargin < 0 ||
      psx - cullMargin > width ||
      psy + cullMargin < 0 ||
      psy - cullMargin > height
    ) {
      continue;
    }

    // Sun angle in screen coords (world Y inverted)
    const sunAngleScreen = Math.atan2(-ps.sunDirY, ps.sunDirX);

    // 1. Moon orbit hairlines
    if (opts.showOrbits || isFocused) {
      for (const m of moons) {
        drawMoonOrbitRing(ctx, ps, m, psx, psy, cam, p, useTrue);
      }
    }

    // In True Scale mode when a planet is sub-pixel, show an honest pinpoint dot + locator crosshair
    if (isTrueScale && pr < 2.2) {
      const rr =
        opts.hoveredTarget?.type === 'planet' &&
        opts.hoveredTarget.planetId === ps.def.id
          ? 9
          : 5.5;
      ctx.save();
      ctx.strokeStyle =
        opts.hoveredTarget?.planetId === ps.def.id ? p.inkStrong : p.crosshair;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.arc(psx, psy, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(psx, psy, Math.max(0.9, pr), 0, Math.PI * 2);
      ctx.fillStyle = p.inkStrong;
      ctx.fill();
      ctx.restore();
    } else {
      // 2. Planetary rings (drawn before planet disc with geometric umbra shadow!)
      if (ps.def.rings) {
        drawPlanetaryRings(ctx, ps, psx, psy, pr, sunAngleScreen, p, opts.theme);
      }

      // 3. Planet disc (Earth gets exact orthographic rotating continents!)
      if (ps.def.id === 'earth') {
        drawEarth(
          ctx,
          psx,
          psy,
          pr,
          sunAngleScreen,
          scene.gmstDeg,
          p,
          opts.showEarthGraticule
        );
      } else {
        drawStylizedPlanet(ctx, ps, psx, psy, pr, sunAngleScreen, p, opts.theme);
      }
    }

    // Selection/hover hairline ring
    if (
      opts.hoveredTarget?.type === 'planet' &&
      opts.hoveredTarget.planetId === ps.def.id &&
      (!isTrueScale || pr >= 2.2)
    ) {
      ctx.save();
      ctx.strokeStyle = p.inkStrong;
      ctx.lineWidth = 0.85;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(psx, psy, pr + 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 4. All major moons (strictly to scale relative to parent planet!)
    for (const m of moons) {
      const mx = ps.worldX + (useTrue ? m.trueOffsetX : m.compactOffsetX);
      const my = ps.worldY + (useTrue ? m.trueOffsetY : m.compactOffsetY);
      const [msx, msy] = worldToScreen(mx, my, cam, width, height);
      const mr = m.radius * cam.zoom;
      const moonOrbitPx = (useTrue ? m.trueOrbitR : m.compactOrbitR) * cam.zoom;
      const isMoonHovered =
        opts.hoveredTarget?.type === 'moon' &&
        opts.hoveredTarget.moonId === m.def.id;

      // Avoid piling 24 sub-pixel moon reticles right on top of a pinpoint planet in True Scale overview
      if (isTrueScale && moonOrbitPx < 10 && !isFocused && !isMoonHovered) {
        continue;
      }

      drawMoon(
        ctx,
        m,
        msx,
        msy,
        mr,
        p,
        opts.theme,
        opts.showMoonReticles,
        isMoonHovered
      );

      // Show moon labels when zoomed in or focused on this planet or hovered
      if (
        (opts.showLabels &&
          ((isFocused && moonOrbitPx > 14) || (!isTrueScale && cam.zoom > 1.35) || (isTrueScale && moonOrbitPx > 32))) ||
        isMoonHovered
      ) {
        const offset = Math.max(7, mr + 5);
        const label = m.retrograde ? `${m.def.name} (R)` : m.def.name;
        drawLabel(ctx, label, msx + offset, msy, p, 'secondary', 'left');
      }
    }

    // 5. Planet label (hidden only if tightly focused right on center)
    if (opts.showLabels && (!isFocused || (isTrueScale ? pr < 36 : cam.zoom < 2.2))) {
      const labelY =
        psy +
        Math.max(
          isTrueScale && pr < 2.2 ? 15 : pr + 16,
          ps.def.id === 'saturn' && pr >= 2.2 ? pr * 2.45 + 10 : pr + 15
        );
      drawLabel(ctx, ps.def.name, psx, labelY, p, 'primary', 'center');
    }
  }

  // Subtle Sun label when zoomed out enough
  const sunWorldR = isTrueScale ? SUN_TRUE_RADIUS : SUN_ARTISTIC_RADIUS;
  const sr = sunWorldR * cam.zoom;
  if (opts.showLabels && sr < 95) {
    const [ssx, ssy] = worldToScreen(0, 0, cam, width, height);
    if (ssx > -100 && ssx < width + 100 && ssy > -100 && ssy < height + 100) {
      drawLabel(
        ctx,
        'Sun',
        ssx,
        ssy + Math.max(22, sr + 28),
        p,
        'secondary',
        'center'
      );
    }
  }
}
