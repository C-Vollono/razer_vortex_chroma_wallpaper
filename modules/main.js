const config = {
  visualizerStyle: 'bars',
  colorMode: 'rgb',         
  customHue: 195,           
  secondaryHue: 278,        
  showClock: true,
  showMedia: true,
  hudHoverFade: true,
  hudBottomOffset: 78,
  hudScale: 1.0,
  radiusMultiplier: 1.0,
  sensitivity: 1.0,
  ambientGlow: true,
  shockwaves: true,
  glitchEffect: true,
  nightMode: 'auto',
  nightBrightness: 0.58,
  gpuShader: true,
  laserScan: true,
  chromaSync: true
};

function parseWallpaperColorToHue(colorStr, fallback) {
  if (!colorStr) return fallback;
  const parts = colorStr.split(' ').map(Number);
  if (parts.length < 3 || parts.some(isNaN)) return fallback;

  const [r, g, b] = parts;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  if (d === 0) return fallback;
  let h;
  switch (max) {
    case r: h = (g - b) / d + (g < b ? 6 : 0); break;
    case g: h = (b - r) / d + 2; break;
    case b: h = (r - g) / d + 4; break;
  }
  return Math.round(h * 60) % 360;
}

function lerpHue(h1, h2, t) {
  const diff = ((h2 - h1 + 540) % 360) - 180;
  return (h1 + diff * t + 360) % 360;
}

let isPaused = false;
let animFrameId = null;

window.wallpaperPropertyListener = {
  applyUserProperties: function(properties) {
    if (properties.visualizerstyle !== undefined) config.visualizerStyle = properties.visualizerstyle.value;
    if (properties.colormode !== undefined) config.colorMode = properties.colormode.value;
    if (properties.customcolor !== undefined) config.customHue = parseWallpaperColorToHue(properties.customcolor.value, 195);
    if (properties.secondarycolor !== undefined) config.secondaryHue = parseWallpaperColorToHue(properties.secondarycolor.value, 278);
    if (properties.showclock !== undefined) config.showClock = Boolean(properties.showclock.value);
    if (properties.showmedia !== undefined) config.showMedia = Boolean(properties.showmedia.value);
    if (properties.hudhoverfade !== undefined) config.hudHoverFade = Boolean(properties.hudhoverfade.value);
    if (properties.hudbottom !== undefined) config.hudBottomOffset = Number(properties.hudbottom.value);
    if (properties.hudscale !== undefined) config.hudScale = Number(properties.hudscale.value) / 100;
    if (properties.radiusscale !== undefined) config.radiusMultiplier = Number(properties.radiusscale.value) / 100;
    if (properties.sensitivity !== undefined) config.sensitivity = Number(properties.sensitivity.value) / 100;
    if (properties.ambientglow !== undefined) config.ambientGlow = Boolean(properties.ambientglow.value);
    if (properties.shockwaves !== undefined) config.shockwaves = Boolean(properties.shockwaves.value);
    if (properties.glitcheffect !== undefined) config.glitchEffect = Boolean(properties.glitcheffect.value);
    if (properties.nightmode !== undefined) config.nightMode = properties.nightmode.value;
    if (properties.nightbrightness !== undefined) config.nightBrightness = Number(properties.nightbrightness.value) / 100;
    if (properties.gpushader !== undefined) config.gpuShader = Boolean(properties.gpushader.value);
    if (properties.laserscan !== undefined) config.laserScan = Boolean(properties.laserscan.value);
    if (properties.chromasync !== undefined) config.chromaSync = Boolean(properties.chromasync.value);
  },
  setPaused: function(paused) {
    isPaused = Boolean(paused);
    if (!isPaused && !animFrameId) {
      animFrameId = requestAnimationFrame(loop);
    }
  }
};

const audio = new AudioEngine(96);
const shader = new VortexShader('gl-canvas', 'bg.jpg');
const fx = new OverlayFX('fx-canvas');
const hud = new HudController(config);
const chroma = new ChromaSync();

let hueOffset = 112;
let continuousHue = 112;

function loop(now) {
  if (isPaused) {
    animFrameId = null;
    return;
  }

  audio.update(now, config.sensitivity);

  let primaryHue, secondaryHue, hueRad;

  if (config.colorMode === 'rgb') {
    const step = 0.25 + audio.bassEnergy * 0.9;
    hueOffset = (hueOffset + step) % 360;
    continuousHue += step;
    primaryHue = hueOffset;
    secondaryHue = (hueOffset + 65) % 360;
    hueRad = (continuousHue * 0.25) * Math.PI / 180;
  } else if (config.colorMode === 'dual') {
    const blend = Math.sin(now * 0.0012) * 0.5 + 0.5;
    primaryHue = config.customHue;
    secondaryHue = config.secondaryHue;
    hueOffset = lerpHue(primaryHue, secondaryHue, blend);
    hueRad = ((hueOffset - 112) * Math.PI) / 180;
  } else {
    primaryHue = config.customHue;
    secondaryHue = config.customHue;
    hueOffset = config.customHue;
    hueRad = ((config.customHue - 112) * Math.PI) / 180;
  }

  const isNightActive =
    config.nightMode === 'on' ||
    (config.nightMode === 'auto' && hud.isNightTime);

  const dimFactor = isNightActive ? config.nightBrightness : 1.0;

  shader.render(
    now * 0.001,
    audio.bassEnergy,
    hueRad,
    (primaryHue % 360) / 360,
    (secondaryHue % 360) / 360,
    dimFactor,
    config.gpuShader,
    config.laserScan,
    config.ambientGlow
  );

  const colorState = {
    mode: config.colorMode,
    hueOffset: hueOffset,
    primaryHue: primaryHue,
    secondaryHue: secondaryHue
  };

  fx.render(now, audio, config, colorState, dimFactor);
  hud.updateStyles(colorState, audio, dimFactor, now);

  if (config.chromaSync) {
    chroma.update(now, hueOffset, audio.bassEnergy, {
      isStaticColor: config.colorMode !== 'rgb'
    });
  }

  animFrameId = requestAnimationFrame(loop);
}

animFrameId = requestAnimationFrame(loop);