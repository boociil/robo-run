// Pixel-art sprites. Each character in a row is one pixel; "." is transparent.

export const COLORS = {
  bg: "#07060b",
  white: "#f4f1ff",
  dim: "#5b5470",
  purple: "#a855f7",
  purpleLight: "#e9d5ff",
  purpleMid: "#7c3aed",
  purpleDark: "#4c1d95",
  pipeDark: "#14532d",
  pipe: "#22c55e",
  pipeLight: "#86efac",
  brownDark: "#3d2414",
  brown: "#7b4a2a",
  brownLight: "#a9713f",
  fireRed: "#ef4444",
  fireOrange: "#f97316",
  fireYellow: "#facc15",
};

const PALETTE: Record<string, string> = {
  P: COLORS.purple,
  L: COLORS.purpleLight,
  V: COLORS.purpleMid,
  D: COLORS.purpleDark,
  W: COLORS.white,
  K: COLORS.bg,
  S: COLORS.dim,
  O: COLORS.brownDark,
  N: COLORS.brown,
  B: COLORS.brownLight,
  R: COLORS.fireRed,
  F: COLORS.fireOrange,
  Y: COLORS.fireYellow,
};

// ---- Bazooka (22 x 4), carried on the robot's shoulder, facing right --------

const BAZOOKA_EMPTY = [
  "..SWWWWWWWWWWWWWWWS...",
  "SSWWDDWWWWWWDDWWWWKS..",
  "SSWWDDWWWWWWDDWWWWKS..",
  "..SWWWWWWWWWWWWWWWS...",
];

const BAZOOKA_LOADED = [
  "..SWWWWWWWWWWWWWWWS...",
  "SSWWDDWWWWWWDDWWWWLPP.",
  "SSWWDDWWWWWWDDWWWWLPPP",
  "..SWWWWWWWWWWWWWWWS...",
];

// ---- Robot rocket (9 x 3), flying right ---------------------------------------

const ROCKET = [
  ".DPPPPL..",
  "DDPPPPLLW",
  ".DPPPPL..",
];

// ---- Monster fireball (10 x 6), flying left -----------------------------------

const FIRE_A = [
  "..YYFFR.R.",
  ".YWWYFFRR.",
  "YWWWYYFFRR",
  "YWWWYYFFR.",
  ".YWWYFFRR.",
  "..YYFFR..R",
];

const FIRE_B = [
  "..YYFR.R..",
  ".YWWYFFRR.",
  "YWWWYYFFR.",
  "YWWWYYFFRR",
  ".YWWYFFR.R",
  "..YYFR....",
];

// ---- Monster (32 x 40, twice the robot), drawn from shapes, facing left -------

function monsterRows(mouthOpen: boolean, legFrame: 0 | 1, hurt: boolean): string[] {
  const W = 32;
  const H = 40;
  const g: string[][] = Array.from({ length: H }, () => Array(W).fill("."));
  const px = (x: number, y: number, c: string) => {
    if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c;
  };
  const rect = (x0: number, y0: number, x1: number, y1: number, c: string) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) px(x, y, c);
  };
  const ell = (cx: number, cy: number, rx: number, ry: number, c: string) => {
    for (let y = cy - ry; y <= cy + ry; y++)
      for (let x = cx - rx; x <= cx + rx; x++)
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.05) px(x, y, c);
  };

  // Legs + white claws
  if (legFrame === 0) {
    rect(8, 33, 12, 38, "N");
    rect(19, 33, 23, 38, "N");
    [8, 10, 12, 19, 21, 23].forEach((x) => px(x, 39, "W"));
  } else {
    rect(7, 32, 11, 37, "N");
    rect(20, 33, 24, 38, "N");
    [7, 9, 11].forEach((x) => px(x, 38, "W"));
    [20, 22, 24].forEach((x) => px(x, 39, "W"));
  }
  // Body, white belly, fur flecks
  ell(16, 25, 13, 10, "N");
  ell(15, 27, 7, 6, "W");
  [[22, 20], [25, 27], [20, 33], [9, 19], [24, 23]].forEach(([x, y]) => px(x, y, "B"));
  // Arms with claws
  ell(4, 25, 3, 6, "N");
  ell(28, 25, 3, 6, "N");
  [2, 4, 6].forEach((x) => px(x, 31, "W"));
  [26, 28, 30].forEach((x) => px(x, 31, "W"));
  // Head
  ell(16, 11, 11, 8, "N");
  [[22, 6], [25, 10], [20, 4]].forEach(([x, y]) => px(x, y, "B"));
  // Horns
  [[5, 0], [5, 1], [6, 1], [6, 2], [7, 2], [7, 3], [8, 3], [8, 4]].forEach(([x, y]) => px(x, y, "W"));
  [[26, 0], [26, 1], [25, 1], [25, 2], [24, 2], [24, 3], [23, 3], [23, 4]].forEach(([x, y]) => px(x, y, "W"));
  // Eyes (looking left) with angry brows
  rect(8, 8, 11, 10, "W");
  rect(17, 8, 20, 10, "W");
  rect(8, 9, 9, 10, "K");
  rect(17, 9, 18, 10, "K");
  rect(7, 6, 9, 6, "O");
  rect(10, 7, 12, 7, "O");
  rect(16, 7, 18, 7, "O");
  rect(19, 6, 21, 6, "O");
  // Mouth
  if (mouthOpen) {
    rect(6, 13, 21, 18, "K");
    rect(8, 15, 13, 16, "F");
    rect(9, 15, 11, 16, "Y");
    for (let x = 6; x <= 21; x += 2) {
      px(x, 13, "W");
      px(x, 18, "W");
    }
  } else {
    rect(7, 14, 21, 15, "K");
    for (let x = 8; x <= 20; x += 2) px(x, 14, "W");
  }
  // Auto outline: brown pixels touching transparency become dark brown
  const isEmpty = (x: number, y: number) => x < 0 || x >= W || y < 0 || y >= H || g[y][x] === ".";
  const edges: [number, number][] = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if ((g[y][x] === "N" || g[y][x] === "B") && (isEmpty(x - 1, y) || isEmpty(x + 1, y) || isEmpty(x, y - 1) || isEmpty(x, y + 1)))
        edges.push([x, y]);
  edges.forEach(([x, y]) => (g[y][x] = "O"));

  const rows = g.map((r) => r.join(""));
  // Hit flash: brown becomes white/light brown for a frame
  return hurt ? rows.map((r) => r.replace(/[NB]/g, "W").replace(/O/g, "B")) : rows;
}

// ---- Robot (16 x 20) ------------------------------------------------------

const ROBOT_HEAD = [
  ".......L........",
  ".......P........",
  "...PPPPPPPPPP...",
  "..PLLLLLLLLLLP..",
  "..PLKKKKKKKKLP..",
  "..PLKWWKKWWKLP..",
  "..PLKKKKKKKKLP..",
  "..PLLLLLLLLLLP..",
  "...PPPPPPPPPP...",
];

const ROBOT_HEAD_DEAD = [
  ".......L........",
  ".......P........",
  "...PPPPPPPPPP...",
  "..PLLLLLLLLLLP..",
  "..PLWKWKKWKWLP..",
  "..PLKWKKKKWKLP..",
  "..PLWKWKKWKWLP..",
  "..PLLLLLLLLLLP..",
  "...PPPPPPPPPP...",
];

const ROBOT_BODY = [
  "......DDDD......",
  "...PPPPPPPPPP...",
  "..PPLLLLLLLLPP..",
  ".PP.PLWWWWLP.PP.",
  ".PP.PLWDDWLP.PP.",
  ".LL.PLLLLLLP.LL.",
  "....PPPPPPPP....",
];

const LEGS_STAND = [
  "....PP....PP....",
  "....PP....PP....",
  "...PPP....PPP...",
  "...LLL....LLL...",
];

const LEGS_RUN_A = [
  "....PP....PP....",
  "....PP....LLL...",
  "...PPP..........",
  "...LLL..........",
];

const LEGS_RUN_B = [
  "....PP....PP....",
  "...LLL....PP....",
  "..........PPP...",
  "..........LLL...",
];

// ---- Ducking robot (24 x 12) ------------------------------------------------

const DUCK_TOP = [
  "...................L....",
  "...................P....",
  "..PPPPPPPPPPP.PPPPPPPPP.",
  "..PLLLLLLLLLPPPLLLLLLLP.",
  "..PLWWWWLLLLPPPLKKKKKLP.",
  "..PLWKKWLLLLPPPLKWKWKLP.",
  "..PLLLLLLLLLPPPLKKKKKLP.",
  "..PPPPPPPPPPP.PPPPPPPPP.",
  "...PPPPPPPPP............",
];

const DUCK_LEGS_A = [
  "...PP....PP.............",
  "..PPP....LLL............",
  "..LLL...................",
];

const DUCK_LEGS_B = [
  "...PP....PP.............",
  "..LLL....PPP............",
  ".........LLL............",
];

// ---- Meteor (18 x 9), flying right-to-left with a fiery tail ---------------

const METEOR = [
  "..DDDD............",
  ".DPPPPD..LL.L.....",
  "DPPWPPPDLLLLL.LL..",
  "DPWWPPPPPLLLLLLL.L",
  "DPPPPDPPPPLLLLLLLL",
  "DPPPDDPPPLLLLLL.L.",
  "DPPPPPPPDLLLL..L..",
  ".DPPPPPD.LL.......",
  "..DDDD............",
];

// Flicker the tail: alternate light / mid purple per frame.
function meteorFrame(frame: number): string[] {
  return METEOR.map((row) =>
    row
      .split("")
      .map((c, i) => (c === "L" && (i + frame) % 2 === 0 ? "V" : c))
      .join(""),
  );
}

// ---- Moon (generated at any size) ----------------------------------------------

// Muted violet so the title and score stay readable when drawn over it.
const MOON = {
  halo: "#1a1230",
  base: "#3a2763",
  light: "#5a3f94",
  dark: "#2a1c4a",
  crater: "#2a1c4a",
  craterRim: "#4a3380",
};

// Crater centers and radii as fractions of the moon's radius.
const CRATERS: [number, number, number][] = [
  [-0.35, -0.25, 0.18],
  [0.3, 0.15, 0.22],
  [-0.1, 0.45, 0.12],
  [0.4, -0.42, 0.1],
  [-0.55, 0.2, 0.09],
  [0.05, -0.05, 0.08],
  [0.15, 0.62, 0.07],
];

/** A big pixel moon of radius r, lit from the upper left, with a soft dithered halo. */
export function buildMoon(r: number): Sprite {
  const pad = 4;
  const size = (r + pad) * 2 + 1;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const mid = r + pad;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - mid;
      const dy = y - mid;
      const d = Math.hypot(dx, dy);
      let color: string | null = null;
      if (d > r + 0.3) {
        if (d <= r + pad && (x + y) % 2 === 0 && d < r + 2 + ((x * 7 + y * 3) % 3)) color = MOON.halo;
      } else {
        const crater = CRATERS.find(([cx, cy, cr]) => Math.hypot(dx - cx * r, dy - cy * r) <= cr * r);
        const diag = (dx + dy) / r; // -1.4 (lit, upper left) .. 1.4 (shadow, lower right)
        if (crater) {
          const [cx, cy, cr] = crater;
          // Inner rim catches light on the crater's lower-right edge.
          const inner = Math.hypot(dx - cx * r - 1, dy - cy * r - 1) > cr * r - 0.5;
          color = inner ? MOON.craterRim : MOON.crater;
        } else if (d > r - 1.5 && diag < -0.2) {
          color = MOON.light;
        } else if (diag > 0.75 || (diag > 0.45 && (x + y) % 2 === 0)) {
          color = MOON.dark;
        } else if (diag < -0.7 && (x + y) % 2 === 0) {
          color = MOON.light;
        } else {
          color = MOON.base;
        }
      }
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return c;
}

// ---- Build ------------------------------------------------------------------

export type Sprite = HTMLCanvasElement;

function build(rows: string[]): Sprite {
  const w = rows[0].length;
  rows.forEach((r, i) => {
    if (r.length !== w) throw new Error(`Sprite row ${i} has length ${r.length}, expected ${w}`);
  });
  const c = document.createElement("canvas");
  c.width = w;
  c.height = rows.length;
  const ctx = c.getContext("2d")!;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = PALETTE[row[x]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  });
  return c;
}

export function buildSprites() {
  return {
    stand: build([...ROBOT_HEAD, ...ROBOT_BODY, ...LEGS_STAND]),
    runA: build([...ROBOT_HEAD, ...ROBOT_BODY, ...LEGS_RUN_A]),
    runB: build([...ROBOT_HEAD, ...ROBOT_BODY, ...LEGS_RUN_B]),
    dead: build([...ROBOT_HEAD_DEAD, ...ROBOT_BODY, ...LEGS_STAND]),
    duckA: build([...DUCK_TOP, ...DUCK_LEGS_A]),
    duckB: build([...DUCK_TOP, ...DUCK_LEGS_B]),
    meteorA: build(meteorFrame(0)),
    meteorB: build(meteorFrame(1)),
    bazookaEmpty: build(BAZOOKA_EMPTY),
    bazookaLoaded: build(BAZOOKA_LOADED),
    rocket: build(ROCKET),
    fireA: build(FIRE_A),
    fireB: build(FIRE_B),
    // monster[hurt][mouthOpen][legFrame]
    monster: [false, true].map((hurt) =>
      [false, true].map((mouth) => [0, 1].map((leg) => build(monsterRows(mouth, leg as 0 | 1, hurt)))),
    ),
  };
}

export type Sprites = ReturnType<typeof buildSprites>;
