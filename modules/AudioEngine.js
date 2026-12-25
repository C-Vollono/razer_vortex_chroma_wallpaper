class AudioEngine {
  constructor(barCount = 96) {
    this.barCount = barCount;
    this.rawAudio = new Array(128).fill(0);
    this.smoothBars = new Array(barCount).fill(0);
    this.bassEnergy = 0;
    this.prevBass = 0;
    this.isSilent = true;

    if (window.wallpaperRegisterAudioListener) {
      window.wallpaperRegisterAudioListener((data) => {
        if (data && data.length > 0) this.rawAudio = data;
      });
    }
  }

  update(now, sensitivity = 1.0) {
    let rawBass = 0;
    let totalSum = 0;

    const len = this.rawAudio.length;
    const halfLen = Math.floor(len / 2);
    const hasStereo = len >= 128;

    for (let i = 0; i < 8; i++) {
      const left = this.rawAudio[i] || 0;
      const right = hasStereo
        ? (this.rawAudio[i + 64] || 0)
        : (len > 0 ? (this.rawAudio[Math.min(len - 1, i + halfLen)] || 0) : 0);
      rawBass += left + right;
    }

    const sumLimit = Math.min(64, len);
    for (let i = 0; i < sumLimit; i++) {
      totalSum += (this.rawAudio[i] || 0);
    }

    this.isSilent = totalSum < 0.02;
    this.prevBass = this.bassEnergy;

    const targetBass = Math.min((rawBass / 14) * sensitivity, 1.5);
    this.bassEnergy += (targetBass - this.bassEnergy) * 0.25;

    const halfBars = this.barCount / 2;

    for (let i = 0; i < this.barCount; i++) {
      const symIndex = i < halfBars ? i : (this.barCount - 1 - i);
      const ratio = symIndex / halfBars;

      let audioIndex;
      let bandGain = 1.0;

      if (ratio < 0.30) {
        // Bassi (parte alta)
        audioIndex = Math.floor((ratio / 0.30) * 8);
        bandGain = 1.15;
      } else if (ratio < 0.72) {
        // Medi / Voci (lati destro e sinistro)
        audioIndex = 8 + Math.floor(((ratio - 0.30) / 0.42) * 20);
        bandGain = 1.65;
      } else {
        // Alti / Dettagli (parte bassa)
        audioIndex = 29 + Math.floor(((ratio - 0.72) / 0.28) * 25);
        bandGain = 2.15;
      }

      if (len > 0) {
        audioIndex = Math.min(audioIndex, len - 1);
      }

      const leftVal = len > 0 ? (this.rawAudio[audioIndex] || 0) : 0;
      const rightIdx = hasStereo
        ? Math.min(len - 1, audioIndex + 64)
        : (len > 0 ? Math.min(len - 1, audioIndex + halfLen) : 0);
      const rightVal = len > 0 ? (this.rawAudio[rightIdx] || 0) : 0;

      // Combina canale sinistro e destro per avere sempre segnale pieno
      const stereoVal = (leftVal + rightVal) * 0.5;
      const rawVal = stereoVal * sensitivity * bandGain;

      // Curva espansa per far risaltare bene anche i segnali medio-bassi
      let targetVal = Math.tanh(Math.pow(rawVal, 0.52) * 1.45);

      if (this.isSilent) {
        const waveAngle = (i / this.barCount) * Math.PI * 4 - now * 0.0025;
        targetVal = (Math.sin(waveAngle) * 0.5 + 0.5) * 0.14;
      }

      this.smoothBars[i] += (targetVal - this.smoothBars[i]) * 0.32;
    }
  }

  isBassBeat() {
    return this.bassEnergy > 0.45 && (this.bassEnergy - this.prevBass) > 0.06;
  }
}