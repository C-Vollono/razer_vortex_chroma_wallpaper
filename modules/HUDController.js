class HudController {
  constructor(config) {
    this.config = config;
    this.clockContainer = document.getElementById('clock-container');
    this.clockAccentBar = document.getElementById('clock-accent-bar');
    this.mediaContainer = document.getElementById('media-container');
    this.mediaArt = document.getElementById('media-art');
    this.progressFill = document.getElementById('progress-fill');
    this.mediaLabel = document.getElementById('media-label');
    this.eqBars = document.querySelectorAll('#big-eq span');

    this.albumAccentColor = null;
    this.isNightTime = false;
    this.mouseX = -999;
    this.mouseY = -999;

    this.trackPosition = 0;
    this.trackDuration = 0;
    this.lastTimelineSync = performance.now();
    this.isPlaying = false;
    this.hasTrackTitle = false;
    this.lastSoundTime = 0;

    this._lastClockBottom = null;
    this._lastClockTransform = null;
    this._lastMediaBottom = null;
    this._lastMediaTransform = null;

    window.addEventListener('mousemove', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });

    this.initMediaListeners();
    this.updateClock();
    this.intervalId = setInterval(() => {
      this.updateClock();
      this.updateProgressBar();
    }, 500);
  }

  destroy() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  initMediaListeners() {
    if (window.wallpaperRegisterMediaPropertiesListener) {
      window.wallpaperRegisterMediaPropertiesListener((event) => {
        if (event.title && event.title.trim() !== '') {
          document.getElementById('media-title').textContent = event.title;
          document.getElementById('media-artist').textContent = event.artist || '';
          this.hasTrackTitle = true;
        } else {
          this.hasTrackTitle = false;
          this.isPlaying = false;
        }
      });
    }

    if (window.wallpaperRegisterMediaPlaybackListener) {
      window.wallpaperRegisterMediaPlaybackListener((event) => {
        if (event.state === window.wallpaperMediaIntegration.PLAYBACK_PLAYING) {
          this.isPlaying = true;
          this.lastTimelineSync = performance.now();
        } else {
          this.isPlaying = false;
        }
      });
    }

    if (window.wallpaperRegisterMediaThumbnailListener) {
      window.wallpaperRegisterMediaThumbnailListener((event) => {
        if (event.thumbnail) {
          this.mediaArt.src = event.thumbnail;
          this.mediaArt.style.display = 'block';
        } else {
          this.mediaArt.style.display = 'none';
          this.albumAccentColor = null;
        }
      });
    }

    if (window.wallpaperRegisterMediaColorListener) {
      window.wallpaperRegisterMediaColorListener((event) => {
        this.albumAccentColor = event.primaryColor || null;
      });
    }

    if (window.wallpaperRegisterMediaTimelineListener) {
      window.wallpaperRegisterMediaTimelineListener((event) => {
        this.trackPosition = event.position || 0;
        this.trackDuration = event.duration || 0;
        this.lastTimelineSync = performance.now();
        this.updateProgressBar();
      });
    }
  }

  updateProgressBar() {
    if (this.trackDuration <= 0) {
      this.progressFill.style.width = '0%';
      return;
    }

    const elapsedSec = this.isPlaying ? (performance.now() - this.lastTimelineSync) / 1000 : 0;
    const currentPos = Math.min(this.trackDuration, this.trackPosition + elapsedSec);
    const percent = Math.min(100, Math.max(0, (currentPos / this.trackDuration) * 100));

    this.progressFill.style.width = `${percent}%`;
  }

  updateClock() {
    const now = new Date();
    const hour = now.getHours();
    document.getElementById('time').textContent =
      `${String(hour).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    document.getElementById('date').textContent =
      now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

    this.isNightTime = (hour >= 22 || hour < 7);
  }

  isCursorOverElement(el) {
    const rect = el.getBoundingClientRect();
    return (
      this.mouseX >= rect.left - 12 &&
      this.mouseX <= rect.right + 12 &&
      this.mouseY >= rect.top - 12 &&
      this.mouseY <= rect.bottom + 12
    );
  }

  updateStyles(colorState, audio, dimFactor, now) {
    if (!audio.isSilent) {
      this.lastSoundTime = now;
    }

    const recentlyHadSound = (now - this.lastSoundTime) < 2500;
    const shouldShowMedia = this.config.showMedia && this.hasTrackTitle && (this.isPlaying || recentlyHadSound);

    if (shouldShowMedia) {
      this.mediaContainer.classList.add('active');
    } else {
      this.mediaContainer.classList.remove('active');
    }

    this.clockContainer.style.display = this.config.showClock ? 'flex' : 'none';

    const bottomPx = `${this.config.hudBottomOffset}px`;
    const scaleVal = this.config.hudScale;

    if (this._lastClockBottom !== bottomPx) {
      this.clockContainer.style.bottom = bottomPx;
      this._lastClockBottom = bottomPx;
    }
    const clockTransform = `scale(${scaleVal})`;
    if (this._lastClockTransform !== clockTransform) {
      this.clockContainer.style.transformOrigin = 'bottom left';
      this.clockContainer.style.transform = clockTransform;
      this._lastClockTransform = clockTransform;
    }

    if (this._lastMediaBottom !== bottomPx) {
      this.mediaContainer.style.bottom = bottomPx;
      this._lastMediaBottom = bottomPx;
    }
    const mediaTransform = shouldShowMedia
      ? `translateY(0) scale(${scaleVal})`
      : `translateY(14px) scale(${scaleVal})`;
    if (this._lastMediaTransform !== mediaTransform) {
      this.mediaContainer.style.transformOrigin = 'bottom right';
      this.mediaContainer.style.transform = mediaTransform;
      this._lastMediaTransform = mediaTransform;
    }

    const h1 = colorState.primaryHue % 360;
    const h2 = colorState.secondaryHue % 360;
    const fixedHue = colorState.hueOffset % 360;

    if (this.clockAccentBar) {
      if (colorState.mode === 'single') {
        const topCol = `hsl(${h1}, 100%, 60%)`;
        const botCol = `hsl(${h1}, 100%, 36%)`;
        this.clockAccentBar.style.background = `linear-gradient(180deg, ${topCol} 0%, ${botCol} 100%)`;
        this.clockAccentBar.style.boxShadow = `0 0 ${10 + audio.bassEnergy * 16}px ${topCol}`;
      } else if (colorState.mode === 'dual') {
        const c1 = `hsl(${h1}, 100%, 58%)`;
        const c2 = `hsl(${h2}, 100%, 58%)`;
        this.clockAccentBar.style.background = `linear-gradient(180deg, ${c1} 0%, ${c2} 100%)`;
        this.clockAccentBar.style.boxShadow = `0 0 ${10 + audio.bassEnergy * 16}px ${c1}`;
      } else {
        const c1 = `hsl(${fixedHue}, 100%, 58%)`;
        const c2 = `hsl(${(fixedHue + 85) % 360}, 100%, 58%)`;
        const c3 = `hsl(${(fixedHue + 175) % 360}, 100%, 58%)`;
        this.clockAccentBar.style.background = `linear-gradient(180deg, ${c1} 0%, ${c2} 50%, ${c3} 100%)`;
        this.clockAccentBar.style.boxShadow = `0 0 ${10 + audio.bassEnergy * 16}px ${c2}`;
      }
    }

    const mediaAccent = colorState.mode !== 'rgb'
      ? `hsl(${h1}, 100%, 58%)`
      : (this.albumAccentColor || `hsl(${fixedHue}, 100%, 58%)`);
    this.mediaLabel.style.color = mediaAccent;
    this.progressFill.style.backgroundColor = this.albumAccentColor || '#ffffff';

    const bandIndices = [2, 6, 12, 20, 30, 42];
    this.eqBars.forEach((bar, idx) => {
      const bandVal = audio.isSilent ? 0.12 : Math.min(1.0, Math.max(0.15, audio.smoothBars[bandIndices[idx]] * 1.35));
      bar.style.height = `${Math.round(6 + bandVal * 24)}px`;

      if (colorState.mode === 'single') {
        bar.style.background = `linear-gradient(180deg, hsl(${h1}, 100%, 62%) 0%, hsl(${h1}, 100%, 42%) 100%)`;
      } else if (colorState.mode === 'dual') {
        const t = idx / (this.eqBars.length - 1);
        const diff = ((h2 - h1 + 540) % 360) - 180;
        const barHue = (h1 + diff * t + 360) % 360;
        bar.style.background = `hsl(${barHue}, 100%, 58%)`;
      } else {
        const barHue = (fixedHue + idx * 28) % 360;
        bar.style.background = `linear-gradient(180deg, hsl(${barHue}, 100%, 62%) 0%, hsl(${(barHue + 50) % 360}, 100%, 50%) 100%)`;
      }
    });

    const clockHoverFade = (this.config.hudHoverFade && this.isCursorOverElement(this.clockContainer)) ? 0.12 : 1.0;
    const mediaHoverFade = (this.config.hudHoverFade && this.isCursorOverElement(this.mediaContainer)) ? 0.12 : 1.0;

    this.clockContainer.style.opacity = String(dimFactor * clockHoverFade);
    this.mediaContainer.style.opacity = String(shouldShowMedia ? (dimFactor * mediaHoverFade) : 0);
  }
}