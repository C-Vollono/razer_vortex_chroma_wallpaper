class VortexShader {
  constructor(canvasId, imageUrl) {
    this.canvas = document.getElementById(canvasId);
    this.imageUrl = imageUrl;
    this.gl = this.canvas
      ? (this.canvas.getContext('webgl') || this.canvas.getContext('experimental-webgl'))
      : null;
    this.program = null;
    this.texture = null;
    this.contextLost = false;
    this.ready = false;
    this.aspect = window.innerWidth / Math.max(1, window.innerHeight);

    if (!this.gl || !this.canvas) {
      console.warn('[VortexShader] WebGL non disponibile su questo contesto.');
      return;
    }

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.ready = false;
      this.program = null;
      console.warn('[VortexShader] Contesto WebGL perso; in attesa di ripristino.');
    }, false);

    this.canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.initShaders();
      if (this.program) {
        this.loadTexture(this.imageUrl);
        this.resize();
      }
    }, false);

    this.initShaders();
    if (!this.program) return;

    this.loadTexture(imageUrl);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    if (!this.gl || !this.canvas || this.contextLost) return;
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    this.aspect = this.canvas.width / Math.max(1, this.canvas.height);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  initShaders() {
    const gl = this.gl;

    const vsSource = `
      attribute vec2 a_position;
      attribute vec2 a_texCoord;
      varying vec2 v_texCoord;
      void main() {
        gl_Position = vec4(a_position, 0.0, 1.0);
        v_texCoord = a_texCoord;
      }
    `;

    const fsSource = `
      precision mediump float;
      uniform sampler2D u_image;
      uniform float u_time;
      uniform float u_bass;
      uniform float u_hueShift;
      uniform float u_hueNorm1;
      uniform float u_hueNorm2;
      uniform float u_dim;
      uniform float u_shaderActive;
      uniform float u_laserScan;
      uniform float u_ambientGlow;
      uniform float u_aspect;
      varying vec2 v_texCoord;

      vec3 hueRotate(vec3 color, float shift) {
        const vec3 k = vec3(0.57735, 0.57735, 0.57735);
        float cosAngle = cos(shift);
        return vec3(
          color * cosAngle +
          cross(k, color) * sin(shift) +
          k * dot(k, color) * (1.0 - cosAngle)
        );
      }

      vec3 hsv2rgb(vec3 c) {
        vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
        vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
        return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
      }

      void main() {
        vec2 uv = v_texCoord;
        vec2 aspectUv = vec2((uv.x - 0.5) * u_aspect, uv.y - 0.5);
        float distFromCenter = length(aspectUv);

        float trailMask = smoothstep(0.14, 0.30, distFromCenter);
        float logoMask = 1.0 - smoothstep(0.08, 0.14, distFromCenter);

        vec4 texColor = texture2D(u_image, uv);
        vec3 col = texColor.rgb;
        float luma = dot(col, vec3(0.299, 0.587, 0.114));

        float sharpLineMask = smoothstep(0.16, 0.42, luma);
        col *= mix(0.18, 1.0, sharpLineMask);

        if (u_shaderActive > 0.5) {
          float glowFactor = smoothstep(0.18, 0.68, luma) * trailMask;
          float diagCoord = uv.x * 5.0 + uv.y * 2.5;
          float wave = pow(sin(diagCoord - u_time * 2.4) * 0.5 + 0.5, 3.0);
          col += col * glowFactor * (wave * 0.65 + u_bass * 0.75);
        }

        if (u_laserScan > 0.5) {
          float logoEdge = smoothstep(0.06, 0.35, luma) * logoMask;
          float cycle = mod(u_time, 7.0);
          if (cycle < 1.2) {
            float scanPos = mix(-0.18, 0.18, cycle / 1.2);
            float beam = exp(-pow((aspectUv.x + aspectUv.y * 0.6 - scanPos) * 28.0, 2.0));
            col += vec3(0.75, 1.0, 0.85) * logoEdge * beam * 1.8;
          }
        }

        vec3 rotated = hueRotate(col, u_hueShift);
        col = mix(col, rotated, sharpLineMask);

        if (u_ambientGlow > 0.5) {
          float leftEdge = pow(clamp(1.0 - uv.x * 2.15, 0.0, 1.0), 2.3);
          float rightEdge = pow(clamp((uv.x - 0.53) * 2.15, 0.0, 1.0), 2.3);
          float verticalFade = 1.0 - pow(abs(uv.y - 0.5) * 1.65, 2.0);
          verticalFade = clamp(verticalFade, 0.0, 1.0);

          vec3 leftColor = hsv2rgb(vec3(u_hueNorm1, 0.95, 1.0));
          vec3 rightColor = hsv2rgb(vec3(u_hueNorm2, 0.95, 1.0));

          float pulse = 0.16 + u_bass * 0.26;
          col += leftColor * leftEdge * verticalFade * pulse;
          col += rightColor * rightEdge * verticalFade * pulse;
        }

        col *= (1.0 + u_bass * 0.18) * u_dim;
        gl_FragColor = vec4(col, 1.0);
      }
    `;

    const vs = this.compileShader(gl.VERTEX_SHADER, vsSource);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fsSource);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('[VortexShader] Program link error:', gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      return;
    }

    this.program = program;
    gl.useProgram(this.program);

    const vertices = new Float32Array([
      -1, -1,  0, 1,
       1, -1,  1, 1,
      -1,  1,  0, 0,
       1,  1,  1, 0
    ]);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(this.program, 'a_position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0);

    const texLoc = gl.getAttribLocation(this.program, 'a_texCoord');
    gl.enableVertexAttribArray(texLoc);
    gl.vertexAttribPointer(texLoc, 2, gl.FLOAT, false, 16, 8);

    this.uTime = gl.getUniformLocation(this.program, 'u_time');
    this.uBass = gl.getUniformLocation(this.program, 'u_bass');
    this.uHueShift = gl.getUniformLocation(this.program, 'u_hueShift');
    this.uHueNorm1 = gl.getUniformLocation(this.program, 'u_hueNorm1');
    this.uHueNorm2 = gl.getUniformLocation(this.program, 'u_hueNorm2');
    this.uDim = gl.getUniformLocation(this.program, 'u_dim');
    this.uShaderActive = gl.getUniformLocation(this.program, 'u_shaderActive');
    this.uLaserScan = gl.getUniformLocation(this.program, 'u_laserScan');
    this.uAmbientGlow = gl.getUniformLocation(this.program, 'u_ambientGlow');
    this.uAspect = gl.getUniformLocation(this.program, 'u_aspect');
  }

  compileShader(type, source) {
    const gl = this.gl;
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const typeName = type === gl.VERTEX_SHADER ? 'VERTEX' : 'FRAGMENT';
      console.error(`[VortexShader] ${typeName} compile error:`, gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  loadTexture(url) {
    const gl = this.gl;
    this.texture = gl.createTexture();
    const img = new Image();
    img.onload = () => {
      if (this.contextLost || !this.texture) return;
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      this.ready = true;
    };
    img.onerror = () => {
      console.error(`[VortexShader] Impossibile caricare la texture: ${url}`);
    };
    img.src = url;
  }

  render(timeSec, bassEnergy, hueRad, hueNorm1, hueNorm2, dimFactor, shaderActive, laserScan, ambientGlow) {
    if (!this.gl || this.contextLost || !this.ready || !this.program) return;
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniform1f(this.uTime, timeSec);
    gl.uniform1f(this.uBass, bassEnergy);
    gl.uniform1f(this.uHueShift, hueRad);
    gl.uniform1f(this.uHueNorm1, hueNorm1);
    gl.uniform1f(this.uHueNorm2, hueNorm2);
    gl.uniform1f(this.uDim, dimFactor);
    gl.uniform1f(this.uShaderActive, shaderActive ? 1.0 : 0.0);
    gl.uniform1f(this.uLaserScan, laserScan ? 1.0 : 0.0);
    gl.uniform1f(this.uAmbientGlow, ambientGlow ? 1.0 : 0.0);
    gl.uniform1f(this.uAspect, this.aspect);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}