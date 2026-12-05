export type Lab = [number, number, number]; // OKLab [L, a, b]
export type Rgb = [number, number, number]; // 8-bit sRGB integers 0-255

// Ottosson (2020) matrices.
export function toRgb8(lab: Lab): Rgb | null {
  const [L, a, b] = lab;
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  if (lin.some((c) => c < -1e-4 || c > 1 + 1e-4)) return null;
  const encode = (c: number) => {
    c = Math.min(1, Math.max(0, c));
    return Math.round(
      (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055) * 255
    );
  };
  return [encode(lin[0]!), encode(lin[1]!), encode(lin[2]!)];
}

export function fromRgb8(rgb: Rgb): Lab {
  const decode = (v: number) => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = [decode(rgb[0]), decode(rgb[1]), decode(rgb[2])];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function deltaE(a: Lab, b: Lab): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

// random() call order is fixed: base L, hue, then per direction z, phi.
export function pickTiles(
  level: number,
  random: () => number
): { base: Rgb; odd: Rgb; dE: number } {
  const D = Math.max(0.16 * 0.85 ** (level - 1), 0.01);
  for (;;) {
    const L = 0.45 + 0.3 * random();
    const h = 2 * Math.PI * random();
    const baseLab: Lab = [L, 0.1 * Math.cos(h), 0.1 * Math.sin(h)];
    const base = toRgb8(baseLab);
    if (!base) continue;
    for (let n = 0; n < 50; n++) {
      const z = 2 * random() - 1;
      const phi = 2 * Math.PI * random();
      const s = Math.sqrt(1 - z * z);
      const odd = toRgb8([
        L + D * z,
        baseLab[1] + D * s * Math.cos(phi),
        baseLab[2] + D * s * Math.sin(phi),
      ]);
      if (!odd || odd.every((c, k) => c === base[k])) continue;
      const dE = deltaE(fromRgb8(base), fromRgb8(odd));
      if (dE >= 0.01) return { base, odd, dE };
    }
  }
}
