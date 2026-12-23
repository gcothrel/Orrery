import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Contrast,
  Maximize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { InspectionPanel } from './components/InspectionPanel';
import { HalleyPanel } from './components/HalleyPanel';
import { PWAInstallButton } from './components/PWAInstallButton';
import {
  KM_PER_AU,
  PLANETS,
  SUN_TRUE_RADIUS,
  TOTAL_MAJOR_MOONS,
  TRUE_AU_UNITS,
  dateToJD,
  formatUTCDateTime,
  type PlanetId,
  type ScaleMode,
} from './data/ephemeris';
import {
  computeScene,
  hitTestScene,
  renderSolarSystem,
  screenToWorld,
  type CameraState,
  type HoveredTarget,
  type SceneSnapshot,
  type ThemeMode,
} from './renderer/drawSolarSystem';

interface SpeedPreset {
  id: string;
  label: string;
  /** Simulation seconds elapsed per real wall-clock second */
  rate: number;
}

const SPEED_PRESETS: SpeedPreset[] = [
  { id: 'live', label: 'Live', rate: 1 },
  { id: '1h', label: '1h/s', rate: 3600 },
  { id: '1d', label: '1d/s', rate: 86400 },
  { id: '1w', label: '1w/s', rate: 604800 },
  { id: '1mo', label: '1mo/s', rate: 2592000 },
];

const OVERVIEW_WORLD_RADIUS = 825;
const TRUE_OVERVIEW_WORLD_RADIUS = 38 * TRUE_AU_UNITS; // Frame Neptune & Pluto cleanly inside Kuiper Belt

function getZoomBounds(scaleMode: ScaleMode): [number, number] {
  return scaleMode === 'true' ? [0.025, 6_000_000] : [0.12, 40];
}

function computeOverviewZoom(
  width: number,
  height: number,
  scaleMode: ScaleMode
): number {
  const minDim = Math.min(width, height);
  const worldR =
    scaleMode === 'true' ? TRUE_OVERVIEW_WORLD_RADIUS : OVERVIEW_WORLD_RADIUS;
  const minBound = scaleMode === 'true' ? 0.03 : 0.18;
  return Math.max(minBound, (minDim * 0.455) / worldR);
}

function computeFocusZoom(
  planetId: PlanetId,
  width: number,
  height: number,
  scaleMode: ScaleMode
): number {
  const planet = PLANETS.find((p) => p.id === planetId);
  if (!planet) return 1.5;
  const panelWidth = width >= 640 ? 320 : 0;
  const availW = Math.max(240, width - panelWidth);
  const availH = Math.max(240, height - 110);
  const minDim = Math.min(availW, availH);

  if (scaleMode === 'true') {
    // Frame the planet body comfortably at its exact physical radius!
    const trueR = (planet.equatorialRadiusKm / KM_PER_AU) * TRUE_AU_UNITS;
    const spanMult = planetId === 'saturn' ? 3.2 : planetId === 'earth' ? 2.6 : 2.8;
    const z = (minDim * 0.30) / (trueR * spanMult);
    return Math.min(6_000_000, Math.max(100, z));
  }

  // Artistic mode: frame planet + all its major moons generously in view
  let spanRp = 3.2;
  if (planetId === 'earth') spanRp = 3.1;
  else if (planetId === 'mars') spanRp = 2.8;
  else if (planetId === 'jupiter') spanRp = 3.1;
  else if (planetId === 'saturn') spanRp = 5.4;
  else if (planetId === 'uranus') spanRp = 4.6;
  else if (planetId === 'neptune') spanRp = 3.0;
  else if (planetId === 'pluto') spanRp = 4.6;

  return Math.min(18, Math.max(1.2, (minDim * 0.42) / (planet.artisticRadius * spanRp)));
}

/** Pick a clean round cartographic scale bar label & pixel width for True Scale mode. */
function computeScaleBar(zoom: number): { label: string; widthPx: number } {
  const targetPx = 110;
  const kmPerWorldUnit = KM_PER_AU / TRUE_AU_UNITS;
  const targetWorld = targetPx / Math.max(0.0001, zoom);
  const targetAU = targetWorld / TRUE_AU_UNITS;

  const pickNice = (val: number): number => {
    const exp = Math.floor(Math.log10(Math.max(1e-12, val)));
    const pow = Math.pow(10, exp);
    const mant = val / pow;
    if (mant < 1.5) return 1 * pow;
    if (mant < 3.5) return 2 * pow;
    if (mant < 7.5) return 5 * pow;
    return 10 * pow;
  };

  if (targetAU >= 0.05) {
    const au = pickNice(targetAU);
    const widthPx = au * TRUE_AU_UNITS * zoom;
    const label = au >= 1 ? `${au} AU` : `${au.toFixed(au < 0.1 ? 2 : 1)} AU`;
    return { label, widthPx };
  }

  const targetKm = targetWorld * kmPerWorldUnit;
  const km = pickNice(targetKm);
  const widthPx = (km / kmPerWorldUnit) * zoom;
  const label =
    km >= 1_000_000
      ? `${(km / 1_000_000).toFixed(km % 1_000_000 === 0 ? 0 : 1)}M km`
      : `${Math.round(km).toLocaleString()} km`;
  return { label, widthPx };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [scaleMode, setScaleMode] = useState<ScaleMode>('artistic');
  const [showOrbits, setShowOrbits] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showCompass, setShowCompass] = useState(true);
  const [showAsteroidBelt, setShowAsteroidBelt] = useState(true);
  const [showKuiperBelt, setShowKuiperBelt] = useState(true);
  const [showHalley, setShowHalley] = useState(true);
  const [showMoonReticles, setShowMoonReticles] = useState(true);
  const [showEarthGraticule, setShowEarthGraticule] = useState(true);
  const [trueMoonSpacing, setTrueMoonSpacing] = useState(false);

  const [speedId, setSpeedId] = useState<string>('live');
  const [isPaused, setIsPaused] = useState(false);
  const [focusedPlanetId, setFocusedPlanetId] = useState<PlanetId | null>(null);
  const [focusedHalley, setFocusedHalley] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [hovered, setHovered] = useState<HoveredTarget | null>(null);
  const [displayZoom, setDisplayZoom] = useState<number>(0.45);

  // Display clock state updated gently (4 Hz for crisp tabular time without React overhead)
  const [displayTimeMs, setDisplayTimeMs] = useState(() => Date.now());
  const [activeScene, setActiveScene] = useState<SceneSnapshot>(() =>
    computeScene(dateToJD(Date.now()), 'artistic')
  );

  // Mutable animation refs (60fps zero-allocation-jitter loop)
  const simTimeRef = useRef<number>(Date.now());
  const lastFrameRef = useRef<number>(performance.now());
  const lastHudSyncRef = useRef<number>(0);
  const cameraRef = useRef<CameraState>({ x: 0, y: 0, zoom: 0.45 });
  const targetCameraRef = useRef<CameraState | null>(null);
  const panOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const sizeRef = useRef<{ width: number; height: number }>({
    width: window.innerWidth,
    height: window.innerHeight,
  });
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(
    new Map()
  );
  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startZoom: number;
    anchorWorldX: number;
    anchorWorldY: number;
    startMidX: number;
    startMidY: number;
  }>({
    active: false,
    startDist: 1,
    startZoom: 1,
    anchorWorldX: 0,
    anchorWorldY: 0,
    startMidX: 0,
    startMidY: 0,
  });
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    pinched: boolean;
    startX: number;
    startY: number;
    camStartX: number;
    camStartY: number;
    panStartX: number;
    panStartY: number;
  }>({
    active: false,
    moved: false,
    pinched: false,
    startX: 0,
    startY: 0,
    camStartX: 0,
    camStartY: 0,
    panStartX: 0,
    panStartY: 0,
  });
  const sceneRef = useRef<SceneSnapshot>(activeScene);

  // Keep latest reactive options readable inside the RAF loop without re-subscribing
  const optsRef = useRef({
    theme,
    scaleMode,
    showOrbits,
    showLabels,
    showCompass,
    showAsteroidBelt,
    showKuiperBelt,
    showHalley,
    showMoonReticles,
    showEarthGraticule,
    trueMoonSpacing,
    focusedPlanetId,
    focusedHalley,
    hoveredTarget: hovered,
    speedRate: 1,
    isPaused,
  });

  const speedPreset = useMemo(
    () => SPEED_PRESETS.find((s) => s.id === speedId) ?? SPEED_PRESETS[0],
    [speedId]
  );

  useEffect(() => {
    optsRef.current = {
      theme,
      scaleMode,
      showOrbits,
      showLabels,
      showCompass,
      showAsteroidBelt,
      showKuiperBelt,
      showHalley,
      showMoonReticles,
      showEarthGraticule,
      trueMoonSpacing,
      focusedPlanetId,
      focusedHalley,
      hoveredTarget: hovered,
      speedRate: speedPreset.rate,
      isPaused,
    };
  }, [
    theme,
    scaleMode,
    showOrbits,
    showLabels,
    showCompass,
    showAsteroidBelt,
    showKuiperBelt,
    showHalley,
    showMoonReticles,
    showEarthGraticule,
    trueMoonSpacing,
    focusedPlanetId,
    focusedHalley,
    hovered,
    speedPreset.rate,
    isPaused,
  ]);

  // Sync Tailwind dark class, body background, and iOS/Android theme-color meta tag
  useEffect(() => {
    const root = document.documentElement;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (theme === 'dark') {
      root.classList.add('dark');
      document.body.style.backgroundColor = '#060606';
      document.body.style.color = '#f2f2f2';
      metaTheme?.setAttribute('content', '#060606');
    } else {
      root.classList.remove('dark');
      document.body.style.backgroundColor = '#f7f6f2';
      document.body.style.color = '#141414';
      metaTheme?.setAttribute('content', '#f7f6f2');
    }
  }, [theme]);

  // Focus a specific planet smoothly
  const focusPlanet = useCallback(
    (planetId: PlanetId | null, overrideScale?: ScaleMode) => {
      const mode = overrideScale ?? optsRef.current.scaleMode;
      setFocusedPlanetId(planetId);
      setFocusedHalley(false);
      setTrueMoonSpacing(mode === 'true');
      panOffsetRef.current = { x: 0, y: 0 };

      const { width, height } = sizeRef.current;
      if (!planetId) {
        targetCameraRef.current = {
          x: 0,
          y: 0,
          zoom: computeOverviewZoom(width, height, mode),
        };
        return;
      }

      const freshScene = computeScene(dateToJD(simTimeRef.current), mode);
      sceneRef.current = freshScene;
      const ps = freshScene.planets.find((p) => p.def.id === planetId);
      if (!ps) return;
      const zoom = computeFocusZoom(planetId, width, height, mode);
      const panelShiftWorld = width >= 640 ? 160 / zoom : 0;
      targetCameraRef.current = {
        x: ps.worldX + panelShiftWorld,
        y: ps.worldY,
        zoom,
      };
    },
    []
  );

  const switchScaleMode = useCallback(
    (nextMode: ScaleMode) => {
      if (nextMode === optsRef.current.scaleMode) return;
      setScaleMode(nextMode);
      optsRef.current.scaleMode = nextMode;
      setHovered(null);
      panOffsetRef.current = { x: 0, y: 0 };

      const { width, height } = sizeRef.current;
      const freshScene = computeScene(dateToJD(simTimeRef.current), nextMode);
      sceneRef.current = freshScene;
      setActiveScene(freshScene);

      if (focusedPlanetId) {
        focusPlanet(focusedPlanetId, nextMode);
      } else {
        const overviewZoom = computeOverviewZoom(width, height, nextMode);
        cameraRef.current = {
          x: focusedHalley && width >= 640 ? (nextMode === 'true' ? 600 : 120) : 0,
          y: 0,
          zoom: overviewZoom,
        };
        targetCameraRef.current = null;
        setDisplayZoom(overviewZoom);
      }
    },
    [focusedPlanetId, focusedHalley, focusPlanet]
  );

  const focusHalley = useCallback(() => {
    const mode = optsRef.current.scaleMode;
    setFocusedPlanetId(null);
    setFocusedHalley(true);
    setLayersOpen(false);
    panOffsetRef.current = { x: 0, y: 0 };
    const { width, height } = sizeRef.current;
    // Frame overview slightly zoomed to showcase Halley's entire sweeping retrograde ellipse
    targetCameraRef.current = {
      x: width >= 640 ? (mode === 'true' ? 600 : 120) : 0,
      y: 0,
      zoom: computeOverviewZoom(width, height, mode) * 0.96,
    };
  }, []);

  const jumpToEpoch = useCallback((ms: number, nextSpeedId: string) => {
    simTimeRef.current = ms;
    setSpeedId(nextSpeedId);
    setIsPaused(false);
    setDisplayTimeMs(ms);
  }, []);

  const focusMoon = useCallback(
    (moonId: string) => {
      if (!focusedPlanetId) return;
      const mode = optsRef.current.scaleMode;
      const ps = sceneRef.current.planets.find(
        (p) => p.def.id === focusedPlanetId
      );
      const ms = sceneRef.current.moonsByPlanet[focusedPlanetId]?.find(
        (m) => m.def.id === moonId
      );
      if (!ps || !ms) return;

      const useTrue = mode === 'true' || trueMoonSpacing;
      const ox = useTrue ? ms.trueOffsetX : ms.compactOffsetX;
      const oy = useTrue ? ms.trueOffsetY : ms.compactOffsetY;
      panOffsetRef.current = { x: ox, y: oy };
      const { width, height } = sizeRef.current;
      const [, maxZoom] = getZoomBounds(mode);
      const minDim = Math.min(width, height);
      const zoom = Math.min(maxZoom, Math.max(cameraRef.current.zoom, (minDim * 0.14) / Math.max(1e-7, ms.radius)));
      const panelShiftWorld = width >= 640 ? 160 / zoom : 0;
      targetCameraRef.current = {
        x: ps.worldX + ox + panelShiftWorld,
        y: ps.worldY + oy,
        zoom,
      };
    },
    [focusedPlanetId, trueMoonSpacing]
  );

  const resetToNow = useCallback(() => {
    simTimeRef.current = Date.now();
    setSpeedId('live');
    setIsPaused(false);
    setDisplayTimeMs(simTimeRef.current);
  }, []);

  const adjustZoom = useCallback((factor: number) => {
    const cam = cameraRef.current;
    const [minZ, maxZ] = getZoomBounds(optsRef.current.scaleMode);
    const nextZoom = Math.min(maxZ, Math.max(minZ, cam.zoom * factor));
    targetCameraRef.current = { x: cam.x, y: cam.y, zoom: nextZoom };
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'Escape' || e.key === '0') {
        focusPlanet(null);
        setLayersOpen(false);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPaused((prev) => !prev);
      } else if (e.key === 'n' || e.key === 'N') {
        resetToNow();
      } else {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < PLANETS.length && e.key >= '1' && e.key <= '9') {
          focusPlanet(PLANETS[idx].id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusPlanet, resetToNow]);

  // Canvas resize + main 60fps real-time RAF loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const handleResize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      sizeRef.current = { width: w, height: h };
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (!optsRef.current.focusedPlanetId && !targetCameraRef.current) {
        cameraRef.current.zoom = computeOverviewZoom(w, h, optsRef.current.scaleMode);
      }
    };

    // Initial sizing and camera framing
    handleResize();
    cameraRef.current = {
      x: 0,
      y: 0,
      zoom: computeOverviewZoom(
        sizeRef.current.width,
        sizeRef.current.height,
        optsRef.current.scaleMode
      ),
    };

    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    let rafId = 0;

    const loop = (now: number) => {
      const dtSec = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;

      const opts = optsRef.current;

      // Advance simulation time
      if (!opts.isPaused) {
        if (opts.speedRate === 1) {
          // Lock accurately to true wall-clock reality in Live mode
          simTimeRef.current = Date.now();
        } else {
          simTimeRef.current += dtSec * opts.speedRate * 1000;
        }
      }

      const jd = dateToJD(simTimeRef.current);
      const scene = computeScene(jd, opts.scaleMode);
      sceneRef.current = scene;

      // Keep focused planet smoothly centered with logarithmic zoom interpolation across 6 orders of magnitude!
      const cam = cameraRef.current;
      if (targetCameraRef.current) {
        const t = targetCameraRef.current;
        if (opts.focusedPlanetId) {
          const fp = scene.planets.find((p) => p.def.id === opts.focusedPlanetId);
          if (fp) {
            const panelShiftWorld = sizeRef.current.width >= 640 ? 160 / t.zoom : 0;
            t.x = fp.worldX + panOffsetRef.current.x + panelShiftWorld;
            t.y = fp.worldY + panOffsetRef.current.y;
          }
        }
        const lerp = 1 - Math.exp(-7.5 * dtSec);
        // Log-space zoom lerp prevents jerking across massive AU-to-km transitions
        const logZ = Math.log(Math.max(1e-6, cam.zoom));
        const logT = Math.log(Math.max(1e-6, t.zoom));
        const nextLogZ = logZ + (logT - logZ) * lerp;
        const zoomingInFast = logT - logZ > 1.2;

        // Track position immediately when diving deep into a tiny true-scale planet so it stays dead center
        const posLerp = zoomingInFast ? 1 - Math.exp(-16 * dtSec) : lerp;
        cam.x += (t.x - cam.x) * posLerp;
        cam.y += (t.y - cam.y) * posLerp;
        cam.zoom = Math.exp(nextLogZ);

        if (
          Math.abs(logT - nextLogZ) < 0.002 &&
          Math.hypot(t.x - cam.x, t.y - cam.y) * cam.zoom < 0.5
        ) {
          cam.x = t.x;
          cam.y = t.y;
          cam.zoom = t.zoom;
          targetCameraRef.current = null;
        }
      } else if (opts.focusedPlanetId && !dragRef.current.active) {
        const fp = scene.planets.find((p) => p.def.id === opts.focusedPlanetId);
        if (fp) {
          const panelShiftWorld = sizeRef.current.width >= 640 ? 160 / cam.zoom : 0;
          cam.x = fp.worldX + panOffsetRef.current.x + panelShiftWorld;
          cam.y = fp.worldY + panOffsetRef.current.y;
        }
      }

      renderSolarSystem(
        ctx,
        sizeRef.current.width,
        sizeRef.current.height,
        scene,
        cam,
        opts
      );

      // Update React HUD readouts at gentle ~4 Hz
      if (now - lastHudSyncRef.current > 240) {
        lastHudSyncRef.current = now;
        setDisplayTimeMs(simTimeRef.current);
        setDisplayZoom(cam.zoom);
        setActiveScene(scene);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // Pointer interactions (single-finger pan, two-finger pinch-zoom, hover hit-test, click/tap to focus)
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    targetCameraRef.current = null;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      const rect = e.currentTarget.getBoundingClientRect();
      const [p1, p2] = Array.from(activePointersRef.current.values());
      const midX = (p1.x + p2.x) * 0.5 - rect.left;
      const midY = (p1.y + p2.y) * 0.5 - rect.top;
      const dist = Math.max(12, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const [ax, ay] = screenToWorld(
        midX,
        midY,
        cameraRef.current,
        rect.width,
        rect.height
      );
      pinchRef.current = {
        active: true,
        startDist: dist,
        startZoom: cameraRef.current.zoom,
        anchorWorldX: ax,
        anchorWorldY: ay,
        startMidX: midX,
        startMidY: midY,
      };
      dragRef.current.moved = true;
      dragRef.current.pinched = true;
      return;
    }

    dragRef.current = {
      active: true,
      moved: false,
      pinched: false,
      startX: e.clientX,
      startY: e.clientY,
      camStartX: cameraRef.current.x,
      camStartY: cameraRef.current.y,
      panStartX: panOffsetRef.current.x,
      panStartY: panOffsetRef.current.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pinchRef.current.active && activePointersRef.current.size >= 2) {
      const [p1, p2] = Array.from(activePointersRef.current.values());
      const midX = (p1.x + p2.x) * 0.5 - rect.left;
      const midY = (p1.y + p2.y) * 0.5 - rect.top;
      const dist = Math.max(12, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const [minZ, maxZ] = getZoomBounds(optsRef.current.scaleMode);
      const nextZoom = Math.min(
        maxZ,
        Math.max(minZ, pinchRef.current.startZoom * (dist / pinchRef.current.startDist))
      );
      const cam = cameraRef.current;
      cam.zoom = nextZoom;

      if (!focusedPlanetId) {
        // Keep the world point initially between fingers pinned under the moving midpoint
        const [wxNow, wyNow] = screenToWorld(midX, midY, cam, rect.width, rect.height);
        cam.x += pinchRef.current.anchorWorldX - wxNow;
        cam.y += pinchRef.current.anchorWorldY - wyNow;
      }
      return;
    }

    if (dragRef.current.active && !dragRef.current.pinched) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 4) {
        dragRef.current.moved = true;
      }
      const z = cameraRef.current.zoom;
      const wxDelta = -dx / z;
      const wyDelta = dy / z;
      cameraRef.current.x = dragRef.current.camStartX + wxDelta;
      cameraRef.current.y = dragRef.current.camStartY + wyDelta;
      if (focusedPlanetId) {
        panOffsetRef.current = {
          x: dragRef.current.panStartX + wxDelta,
          y: dragRef.current.panStartY + wyDelta,
        };
      }
      return;
    }

    if (e.pointerType === 'mouse') {
      const hit = hitTestScene(
        sx,
        sy,
        sceneRef.current,
        cameraRef.current,
        rect.width,
        rect.height,
        { focusedPlanetId, trueMoonSpacing, showHalley, scaleMode }
      );
      setHovered(hit);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer already released
    }

    if (pinchRef.current.active) {
      if (activePointersRef.current.size < 2) {
        pinchRef.current.active = false;
      }
      if (activePointersRef.current.size === 0) {
        dragRef.current.active = false;
        dragRef.current.pinched = false;
      } else {
        // Hand remaining finger back to clean panning without jumping
        const [rem] = Array.from(activePointersRef.current.values());
        dragRef.current.startX = rem.x;
        dragRef.current.startY = rem.y;
        dragRef.current.camStartX = cameraRef.current.x;
        dragRef.current.camStartY = cameraRef.current.y;
        dragRef.current.panStartX = panOffsetRef.current.x;
        dragRef.current.panStartY = panOffsetRef.current.y;
        dragRef.current.pinched = false;
      }
      return;
    }

    if (!dragRef.current.active) return;
    const wasMoved = dragRef.current.moved;
    const wasPinched = dragRef.current.pinched;
    dragRef.current.active = false;
    dragRef.current.pinched = false;

    if (!wasMoved && !wasPinched) {
      const rect = e.currentTarget.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const hit = hitTestScene(
        sx,
        sy,
        sceneRef.current,
        cameraRef.current,
        rect.width,
        rect.height,
        { focusedPlanetId, trueMoonSpacing, showHalley, scaleMode }
      );
      if (hit?.type === 'planet' && hit.planetId) {
        focusPlanet(hit.planetId);
        setLayersOpen(false);
      } else if (hit?.type === 'moon' && hit.planetId && hit.moonId) {
        if (focusedPlanetId !== hit.planetId) {
          focusPlanet(hit.planetId);
        } else {
          focusMoon(hit.moonId);
        }
      } else if (hit?.type === 'halley') {
        focusHalley();
      } else if (hit?.type === 'sun') {
        if (optsRef.current.scaleMode === 'true' && !focusedPlanetId) {
          // Allow zooming in right to the Sun's true physical radius!
          const minDim = Math.min(rect.width, rect.height);
          const sunZoom = (minDim * 0.25) / SUN_TRUE_RADIUS;
          targetCameraRef.current = {
            x: 0,
            y: 0,
            zoom: cameraRef.current.zoom > sunZoom * 0.5 ? computeOverviewZoom(rect.width, rect.height, 'true') : sunZoom,
          };
        } else {
          focusPlanet(null);
        }
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    targetCameraRef.current = null;
    const cam = cameraRef.current;
    const [wxBefore, wyBefore] = screenToWorld(sx, sy, cam, rect.width, rect.height);
    const [minZ, maxZ] = getZoomBounds(optsRef.current.scaleMode);

    const factor = Math.exp(-e.deltaY * 0.0014);
    const nextZoom = Math.min(maxZ, Math.max(minZ, cam.zoom * factor));
    cam.zoom = nextZoom;

    if (!focusedPlanetId) {
      // Zoom smoothly around cursor in overview mode
      const [wxAfter, wyAfter] = screenToWorld(sx, sy, cam, rect.width, rect.height);
      cam.x += wxBefore - wxAfter;
      cam.y += wyBefore - wyAfter;
    }
  };

  const focusedPlanet = useMemo(
    () =>
      focusedPlanetId
        ? activeScene.planets.find((p) => p.def.id === focusedPlanetId) ?? null
        : null,
    [activeScene, focusedPlanetId]
  );

  const focusedMoons = useMemo(
    () =>
      focusedPlanetId ? activeScene.moonsByPlanet[focusedPlanetId] ?? [] : [],
    [activeScene, focusedPlanetId]
  );

  // Build hover tooltip details
  const hoverInfo = useMemo(() => {
    if (!hovered) return null;
    if (hovered.type === 'halley') {
      const c = activeScene.halley;
      return {
        title: "Halley's Comet",
        line1: `${c.distanceAU.toFixed(2)} AU · λ ${c.longitudeDeg.toFixed(1)}°`,
        line2: 'Retrograde · click to inspect & jump to 2061',
      };
    }
    if (hovered.type === 'sun') {
      return {
        title: 'Sun',
        line1: 'Heliocentric origin',
        line2:
          scaleMode === 'true' && !focusedPlanetId
            ? 'Click to toggle true-scale disc zoom'
            : 'Click to reset view',
      };
    }
    if (hovered.type === 'planet' && hovered.planetId) {
      const ps = activeScene.planets.find((p) => p.def.id === hovered.planetId);
      if (!ps) return null;
      const mc = ps.def.moons.length;
      return {
        title: `${ps.def.name} ${ps.def.symbol}`,
        line1: `${ps.distanceAU.toFixed(3)} AU · λ ${ps.longitudeDeg.toFixed(1)}°`,
        line2:
          mc > 0
            ? `${mc} major ${mc === 1 ? 'moon' : 'moons'} · click to inspect`
            : 'Click to inspect',
      };
    }
    if (hovered.type === 'moon' && hovered.planetId && hovered.moonId) {
      const ms = activeScene.moonsByPlanet[hovered.planetId]?.find(
        (m) => m.def.id === hovered.moonId
      );
      if (!ms) return null;
      return {
        title: `${ms.def.name}${ms.retrograde ? ' (R)' : ''}`,
        line1: `${(ms.def.radiusRatio * 100).toFixed(ms.def.radiusRatio < 0.01 ? 2 : 1)}% of ${ms.parent.name} · ${Math.round(ms.phaseFraction * 100)}% lit`,
        line2: `P ${Math.abs(ms.def.periodDays).toFixed(2)} d · ${ms.def.note}`,
      };
    }
    return null;
  }, [hovered, activeScene, scaleMode, focusedPlanetId]);

  const isLiveNow = !isPaused && speedId === 'live';

  return (
    <div
      ref={containerRef}
      className="relative w-screen h-screen overflow-hidden bg-[#f7f6f2] dark:bg-[#060606] text-[#141414] dark:text-[#f0f0f0] select-none"
    >
      {/* Full-bleed high-DPI monochrome solar system canvas */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => setHovered(null)}
        onWheel={handleWheel}
        className={`block w-full h-full touch-none ${
          hovered ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {/* Minimal Top Bar: Brand — Planet jump links — Plate actions */}
      <header className="fixed top-0 inset-x-0 h-[calc(3.5rem+env(safe-area-inset-top,0px))] safe-top safe-x z-30 flex items-center justify-between gap-4 border-b border-black/10 dark:border-white/12 bg-[#f7f6f2]/85 dark:bg-[#060606]/85 backdrop-blur-sm">
        <button
          onClick={() => focusPlanet(null)}
          className="text-sm font-medium tracking-tight text-black dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          Heliocentric Orrery
        </button>

        <nav
          aria-label="Planets"
          className="hidden lg:flex items-center gap-5 text-xs text-black/55 dark:text-white/55"
        >
          {PLANETS.map((p) => {
            const active = focusedPlanetId === p.id;
            return (
              <button
                key={p.id}
                onClick={() => focusPlanet(active ? null : p.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b transition-colors cursor-pointer ${
                  active
                    ? 'text-black border-black dark:text-white dark:border-white font-medium'
                    : 'border-transparent hover:text-black dark:hover:text-white'
                }`}
              >
                {p.name}
              </button>
            );
          })}
          {showHalley && (
            <button
              onClick={() => (focusedHalley ? focusPlanet(null) : focusHalley())}
              className={`whitespace-nowrap shrink-0 py-1 border-b transition-colors cursor-pointer ${
                focusedHalley
                  ? 'text-black border-black dark:text-white dark:border-white font-medium'
                  : 'border-transparent hover:text-black dark:hover:text-white'
              }`}
            >
              Halley
            </button>
          )}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          <button
            onClick={() => setLayersOpen((v) => !v)}
            title="Display layers"
            aria-expanded={layersOpen}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
              layersOpen
                ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                : 'border-black/15 text-black/75 hover:border-black dark:border-white/15 dark:text-white/75 dark:hover:border-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Layers</span>
          </button>
          <button
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            title={theme === 'dark' ? 'Switch to light print plate' : 'Switch to dark plate'}
            className="p-1.5 border border-black/15 text-black/75 hover:border-black dark:border-white/15 dark:text-white/75 dark:hover:border-white transition-colors cursor-pointer"
          >
            <Contrast className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Quiet Layer Options Popover */}
      {layersOpen && (
        <div
          role="dialog"
          aria-label="Display layers"
          className="fixed top-[calc(4rem+env(safe-area-inset-top,0px))] right-5 z-40 w-64 border border-black/15 dark:border-white/18 bg-[#f7f6f2]/95 dark:bg-[#080808]/95 backdrop-blur-sm p-4 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between pb-2 border-b border-black/10 dark:border-white/10">
            <span className="font-medium text-black dark:text-white">Display layers</span>
            <span className="font-mono text-[10px] text-black/45 dark:text-white/45">
              8 planets · Pluto · {TOTAL_MAJOR_MOONS} moons
            </span>
          </div>

          {[
            { label: 'Orbit paths', value: showOrbits, set: setShowOrbits },
            { label: 'Body labels', value: showLabels, set: setShowLabels },
            { label: 'Asteroid belt', value: showAsteroidBelt, set: setShowAsteroidBelt },
            { label: 'Kuiper belt', value: showKuiperBelt, set: setShowKuiperBelt },
            { label: "Halley's Comet", value: showHalley, set: setShowHalley },
            { label: 'Ecliptic compass', value: showCompass, set: setShowCompass },
            {
              label: 'Sub-pixel moon reticles',
              value: showMoonReticles,
              set: setShowMoonReticles,
            },
            {
              label: 'Earth graticule',
              value: showEarthGraticule,
              set: setShowEarthGraticule,
            },
          ].map((item) => (
            <label
              key={item.label}
              className="flex items-center justify-between gap-3 cursor-pointer text-black/80 dark:text-white/80 hover:text-black dark:hover:text-white"
            >
              <span>{item.label}</span>
              <input
                type="checkbox"
                checked={item.value}
                onChange={(e) => item.set(e.target.checked)}
                className="accent-black dark:accent-white w-3.5 h-3.5 cursor-pointer"
              />
            </label>
          ))}

          <div className="pt-2 border-t border-black/10 dark:border-white/10 text-[11px] leading-relaxed text-black/50 dark:text-white/50">
            {scaleMode === 'true'
              ? 'True 1:1 scale for the Sun, all planets, dwarf planet Pluto, moons, and orbits. Sub-pixel bodies use locator reticles until you zoom in.'
              : 'Planets are artistically sized (Jupiter largest). All moons are drawn to exact scale relative to their parent body.'}
          </div>
        </div>
      )}

      {/* Focused Planet Inspection Drawer */}
      {focusedPlanet && (
        <InspectionPanel
          planet={focusedPlanet}
          moons={focusedMoons}
          trueMoonSpacing={scaleMode === 'true' || trueMoonSpacing}
          isTrueScale={scaleMode === 'true'}
          onToggleMoonSpacing={setTrueMoonSpacing}
          onSelectMoon={focusMoon}
          onClose={() => focusPlanet(null)}
        />
      )}

      {/* Focused Halley's Comet Inspection Drawer */}
      {focusedHalley && !focusedPlanet && (
        <HalleyPanel
          comet={activeScene.halley}
          onJumpToMs={jumpToEpoch}
          onResetNow={resetToNow}
          onClose={() => focusPlanet(null)}
        />
      )}

      {/* Quiet Hover Crosshair Readout */}
      {hovered && hoverInfo && !dragRef.current.active && (
        <div
          style={{
            left: Math.min(sizeRef.current.width - 220, Math.max(12, hovered.screenX + 16)),
            top: Math.min(sizeRef.current.height - 110, Math.max(66, hovered.screenY - 12)),
          }}
          className="fixed z-25 pointer-events-none px-3 py-2 border border-black/25 dark:border-white/25 bg-[#f7f6f2]/92 dark:bg-[#060606]/92 backdrop-blur-sm text-xs"
        >
          <div className="font-medium text-black dark:text-white">{hoverInfo.title}</div>
          <div className="mt-0.5 font-mono text-[11px] tabular-nums text-black/75 dark:text-white/75">
            {hoverInfo.line1}
          </div>
          <div className="mt-0.5 text-[10px] text-black/50 dark:text-white/50">
            {hoverInfo.line2}
          </div>
        </div>
      )}

      {/* Live Cartographic Scale Bar (True scale mode) */}
      {scaleMode === 'true' && (
        <div className="fixed left-5 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] z-20 pointer-events-none flex flex-col items-start gap-1">
          <span className="font-mono text-[10px] tabular-nums text-black/75 dark:text-white/75">
            {computeScaleBar(displayZoom).label}
          </span>
          <div
            style={{ width: `${Math.round(computeScaleBar(displayZoom).widthPx)}px` }}
            className="h-1.5 border-x border-b border-black/65 dark:border-white/65"
          />
        </div>
      )}

      {/* Subtle Bottom Time, Scale & Camera Ribbon */}
      <footer className="fixed bottom-0 inset-x-0 h-[calc(3rem+env(safe-area-inset-bottom,0px))] safe-bottom safe-x z-30 flex items-center justify-between gap-2 sm:gap-3 border-t border-black/10 dark:border-white/12 bg-[#f7f6f2]/85 dark:bg-[#060606]/85 backdrop-blur-sm text-xs">
        {/* Real-time UTC clock (compact on phones so controls fit cleanly) */}
        <div className="flex items-center gap-3 min-w-0">
          <span className="sm:hidden font-mono text-[11px] tabular-nums text-black dark:text-white whitespace-nowrap">
            {formatUTCDateTime(displayTimeMs).slice(5, 16)} UTC
          </span>
          <span className="hidden sm:inline font-mono text-xs tabular-nums text-black dark:text-white whitespace-nowrap">
            {formatUTCDateTime(displayTimeMs)}
          </span>
          <span className="hidden lg:inline text-black/35 dark:text-white/35">·</span>
          <span className="hidden lg:inline text-[11px] text-black/55 dark:text-white/55 whitespace-nowrap">
            {isPaused ? 'Paused' : isLiveNow ? 'Real time' : speedPreset.label}
          </span>
        </div>

        {/* Scale, Time & Zoom controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Artistic vs True 1:1 Scale toggle */}
          <div className="flex items-center border border-black/20 dark:border-white/20">
            <button
              onClick={() => switchScaleMode('artistic')}
              title="Artistic sizing (planets enlarged, moons to scale)"
              className={`px-2 py-1 text-[11px] whitespace-nowrap transition-colors cursor-pointer ${
                scaleMode === 'artistic'
                  ? 'bg-black text-white dark:bg-white dark:text-black'
                  : 'text-black/60 hover:text-black dark:text-white/60 dark:hover:text-white'
              }`}
            >
              Artistic
            </button>
            <button
              onClick={() => switchScaleMode('true')}
              title="True 1:1 astronomical scale for all sizes and orbits"
              className={`px-2 py-1 text-[11px] whitespace-nowrap transition-colors cursor-pointer ${
                scaleMode === 'true'
                  ? 'bg-black text-white dark:bg-white dark:text-black'
                  : 'text-black/60 hover:text-black dark:text-white/60 dark:hover:text-white'
              }`}
            >
              True scale
            </button>
          </div>
          <button
            onClick={() => setIsPaused((p) => !p)}
            title={isPaused ? 'Resume (Space)' : 'Pause (Space)'}
            className="p-1.5 border border-black/15 dark:border-white/15 hover:border-black dark:hover:border-white transition-colors cursor-pointer"
          >
            {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
          </button>

          <div className="hidden sm:flex items-center border border-black/15 dark:border-white/15">
            {SPEED_PRESETS.map((preset) => {
              const active = !isPaused && speedId === preset.id;
              return (
                <button
                  key={preset.id}
                  onClick={() => {
                    setSpeedId(preset.id);
                    setIsPaused(false);
                    if (preset.id === 'live') {
                      simTimeRef.current = Date.now();
                    }
                  }}
                  className={`px-2 py-1 text-[11px] font-mono whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-black text-white dark:bg-white dark:text-black'
                      : 'text-black/60 hover:text-black dark:text-white/60 dark:hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <button
            onClick={resetToNow}
            title="Sync to current real time (N)"
            className="flex items-center gap-1 px-2 py-1 text-[11px] border border-black/15 dark:border-white/15 hover:border-black dark:hover:border-white whitespace-nowrap transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Now</span>
          </button>

          <div className="hidden md:flex items-center border border-black/15 dark:border-white/15 ml-1">
            <button
              onClick={() => adjustZoom(1 / 1.45)}
              title="Zoom out"
              className="p-1.5 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              onClick={() => focusPlanet(null)}
              title="Fit full solar system (Esc)"
              className="p-1.5 border-x border-black/15 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
            <button
              onClick={() => adjustZoom(1.45)}
              title="Zoom in"
              className="p-1.5 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile / iPad horizontal planet jump strip when no planet panel covers it */}
      {!focusedPlanet && (
        <div className="lg:hidden fixed top-[calc(3.5rem+env(safe-area-inset-top,0px))] inset-x-0 z-20 flex items-center gap-4 px-5 py-2 overflow-x-auto border-b border-black/10 dark:border-white/10 bg-[#f7f6f2]/80 dark:bg-[#060606]/80 backdrop-blur-sm">
          {PLANETS.map((p) => (
            <button
              key={p.id}
              onClick={() => focusPlanet(p.id)}
              className="text-[11px] whitespace-nowrap shrink-0 text-black/65 dark:text-white/65 hover:text-black dark:hover:text-white cursor-pointer"
            >
              {p.name}
            </button>
          ))}
          {showHalley && (
            <button
              onClick={() => (focusedHalley ? focusPlanet(null) : focusHalley())}
              className={`text-[11px] whitespace-nowrap shrink-0 cursor-pointer ${
                focusedHalley
                  ? 'text-black dark:text-white font-medium underline underline-offset-4'
                  : 'text-black/65 dark:text-white/65 hover:text-black dark:hover:text-white'
              }`}
            >
              Halley
            </button>
          )}
        </div>
      )}
    </div>
  );
}
