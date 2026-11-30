// Procedural artwork for share cards. Every scene is generated on the device from a
// seed derived from the card's text, so the same verse always gets the same artwork,
// every language works offline, and nothing is fetched or uploaded.

export type ArtworkScene = "hills" | "waters" | "mountains" | "night" | "olive" | "rays";
export type ArtworkMood = "dawn" | "dusk" | "morning" | "golden" | "night";
export type Artwork = { scene: ArtworkScene; mood: ArtworkMood; seed: number };

type MoodColors = {
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  sun: string;
  landNear: string;
  landFar: string;
};

export const ARTWORK_MOODS: Record<ArtworkMood, MoodColors> = {
  dawn: { skyTop: "#24404f", skyMid: "#c98d68", skyHorizon: "#f4d6a6", sun: "#fff4d6", landNear: "#1b2f2a", landFar: "#8fa59a" },
  dusk: { skyTop: "#2a2445", skyMid: "#a2597a", skyHorizon: "#f2b58c", sun: "#ffe2c2", landNear: "#1e1a2e", landFar: "#857596" },
  morning: { skyTop: "#6f9fb2", skyMid: "#c4dad4", skyHorizon: "#f3ead2", sun: "#fffaf0", landNear: "#2f4a3d", landFar: "#a9bfb2" },
  golden: { skyTop: "#4a3b22", skyMid: "#c88f3c", skyHorizon: "#f7d58b", sun: "#fff6dc", landNear: "#2b2416", landFar: "#a68b5b" },
  night: { skyTop: "#070d1c", skyMid: "#142445", skyHorizon: "#2d4a6b", sun: "#f3efe0", landNear: "#050a10", landFar: "#22364c" },
};

const ALL_SCENES: ArtworkScene[] = ["hills", "waters", "mountains", "olive", "rays", "night"];
const DAY_MOODS: ArtworkMood[] = ["dawn", "dusk", "morning", "golden"];

// Imagery in the text chooses the scene; anything else falls back to a seeded choice.
const SCENE_KEYWORDS: Array<[ArtworkScene, RegExp]> = [
  ["night", /\b(night|nights|stars?|moon|darkness|sleep|watches)\b/i],
  ["waters", /\b(waters?|rivers?|seas?|streams?|rain|wells?|fountains?|still|thirst|thirsty|waves?|springs?)\b/i],
  ["mountains", /\b(mountains?|hills?|rocks?|refuge|fortress|strength|strong|lift|heights?)\b/i],
  ["olive", /\b(vines?|fruits?|trees?|branch(es)?|olives?|seeds?|harvest|grow|grows|roots?|gardens?|fields?|flowers?|grass|sow|reap)\b/i],
  ["rays", /\b(light|lamps?|sun|morning|dawn|shine|shines|glory|bright|joy|hope|heaven)\b/i],
  ["hills", /\b(paths?|ways?|walk|walks|steps?|journey|road|plans?|counsel|direct|guide|lead)\b/i],
];

/** FNV-1a: a small, stable hash so a card's artwork never changes between renders. */
export function hashSeed(text: string) {
  let hash = 0x811c9dc5;
  for (const char of text) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** Mulberry32 pseudo-random generator in [0, 1). */
export function createSeededRandom(seed: number) {
  let state = seed >>> 0 || 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickArtwork(text: string, options: { fallbackScene?: ArtworkScene } = {}): Artwork {
  const normalized = text.replace(/\s+/g, " ").trim();
  const seed = hashSeed(normalized);
  const random = createSeededRandom(seed);
  const matched = SCENE_KEYWORDS.find(([, pattern]) => pattern.test(normalized))?.[0];
  const scene = matched ?? options.fallbackScene ?? ALL_SCENES[Math.floor(random() * ALL_SCENES.length)];
  const mood = scene === "night" ? "night" : DAY_MOODS[Math.floor(random() * DAY_MOODS.length)];
  return { scene, mood, seed };
}

// ---------------------------------------------------------------------------
// Color helpers
// ---------------------------------------------------------------------------

function hexToRgb(hex: string) {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255] as const;
}

function rgba(hex: string, alpha: number) {
  const [red, green, blue] = hexToRgb(hex);
  return `rgba(${red}, ${green}, ${blue}, ${Math.max(0, Math.min(1, alpha))})`;
}

export function mixColor(from: string, to: string, amount: number) {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  const t = Math.max(0, Math.min(1, amount));
  const channel = (index: number) => Math.round(a[index] + (b[index] - a[index]) * t).toString(16).padStart(2, "0");
  return `#${channel(0)}${channel(1)}${channel(2)}`;
}

// ---------------------------------------------------------------------------
// Drawing primitives
// ---------------------------------------------------------------------------

type Ctx = CanvasRenderingContext2D;
type Random = () => number;
type Ridge = (x: number) => number;

function smoothRidge(random: Random, width: number, baseY: number, amplitude: number): Ridge {
  const waves = Array.from({ length: 3 }, (_, index) => ({
    frequency: ((index + 1) * (0.55 + random() * 0.9) * Math.PI * 2) / width,
    phase: random() * Math.PI * 2,
    amplitude: (amplitude / (index + 1)) * (0.6 + random() * 0.6),
  }));
  return (x) => baseY - waves.reduce((sum, wave) => sum + Math.sin(x * wave.frequency + wave.phase) * wave.amplitude, 0);
}

function jaggedRidge(random: Random, width: number, baseY: number, amplitude: number, roughness = 0.52): Ridge {
  const size = 129;
  const points = new Array<number>(size).fill(0);
  points[0] = random() * amplitude;
  points[size - 1] = random() * amplitude;
  let step = size - 1;
  let scale = amplitude;
  while (step > 1) {
    const half = step / 2;
    for (let index = half; index < size; index += step) {
      points[index] = (points[index - half] + points[index + half]) / 2 + (random() - 0.35) * scale;
    }
    scale *= roughness;
    step = half;
  }
  return (x) => {
    const position = Math.max(0, Math.min(size - 1.001, (x / width) * (size - 1)));
    const index = Math.floor(position);
    const fraction = position - index;
    return baseY - (points[index] * (1 - fraction) + points[index + 1] * fraction);
  };
}

function fillRidge(context: Ctx, ridge: Ridge, width: number, height: number, top: string, bottom: string, topY: number) {
  context.beginPath();
  context.moveTo(-4, height + 4);
  for (let x = -4; x <= width + 8; x += 6) context.lineTo(x, ridge(x));
  context.lineTo(width + 8, height + 4);
  context.closePath();
  const gradient = context.createLinearGradient(0, topY, 0, height);
  gradient.addColorStop(0, top);
  gradient.addColorStop(1, bottom);
  context.fillStyle = gradient;
  context.fill();
}

function drawMist(context: Ctx, y: number, width: number, thickness: number, color: string, alpha: number) {
  const gradient = context.createLinearGradient(0, y - thickness, 0, y + thickness * 0.4);
  gradient.addColorStop(0, rgba(color, 0));
  gradient.addColorStop(0.7, rgba(color, alpha));
  gradient.addColorStop(1, rgba(color, 0));
  context.fillStyle = gradient;
  context.fillRect(0, y - thickness, width, thickness * 1.4);
}

function drawSky(context: Ctx, width: number, height: number, horizon: number, colors: MoodColors) {
  const gradient = context.createLinearGradient(0, 0, 0, horizon);
  gradient.addColorStop(0, colors.skyTop);
  gradient.addColorStop(0.6, colors.skyMid);
  gradient.addColorStop(1, colors.skyHorizon);
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
}

function drawSun(context: Ctx, x: number, y: number, radius: number, colors: MoodColors, intensity = 1, discAlpha = 0.96) {
  context.save();
  context.globalCompositeOperation = "screen";
  const glow = context.createRadialGradient(x, y, radius * 0.2, x, y, radius * 8);
  glow.addColorStop(0, rgba(colors.sun, 0.8 * intensity));
  glow.addColorStop(0.22, rgba(colors.skyHorizon, 0.38 * intensity));
  glow.addColorStop(1, rgba(colors.skyHorizon, 0));
  context.fillStyle = glow;
  context.fillRect(x - radius * 8, y - radius * 8, radius * 16, radius * 16);
  context.restore();
  const disc = context.createRadialGradient(x, y, radius * 0.7, x, y, radius);
  disc.addColorStop(0, rgba(colors.sun, discAlpha));
  disc.addColorStop(1, rgba(colors.sun, discAlpha * 0.82));
  context.fillStyle = disc;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}

function drawRays(context: Ctx, random: Random, x: number, y: number, length: number, colors: MoodColors, direction: number, spread: number, count: number, strength = 1) {
  context.save();
  context.globalCompositeOperation = "screen";
  for (let index = 0; index < count; index += 1) {
    const angle = direction + (random() - 0.5) * spread;
    const width = 0.02 + random() * 0.05;
    const endLeft = [x + Math.cos(angle - width) * length, y + Math.sin(angle - width) * length];
    const endRight = [x + Math.cos(angle + width) * length, y + Math.sin(angle + width) * length];
    const gradient = context.createLinearGradient(x, y, x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    gradient.addColorStop(0, rgba(colors.sun, (0.12 + random() * 0.12) * strength));
    gradient.addColorStop(1, rgba(colors.sun, 0));
    context.fillStyle = gradient;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(endLeft[0], endLeft[1]);
    context.lineTo(endRight[0], endRight[1]);
    context.closePath();
    context.fill();
  }
  context.restore();
}

function drawCloud(context: Ctx, random: Random, centerX: number, centerY: number, width: number, color: string, alpha: number) {
  for (let index = 0; index < 10; index += 1) {
    const x = centerX + (random() - 0.5) * width;
    const y = centerY + (random() - 0.5) * width * 0.14;
    const radius = width * (0.1 + random() * 0.14);
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, rgba(color, alpha));
    gradient.addColorStop(1, rgba(color, 0));
    context.fillStyle = gradient;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
}

function drawBirds(context: Ctx, random: Random, width: number, height: number, color: string) {
  const count = 3 + Math.floor(random() * 3);
  const flockX = width * (0.18 + random() * 0.5);
  const flockY = height * (0.16 + random() * 0.18);
  context.strokeStyle = rgba(color, 0.62);
  context.lineCap = "round";
  for (let index = 0; index < count; index += 1) {
    const x = flockX + index * width * 0.035 + random() * 18;
    const y = flockY + (random() - 0.5) * height * 0.08;
    const size = width * (0.009 + random() * 0.008);
    context.lineWidth = Math.max(1.6, size * 0.22);
    context.beginPath();
    context.moveTo(x - size, y - size * 0.25);
    context.quadraticCurveTo(x - size * 0.45, y - size * 0.7, x, y);
    context.quadraticCurveTo(x + size * 0.45, y - size * 0.7, x + size, y - size * 0.25);
    context.stroke();
  }
}

function drawVignette(context: Ctx, width: number, height: number, strength = 0.34) {
  const gradient = context.createRadialGradient(width / 2, height * 0.45, Math.min(width, height) * 0.3, width / 2, height * 0.45, Math.max(width, height) * 0.78);
  gradient.addColorStop(0, "rgba(0, 0, 0, 0)");
  gradient.addColorStop(1, `rgba(0, 0, 0, ${strength})`);
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
}

// ---------------------------------------------------------------------------
// Scenes
// ---------------------------------------------------------------------------

function sceneHills(context: Ctx, random: Random, width: number, height: number, colors: MoodColors) {
  const horizon = height * 0.56;
  drawSky(context, width, height, horizon, colors);
  drawCloud(context, random, width * (0.2 + random() * 0.3), height * 0.22, width * 0.5, colors.skyHorizon, 0.18);
  const sunX = width * (0.3 + random() * 0.4);
  drawSun(context, sunX, horizon - height * 0.02, height * 0.06, colors);
  drawRays(context, random, sunX, horizon - height * 0.02, width * 0.9, colors, -Math.PI / 2, Math.PI * 1.1, 14, 0.7);

  const layers = 5;
  let nearest: Ridge = () => height;
  for (let index = 0; index < layers; index += 1) {
    const depth = index / (layers - 1);
    const baseY = horizon + height * (0.02 + depth * 0.3);
    const ridge = smoothRidge(random, width, baseY, height * (0.035 + depth * 0.05));
    const color = mixColor(colors.landFar, colors.landNear, depth);
    fillRidge(context, ridge, width, height, mixColor(color, colors.skyHorizon, 0.12 * (1 - depth)), mixColor(color, colors.landNear, 0.35), baseY - height * 0.08);
    if (index < layers - 1) drawMist(context, baseY + height * 0.03, width, height * 0.06, colors.skyHorizon, 0.22 * (1 - depth));
    nearest = ridge;
  }

  // A lit path climbs the nearest hill and disappears over its crest.
  const crestX = sunX + (random() - 0.5) * width * 0.16;
  const crestY = nearest(crestX) + 3;
  const sway = (random() - 0.5) * width * 0.4;
  const path = context.createLinearGradient(0, crestY, 0, height);
  path.addColorStop(0, rgba(colors.sun, 0.55));
  path.addColorStop(1, rgba(colors.skyHorizon, 0.32));
  context.fillStyle = path;
  context.beginPath();
  context.moveTo(width * 0.4, height + 2);
  context.bezierCurveTo(width * 0.42 + sway, height * 0.95, crestX - sway * 0.6 - 6, crestY + height * 0.1, crestX - 2, crestY);
  context.lineTo(crestX + 2, crestY);
  context.bezierCurveTo(crestX - sway * 0.6 + 8, crestY + height * 0.1, width * 0.58 + sway, height * 0.95, width * 0.62, height + 2);
  context.closePath();
  context.fill();
  drawBirds(context, random, width, height, colors.landNear);
}

function sceneWaters(context: Ctx, random: Random, width: number, height: number, colors: MoodColors) {
  const horizon = height * 0.54;
  drawSky(context, width, height, horizon, colors);
  drawCloud(context, random, width * (0.6 + random() * 0.25), height * 0.18, width * 0.55, colors.skyHorizon, 0.2);
  const sunX = width * (0.3 + random() * 0.4);
  drawSun(context, sunX, horizon - height * 0.09, height * 0.055, colors);

  const ridges = [0, 1].map((index) => jaggedRidge(random, width, horizon, height * (0.12 - index * 0.04), 0.5));
  ridges.forEach((ridge, index) => {
    const color = mixColor(colors.landFar, colors.landNear, 0.2 + index * 0.3);
    fillRidge(context, ridge, width, horizon, color, mixColor(color, colors.landNear, 0.3), horizon - height * 0.12);
  });

  const water = context.createLinearGradient(0, horizon, 0, height);
  water.addColorStop(0, mixColor(colors.skyHorizon, colors.skyMid, 0.35));
  water.addColorStop(0.5, mixColor(colors.skyMid, colors.skyTop, 0.5));
  water.addColorStop(1, mixColor(colors.skyTop, "#000000", 0.25));
  context.fillStyle = water;
  context.fillRect(0, horizon, width, height - horizon);

  // Mirrored mountains, softened as a reflection.
  ridges.forEach((ridge, index) => {
    context.beginPath();
    context.moveTo(-4, horizon);
    for (let x = -4; x <= width + 8; x += 6) context.lineTo(x, horizon * 2 - ridge(x));
    context.lineTo(width + 8, horizon);
    context.closePath();
    context.fillStyle = rgba(mixColor(colors.landFar, colors.landNear, 0.2 + index * 0.3), 0.32);
    context.fill();
  });

  context.save();
  context.globalCompositeOperation = "screen";
  for (let y = horizon + 2; y < height; y += 5) {
    const depth = (y - horizon) / (height - horizon);
    const spread = (10 + depth * width * 0.12) * (0.4 + random());
    context.fillStyle = rgba(colors.sun, 0.55 * (1 - depth) * (0.4 + random() * 0.6));
    context.fillRect(sunX - spread / 2 + (random() - 0.5) * 12, y, spread, 2);
  }
  context.restore();
  for (let index = 0; index < 46; index += 1) {
    const y = horizon + 6 + random() * (height - horizon);
    const depth = (y - horizon) / (height - horizon);
    context.fillStyle = rgba("#ffffff", 0.05 + depth * 0.06);
    context.fillRect(random() * width, y, 20 + random() * 120 * (0.4 + depth), 1.5 + depth * 1.5);
  }
  drawMist(context, horizon + 4, width, height * 0.05, colors.skyHorizon, 0.3);
}

function sceneMountains(context: Ctx, random: Random, width: number, height: number, colors: MoodColors) {
  const horizon = height * 0.6;
  drawSky(context, width, height, horizon, colors);
  const sunX = width * (0.28 + random() * 0.44);
  const sunY = height * (0.34 + random() * 0.1);
  drawSun(context, sunX, sunY, height * 0.05, colors, 0.9);
  drawRays(context, random, sunX, sunY, width, colors, Math.PI / 2, Math.PI * 1.2, 12, 0.55);
  const layers = 5;
  for (let index = 0; index < layers; index += 1) {
    const depth = index / (layers - 1);
    const baseY = height * (0.62 + depth * 0.32);
    const ridge = jaggedRidge(random, width, baseY, height * (0.2 - depth * 0.1), 0.54);
    const color = mixColor(colors.landFar, colors.landNear, depth);
    fillRidge(context, ridge, width, height, mixColor(color, colors.skyHorizon, 0.18 * (1 - depth)), mixColor(color, colors.landNear, 0.4), baseY - height * 0.2);
    if (index < layers - 1) drawMist(context, baseY + height * 0.02, width, height * 0.09, colors.skyHorizon, 0.3 * (1 - depth * 0.6));
  }
  drawBirds(context, random, width, height, colors.landNear);
}

function sceneNight(context: Ctx, random: Random, width: number, height: number, colors: MoodColors) {
  const horizon = height * 0.7;
  drawSky(context, width, height, horizon, colors);

  context.save();
  context.translate(width * 0.45, height * 0.4);
  context.rotate(-0.42);
  context.scale(1, 0.22);
  const band = context.createRadialGradient(0, 0, 0, 0, 0, width * 0.75);
  band.addColorStop(0, "rgba(206, 214, 255, 0.2)");
  band.addColorStop(0.5, "rgba(170, 160, 230, 0.08)");
  band.addColorStop(1, "rgba(170, 160, 230, 0)");
  context.fillStyle = band;
  context.fillRect(-width, -width, width * 2, width * 2);
  context.restore();

  for (let index = 0; index < 280; index += 1) {
    const x = random() * width;
    const y = random() * horizon * 0.95;
    const radius = random() ** 3 * 1.8 + 0.4;
    const alpha = 0.35 + random() * 0.65;
    if (random() > 0.965) {
      const glow = context.createRadialGradient(x, y, 0, x, y, radius * 7);
      glow.addColorStop(0, `rgba(255, 248, 230, ${alpha * 0.55})`);
      glow.addColorStop(1, "rgba(255, 248, 230, 0)");
      context.fillStyle = glow;
      context.fillRect(x - radius * 7, y - radius * 7, radius * 14, radius * 14);
    }
    context.fillStyle = `rgba(255, 250, 238, ${alpha})`;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  const moonX = width * (0.62 + random() * 0.22);
  const moonY = height * (0.2 + random() * 0.12);
  const moonRadius = height * 0.065;
  drawSun(context, moonX, moonY, moonRadius, { ...colors, skyHorizon: "#8fa6c9" }, 0.55);
  for (let index = 0; index < 5; index += 1) {
    context.fillStyle = "rgba(120, 118, 100, 0.08)";
    context.beginPath();
    context.arc(moonX + (random() - 0.5) * moonRadius, moonY + (random() - 0.5) * moonRadius, moonRadius * (0.12 + random() * 0.18), 0, Math.PI * 2);
    context.fill();
  }

  drawMist(context, horizon, width, height * 0.12, colors.skyHorizon, 0.4);
  for (let index = 0; index < 3; index += 1) {
    const depth = index / 2;
    const baseY = horizon + height * depth * 0.18;
    const ridge = smoothRidge(random, width, baseY, height * (0.04 + depth * 0.04));
    const color = mixColor(colors.landFar, colors.landNear, depth);
    fillRidge(context, ridge, width, height, color, colors.landNear, baseY - height * 0.06);
  }
}

function drawLeaf(context: Ctx, random: Random, x: number, y: number, angle: number, length: number) {
  const leafWidth = length * (0.17 + random() * 0.07);
  const tones = ["#4d6b4f", "#6f8f73", "#86a183", "#5c7a5c", "#9db097"];
  const tone = tones[Math.floor(random() * tones.length)];
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  const fill = context.createLinearGradient(0, -leafWidth, 0, leafWidth);
  fill.addColorStop(0, mixColor(tone, "#dfe7d6", 0.28));
  fill.addColorStop(1, mixColor(tone, "#1f2d22", 0.3));
  context.fillStyle = fill;
  context.beginPath();
  context.moveTo(0, 0);
  context.quadraticCurveTo(length * 0.45, -leafWidth, length, 0);
  context.quadraticCurveTo(length * 0.45, leafWidth, 0, 0);
  context.fill();
  context.strokeStyle = "rgba(240, 236, 214, 0.28)";
  context.lineWidth = 1.2;
  context.beginPath();
  context.moveTo(length * 0.04, 0);
  context.lineTo(length * 0.92, 0);
  context.stroke();
  context.restore();
}

function sceneOlive(context: Ctx, random: Random, width: number, height: number, colors: MoodColors) {
  const background = context.createRadialGradient(width * 0.66, height * 0.36, 0, width * 0.66, height * 0.36, width * 0.9);
  background.addColorStop(0, colors.skyHorizon);
  background.addColorStop(0.45, colors.skyMid);
  background.addColorStop(1, colors.skyTop);
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);
  drawSun(context, width * 0.68, height * 0.38, height * 0.17, colors, 0.45, 0.32);

  context.save();
  context.globalCompositeOperation = "screen";
  for (let index = 0; index < 26; index += 1) {
    const x = random() * width;
    const y = random() * height;
    const radius = 4 + random() * 22;
    const glow = context.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, rgba(colors.sun, 0.16 + random() * 0.14));
    glow.addColorStop(1, rgba(colors.sun, 0));
    context.fillStyle = glow;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  context.restore();

  const start = [-width * 0.04, height * (0.92 + random() * 0.08)];
  const control = [width * (0.32 + random() * 0.1), height * (0.48 + random() * 0.14)];
  const end = [width * 1.03, height * (0.12 + random() * 0.12)];
  const point = (t: number) => [
    (1 - t) ** 2 * start[0] + 2 * (1 - t) * t * control[0] + t ** 2 * end[0],
    (1 - t) ** 2 * start[1] + 2 * (1 - t) * t * control[1] + t ** 2 * end[1],
  ];
  const tangent = (t: number) => Math.atan2(
    2 * (1 - t) * (control[1] - start[1]) + 2 * t * (end[1] - control[1]),
    2 * (1 - t) * (control[0] - start[0]) + 2 * t * (end[0] - control[0])
  );

  context.save();
  context.shadowColor = "rgba(0, 0, 0, 0.22)";
  context.shadowBlur = 18;
  context.shadowOffsetY = 10;
  context.strokeStyle = "#4a3f2c";
  context.lineCap = "round";
  context.lineWidth = Math.max(4, height * 0.014);
  context.beginPath();
  context.moveTo(start[0], start[1]);
  context.quadraticCurveTo(control[0], control[1], end[0], end[1]);
  context.stroke();

  const scale = height / 420;
  let side = 1;
  for (let t = 0.06; t < 0.98; t += 0.04 + random() * 0.02) {
    const [x, y] = point(t);
    const angle = tangent(t) + side * (0.55 + random() * 0.45);
    drawLeaf(context, random, x, y, angle, (70 + random() * 45) * scale * (1.1 - t * 0.35));
    side *= -1;
  }
  for (let index = 0; index < 4; index += 1) {
    const [x, y] = point(0.25 + random() * 0.6);
    const olive = [x + (random() - 0.5) * 28 * scale, y + (10 + random() * 16) * scale];
    const radius = (9 + random() * 4) * scale;
    const fill = context.createRadialGradient(olive[0] - radius * 0.35, olive[1] - radius * 0.4, radius * 0.1, olive[0], olive[1], radius * 1.3);
    fill.addColorStop(0, index % 2 ? "#7d8a46" : "#5d4a5f");
    fill.addColorStop(1, index % 2 ? "#3a4422" : "#2a2130");
    context.fillStyle = fill;
    context.beginPath();
    context.ellipse(olive[0], olive[1], radius * 0.8, radius, 0.3, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function sceneRays(context: Ctx, random: Random, width: number, height: number, colors: MoodColors) {
  const horizon = height * 0.74;
  drawSky(context, width, height, horizon, colors);
  const sunX = width * (0.35 + random() * 0.3);
  const sunY = height * 0.2;
  drawSun(context, sunX, sunY, height * 0.07, colors, 1);
  drawRays(context, random, sunX, sunY, height * 1.4, colors, Math.PI / 2, Math.PI * 0.8, 16, 1.1);
  const cloudColor = mixColor(colors.skyHorizon, "#ffffff", 0.35);
  drawCloud(context, random, sunX - width * 0.18, sunY + height * 0.06, width * 0.5, cloudColor, 0.42);
  drawCloud(context, random, sunX + width * 0.24, sunY + height * 0.02, width * 0.45, cloudColor, 0.36);
  drawCloud(context, random, width * 0.12, height * 0.38, width * 0.4, cloudColor, 0.2);
  drawCloud(context, random, width * 0.9, height * 0.44, width * 0.38, cloudColor, 0.18);
  for (let index = 0; index < 3; index += 1) {
    const depth = index / 2;
    const baseY = horizon + height * depth * 0.14;
    const ridge = smoothRidge(random, width, baseY, height * (0.03 + depth * 0.04));
    const color = mixColor(colors.landFar, colors.landNear, depth);
    fillRidge(context, ridge, width, height, mixColor(color, colors.skyHorizon, 0.15 * (1 - depth)), colors.landNear, baseY - height * 0.06);
    if (index < 2) drawMist(context, baseY + height * 0.02, width, height * 0.05, colors.skyHorizon, 0.25);
  }
  drawBirds(context, random, width, height, colors.landNear);
}

const SCENES: Record<ArtworkScene, (context: Ctx, random: Random, width: number, height: number, colors: MoodColors) => void> = {
  hills: sceneHills,
  waters: sceneWaters,
  mountains: sceneMountains,
  night: sceneNight,
  olive: sceneOlive,
  rays: sceneRays,
};

/** Paints the artwork inside a rounded window; the caller owns everything outside it. */
export function drawArtwork(context: Ctx, artwork: Artwork, rect: { x: number; y: number; width: number; height: number; radius: number }) {
  const random = createSeededRandom(artwork.seed ^ 0x5bd1e995);
  context.save();
  context.beginPath();
  context.roundRect(rect.x, rect.y, rect.width, rect.height, rect.radius);
  context.clip();
  context.translate(rect.x, rect.y);
  SCENES[artwork.scene](context, random, rect.width, rect.height, ARTWORK_MOODS[artwork.mood]);
  drawVignette(context, rect.width, rect.height);
  context.restore();
}
