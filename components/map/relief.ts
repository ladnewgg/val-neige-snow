/** Relief helpers for the SVG plan: IDW altitude field, hypsometric canvas, marching-squares contours. */

export interface AltSample {
  x: number;
  y: number;
  z: number;
}

export interface Field {
  nx: number;
  ny: number;
  w: number;
  h: number;
  v: Float32Array;
  min: number;
  max: number;
}

/** Inverse-distance-weighted (power 2) altitude field on a coarse nx x ny grid covering w x h px. */
export function buildField(samples: AltSample[], w: number, h: number, nx = 64): Field {
  const ny = Math.max(8, Math.min(120, Math.round((nx * h) / Math.max(w, 1))));
  const v = new Float32Array(nx * ny);
  const n = Math.max(samples.length, 1);
  // Gentle regional slope (least-squares plane), then IDW (power 2, softened) on the residuals.
  const mx = samples.reduce((a, s) => a + s.x, 0) / n;
  const my = samples.reduce((a, s) => a + s.y, 0) / n;
  const mz = samples.reduce((a, s) => a + s.z, 0) / n;
  let sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0;
  let zMin = Infinity;
  let zMax = -Infinity;
  for (const s of samples) {
    const dx = s.x - mx, dy = s.y - my, dz = s.z - mz;
    sxx += dx * dx; syy += dy * dy; sxy += dx * dy; sxz += dx * dz; syz += dy * dz;
    zMin = Math.min(zMin, s.z);
    zMax = Math.max(zMax, s.z);
  }
  const det = sxx * syy - sxy * sxy;
  const gx = Math.abs(det) > 1e-9 ? (sxz * syy - syz * sxy) / det : 0;
  const gy = Math.abs(det) > 1e-9 ? (syz * sxx - sxz * sxy) / det : 0;
  const res = samples.map((s) => s.z - (mz + gx * (s.x - mx) + gy * (s.y - my)));
  const lo = zMin - 120;
  const hi = zMax + 120;
  let min = Infinity;
  let max = -Infinity;
  for (let j = 0; j < ny; j++) {
    const py = (j / (ny - 1)) * h;
    for (let i = 0; i < nx; i++) {
      const px = (i / (nx - 1)) * w;
      let sw = 0;
      let sz = 0;
      samples.forEach((s, k) => {
        const wt = 1 / ((s.x - px) ** 2 + (s.y - py) ** 2 + 3600);
        sw += wt;
        sz += wt * res[k];
      });
      const z = Math.min(hi, Math.max(lo, mz + gx * (px - mx) + gy * (py - my) + (sw > 0 ? sz / sw : 0)));
      v[j * nx + i] = z;
      if (z < min) min = z;
      if (z > max) max = z;
    }
  }
  return { nx, ny, w, h, v, min, max };
}

/** Hypsometric tint (ink-950 low to #22324a high) painted on an offscreen canvas, as a data URL. */
export function tintDataUrl(f: Field): string {
  if (typeof document === "undefined") return "";
  const c = document.createElement("canvas");
  c.width = f.nx;
  c.height = f.ny;
  const ctx = c.getContext("2d");
  if (!ctx) return "";
  const img = ctx.createImageData(f.nx, f.ny);
  const span = Math.max(f.max - f.min, 1e-6);
  const lo = [7, 12, 22];
  const hi = [34, 50, 74];
  for (let k = 0; k < f.v.length; k++) {
    const t = (f.v[k] - f.min) / span;
    for (let m = 0; m < 3; m++) img.data[k * 4 + m] = Math.round(lo[m] + (hi[m] - lo[m]) * t);
    img.data[k * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL("image/png");
}

/** Marching squares: SVG path data for the level L (in px of the w x h plane). */
export function contourPath(f: Field, level: number): string {
  const { nx, ny, w, h, v } = f;
  const cw = w / (nx - 1);
  const ch = h / (ny - 1);
  const out: string[] = [];
  const t = (a: number, b: number) => (level - a) / (b - a);
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const tl = v[j * nx + i];
      const tr = v[j * nx + i + 1];
      const bl = v[(j + 1) * nx + i];
      const br = v[(j + 1) * nx + i + 1];
      const idx = (tl >= level ? 8 : 0) | (tr >= level ? 4 : 0) | (br >= level ? 2 : 0) | (bl >= level ? 1 : 0);
      if (idx === 0 || idx === 15) continue;
      const x0 = i * cw;
      const y0 = j * ch;
      const a: [number, number] = [x0 + cw * t(tl, tr), y0];
      const b: [number, number] = [x0 + cw, y0 + ch * t(tr, br)];
      const c: [number, number] = [x0 + cw * t(bl, br), y0 + ch];
      const d: [number, number] = [x0, y0 + ch * t(tl, bl)];
      const segs: [[number, number], [number, number]][] = [];
      switch (idx) {
        case 1: case 14: segs.push([d, c]); break;
        case 2: case 13: segs.push([c, b]); break;
        case 3: case 12: segs.push([d, b]); break;
        case 4: case 11: segs.push([a, b]); break;
        case 5: segs.push([a, b], [d, c]); break;
        case 6: case 9: segs.push([a, c]); break;
        case 7: case 8: segs.push([a, d]); break;
        case 10: segs.push([a, d], [c, b]); break;
      }
      for (const [p, q] of segs) {
        out.push(`M${p[0].toFixed(1)} ${p[1].toFixed(1)}L${q[0].toFixed(1)} ${q[1].toFixed(1)}`);
      }
    }
  }
  return out.join("");
}
