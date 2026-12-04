import { COLORS, buildMoon, buildSprites, type Sprite, type Sprites } from "./sprites";

type GameState = "ready" | "running" | "over";

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Pipe {
  dx: number;
  h: number;
}

interface Obstacle {
  kind: "pipe" | "meteor";
  x: number;
  elev: number; // height of the obstacle's bottom above the ground
  w: number;
  h: number;
  pipes: Pipe[];
  destroyed?: boolean;
}

interface Rocket {
  x: number;
  y: number; // top, in screen game-pixels
}

interface Fireball {
  x: number;
  elev: number;
  speed: number;
}

interface Monster {
  x: number;
  elev: number;
  vy: number;
  onGround: boolean;
  hp: number;
  maxHp: number;
  jumpIn: number;
  shootIn: number;
  hurtFor: number;
  mouthFor: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  grow: number;
  drag: number;
  color: string;
  text?: string;
  fixed?: boolean; // stays put on screen instead of drifting back with the ground
}

interface Star {
  x: number;
  y: number;
  size: number;
  color: string;
  phase: number;
  depth: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  len: number;
}

interface BurstOpts {
  speed: number;
  life: number;
  size: number;
  grow: number;
  rise?: number;
  fixed?: boolean;
}

// All distances are in "game pixels"; one game pixel = `scale` device pixels.
const TARGET_HEIGHT = 270; // roughly how many game pixels tall the screen is
const GRAVITY = 1250;
const JUMP_VELOCITY = 390;
const JUMP_CUT = 220; // releasing ↑ early caps upward speed -> shorter hop
const FAST_FALL = 2400; // extra gravity while holding ↓ in the air
const BASE_SPEED = 220;
const MAX_SPEED = 560;
const ACCEL = 4.5; // speed gained per second
const METEOR_MIN_SCORE = 150;
const RESTART_DELAY = 450; // ms before a game over can be dismissed
const HI_KEY = "roborun-hi";

const RELOAD_TIME = 3; // seconds between bazooka shots
const ROCKET_SPEED = 380;

const MONSTER_EVERY = 1000; // a monster appears every N points; its HP = score / N
const MONSTER_BONUS = 100;
const MONSTER_W = 32;
const MONSTER_H = 40;
const MONSTER_GRAVITY = 1100;
const FIRE_LANES = [1, 14]; // fireball bottom height: low = jump over it, high = duck under it

const PIPE_BODY = 10;
const PIPE_CAP = 14;
const PIPE_CAP_H = 5;
const PIPE_GAP = 2;
const PIPE_HEIGHTS = [14, 18, 22, 26];
const METEOR_ELEV = 13;

const STAND = { w: 16, h: 20 };
const DUCK = { w: 24, h: 12 };
// Where the bazooka sits on each pose (relative to the robot sprite's top-left).
const BAZOOKA_STAND = { x: 0, y: 7 };
const BAZOOKA_DUCK = { x: 3, y: 2 };

// Hitboxes relative to the sprite's top-left corner, slightly inset for fairness.
const STAND_BOXES: Box[] = [
  { x: 3, y: 3, w: 10, h: 6 },
  { x: 2, y: 9, w: 12, h: 7 },
  { x: 4, y: 16, w: 8, h: 4 },
];
const DUCK_BOXES: Box[] = [
  { x: 3, y: 3, w: 19, h: 5 },
  { x: 3, y: 8, w: 9, h: 4 },
];

const SMOKE = [COLORS.white, COLORS.dim, "#8a8399"];
const PIPE_DEBRIS = [COLORS.pipe, COLORS.pipeLight, COLORS.white];
const METEOR_DEBRIS = [COLORS.purple, COLORS.purpleLight, COLORS.white];
const MONSTER_DEBRIS = [COLORS.brown, COLORS.brownLight, COLORS.white];
const FIRE_DEBRIS = [COLORS.fireRed, COLORS.fireOrange, COLORS.fireYellow];

function overlap(a: Box, b: Box) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function rand(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function pad(n: number) {
  return String(Math.min(99999, n)).padStart(5, "0");
}

function loadHi(): number {
  try {
    return Number(localStorage.getItem(HI_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveHi(v: number) {
  try {
    localStorage.setItem(HI_KEY, String(v));
  } catch {
    /* storage unavailable: keep high score for this visit only */
  }
}

export class Game {
  private ctx: CanvasRenderingContext2D;
  private sprites: Sprites;
  private raf = 0;
  private last = 0;

  private scale = 1;
  private vw = 0;
  private vh = 0;
  private groundY = 0;
  private stars: Star[] = [];
  private shootingStars: ShootingStar[] = [];
  private nextShootingStar = rand(1.5, 4);
  private moon: Sprite | null = null;
  private moonRadius = 0;

  private state: GameState = "ready";
  private keys = { up: false, down: false };
  private robot = { elev: 0, vy: 0, onGround: true, ducking: false };
  private obstacles: Obstacle[] = [];
  private rockets: Rocket[] = [];
  private fireballs: Fireball[] = [];
  private particles: Particle[] = [];
  private monster: Monster | null = null;
  private nextMonsterAt = MONSTER_EVERY;
  private reload = 0;
  private trailTimer = 0;
  private speed = BASE_SPEED;
  private time = 0;
  private distance = 0;
  private bonus = 0;
  private score = 0;
  private hi = 0;
  private newHi = false;
  private nextSpawn = 0;
  private overAt = 0;
  private flashUntil = 0;
  private warnUntil = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private font: string,
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D tidak didukung");
    this.ctx = ctx;
    this.sprites = buildSprites();
    this.hi = loadHi();
    document.fonts?.load(`8px ${font}`).catch(() => {});

    this.resize();
    window.addEventListener("resize", this.resize);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
  }

  // ---- Setup -----------------------------------------------------------------

  private resize = () => {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
    // Integer scale keeps every game pixel on whole device pixels (crisp pixel art).
    this.scale = Math.max(2, Math.round(this.canvas.height / TARGET_HEIGHT));
    this.vw = this.canvas.width / this.scale;
    this.vh = this.canvas.height / this.scale;
    this.groundY = Math.round(this.vh * 0.72);
    this.makeStars();
    // Moon diameter ≈ 1/3 of the screen height; rebuilt only when its size changes.
    const r = Math.round(this.vh / 6);
    if (r !== this.moonRadius) {
      this.moonRadius = r;
      this.moon = buildMoon(r);
    }
  };

  private makeStars() {
    const count = Math.floor((this.vw * this.groundY) / 650);
    const colors = [COLORS.white, COLORS.white, COLORS.purpleLight, COLORS.purple, COLORS.dim];
    this.stars = Array.from({ length: count }, () => ({
      x: Math.random() * this.vw,
      y: Math.floor(Math.random() * (this.groundY - 24)),
      size: Math.random() < 0.08 ? 2 : 1,
      color: pick(colors),
      phase: Math.random() * Math.PI * 2,
      depth: 0.02 + Math.random() * 0.06,
    }));
  }

  private robotX() {
    return Math.round(Math.max(24, this.vw * 0.1));
  }

  private monsterHomeX() {
    return Math.round(this.vw - MONSTER_W - Math.max(16, this.vw * 0.06));
  }

  // ---- Input -----------------------------------------------------------------

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      const held = this.keys.up;
      this.keys.up = true;
      if (!e.repeat && !held) this.pressUp();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      this.keys.down = true;
    } else if (e.code === "Space") {
      e.preventDefault();
      if (!e.repeat) this.pressSpace();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    if (e.key === "ArrowUp") this.keys.up = false;
    else if (e.key === "ArrowDown") this.keys.down = false;
  };

  private onBlur = () => {
    this.keys.up = false;
    this.keys.down = false;
  };

  private pressUp() {
    if (this.state === "running") this.jump();
  }

  /** Space starts the game, fires the bazooka while playing, and restarts after a game over. */
  private pressSpace() {
    if (this.state === "ready") {
      this.start();
    } else if (this.state === "running") {
      this.shoot();
    } else if (performance.now() - this.overAt > RESTART_DELAY) {
      this.start();
    }
  }

  private jump() {
    const r = this.robot;
    if (!r.onGround) return;
    r.onGround = false;
    r.ducking = false;
    r.vy = JUMP_VELOCITY;
  }

  /** Top-left of the bazooka sprite in screen game-pixels. */
  private bazookaPos() {
    const r = this.robot;
    const size = r.ducking ? DUCK : STAND;
    const off = r.ducking ? BAZOOKA_DUCK : BAZOOKA_STAND;
    return {
      x: this.robotX() + off.x,
      y: Math.round(this.groundY - r.elev - size.h) + off.y,
    };
  }

  private shoot() {
    if (this.state !== "running" || this.reload > 0) return;
    this.reload = RELOAD_TIME;
    const b = this.bazookaPos();
    this.rockets.push({ x: b.x + 19, y: b.y + 1 });
    // Muzzle puff (front) and back-blast (rear of the tube)
    this.burst(b.x + 21, b.y + 2, 4, SMOKE, { speed: 30, life: 0.35, size: 2, grow: 2 });
    this.burst(b.x, b.y + 2, 5, SMOKE, { speed: 35, life: 0.45, size: 2, grow: 3 });
  }

  private start() {
    this.state = "running";
    this.robot = { elev: 0, vy: 0, onGround: true, ducking: false };
    this.obstacles = [];
    this.rockets = [];
    this.fireballs = [];
    this.particles = [];
    this.monster = null;
    this.nextMonsterAt = MONSTER_EVERY;
    this.reload = 0;
    this.speed = BASE_SPEED;
    this.time = 0;
    this.distance = 0;
    this.bonus = 0;
    this.score = 0;
    this.newHi = false;
    this.flashUntil = 0;
    this.warnUntil = 0;
    this.nextSpawn = Math.max(160, this.vw * 0.5);
  }

  private gameOver(now: number) {
    this.state = "over";
    this.overAt = now;
    if (this.score > this.hi) {
      this.hi = this.score;
      this.newHi = true;
      saveHi(this.hi);
    }
  }

  // ---- Effects ---------------------------------------------------------------

  private burst(x: number, y: number, count: number, colors: string[], o: BurstOpts) {
    for (let i = 0; i < count; i++) {
      const life = o.life * rand(0.7, 1.3);
      this.particles.push({
        x: x + rand(-2, 2),
        y: y + rand(-2, 2),
        vx: rand(-o.speed, o.speed),
        vy: rand(-o.speed, o.speed * 0.3) - (o.rise ?? 0),
        life,
        max: life,
        size: o.size,
        grow: o.grow,
        drag: 2.5,
        color: pick(colors),
        fixed: o.fixed,
      });
    }
  }

  /** Destruction: a puff of small smoke plus tiny bits that float upward. */
  private explode(x: number, y: number, debris: string[], big = false, fixed = false) {
    this.burst(x, y, big ? 16 : 9, SMOKE, { speed: big ? 40 : 25, life: big ? 0.9 : 0.6, size: 2, grow: big ? 5 : 3, rise: 10, fixed });
    this.burst(x, y, big ? 26 : 14, debris, { speed: big ? 55 : 40, life: big ? 1.8 : 1.4, size: 1, grow: 0, rise: 25, fixed });
  }

  private popup(x: number, y: number, text: string) {
    this.particles.push({ x, y, vx: 0, vy: -18, life: 1.3, max: 1.3, size: 8, grow: 0, drag: 0, color: COLORS.fireYellow, text });
  }

  // ---- Loop ------------------------------------------------------------------

  private frame = (now: number) => {
    // Clamp dt so a background tab or hitch never teleports the robot into a pipe.
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0;
    this.last = now;
    this.update(dt, now);
    this.render(now);
    this.raf = requestAnimationFrame(this.frame);
  };

  private update(dt: number, now: number) {
    const scroll = this.state === "running" ? this.speed : this.state === "ready" ? 25 : 0;
    for (const s of this.stars) {
      s.x -= scroll * s.depth * dt;
      if (s.x < 0) s.x += this.vw;
    }
    this.updateShootingStars(dt);
    this.updateParticles(dt, this.state === "running" ? this.speed : 0);
    if (this.state !== "running") return;

    this.time += dt;
    this.speed = Math.min(MAX_SPEED, BASE_SPEED + this.time * ACCEL);
    this.reload = Math.max(0, this.reload - dt);

    // Robot
    const r = this.robot;
    if (!r.onGround) {
      if (!this.keys.up && r.vy > JUMP_CUT) r.vy = JUMP_CUT;
      r.vy -= (GRAVITY + (this.keys.down ? FAST_FALL : 0)) * dt;
      r.elev += r.vy * dt;
      if (r.elev <= 0) {
        r.elev = 0;
        r.vy = 0;
        r.onGround = true;
      }
    }
    r.ducking = r.onGround && this.keys.down;

    // Distance, score
    const move = this.speed * dt;
    this.distance += move;
    this.updateScore(now);

    // Obstacles
    for (const o of this.obstacles) o.x -= move;
    this.obstacles = this.obstacles.filter((o) => o.x + o.w > -8 && !o.destroyed);
    this.nextSpawn -= move;
    if (this.nextSpawn <= 0) this.spawn();

    this.updateMonster(dt, now);
    this.updateRockets(dt, now);
    this.updateFireballs(dt);

    if (this.robotHit()) this.gameOver(now);
  }

  private updateScore(now: number) {
    const score = Math.floor(this.distance / 22) + this.bonus;
    if (Math.floor(score / 100) > Math.floor(this.score / 100)) this.flashUntil = now + 900;
    this.score = score;
  }

  /** Every few seconds a shooting star streaks down-left across the upper sky. */
  private updateShootingStars(dt: number) {
    this.nextShootingStar -= dt;
    if (this.nextShootingStar <= 0) {
      this.nextShootingStar = rand(2.5, 6);
      const life = rand(0.6, 1.1);
      this.shootingStars.push({
        x: rand(this.vw * 0.25, this.vw * 1.05),
        y: rand(-4, this.groundY * 0.35),
        vx: -rand(220, 320),
        vy: rand(80, 140),
        life,
        max: life,
        len: Math.round(rand(12, 22)),
      });
    }
    for (const s of this.shootingStars) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
    }
    this.shootingStars = this.shootingStars.filter((s) => s.life > 0 && s.x > -30 && s.y < this.groundY - 24);
  }

  private updateParticles(dt: number, scroll: number) {
    for (const p of this.particles) {
      p.life -= dt;
      const damp = Math.max(0, 1 - p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      // Particles live in the world, so they drift back with the ground (text stays put).
      p.x += p.vx * dt - (p.text || p.fixed ? 0 : scroll * dt);
      p.y += p.vy * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  private spawn() {
    const x = this.vw + 4;
    let o: Obstacle;
    if (this.score >= METEOR_MIN_SCORE && Math.random() < 0.3) {
      o = { kind: "meteor", x, elev: METEOR_ELEV, w: 18, h: 9, pipes: [] };
    } else {
      const maxCount = this.speed > 380 ? 3 : this.speed > 280 ? 2 : 1;
      const count = 1 + Math.floor(Math.random() * maxCount);
      const pipes = Array.from({ length: count }, (_, i) => ({
        dx: i * (PIPE_CAP + PIPE_GAP),
        h: pick(PIPE_HEIGHTS),
      }));
      const w = count * PIPE_CAP + (count - 1) * PIPE_GAP;
      o = { kind: "pipe", x, elev: 0, w, h: Math.max(...pipes.map((p) => p.h)), pipes };
    }
    this.obstacles.push(o);
    // Gap scales with speed so there is always time to land and react.
    const minGap = this.speed * 0.9;
    this.nextSpawn = o.w + minGap + Math.random() * minGap * 0.9;
  }

  // ---- Monster ---------------------------------------------------------------

  private updateMonster(dt: number, now: number) {
    if (!this.monster && this.score >= this.nextMonsterAt) {
      const hp = Math.max(1, Math.floor(this.score / MONSTER_EVERY));
      this.monster = {
        x: this.vw + 6,
        elev: 0,
        vy: 0,
        onGround: true,
        hp,
        maxHp: hp,
        jumpIn: rand(1, 2.5),
        shootIn: rand(1.2, 2),
        hurtFor: 0,
        mouthFor: 0,
      };
      this.nextMonsterAt = (Math.floor(this.score / MONSTER_EVERY) + 1) * MONSTER_EVERY;
      this.warnUntil = now + 1600;
    }
    const m = this.monster;
    if (!m) return;

    // Walk in from the right edge, then hold position there.
    const home = this.monsterHomeX();
    const arrived = m.x <= home + 0.5;
    m.x = arrived ? home : Math.max(home, m.x - 70 * dt);
    m.hurtFor = Math.max(0, m.hurtFor - dt);
    m.mouthFor = Math.max(0, m.mouthFor - dt);

    // Random hops
    if (m.onGround) {
      m.jumpIn -= dt;
      if (m.jumpIn <= 0 && arrived) {
        m.onGround = false;
        m.vy = rand(260, 380);
        m.jumpIn = rand(0.8, 3);
      }
    } else {
      m.vy -= MONSTER_GRAVITY * dt;
      m.elev += m.vy * dt;
      if (m.elev <= 0) {
        m.elev = 0;
        m.vy = 0;
        m.onGround = true;
        this.burst(m.x + MONSTER_W / 2, this.groundY, 5, SMOKE, { speed: 30, life: 0.4, size: 2, grow: 2 });
      }
    }

    // Breathe fire at a random lane (low = jump over it, high = duck under it)
    m.shootIn -= dt;
    if (m.shootIn <= 0 && arrived && m.onGround) {
      this.fireballs.push({ x: m.x - 6, elev: pick(FIRE_LANES), speed: 150 + this.speed * 0.35 });
      m.mouthFor = 0.3;
      m.shootIn = rand(1.4, 2.8);
    }
  }

  private monsterBox(m: Monster): Box {
    const top = this.groundY - m.elev - MONSTER_H;
    return { x: m.x + 3, y: top + 3, w: MONSTER_W - 6, h: MONSTER_H - 3 };
  }

  // ---- Projectiles -----------------------------------------------------------

  private rocketBox(k: Rocket): Box {
    // Taller than the sprite so a shoulder-height shot reliably clips meteors and pipe caps.
    return { x: k.x, y: k.y - 4, w: 9, h: 9 };
  }

  private fireBox(f: Fireball): Box {
    return { x: f.x + 1, y: this.groundY - f.elev - 5, w: 8, h: 4 };
  }

  private updateRockets(dt: number, now: number) {
    this.trailTimer -= dt;
    const trail = this.trailTimer <= 0;
    if (trail) this.trailTimer = 0.03;

    const alive: Rocket[] = [];
    for (const k of this.rockets) {
      k.x += ROCKET_SPEED * dt;
      if (trail) this.burst(k.x - 1, k.y + 1, 1, SMOKE, { speed: 6, life: 0.3, size: 1, grow: 2 });
      if (k.x > this.vw + 10 || this.rocketHit(k, now)) continue;
      alive.push(k);
    }
    this.rockets = alive;
  }

  /** Resolves what the rocket struck, if anything. Returns true when it is used up. */
  private rocketHit(k: Rocket, now: number): boolean {
    const box = this.rocketBox(k);

    // Shoot down a fireball: both explode
    const fi = this.fireballs.findIndex((f) => overlap(box, this.fireBox(f)));
    if (fi >= 0) {
      const f = this.fireballs[fi];
      this.fireballs.splice(fi, 1);
      this.explode(f.x + 5, this.groundY - f.elev - 3, FIRE_DEBRIS);
      return true;
    }

    for (const o of this.obstacles) {
      if (o.destroyed) continue;
      if (o.kind === "meteor") {
        if (overlap(box, this.meteorBox(o))) {
          o.destroyed = true;
          this.explode(o.x + 5, this.groundY - o.elev - 5, METEOR_DEBRIS);
          return true;
        }
        continue;
      }
      // Pipes in a row are destroyed one at a time.
      const p = o.pipes.find((q) => this.pipeBoxes(o, q).some((b) => overlap(box, b)));
      if (p) {
        o.pipes = o.pipes.filter((q) => q !== p);
        if (o.pipes.length === 0) o.destroyed = true;
        this.explode(o.x + p.dx + PIPE_CAP / 2, this.groundY - p.h / 2, PIPE_DEBRIS);
        return true;
      }
    }

    const m = this.monster;
    if (m && overlap(box, this.monsterBox(m))) {
      m.hp -= 1;
      m.hurtFor = 0.12;
      // The monster runs in place, so its effects stay with it on screen.
      this.burst(k.x + 6, k.y + 1, 6, MONSTER_DEBRIS, { speed: 40, life: 0.6, size: 1, grow: 0, fixed: true });
      if (m.hp <= 0) {
        const cy = this.groundY - m.elev - MONSTER_H / 2;
        this.explode(m.x + MONSTER_W / 2, cy, MONSTER_DEBRIS, true, true);
        this.popup(m.x + MONSTER_W / 2, cy - 24, `+${MONSTER_BONUS}`);
        this.bonus += MONSTER_BONUS;
        this.updateScore(now);
        this.monster = null;
        this.nextMonsterAt = (Math.floor(this.score / MONSTER_EVERY) + 1) * MONSTER_EVERY;
      }
      return true;
    }
    return false;
  }

  private updateFireballs(dt: number) {
    for (const f of this.fireballs) f.x -= f.speed * dt;
    // Fireballs pass straight through pipes and meteors without harming them.
    this.fireballs = this.fireballs.filter((f) => f.x > -16);
  }

  // ---- Collisions ------------------------------------------------------------

  private robotBoxes(): Box[] {
    const r = this.robot;
    const size = r.ducking ? DUCK : STAND;
    const left = this.robotX();
    const top = this.groundY - r.elev - size.h;
    return (r.ducking ? DUCK_BOXES : STAND_BOXES).map((b) => ({ ...b, x: left + b.x, y: top + b.y }));
  }

  private meteorBox(o: Obstacle): Box {
    return { x: o.x + 1, y: this.groundY - o.elev - o.h + 1, w: 8, h: 7 };
  }

  private pipeBoxes(o: Obstacle, p: Pipe): Box[] {
    const gy = this.groundY;
    return [
      { x: o.x + p.dx + 1, y: gy - p.h + 1, w: PIPE_CAP - 2, h: PIPE_CAP_H - 1 },
      { x: o.x + p.dx + 3, y: gy - p.h + PIPE_CAP_H, w: PIPE_BODY - 2, h: p.h - PIPE_CAP_H },
    ];
  }

  private robotHit() {
    const rb = this.robotBoxes();
    const rx = this.robotX();
    const hits = (b: Box) => rb.some((r) => overlap(r, b));
    for (const o of this.obstacles) {
      if (o.destroyed || o.x > rx + DUCK.w || o.x + o.w < rx) continue;
      if (o.kind === "meteor" ? hits(this.meteorBox(o)) : o.pipes.some((p) => this.pipeBoxes(o, p).some(hits))) return true;
    }
    return this.fireballs.some((f) => hits(this.fireBox(f)));
  }

  // ---- Render ----------------------------------------------------------------

  private render(now: number) {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.imageSmoothingEnabled = false;

    this.drawSky(now);
    this.drawGround();
    this.drawMonster();
    for (const o of this.obstacles) this.drawObstacle(o);
    this.drawProjectiles(now);
    this.drawRobot();
    this.drawParticles();
    this.drawHud(now);
    if (this.state === "running" && now < this.warnUntil && Math.floor(now / 200) % 2 === 0) {
      this.text("MONSTER DATANG!", this.vw / 2, Math.round(this.vh * 0.26), 8, COLORS.fireOrange, "center");
    }
    if (this.state === "ready") this.drawReady(now);
    if (this.state === "over") this.drawGameOver(now);
  }

  private drawSky(now: number) {
    const ctx = this.ctx;
    for (const s of this.stars) {
      if (Math.sin(now / 700 + s.phase) < -0.7) continue; // twinkle
      ctx.fillStyle = s.color;
      ctx.fillRect(Math.floor(s.x), s.y, s.size, s.size);
    }
    if (this.moon) {
      ctx.drawImage(this.moon, Math.round((this.vw - this.moon.width) / 2), Math.round(this.vh * 0.04));
    }

    // Shooting stars: bright head, trail fading through purple to dim.
    for (const s of this.shootingStars) {
      const speed = Math.hypot(s.vx, s.vy);
      const ux = s.vx / speed;
      const uy = s.vy / speed;
      const t = s.life / s.max;
      ctx.globalAlpha = Math.min(1, t * 2.5); // fade out at the end
      for (let i = 0; i < s.len; i++) {
        const f = i / s.len;
        ctx.fillStyle = i < 2 ? COLORS.white : f < 0.4 ? COLORS.purpleLight : f < 0.7 ? COLORS.purple : COLORS.dim;
        ctx.fillRect(Math.round(s.x - ux * i), Math.round(s.y - uy * i), 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawGround() {
    const ctx = this.ctx;
    const gy = this.groundY;
    ctx.fillStyle = COLORS.white;
    ctx.fillRect(0, gy, this.vw, 1);

    const offset = Math.floor(this.distance);
    for (let x = 0; x < this.vw; x++) {
      const wx = x + offset;
      const h = hash(wx);
      if (h > 0.05) continue;
      const y = gy + 3 + Math.floor(hash(wx * 7 + 3) * 10);
      ctx.fillStyle = h < 0.015 ? COLORS.purple : COLORS.dim;
      ctx.fillRect(x, y, h < 0.01 ? 3 : 1, 1);
    }
  }

  private drawObstacle(o: Obstacle) {
    if (o.destroyed) return;
    const ctx = this.ctx;
    const x = Math.round(o.x);
    if (o.kind === "meteor") {
      const frame = Math.floor(this.distance / 14) % 2 === 0 ? this.sprites.meteorA : this.sprites.meteorB;
      ctx.drawImage(frame, x, this.groundY - o.elev - o.h);
      return;
    }
    for (const p of o.pipes) this.drawPipe(x + p.dx, p.h);
  }

  private drawPipe(x: number, h: number) {
    const ctx = this.ctx;
    const top = this.groundY - h;
    const bx = x + (PIPE_CAP - PIPE_BODY) / 2;
    const bodyTop = top + PIPE_CAP_H;
    const bodyH = h - PIPE_CAP_H;

    ctx.fillStyle = COLORS.pipeDark;
    ctx.fillRect(bx, bodyTop, PIPE_BODY, bodyH);
    ctx.fillStyle = COLORS.pipe;
    ctx.fillRect(bx + 1, bodyTop, PIPE_BODY - 2, bodyH);
    ctx.fillStyle = COLORS.pipeLight;
    ctx.fillRect(bx + 2, bodyTop, 2, bodyH);

    ctx.fillStyle = COLORS.pipeDark;
    ctx.fillRect(x, top, PIPE_CAP, PIPE_CAP_H);
    ctx.fillStyle = COLORS.pipe;
    ctx.fillRect(x + 1, top + 1, PIPE_CAP - 2, PIPE_CAP_H - 2);
    ctx.fillStyle = COLORS.pipeLight;
    ctx.fillRect(x + 2, top + 1, 2, PIPE_CAP_H - 2);
  }

  private drawMonster() {
    const m = this.monster;
    if (!m) return;
    const ctx = this.ctx;
    const leg = !m.onGround ? 1 : this.state === "running" ? Math.floor(this.distance / 16) % 2 : 0;
    const img = this.sprites.monster[m.hurtFor > 0 ? 1 : 0][m.mouthFor > 0 ? 1 : 0][leg];
    const x = Math.round(m.x);
    const top = Math.round(this.groundY - m.elev - MONSTER_H);
    ctx.drawImage(img, x, top);

    // HP bar
    const bw = MONSTER_W - 4;
    ctx.fillStyle = COLORS.brownDark;
    ctx.fillRect(x + 2, top - 6, bw, 3);
    ctx.fillStyle = COLORS.white;
    ctx.fillRect(x + 3, top - 5, Math.ceil((bw - 2) * (m.hp / m.maxHp)), 1);
  }

  private drawProjectiles(now: number) {
    const ctx = this.ctx;
    const fire = Math.floor(now / 80) % 2 === 0 ? this.sprites.fireA : this.sprites.fireB;
    for (const f of this.fireballs) ctx.drawImage(fire, Math.round(f.x), Math.round(this.groundY - f.elev - 6));
    for (const k of this.rockets) ctx.drawImage(this.sprites.rocket, Math.round(k.x), Math.round(k.y));
  }

  private drawRobot() {
    const ctx = this.ctx;
    const r = this.robot;
    const s = this.sprites;
    const step = Math.floor(this.distance / 10) % 2 === 0;
    let img = s.stand;
    if (this.state === "over") img = s.dead;
    else if (!r.onGround) img = s.stand;
    else if (r.ducking) img = step ? s.duckA : s.duckB;
    else if (this.state === "running") img = step ? s.runA : s.runB;
    const x = this.robotX();
    const top = Math.round(this.groundY - r.elev - img.height);
    ctx.drawImage(img, x, top);

    // Bazooka: empty while reloading, rocket in the muzzle when ready
    const b = this.bazookaPos();
    ctx.drawImage(this.reload > 0 ? s.bazookaEmpty : s.bazookaLoaded, b.x, b.y);

    // Reload bar above the robot's head
    if (this.reload > 0 && this.state === "running") {
      const w = 16;
      const by = top - 5;
      ctx.fillStyle = COLORS.dim;
      ctx.fillRect(x, by, w, 3);
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(x + 1, by + 1, w - 2, 1);
      ctx.fillStyle = COLORS.purple;
      ctx.fillRect(x + 1, by + 1, Math.floor((w - 2) * (1 - this.reload / RELOAD_TIME)), 1);
    }
  }

  private drawParticles() {
    const ctx = this.ctx;
    for (const p of this.particles) {
      const t = p.life / p.max; // 1 -> 0
      ctx.globalAlpha = Math.min(1, t * 1.6);
      if (p.text) {
        this.text(p.text, p.x, p.y, 8, p.color, "center");
        continue;
      }
      const size = Math.max(1, Math.round(p.size + p.grow * (1 - t)));
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x - size / 2), Math.round(p.y - size / 2), size, size);
    }
    ctx.globalAlpha = 1;
  }

  // ---- Text ------------------------------------------------------------------

  private text(str: string, x: number, y: number, size: number, color: string, align: "left" | "center" | "right" = "left") {
    const ctx = this.ctx;
    ctx.font = `${size}px ${this.font}`;
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    const w = ctx.measureText(str).width;
    const left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
    ctx.fillStyle = color;
    ctx.fillText(str, Math.round(left), Math.round(y));
    return w;
  }

  private drawHud(now: number) {
    if (this.state === "ready" && this.hi === 0) return;
    const right = this.vw - 10;
    const flashing = now < this.flashUntil && Math.floor(now / 150) % 2 === 0;
    let w = 0;
    if (this.state !== "ready") {
      w = this.text(pad(this.score), right, 10, 8, flashing ? COLORS.bg : COLORS.white, "right");
    }
    if (this.hi > 0) {
      this.text(`HI ${pad(this.hi)}`, right - w - (w ? 16 : 0), 10, 8, COLORS.purpleLight, "right");
    }
  }

  private drawReady(now: number) {
    const cx = this.vw / 2;
    const y = Math.round(this.vh * 0.22);
    this.text("ROBO RUN", cx + 2, y + 2, 16, COLORS.purpleDark, "center");
    this.text("ROBO RUN", cx, y, 16, COLORS.purple, "center");
    if (Math.floor(now / 500) % 2 === 0) {
      this.text("TEKAN SPASI UNTUK MULAI", cx, y + 30, 8, COLORS.white, "center");
    }
    this.text("ATAS = LOMPAT    BAWAH = MENUNDUK", cx, y + 48, 8, COLORS.dim, "center");
    this.text("SPASI = TEMBAK BASOKA", cx, y + 62, 8, COLORS.dim, "center");
  }

  private drawGameOver(now: number) {
    const cx = this.vw / 2;
    const y = Math.round(this.vh * 0.26);
    this.text("GAME OVER", cx + 2, y + 2, 16, COLORS.purpleDark, "center");
    this.text("GAME OVER", cx, y, 16, COLORS.white, "center");
    this.text(this.newHi ? `REKOR BARU! ${pad(this.score)}` : `SKOR ${pad(this.score)}`, cx, y + 30, 8, COLORS.purpleLight, "center");
    if (now - this.overAt > RESTART_DELAY && Math.floor(now / 500) % 2 === 0) {
      this.text("TEKAN SPASI UNTUK MAIN LAGI", cx, y + 48, 8, COLORS.white, "center");
    }
  }
}
