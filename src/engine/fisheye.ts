/**
 * Lightweight reusable WebGL 1 barrel/fisheye optical warp renderer.
 * Renders real curved skate/Y2K fisheye lens distortion at 60fps for both preview and export.
 */
class FisheyeShaderRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private texture: WebGLTexture | null = null;
  private uStrength: WebGLUniformLocation | null = null;
  private uAspect: WebGLUniformLocation | null = null;
  private uCenter: WebGLUniformLocation | null = null;
  private failed = false;

  constructor() {
    this.canvas = document.createElement('canvas');
  }

  private init(): boolean {
    if (this.gl && this.program) return true;
    if (this.failed) return false;

    const gl = this.canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    if (!gl) {
      this.failed = true;
      return false;
    }

    const vsSrc = `
      attribute vec2 aPos;
      varying vec2 vUv;
      void main() {
        vUv = vec2(aPos.x * 0.5 + 0.5, 1.0 - (aPos.y * 0.5 + 0.5));
        gl_Position = vec4(aPos, 0.0, 1.0);
      }
    `;

    const fsSrc = `
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D uTex;
      uniform float uStrength;
      uniform float uAspect;
      uniform vec2 uCenter;

      void main() {
        vec2 p = vUv - uCenter;
        p.x *= uAspect;
        float r = length(p);
        float maxR = length(vec2(0.5 * uAspect, 0.5));
        float nr = r / maxR;

        // Smooth barrel/fisheye radial distortion
        float k = uStrength;
        float distorted = nr * (1.0 + k * nr * nr) / (1.0 + k * 0.42);
        vec2 dir = r > 0.0001 ? normalize(p) : vec2(0.0);
        vec2 dp = dir * distorted * maxR;
        dp.x /= uAspect;
        vec2 uv = dp + uCenter;

        // Soft circular dark lens rim vignette near outer edge
        float vig = 1.0 - smoothstep(0.76, 1.08, nr);
        vec3 col = vec3(0.0);
        if (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) {
          // Subtle radial chromatic fringe like cheap Y2K glass fisheye adapters
          float fringe = 0.0055 * nr * nr * uStrength;
          float rr = texture2D(uTex, clamp(uv + dir * fringe / vec2(uAspect, 1.0), 0.0, 1.0)).r;
          float gg = texture2D(uTex, uv).g;
          float bb = texture2D(uTex, clamp(uv - dir * fringe / vec2(uAspect, 1.0), 0.0, 1.0)).b;
          col = vec3(rr, gg, bb);
        }
        col *= mix(0.28, 1.0, vig);
        gl_FragColor = vec4(col, 1.0);
      }
    `;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) {
      this.failed = true;
      return false;
    }

    const prog = gl.createProgram();
    if (!prog) {
      this.failed = true;
      return false;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      this.failed = true;
      return false;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const aPos = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    this.gl = gl;
    this.program = prog;
    this.texture = tex;
    this.uStrength = gl.getUniformLocation(prog, 'uStrength');
    this.uAspect = gl.getUniformLocation(prog, 'uAspect');
    this.uCenter = gl.getUniformLocation(prog, 'uCenter');
    return true;
  }

  render(
    source: HTMLVideoElement | HTMLCanvasElement | ImageBitmap,
    width: number,
    height: number,
    strength = 1.25,
    centerX = 0.5,
    centerY = 0.5,
  ): HTMLCanvasElement | null {
    if (!this.init() || !this.gl || !this.program || !this.texture) return null;

    const gl = this.gl;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    gl.viewport(0, 0, width, height);
    gl.useProgram(this.program);

    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    } catch {
      return null;
    }

    gl.uniform1f(this.uStrength, strength);
    gl.uniform1f(this.uAspect, width / Math.max(1, height));
    gl.uniform2f(this.uCenter, centerX, centerY);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return this.canvas;
  }
}

let sharedFisheye: FisheyeShaderRenderer | null = null;
export function renderFisheyeFrame(
  source: HTMLVideoElement | HTMLCanvasElement | ImageBitmap,
  width: number,
  height: number,
  strength: number,
  centerX: number,
  centerY: number,
): HTMLCanvasElement | null {
  if (!sharedFisheye) {
    sharedFisheye = new FisheyeShaderRenderer();
  }
  return sharedFisheye.render(source, width, height, strength, centerX, centerY);
}
