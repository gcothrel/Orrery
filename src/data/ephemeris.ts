/**
 * Analytical astronomical ephemeris (J2000.0 epoch).
 *
 * Planetary orbits use NASA/JPL Standish Keplerian elements + secular rates
 * (accurate to ~0.01°–0.5° across 1800–2050 AD).
 * Earth's Moon uses Meeus's simplified perturbation series (~0.3° accuracy).
 * Major moons use real physical radii (for exact moon-to-planet ratios),
 * real semi-major axes in planet radii, real sidereal periods (negative = retrograde),
 * and J2000 epoch mean orbital longitudes (preserving Jupiter's Laplace resonance).
 */

export type ScaleMode = 'artistic' | 'true';

export type PlanetId =
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune'
  | 'pluto';

export interface KeplerElements {
  /** Semi-major axis [AU, AU/century] */
  a: [number, number];
  /** Eccentricity [e, e/century] */
  e: [number, number];
  /** Inclination [deg, deg/century] */
  i: [number, number];
  /** Mean longitude [deg, deg/century] */
  L: [number, number];
  /** Longitude of perihelion [deg, deg/century] */
  wBar: [number, number];
  /** Longitude of ascending node [deg, deg/century] */
  O: [number, number];
}

export interface MoonDef {
  id: string;
  name: string;
  /** Physical mean radius in km */
  radiusKm: number;
  /** Exact radius ratio relative to parent planet equatorial radius */
  radiusRatio: number;
  /** Semi-major axis in km */
  semiMajorKm: number;
  /** Semi-major axis in parent planet equatorial radii */
  semiMajorRp: number;
  /** Sidereal orbital period in Earth days (negative = retrograde) */
  periodDays: number;
  /** Mean orbital longitude at J2000.0 (degrees) */
  L0Deg: number;
  /** Orbital inclination to parent equator (degrees) */
  inclinationDeg: number;
  /** Short physical descriptor */
  note: string;
}

export interface RingBand {
  innerRp: number;
  outerRp: number;
  /** Relative visual opacity (0..1) in monochrome drafting style */
  density: number;
  label?: string;
}

export interface PlanetDef {
  id: PlanetId;
  name: string;
  symbol: string;
  /** Equatorial radius in km (NASA fact sheet convention) */
  equatorialRadiusKm: number;
  /** Artistic radius in system-view world units (not to scale across planets; Jupiter largest) */
  artisticRadius: number;
  /** Artistic circularized base orbit radius in system-view world units */
  artisticOrbitRadius: number;
  /** Orbital eccentricity scale applied subtly to artistic orbit for visual honesty */
  orbitalPeriodDays: number;
  /** Axial tilt in degrees */
  axialTiltDeg: number;
  /** North pole J2000 RA / Dec (degrees) for true top-down projection of rings & continents */
  poleRA: number;
  poleDec: number;
  /** Sidereal rotation period in hours (negative = retrograde) */
  rotationHours: number;
  /** Prime meridian longitude W0 at J2000.0 (degrees) */
  w0Deg: number;
  /** Keplerian orbital elements */
  elements: KeplerElements;
  /** Ring system (Saturn, Uranus) */
  rings?: RingBand[];
  /** Major moons */
  moons: MoonDef[];
  /** Display note */
  classification: string;
  /** True for dwarf planets (dashed orbit styling, accurate counts) */
  isDwarf?: boolean;
}

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const OBLIQUITY_J2000 = 23.4392911 * DEG;

export function normDeg(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

/** Convert JS Date (ms since Unix epoch) to Julian Date (UTC/TT approximation). */
export function dateToJD(ms: number): number {
  return ms / 86400000 + 2440587.5;
}

/** Julian centuries since J2000.0 (JD 2451545.0). */
export function julianCenturies(jd: number): number {
  return (jd - 2451545.0) / 36525.0;
}

/** Greenwich Mean Sidereal Time in degrees (0..360) for a given JD. */
export function getGMSTDeg(jd: number): number {
  const d = jd - 2451545.0;
  const T = d / 36525.0;
  const gmst =
    280.46061837 +
    360.98564736629 * d +
    0.000387933 * T * T -
    (T * T * T) / 38710000.0;
  return normDeg(gmst);
}

/** Convert equatorial unit vector (J2000 RA, Dec in deg) to ecliptic unit vector (x, y, z). */
export function equatorialToEclipticVec(
  raDeg: number,
  decDeg: number
): [number, number, number] {
  const ra = raDeg * DEG;
  const dec = decDeg * DEG;
  const eqX = Math.cos(dec) * Math.cos(ra);
  const eqY = Math.cos(dec) * Math.sin(ra);
  const eqZ = Math.sin(dec);
  const cosE = Math.cos(OBLIQUITY_J2000);
  const sinE = Math.sin(OBLIQUITY_J2000);
  // Rotate around +X (Vernal Equinox) so NCP (0,0,1)_eq -> (0,+sinE,+cosE)_ecl
  return [eqX, eqY * cosE + eqZ * sinE, -eqY * sinE + eqZ * cosE];
}

export const SUN_ARTISTIC_RADIUS = 44;

/** Exact physical constants for 1:1 True Scale mode (1 AU = 100 world units). */
export const KM_PER_AU = 149597870.7;
export const SUN_RADIUS_KM = 695700;
export const TRUE_AU_UNITS = 100;
export const SUN_TRUE_RADIUS = (SUN_RADIUS_KM / KM_PER_AU) * TRUE_AU_UNITS;

export const PLANETS: PlanetDef[] = [
  {
    id: 'mercury',
    name: 'Mercury',
    symbol: '☿',
    equatorialRadiusKm: 2439.7,
    artisticRadius: 9,
    artisticOrbitRadius: 100,
    orbitalPeriodDays: 87.969,
    axialTiltDeg: 0.034,
    poleRA: 281.01,
    poleDec: 61.41,
    rotationHours: 1407.6,
    w0Deg: 329.55,
    classification: 'Terrestrial',
    elements: {
      a: [0.38709927, 0.00000037],
      e: [0.20563593, 0.00001906],
      i: [7.00497902, -0.00594749],
      L: [252.2503235, 149472.67411175],
      wBar: [77.45779628, 0.16047689],
      O: [48.33076593, -0.12534081],
    },
    moons: [],
  },
  {
    id: 'venus',
    name: 'Venus',
    symbol: '♀',
    equatorialRadiusKm: 6051.8,
    artisticRadius: 14,
    artisticOrbitRadius: 144,
    orbitalPeriodDays: 224.701,
    axialTiltDeg: 177.36,
    poleRA: 272.76,
    poleDec: 67.16,
    rotationHours: -5832.5,
    w0Deg: 160.2,
    classification: 'Terrestrial',
    elements: {
      a: [0.72333566, 0.0000039],
      e: [0.00677672, -0.00004107],
      i: [3.39467605, -0.0007889],
      L: [181.9790995, 58517.81538729],
      wBar: [131.60246718, 0.00268329],
      O: [76.67984255, -0.27769418],
    },
    moons: [],
  },
  {
    id: 'earth',
    name: 'Earth',
    symbol: '⊕',
    equatorialRadiusKm: 6378.1,
    artisticRadius: 18.5,
    artisticOrbitRadius: 202,
    orbitalPeriodDays: 365.256,
    axialTiltDeg: 23.439,
    poleRA: 0.0,
    poleDec: 90.0,
    rotationHours: 23.9344696,
    w0Deg: 190.147,
    classification: 'Terrestrial',
    elements: {
      a: [1.00000261, 0.00000562],
      e: [0.01671123, -0.00004392],
      i: [-0.00001531, -0.01294668],
      L: [100.46457166, 35999.37244981],
      wBar: [102.93768193, 0.32327364],
      O: [0.0, 0.0],
    },
    moons: [
      {
        id: 'moon',
        name: 'Moon',
        radiusKm: 1737.4,
        radiusRatio: 1737.4 / 6378.1,
        semiMajorKm: 384400,
        semiMajorRp: 384400 / 6378.1,
        periodDays: 27.321661,
        L0Deg: 218.3164,
        inclinationDeg: 5.145,
        note: 'Natural satellite',
      },
    ],
  },
  {
    id: 'mars',
    name: 'Mars',
    symbol: '♂',
    equatorialRadiusKm: 3396.2,
    artisticRadius: 12.5,
    artisticOrbitRadius: 262,
    orbitalPeriodDays: 686.98,
    axialTiltDeg: 25.19,
    poleRA: 317.68,
    poleDec: 52.89,
    rotationHours: 24.6229,
    w0Deg: 176.63,
    classification: 'Terrestrial',
    elements: {
      a: [1.52371034, 0.00001847],
      e: [0.0933941, 0.00007882],
      i: [1.84969142, -0.00813131],
      L: [-4.55343205, 19140.30268499],
      wBar: [-23.94362959, 0.44441088],
      O: [49.55953891, -0.29257343],
    },
    moons: [
      {
        id: 'phobos',
        name: 'Phobos',
        radiusKm: 11.27,
        radiusRatio: 11.27 / 3396.2,
        semiMajorKm: 9376,
        semiMajorRp: 9376 / 3396.2,
        periodDays: 0.31891023,
        L0Deg: 45.2,
        inclinationDeg: 1.09,
        note: 'Inner captured body',
      },
      {
        id: 'deimos',
        name: 'Deimos',
        radiusKm: 6.2,
        radiusRatio: 6.2 / 3396.2,
        semiMajorKm: 23463,
        semiMajorRp: 23463 / 3396.2,
        periodDays: 1.263,
        L0Deg: 212.8,
        inclinationDeg: 0.93,
        note: 'Outer captured body',
      },
    ],
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    symbol: '♃',
    equatorialRadiusKm: 71492,
    artisticRadius: 37,
    artisticOrbitRadius: 356,
    orbitalPeriodDays: 4332.59,
    axialTiltDeg: 3.13,
    poleRA: 268.06,
    poleDec: 64.5,
    rotationHours: 9.925,
    w0Deg: 284.95,
    classification: 'Gas Giant',
    elements: {
      a: [5.202887, -0.00011607],
      e: [0.04838624, -0.00013253],
      i: [1.30439695, -0.00183714],
      L: [34.39644051, 3034.74612775],
      wBar: [14.72847983, 0.21252668],
      O: [100.47390909, 0.20469106],
    },
    moons: [
      {
        id: 'io',
        name: 'Io',
        radiusKm: 1821.6,
        radiusRatio: 1821.6 / 71492,
        semiMajorKm: 421700,
        semiMajorRp: 421700 / 71492,
        periodDays: 1.769137786,
        L0Deg: 200.39,
        inclinationDeg: 0.05,
        note: 'Galilean · volcanic',
      },
      {
        id: 'europa',
        name: 'Europa',
        radiusKm: 1560.8,
        radiusRatio: 1560.8 / 71492,
        semiMajorKm: 671034,
        semiMajorRp: 671034 / 71492,
        periodDays: 3.551181041,
        L0Deg: 36.02,
        inclinationDeg: 0.47,
        note: 'Galilean · icy shell',
      },
      {
        id: 'ganymede',
        name: 'Ganymede',
        radiusKm: 2634.1,
        radiusRatio: 2634.1 / 71492,
        semiMajorKm: 1070412,
        semiMajorRp: 1070412 / 71492,
        periodDays: 7.15455296,
        L0Deg: 44.26,
        inclinationDeg: 0.2,
        note: 'Galilean · largest moon',
      },
      {
        id: 'callisto',
        name: 'Callisto',
        radiusKm: 2410.3,
        radiusRatio: 2410.3 / 71492,
        semiMajorKm: 1882709,
        semiMajorRp: 1882709 / 71492,
        periodDays: 16.6890184,
        L0Deg: 259.65,
        inclinationDeg: 0.19,
        note: 'Galilean · cratered',
      },
    ],
  },
  {
    id: 'saturn',
    name: 'Saturn',
    symbol: '♄',
    equatorialRadiusKm: 60268,
    artisticRadius: 29,
    artisticOrbitRadius: 498,
    orbitalPeriodDays: 10759.22,
    axialTiltDeg: 26.73,
    poleRA: 40.59,
    poleDec: 83.54,
    rotationHours: 10.656,
    w0Deg: 38.9,
    classification: 'Gas Giant',
    elements: {
      a: [9.53667594, -0.0012506],
      e: [0.05386179, -0.00050991],
      i: [2.48599187, 0.00193609],
      L: [49.95424423, 1222.49362201],
      wBar: [92.59887831, -0.41897216],
      O: [113.66242448, -0.28867794],
    },
    rings: [
      { innerRp: 1.239, outerRp: 1.527, density: 0.25, label: 'C Ring' },
      { innerRp: 1.527, outerRp: 1.95, density: 0.85, label: 'B Ring' },
      // Cassini Division gap: 1.950 - 2.025
      { innerRp: 2.025, outerRp: 2.269, density: 0.56, label: 'A Ring' },
      { innerRp: 2.322, outerRp: 2.338, density: 0.35, label: 'F Ring' },
    ],
    moons: [
      {
        id: 'mimas',
        name: 'Mimas',
        radiusKm: 198.2,
        radiusRatio: 198.2 / 60268,
        semiMajorKm: 185539,
        semiMajorRp: 185539 / 60268,
        periodDays: 0.942421959,
        L0Deg: 14.2,
        inclinationDeg: 1.57,
        note: 'Inner icy moon',
      },
      {
        id: 'enceladus',
        name: 'Enceladus',
        radiusKm: 252.1,
        radiusRatio: 252.1 / 60268,
        semiMajorKm: 238037,
        semiMajorRp: 238037 / 60268,
        periodDays: 1.370218,
        L0Deg: 288.4,
        inclinationDeg: 0.02,
        note: 'Cryovolcanic',
      },
      {
        id: 'tethys',
        name: 'Tethys',
        radiusKm: 531.1,
        radiusRatio: 531.1 / 60268,
        semiMajorKm: 294672,
        semiMajorRp: 294672 / 60268,
        periodDays: 1.887802,
        L0Deg: 109.7,
        inclinationDeg: 1.12,
        note: 'Mid icy moon',
      },
      {
        id: 'dione',
        name: 'Dione',
        radiusKm: 561.4,
        radiusRatio: 561.4 / 60268,
        semiMajorKm: 377415,
        semiMajorRp: 377415 / 60268,
        periodDays: 2.736915,
        L0Deg: 215.1,
        inclinationDeg: 0.02,
        note: 'Mid icy moon',
      },
      {
        id: 'rhea',
        name: 'Rhea',
        radiusKm: 763.8,
        radiusRatio: 763.8 / 60268,
        semiMajorKm: 527068,
        semiMajorRp: 527068 / 60268,
        periodDays: 4.518212,
        L0Deg: 62.5,
        inclinationDeg: 0.35,
        note: 'Second-largest Saturnian',
      },
      {
        id: 'titan',
        name: 'Titan',
        radiusKm: 2574.7,
        radiusRatio: 2574.7 / 60268,
        semiMajorKm: 1221870,
        semiMajorRp: 1221870 / 60268,
        periodDays: 15.945421,
        L0Deg: 332.0,
        inclinationDeg: 0.35,
        note: 'Thick nitrogen atmosphere',
      },
      {
        id: 'iapetus',
        name: 'Iapetus',
        radiusKm: 734.5,
        radiusRatio: 734.5 / 60268,
        semiMajorKm: 3560854,
        semiMajorRp: 3560854 / 60268,
        periodDays: 79.3215,
        L0Deg: 188.6,
        inclinationDeg: 15.47,
        note: 'Two-tone hemisphere',
      },
    ],
  },
  {
    id: 'uranus',
    name: 'Uranus',
    symbol: '♅',
    equatorialRadiusKm: 25559,
    artisticRadius: 21,
    artisticOrbitRadius: 616,
    orbitalPeriodDays: 30688.5,
    axialTiltDeg: 97.77,
    poleRA: 257.31,
    poleDec: -15.18,
    rotationHours: -17.24,
    w0Deg: 203.81,
    classification: 'Ice Giant',
    elements: {
      a: [19.18916464, -0.00196176],
      e: [0.04725744, -0.00004397],
      i: [0.77263783, -0.00242939],
      L: [313.23810451, 428.48202785],
      wBar: [170.9542763, 0.40805281],
      O: [74.01692503, 0.04240589],
    },
    rings: [
      { innerRp: 1.64, outerRp: 1.72, density: 0.25 },
      { innerRp: 1.98, outerRp: 2.02, density: 0.55, label: 'ε Ring' },
    ],
    moons: [
      {
        id: 'miranda',
        name: 'Miranda',
        radiusKm: 235.8,
        radiusRatio: 235.8 / 25559,
        semiMajorKm: 129900,
        semiMajorRp: 129900 / 25559,
        periodDays: 1.413479,
        L0Deg: 96.4,
        inclinationDeg: 4.22,
        note: 'Fractured icy moon',
      },
      {
        id: 'ariel',
        name: 'Ariel',
        radiusKm: 578.9,
        radiusRatio: 578.9 / 25559,
        semiMajorKm: 190900,
        semiMajorRp: 190900 / 25559,
        periodDays: 2.520379,
        L0Deg: 244.1,
        inclinationDeg: 0.26,
        note: 'Bright canyon moon',
      },
      {
        id: 'umbriel',
        name: 'Umbriel',
        radiusKm: 584.7,
        radiusRatio: 584.7 / 25559,
        semiMajorKm: 266000,
        semiMajorRp: 266000 / 25559,
        periodDays: 4.144177,
        L0Deg: 18.7,
        inclinationDeg: 0.13,
        note: 'Dark cratered moon',
      },
      {
        id: 'titania',
        name: 'Titania',
        radiusKm: 788.4,
        radiusRatio: 788.4 / 25559,
        semiMajorKm: 436300,
        semiMajorRp: 436300 / 25559,
        periodDays: 8.705872,
        L0Deg: 152.9,
        inclinationDeg: 0.34,
        note: 'Largest Uranian moon',
      },
      {
        id: 'oberon',
        name: 'Oberon',
        radiusKm: 761.4,
        radiusRatio: 761.4 / 25559,
        semiMajorKm: 583500,
        semiMajorRp: 583500 / 25559,
        periodDays: 13.463239,
        L0Deg: 307.2,
        inclinationDeg: 0.06,
        note: 'Outermost major moon',
      },
    ],
  },
  {
    id: 'neptune',
    name: 'Neptune',
    symbol: '♆',
    equatorialRadiusKm: 24764,
    artisticRadius: 20,
    artisticOrbitRadius: 690,
    orbitalPeriodDays: 60195.0,
    axialTiltDeg: 28.32,
    poleRA: 299.36,
    poleDec: 43.46,
    rotationHours: 16.11,
    w0Deg: 253.18,
    classification: 'Ice Giant',
    elements: {
      a: [30.06992276, 0.00026291],
      e: [0.00859048, 0.00005105],
      i: [1.77004347, 0.00035372],
      L: [-55.12002969, 218.45945325],
      wBar: [44.96476227, -0.32241464],
      O: [131.78422574, -0.00616513],
    },
    moons: [
      {
        id: 'proteus',
        name: 'Proteus',
        radiusKm: 210.0,
        radiusRatio: 210.0 / 24764,
        semiMajorKm: 117647,
        semiMajorRp: 117647 / 24764,
        periodDays: 1.122315,
        L0Deg: 112.0,
        inclinationDeg: 0.52,
        note: 'Inner irregular moon',
      },
      {
        id: 'triton',
        name: 'Triton',
        radiusKm: 1353.4,
        radiusRatio: 1353.4 / 24764,
        semiMajorKm: 354759,
        semiMajorRp: 354759 / 24764,
        periodDays: -5.876854,
        L0Deg: 274.5,
        inclinationDeg: 156.8,
        note: 'Retrograde Kuiper capture',
      },
    ],
  },
  {
    id: 'pluto',
    name: 'Pluto',
    symbol: '♇',
    equatorialRadiusKm: 1188.3,
    artisticRadius: 7.5,
    artisticOrbitRadius: 790,
    orbitalPeriodDays: 90560.0,
    axialTiltDeg: 122.53,
    poleRA: 132.99,
    poleDec: -6.16,
    rotationHours: -153.29,
    w0Deg: 237.3,
    classification: 'Dwarf Planet',
    isDwarf: true,
    elements: {
      a: [39.48211675, -0.00031596],
      e: [0.2488273, 0.0000517],
      i: [17.14001206, 0.00004818],
      L: [238.92903833, 145.20780515],
      wBar: [224.06891629, -0.04062942],
      O: [110.30393684, -0.01183482],
    },
    moons: [
      {
        id: 'charon',
        name: 'Charon',
        radiusKm: 606.0,
        radiusRatio: 606.0 / 1188.3,
        semiMajorKm: 19591,
        semiMajorRp: 19591 / 1188.3,
        periodDays: 6.38723,
        L0Deg: 122.4,
        inclinationDeg: 0.08,
        note: 'Binary companion',
      },
      {
        id: 'nix',
        name: 'Nix',
        radiusKm: 24.9,
        radiusRatio: 24.9 / 1188.3,
        semiMajorKm: 48694,
        semiMajorRp: 48694 / 1188.3,
        periodDays: 24.8546,
        L0Deg: 40.5,
        inclinationDeg: 0.13,
        note: 'Small outer moon',
      },
      {
        id: 'hydra',
        name: 'Hydra',
        radiusKm: 25.4,
        radiusRatio: 25.4 / 1188.3,
        semiMajorKm: 64738,
        semiMajorRp: 64738 / 1188.3,
        periodDays: 38.2018,
        L0Deg: 238.2,
        inclinationDeg: 0.24,
        note: 'Outermost major moon',
      },
    ],
  },
];

export const TOTAL_MAJOR_MOONS = PLANETS.reduce((acc, p) => acc + p.moons.length, 0);

/** Solve Kepler's equation M = E - e * sin(E) via Newton-Raphson. */
function solveKepler(Mrad: number, e: number): number {
  let E = Mrad;
  for (let iter = 0; iter < 8; iter++) {
    const f = E - e * Math.sin(E) - Mrad;
    const fp = 1 - e * Math.cos(E);
    const delta = f / fp;
    E -= delta;
    if (Math.abs(delta) < 1e-9) break;
  }
  return E;
}

export interface PlanetState {
  def: PlanetDef;
  /** True heliocentric ecliptic distance in AU */
  distanceAU: number;
  /** True heliocentric ecliptic longitude in degrees (0..360, CCW from Vernal Equinox) */
  longitudeDeg: number;
  /** Artistic world-space coordinates (ecliptic top-down, +X right, +Y north/up) */
  worldX: number;
  worldY: number;
  /** Artistic radius in world units */
  radius: number;
  /** Unit vector pointing FROM planet TO Sun in ecliptic X/Y plane */
  sunDirX: number;
  sunDirY: number;
  /** Rotation angle in radians for non-Earth surface textures */
  rotationRad: number;
  /** Earth subsolar point & ecliptic north pole vector for accurate illumination */
  poleEcliptic: [number, number, number];
  /** Ecliptic longitude of ascending node of planet equator / ring plane */
  ringNodeRad: number;
  /** Foreshortening cos(tilt) of ring plane viewed from North Ecliptic Pole */
  ringAspect: number;
  /** Orbit ellipse points in artistic world space (cached-friendly) */
  orbitSemiMajor: number;
  orbitEcc: number;
  orbitPerihelionRad: number;
}

/** Compute real-time state for a single planet at Julian Date `jd`. */
export function getPlanetState(
  def: PlanetDef,
  jd: number,
  scaleMode: ScaleMode = 'artistic'
): PlanetState {
  const T = julianCenturies(jd);
  const el = def.elements;

  const a = el.a[0] + el.a[1] * T;
  const e = el.e[0] + el.e[1] * T;
  const L = normDeg(el.L[0] + el.L[1] * T);
  const wBar = normDeg(el.wBar[0] + el.wBar[1] * T);

  // Mean anomaly
  const Mdeg = normDeg(L - wBar);
  const Mrad = Mdeg * DEG;
  const E = solveKepler(Mrad, e);

  // True anomaly and radius in AU
  const nu = 2 * Math.atan2(
    Math.sqrt(1 + e) * Math.sin(E / 2),
    Math.sqrt(1 - e) * Math.cos(E / 2)
  );
  const rAU = a * (1 - e * Math.cos(E));

  // Heliocentric ecliptic longitude
  const lonRad = nu + wBar * DEG;
  const longitudeDeg = normDeg(lonRad * RAD);

  const isTrue = scaleMode === 'true';
  const orbitSemiMajor = isTrue ? a * TRUE_AU_UNITS : def.artisticOrbitRadius;
  const rWorld = isTrue
    ? rAU * TRUE_AU_UNITS
    : (def.artisticOrbitRadius * (1 - e * e)) / (1 + e * Math.cos(nu));
  const worldX = Math.cos(lonRad) * rWorld;
  const worldY = Math.sin(lonRad) * rWorld;
  const radius = isTrue
    ? (def.equatorialRadiusKm / KM_PER_AU) * TRUE_AU_UNITS
    : def.artisticRadius;

  const dist = Math.hypot(worldX, worldY) || 1;
  const sunDirX = -worldX / dist;
  const sunDirY = -worldY / dist;

  // Planet axial pole vector in ecliptic coordinates
  const poleEcliptic = equatorialToEclipticVec(def.poleRA, def.poleDec);
  // Ring plane normal is poleEcliptic; viewed from +Z ecliptic pole:
  const ringAspect = Math.abs(poleEcliptic[2]); // 1 = face-on, 0 = edge-on
  // Line of nodes of ring plane in ecliptic XY is perpendicular to XY projection of pole
  const ringNodeRad = Math.atan2(poleEcliptic[0], -poleEcliptic[1]);

  // Sidereal rotation angle (degrees -> radians)
  const d = jd - 2451545.0;
  const rotDeg = def.w0Deg + (360 / (def.rotationHours / 24)) * d;
  const rotationRad = normDeg(rotDeg) * DEG;

  return {
    def,
    distanceAU: rAU,
    longitudeDeg,
    worldX,
    worldY,
    radius,
    sunDirX,
    sunDirY,
    rotationRad,
    poleEcliptic,
    ringNodeRad,
    ringAspect,
    orbitSemiMajor,
    orbitEcc: e,
    orbitPerihelionRad: wBar * DEG,
  };
}

/**
 * Meeus simplified geocentric ecliptic longitude for Earth's Moon (~0.3° accuracy).
 */
function getEarthMoonLongitudeDeg(jd: number): number {
  const T = julianCenturies(jd);
  // Mean longitude
  const Lp = normDeg(218.3164477 + 481267.88123421 * T);
  // Mean elongation of Moon from Sun
  const D = normDeg(297.8501921 + 445267.1114034 * T) * DEG;
  // Sun's mean anomaly
  const M = normDeg(357.5291092 + 35999.0502909 * T) * DEG;
  // Moon's mean anomaly
  const Mp = normDeg(134.9633964 + 477198.8675055 * T) * DEG;
  // Moon's argument of latitude
  const F = normDeg(93.272095 + 483202.0175233 * T) * DEG;

  // Principal periodic terms (degrees)
  const dLon =
    6.288774 * Math.sin(Mp) +
    1.274027 * Math.sin(2 * D - Mp) +
    0.658314 * Math.sin(2 * D) +
    0.213618 * Math.sin(2 * Mp) -
    0.185116 * Math.sin(M) -
    0.114332 * Math.sin(2 * F) +
    0.058793 * Math.sin(2 * D - 2 * Mp) +
    0.057066 * Math.sin(2 * D - M - Mp) +
    0.053322 * Math.sin(2 * D + Mp) +
    0.045758 * Math.sin(2 * D - M) -
    0.040923 * Math.sin(M - Mp) -
    0.03472 * Math.sin(D) -
    0.030383 * Math.sin(M + Mp);

  return normDeg(Lp + dLon);
}

export interface MoonState {
  def: MoonDef;
  parent: PlanetDef;
  /** Ecliptic longitude around parent planet (deg) */
  longitudeDeg: number;
  /** Local offset relative to parent in artistic world units (compact spacing) */
  compactOffsetX: number;
  compactOffsetY: number;
  /** Compact orbital radius in artistic world units */
  compactOrbitR: number;
  /** True orbital offset relative to parent in artistic world units (exact Rp ratio) */
  trueOffsetX: number;
  trueOffsetY: number;
  /** True orbital radius in artistic world units */
  trueOrbitR: number;
  /** Moon radius in artistic world units — STRICTLY to scale with parent planet! */
  radius: number;
  /** Sun illumination fraction (0..1) viewed from parent / top-down */
  phaseFraction: number;
  /** True heliocentric direction vector FROM moon TO Sun */
  sunDirX: number;
  sunDirY: number;
  /** True if retrograde (Triton) */
  retrograde: boolean;
}

/**
 * Compute compact display orbit radius for a moon in artistic world units
 * so orbits never collide with each other or Saturn's rings, while strictly
 * preserving radial order (inner -> outer).
 */
function getCompactOrbitRadiusRp(
  planet: PlanetDef,
  moonIndex: number
): number {
  if (planet.id === 'earth') {
    return 1.98;
  }
  if (planet.id === 'mars') {
    return moonIndex === 0 ? 1.48 : 1.95;
  }
  if (planet.id === 'jupiter') {
    const slots = [1.28, 1.49, 1.72, 1.98];
    return slots[moonIndex] ?? 2.2;
  }
  if (planet.id === 'saturn') {
    // Keep all moons cleanly outside the main ring system (F ring is 2.34 Rp)
    const slots = [2.46, 2.63, 2.81, 3.00, 3.22, 3.48, 3.82];
    return slots[moonIndex] ?? 4.1;
  }
  if (planet.id === 'uranus') {
    const slots = [2.15, 2.38, 2.62, 2.88, 3.16];
    return slots[moonIndex] ?? 3.4;
  }
  if (planet.id === 'neptune') {
    const slots = [1.52, 2.02];
    return slots[moonIndex] ?? 2.4;
  }
  if (planet.id === 'pluto') {
    const slots = [2.25, 3.15, 3.95];
    return slots[moonIndex] ?? 4.3;
  }
  return 1.65 + moonIndex * 0.35;
}

/** Compute real-time states for all major moons of a planet. */
export function getMoonStates(
  planetState: PlanetState,
  jd: number,
  scaleMode: ScaleMode = 'artistic'
): MoonState[] {
  const { def, radius: pR, worldX: pX, worldY: pY } = planetState;
  const d = jd - 2451545.0;

  // Approximate projected ring ellipse factor for Uranus so moons orbit in Uranus's real equatorial plane!
  const useTiltedPlane = def.id === 'uranus';
  const nodeRad = planetState.ringNodeRad;
  const aspect = useTiltedPlane
    ? scaleMode === 'true'
      ? Math.max(0.12, planetState.ringAspect)
      : Math.max(0.28, planetState.ringAspect)
    : 1.0;

  return def.moons.map((m, idx) => {
    const lonDeg =
      m.id === 'moon'
        ? getEarthMoonLongitudeDeg(jd)
        : normDeg(m.L0Deg + (360 / m.periodDays) * d);

    const lonRad = lonDeg * DEG;

    const compactOrbitR = pR * getCompactOrbitRadiusRp(def, idx);
    const trueOrbitR = pR * m.semiMajorRp;

    let cux = Math.cos(lonRad);
    let cuy = Math.sin(lonRad);

    // Project onto planet's tilted equatorial plane for Uranus (iconic real-world geometry)
    if (useTiltedPlane) {
      const localX = Math.cos(lonRad);
      const localY = Math.sin(lonRad) * aspect;
      const cosN = Math.cos(nodeRad);
      const sinN = Math.sin(nodeRad);
      cux = localX * cosN - localY * sinN;
      cuy = localX * sinN + localY * cosN;
    }

    const compactOffsetX = cux * compactOrbitR;
    const compactOffsetY = cuy * compactOrbitR;
    const trueOffsetX = cux * trueOrbitR;
    const trueOffsetY = cuy * trueOrbitR;

    // Exact moon-to-planet radius ratio (strictly to scale!)
    const moonRadius = pR * m.radiusRatio;

    // Illumination direction from Sun (using planet's Sun vector for exact consistency)
    const mx = pX + compactOffsetX;
    const my = pY + compactOffsetY;
    const mDist = Math.hypot(mx, my) || 1;
    const sunDirX = -mx / mDist;
    const sunDirY = -my / mDist;

    // Phase as seen from parent planet (1 = full moon opposite Sun, 0 = new moon toward Sun)
    const toPlanetX = -cux;
    const toPlanetY = -cuy;
    const tpLen = Math.hypot(toPlanetX, toPlanetY) || 1;
    const cosElong =
      (sunDirX * (toPlanetX / tpLen) + sunDirY * (toPlanetY / tpLen));
    // When moon is between planet and sun, toPlanet points away from Sun -> cosElong = -1 -> phase = 0 (new)
    // When moon is behind planet opposite sun, toPlanet points toward Sun -> cosElong = +1 -> phase = 1 (full)
    const phaseFraction = (1 + cosElong) * 0.5;

    return {
      def: m,
      parent: def,
      longitudeDeg: lonDeg,
      compactOffsetX,
      compactOffsetY,
      compactOrbitR,
      trueOffsetX,
      trueOffsetY,
      trueOrbitR,
      radius: moonRadius,
      phaseFraction,
      sunDirX,
      sunDirY,
      retrograde: m.periodDays < 0,
    };
  });
}

/** Generate points along a planet's true Keplerian ellipse in artistic world space. */
export function sampleOrbitEllipse(
  state: PlanetState,
  segments = 180
): Array<[number, number]> {
  const { orbitSemiMajor: a, orbitEcc: e, orbitPerihelionRad: w } = state;
  const pts: Array<[number, number]> = [];
  const p = a * (1 - e * e);
  for (let i = 0; i <= segments; i++) {
    const nu = (i / segments) * Math.PI * 2;
    const r = p / (1 + e * Math.cos(nu));
    const theta = nu + w;
    pts.push([Math.cos(theta) * r, Math.sin(theta) * r]);
  }
  return pts;
}

/** Format a Julian Date / Date object into clean UTC date-time string. */
export function formatUTCDateTime(ms: number): string {
  const d = new Date(ms);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}  ${hh}:${mi}:${ss} UTC`;
}

// --- Halley's Comet (1P/Halley) real-time retrograde ephemeris ---

export const HALLEY_INFO = {
  id: 'halley',
  name: "Halley's Comet",
  designation: '1P/Halley',
  periodYears: 75.32,
  periodDays: 27510.7,
  /** Real perihelion JD (1986-02-09 11:00 UTC) */
  perihelionJD: 2446470.96,
  /** Next perihelion timestamp (approx 2061-07-28 00:00 UTC) */
  nextPerihelionMs: Date.UTC(2061, 6, 28, 0, 0, 0),
  /** Real orbital elements */
  aAU: 17.83414,
  eReal: 0.96714,
  inclinationDeg: 162.26,
  nodeDeg: 58.42,
  argPerihelionDeg: 111.33,
  /** Artistic ellipse bounds (perihelion between Mercury & Venus, aphelion outside Neptune) */
  artPerihelionR: 122,
  artAphelionR: 742,
} as const;

const HALLEY_ART_A = (HALLEY_INFO.artPerihelionR + HALLEY_INFO.artAphelionR) * 0.5;
const HALLEY_ART_E =
  (HALLEY_INFO.artAphelionR - HALLEY_INFO.artPerihelionR) /
  (HALLEY_INFO.artAphelionR + HALLEY_INFO.artPerihelionR);

export interface CometState {
  distanceAU: number;
  longitudeDeg: number;
  worldX: number;
  worldY: number;
  /** Unit vector pointing FROM comet TO Sun */
  sunDirX: number;
  sunDirY: number;
  /** Unit vector pointing backward behind the comet's direction of travel */
  trailDirX: number;
  trailDirY: number;
  /** Normalized outgassing activity (0..1) peaking near perihelion */
  activity: number;
  /** True anomaly in degrees */
  trueAnomalyDeg: number;
  /** True anomaly in radians */
  trueAnomalyRad: number;
}

/** Convert Halley true anomaly to top-down ecliptic longitude (retrograde i = 162.26°). */
function halleyAngleFromNu(nuRad: number): number {
  const omega = HALLEY_INFO.argPerihelionDeg * DEG;
  const node = HALLEY_INFO.nodeDeg * DEG;
  // Because i ≈ 162° (retrograde), projected ecliptic angle decreases with true anomaly
  return node - (omega + nuRad);
}

/** World-space position of Halley's Comet for a given true anomaly (radians). */
export function halleyPointAtNu(
  nuRad: number,
  scaleMode: ScaleMode = 'artistic'
): [number, number] {
  const a = scaleMode === 'true' ? HALLEY_INFO.aAU * TRUE_AU_UNITS : HALLEY_ART_A;
  const e = scaleMode === 'true' ? HALLEY_INFO.eReal : HALLEY_ART_E;
  const p = a * (1 - e * e);
  const r = p / (1 + e * Math.cos(nuRad));
  const theta = halleyAngleFromNu(nuRad);
  return [Math.cos(theta) * r, Math.sin(theta) * r];
}

/** Compute real-time state for Halley's Comet (1P/Halley). */
export function getHalleyState(
  jd: number,
  scaleMode: ScaleMode = 'artistic'
): CometState {
  const nDegPerDay = 360 / HALLEY_INFO.periodDays;
  const Mdeg = normDeg((jd - HALLEY_INFO.perihelionJD) * nDegPerDay);
  const Mrad = Mdeg * DEG;
  const e = HALLEY_INFO.eReal;
  const E = solveKepler(Mrad, e);

  const nu = 2 * Math.atan2(
    Math.sqrt(1 + e) * Math.sin(E / 2),
    Math.sqrt(1 - e) * Math.cos(E / 2)
  );
  const rAU = HALLEY_INFO.aAU * (1 - e * Math.cos(E));

  const [worldX, worldY] = halleyPointAtNu(nu, scaleMode);
  const [prevX, prevY] = halleyPointAtNu(nu - 0.004, scaleMode);
  const tdx = prevX - worldX;
  const tdy = prevY - worldY;
  const tLen = Math.hypot(tdx, tdy) || 1;
  const trailDirX = tdx / tLen;
  const trailDirY = tdy / tLen;

  const theta = halleyAngleFromNu(nu);
  const dist = Math.hypot(worldX, worldY) || 1;
  const sunDirX = -worldX / dist;
  const sunDirY = -worldY / dist;

  // Tail & coma flare strongly inside ~3.5 AU (inverse-distance activity curve)
  const activity = Math.max(0.08, Math.min(1, Math.pow(1.0 / Math.max(0.58, rAU), 1.35)));

  return {
    distanceAU: rAU,
    longitudeDeg: normDeg(theta * RAD),
    worldX,
    worldY,
    sunDirX,
    sunDirY,
    trailDirX,
    trailDirY,
    activity,
    trueAnomalyDeg: normDeg(nu * RAD),
    trueAnomalyRad: nu,
  };
}

/** Sample Halley's retrograde ellipse points. */
export function sampleHalleyOrbit(
  segments = 240,
  scaleMode: ScaleMode = 'artistic'
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= segments; i++) {
    const nu = (i / segments) * Math.PI * 2;
    pts.push(halleyPointAtNu(nu, scaleMode));
  }
  return pts;
}
