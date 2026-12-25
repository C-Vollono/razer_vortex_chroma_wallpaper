class OverlayFX {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = 1;

    this.cursorTrail = [];
    this.waves = [];
    this.lastWaveTime = 0;

    this.comets = [];
    for (let i = 0; i < 24; i++) this.comets.push(this.createComet(true));

    this.resize();
    window.addEventListener('resize', () => this.resize());

    window.addEventListener('mousemove', (e) => {
      let x = e.clientX;
      let y = e.clientY;
      const centerX = this.width / 2;
      const centerY = this.height / 2;
      const dx = x - centerX;
      const dy = y - centerY;
      const dist = Math.hypot(dx, dy);
      const orbitRadius = Math.min(this.width, this.height) * 0.142;

      if (dist > orbitRadius * 0.7 && dist < orbitRadius * 2.1) {
        const pull = 1 - Math.abs(dist - orbitRadius) / (orbitRadius * 1.1);
        const angle = Math.atan2(dy, dx);
        const targetX = centerX + Math.cos(angle) * orbitRadius;
        const targetY = centerY + Math.sin(angle) * orbitRadius;
        x += (targetX - x) * Math.max(0, pull * 0.45);
        y += (targetY - y) * Math.max(0, pull * 0.45);
      }

      this.cursorTrail.push({ x, y, life: 1.0 });
      if (this.cursorTrail.length > 24) this.cursorTrail.shift();
    });
  }

  resize() {
    if (!this.canvas || !this.ctx) return;
    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    this.dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));

    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  createComet(randomStart = true) {
    return {
      t: randomStart ? Math.random() : 0,
      speed: 0.0016 + Math.random() * 0.0020,
      track: Math.floor(Math.random() * 2),
      laneOffset: (Math.random() - 0.5) * 0.048,
      hue: Math.random() * 360,
      length: 22 + Math.floor(Math.random() * 12),
      history: []
    };
  }

  evalBezier(t, p0, p1, p2, p3) {
    const u = 1 - t;
    return {
      x: (u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x) * this.width,
      y: (u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y) * this.height
    };
  }

  getVortexPoint(t, track, laneOffset) {
    if (track === 0) {
      if (t < 0.72) {
        const lt = t / 0.72;
        return this.evalBezier(
          lt,
          { x: -0.02, y: 0.03 + laneOffset },
          { x: 0.30,  y: 0.14 + laneOffset },
          { x: 0.65,  y: 0.28 + laneOffset },
          { x: 0.90,  y: 0.45 + laneOffset * 0.7 }
        );
      } else {
        const lt = (t - 0.72) / 0.28;
        return this.evalBezier(
          lt,
          { x: 0.90,  y: 0.45 + laneOffset * 0.7 },
          { x: 1.02,  y: 0.53 + laneOffset * 0.4 },
          { x: 0.96,  y: 0.62 + laneOffset * 0.2 },
          { x: 0.73,  y: 0.62 }
        );
      }
    } else {
      if (t < 0.28) {
        const lt = t / 0.28;
        return this.evalBezier(
          lt,
          { x: 0.27,  y: 0.38 },
          { x: 0.04,  y: 0.38 + laneOffset * 0.2 },
          { x: -0.02, y: 0.47 + laneOffset * 0.4 },
          { x: 0.10,  y: 0.55 + laneOffset * 0.7 }
        );
      } else {
        const lt = (t - 0.28) / 0.72;
        return this.evalBezier(
          lt,
          { x: 0.10,  y: 0.55 + laneOffset * 0.7 },
          { x: 0.35,  y: 0.72 + laneOffset },
          { x: 0.70,  y: 0.86 + laneOffset },
          { x: 1.02,  y: 0.97 + laneOffset }
        );
      }
    }
  }

  getElementHue(colorState, ratio, now = 0) {
    if (colorState.mode === 'single') {
      return colorState.primaryHue % 360;
    } else if (colorState.mode === 'dual') {
      const wave = Math.sin(ratio * Math.PI * 2 + now * 0.001) * 0.5 + 0.5;
      let diff = ((colorState.secondaryHue - colorState.primaryHue + 540) % 360) - 180;
      return (colorState.primaryHue + diff * wave + 360) % 360;
    }
    return (colorState.hueOffset + ratio * 360) % 360;
  }

  render(now, audio, config, colorState, dimFactor) {
    if (!this.ctx || !this.canvas) return;
    const ctx = this.ctx;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    const centerX = this.width / 2;
    const centerY = this.height / 2;
    const glowHue = colorState.hueOffset % 360;

    if (config.shockwaves && audio.isBassBeat() && (now - this.lastWaveTime) > 250) {
      this.waves.push({
        radius: Math.min(this.width, this.height) * 0.142 * config.radiusMultiplier,
        alpha: 0.78 * dimFactor,
        hue: glowHue
      });
      this.lastWaveTime = now;
    }

    ctx.globalCompositeOperation = 'lighter';

    // 1. Scia del cursore
    for (let i = 1; i < this.cursorTrail.length; i++) {
      const p1 = this.cursorTrail[i - 1];
      const p2 = this.cursorTrail[i];
      const ratio = i / this.cursorTrail.length;
      const trailHue = this.getElementHue(colorState, ratio, now);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.strokeStyle = `hsla(${trailHue}, 100%, 65%, ${ratio * p2.life * 0.45 * dimFactor})`;
      ctx.lineWidth = ratio * 3.5;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    for (let i = this.cursorTrail.length - 1; i >= 0; i--) {
      this.cursorTrail[i].life -= 0.045;
      if (this.cursorTrail[i].life <= 0) this.cursorTrail.splice(i, 1);
    }

    // 2. Comete lungo le scie
    this.comets.forEach((c, idx) => {
      c.t += c.speed * (1 + audio.bassEnergy * 3.2);
      if (c.t >= 1.0) {
        this.comets[idx] = this.createComet(false);
        return;
      }
      const pos = this.getVortexPoint(c.t, c.track, c.laneOffset);
      c.history.push(pos);
      if (c.history.length > c.length) c.history.shift();

      if (c.history.length > 2) {
        let cometHue;
        if (colorState.mode === 'single') {
          cometHue = colorState.primaryHue % 360;
        } else if (colorState.mode === 'dual') {
          cometHue = (idx % 2 === 0 ? colorState.primaryHue : colorState.secondaryHue) % 360;
        } else {
          cometHue = (c.hue + colorState.hueOffset) % 360;
        }

        const edgeFade = Math.sin(c.t * Math.PI);

        for (let j = 1; j < c.history.length; j++) {
          const ratio = j / c.history.length;
          ctx.beginPath();
          ctx.moveTo(c.history[j - 1].x, c.history[j - 1].y);
          ctx.lineTo(c.history[j].x, c.history[j].y);
          ctx.strokeStyle = `hsla(${cometHue}, 100%, 68%, ${ratio * 0.85 * edgeFade * dimFactor})`;
          ctx.lineWidth = ratio * (3.2 + audio.bassEnergy * 2.0);
          ctx.lineCap = 'round';
          ctx.stroke();
        }
        const head = c.history[c.history.length - 1];
        ctx.beginPath();
        ctx.arc(head.x, head.y, 2.8 + audio.bassEnergy * 1.5, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${0.95 * edgeFade * dimFactor})`;
        ctx.fill();
      }
    });

    // 3. Onde d'urto
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.radius += 3.6 + audio.bassEnergy * 4.2;
      w.alpha -= 0.017;
      if (w.alpha <= 0) {
        this.waves.splice(i, 1);
        continue;
      }
      ctx.beginPath();
      ctx.arc(centerX, centerY, w.radius, 0, Math.PI * 2);
      ctx.strokeStyle = `hsla(${w.hue}, 100%, 62%, ${w.alpha})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // 4. Visualizer Circolare Grande
    const idleBreath = audio.isSilent ? (Math.sin(now * 0.002) * 0.5 + 0.5) * 0.14 : 0;
    const baseRadius = (Math.min(this.width, this.height) * 0.142 * config.radiusMultiplier) + audio.bassEnergy * 5;
    const bars = audio.barCount;
    const maxBarOuter = Math.min(this.width, this.height) * 0.125;

    if (config.glitchEffect && audio.bassEnergy > 0.65) {
      const shift = (audio.bassEnergy - 0.65) * 14;
      ctx.beginPath();
      ctx.arc(centerX - shift, centerY, baseRadius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 0, 80, ${0.45 * dimFactor})`;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(centerX + shift, centerY, baseRadius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(0, 240, 255, ${0.45 * dimFactor})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Bagliore diffuso singolo sull'anello (evita shadowBlur dentro il loop)
    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, centerY, baseRadius, 0, Math.PI * 2);
    ctx.strokeStyle = `hsla(${glowHue}, 100%, 52%, ${(0.35 + audio.bassEnergy * 0.35) * dimFactor})`;
    ctx.lineWidth = 8;
    ctx.shadowBlur = 24 + audio.bassEnergy * 16;
    ctx.shadowColor = `hsla(${glowHue}, 100%, 52%, ${0.85 * dimFactor})`;
    ctx.stroke();
    ctx.restore();

    const ringSegments = 72;
    for (let s = 0; s < ringSegments; s++) {
      const a1 = (s / ringSegments) * Math.PI * 2 - Math.PI / 2;
      const a2 = ((s + 1.15) / ringSegments) * Math.PI * 2 - Math.PI / 2;
      const segHue = this.getElementHue(colorState, s / ringSegments, now);

      ctx.beginPath();
      ctx.arc(centerX, centerY, baseRadius, a1, a2);
      ctx.strokeStyle = `hsla(${segHue}, 100%, 58%, ${(0.75 + audio.bassEnergy * 0.25 + idleBreath) * dimFactor})`;
      ctx.lineWidth = 4.2;
      ctx.stroke();
    }

    if (config.visualizerStyle === 'wave') {
      ctx.beginPath();
      for (let i = 0; i <= bars; i++) {
        const idx = i % bars;
        const r = baseRadius + 4 + audio.smoothBars[idx] * maxBarOuter * 0.85;
        const angle = (idx / bars) * Math.PI * 2 - Math.PI / 2;
        const x = centerX + Math.cos(angle) * r;
        const y = centerY + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = `hsla(${glowHue}, 100%, 62%, ${0.92 * dimFactor})`;
      ctx.lineWidth = 3;
      ctx.stroke();

    } else if (config.visualizerStyle === 'cyber') {
      const rotOffset = now * 0.0006;
      ctx.beginPath();
      ctx.arc(centerX, centerY, baseRadius - 7, rotOffset, rotOffset + Math.PI * 0.75);
      ctx.strokeStyle = `hsla(${glowHue}, 100%, 65%, ${0.8 * dimFactor})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(centerX, centerY, baseRadius - 7, rotOffset + Math.PI, rotOffset + Math.PI * 1.75);
      ctx.stroke();

      for (let i = 0; i < bars; i++) {
        const outerHeight = Math.max(4, audio.smoothBars[i] * maxBarOuter);
        const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
        const x1 = centerX + Math.cos(angle) * (baseRadius + 3);
        const y1 = centerY + Math.sin(angle) * (baseRadius + 3);
        const x2 = centerX + Math.cos(angle) * (baseRadius + 3 + outerHeight);
        const y2 = centerY + Math.sin(angle) * (baseRadius + 3 + outerHeight);

        const barHue = this.getElementHue(colorState, i / bars, now);
        ctx.strokeStyle = `hsla(${barHue}, 100%, 60%, ${0.9 * dimFactor})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

    } else {
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(2.6, this.width / 620);

      for (let i = 0; i < bars; i++) {
        const outerHeight = Math.max(4, audio.smoothBars[i] * maxBarOuter);
        const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;

        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);

        const x1 = centerX + cosA * (baseRadius + 3);
        const y1 = centerY + sinA * (baseRadius + 3);
        const x2 = centerX + cosA * (baseRadius + 3 + outerHeight);
        const y2 = centerY + sinA * (baseRadius + 3 + outerHeight);

        const barHue = this.getElementHue(colorState, i / bars, now);
        ctx.strokeStyle = `hsla(${barHue}, 100%, 60%, ${0.95 * dimFactor})`;

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}