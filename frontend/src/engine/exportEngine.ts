/**
 * Export utilities for CppFlow SVG stage:
 * 1. Crisp standalone SVG export with CSS variables resolved
 * 2. High-DPI PNG snapshot export
 * 3. Browser-native WebM video recorder capturing live SVG animations
 */

function serializeStyledSvg(svgEl: SVGSVGElement, bgColor: string): { svgString: string; width: number; height: number } {
  const rect = svgEl.getBoundingClientRect();
  const width = Math.max(800, Math.round(rect.width));
  const height = Math.max(500, Math.round(rect.height));

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  clone.setAttribute('viewBox', `0 0 ${width} ${height}`);

  // Resolve CSS custom properties into concrete colors so exported SVG is self-contained
  const rootStyle = getComputedStyle(document.documentElement);
  const varNames = [
    '--bg-canvas', '--bg-code', '--text-primary', '--text-secondary', '--text-muted',
    '--manim-blue', '--manim-blue-soft', '--manim-gold', '--manim-gold-soft',
    '--manim-emerald', '--manim-emerald-soft', '--manim-rose', '--manim-rose-soft',
    '--manim-violet', '--manim-violet-soft', '--manim-cyan', '--manim-cyan-soft',
    '--node-fill', '--node-stroke', '--node-text', '--cell-fill', '--cell-stroke',
    '--edge-stroke', '--edge-active', '--border-subtle', '--border-strong', '--bg-surface-solid',
  ];

  // Insert solid background rect + subtle studio dot grid pattern at back
  const bgGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bgRect.setAttribute('x', '0');
  bgRect.setAttribute('y', '0');
  bgRect.setAttribute('width', String(width));
  bgRect.setAttribute('height', String(height));
  bgRect.setAttribute('fill', bgColor);
  bgGroup.appendChild(bgRect);
  clone.insertBefore(bgGroup, clone.firstChild);

  let raw = new XMLSerializer().serializeToString(clone);
  for (const v of varNames) {
    const resolved = rootStyle.getPropertyValue(v).trim();
    if (resolved) {
      raw = raw.split(`var(${v})`).join(resolved);
    }
  }
  return { svgString: raw, width, height };
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportSvgSnapshot(svgEl: SVGSVGElement, theme: 'dark' | 'light', filename = 'cppflow-frame.svg') {
  const bg = theme === 'dark' ? '#070b14' : '#f7f5ef';
  const { svgString } = serializeStyledSvg(svgEl, bg);
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, filename);
}

export async function exportPngSnapshot(
  svgEl: SVGSVGElement,
  theme: 'dark' | 'light',
  filename = 'cppflow-frame.png'
): Promise<void> {
  const bg = theme === 'dark' ? '#070b14' : '#f7f5ef';
  const { svgString, width, height } = serializeStyledSvg(svgEl, bg);
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const img = new Image();
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => {
        ctx.scale(scale, scale);
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve();
      };
      img.onerror = reject;
      img.src = url;
    });
    const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (pngBlob) {
      triggerDownload(pngBlob, filename);
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

export class StageWebMRecorder {
  private svgEl: SVGSVGElement;
  private theme: 'dark' | 'light';
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private timer: number | null = null;
  private busy = false;

  constructor(svgEl: SVGSVGElement, theme: 'dark' | 'light') {
    this.svgEl = svgEl;
    this.theme = theme;
    const rect = svgEl.getBoundingClientRect();
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.max(960, Math.round(rect.width));
    this.canvas.height = Math.max(600, Math.round(rect.height));
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('无法初始化录制画布');
    this.ctx = ctx;
  }

  start() {
    const stream = this.canvas.captureStream(24);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    this.recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_500_000 });
    this.chunks = [];
    this.recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) this.chunks.push(e.data);
    };
    this.recorder.start(200);
    this.captureFrame();
    this.timer = window.setInterval(() => this.captureFrame(), 1000 / 20);
  }

  private captureFrame() {
    if (this.busy) return;
    this.busy = true;
    const bg = this.theme === 'dark' ? '#070b14' : '#f7f5ef';
    const { svgString } = serializeStyledSvg(this.svgEl, bg);
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      this.ctx.fillStyle = bg;
      this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      this.ctx.drawImage(img, 0, 0, this.canvas.width, this.canvas.height);
      URL.revokeObjectURL(url);
      this.busy = false;
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      this.busy = false;
    };
    img.src = url;
  }

  stop(filename = 'cppflow-animation.webm'): Promise<void> {
    return new Promise((resolve) => {
      if (this.timer !== null) {
        clearInterval(this.timer);
        this.timer = null;
      }
      if (!this.recorder || this.recorder.state === 'inactive') {
        resolve();
        return;
      }
      this.recorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: 'video/webm' });
        triggerDownload(blob, filename);
        resolve();
      };
      this.recorder.stop();
    });
  }
}
