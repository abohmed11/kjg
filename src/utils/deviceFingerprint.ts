// Generates a deterministic, readable Device Fingerprint (DEV-XXXX-XXXX-XXXX)
// derived from browser & hardware characteristics available inside the browser sandbox.

function getCanvasSignature(): string {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 220;
    canvas.height = 40;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 'no-canvas';
    ctx.textBaseline = 'top';
    ctx.font = '14px Arial';
    ctx.fillStyle = '#0F2744';
    ctx.fillText('DeviceID-Fingerprint-v1', 2, 2);
    ctx.strokeStyle = '#15803D';
    ctx.beginPath();
    ctx.arc(100, 20, 12, 0, Math.PI * 2);
    ctx.stroke();
    return canvas.toDataURL().slice(-80);
  } catch {
    return 'canvas-err';
  }
}

function getWebGLInfo(): string {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl') as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return 'no-webgl';
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (!dbg) return 'webgl-basic';
    const vendor = gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || '';
    const renderer = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '';
    return `${vendor}|${renderer}`;
  } catch {
    return 'webgl-err';
  }
}

async function sha256Hex(input: string): Promise<string> {
  const enc = new TextEncoder().encode(input);
  const hashBuf = await crypto.subtle.digest('SHA-256', enc);
  const arr = Array.from(new Uint8Array(hashBuf));
  return arr.map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export async function getDeviceFingerprint(): Promise<string> {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const signals = [
    nav.platform || '',
    nav.userAgent || '',
    nav.language || '',
    String(nav.hardwareConcurrency || ''),
    String(nav.deviceMemory || ''),
    `${window.screen.width}x${window.screen.height}x${window.screen.colorDepth}`,
    Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    getCanvasSignature(),
    getWebGLInfo(),
  ].join('||');

  const digest = await sha256Hex(signals);
  return `DEV-${digest.slice(0, 4)}-${digest.slice(4, 8)}-${digest.slice(8, 12)}`;
}
