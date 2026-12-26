// 生成项目自有的 PWA 位图图标（不依赖字体、外部素材或第三方包）。
// 用法：node scripts/generate-icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const publicDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, checksum]);
}

const clamp01 = (value) => Math.min(1, Math.max(0, value));
const smooth = (value) => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};

function distanceToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const t = clamp01(((px - ax) * abx + (py - ay) * aby) / (abx * abx + aby * aby));
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
}

function renderIcon(size) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  const unit = 1 / size;

  for (let y = 0; y < size; y += 1) {
    raw[y * stride] = 0;
    for (let x = 0; x < size; x += 1) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const diagonal = clamp01((u + v) / 2);
      let r = 9 + diagonal * 19;
      let g = 31 + diagonal * 58;
      let b = 27 + diagonal * 50;

      const glow = Math.exp(-((u - 0.75) ** 2 + (v - 0.2) ** 2) / 0.13);
      r += glow * 16;
      g += glow * 58;
      b += glow * 48;

      // 与标题插画呼应的方格底纹。
      const gridStep = 1 / 9;
      const gridX = Math.abs(((u + gridStep / 2) % gridStep) - gridStep / 2);
      const gridY = Math.abs(((v + gridStep / 2) % gridStep) - gridStep / 2);
      const gridLine = Math.max(
        smooth((0.0022 - gridX) / unit),
        smooth((0.0022 - gridY) / unit),
      );
      const gridAlpha = gridLine * 0.11 * (1 - 0.55 * diagonal);
      r = r * (1 - gridAlpha) + 170 * gridAlpha;
      g = g * (1 - gridAlpha) + 222 * gridAlpha;
      b = b * (1 - gridAlpha) + 203 * gridAlpha;

      const dimX = u - 0.5;
      const dimY = v - 0.5;
      const radius = Math.hypot(dimX, dimY);
      const angle = ((Math.atan2(dimY, dimX) * 180) / Math.PI + 360) % 360;

      // 细外环：低对比度，不抢主图形。
      const outer = smooth((0.0024 - Math.abs(radius - 0.327)) / unit) * 0.34;
      r = r * (1 - outer) + 244 * outer;
      g = g * (1 - outer) + 195 * outer;
      b = b * (1 - outer) + 106 * outer;

      // 持续轮转的薄荷色表盘：右下留一道缺口。
      const gapDistance = Math.abs(angle - 41);
      const gapMask = smooth((gapDistance - 12) / 3.2);
      const ring = smooth((0.0115 - Math.abs(radius - 0.254)) / unit) * gapMask;
      r = r * (1 - ring) + 123 * ring;
      g = g * (1 - ring) + 216 * ring;
      b = b * (1 - ring) + 182 * ring;

      // 缺口处的琥珀色句点：职业成长尚未画完。
      const dotRadius = Math.hypot(
        (u - 0.5) * size - Math.cos((43 * Math.PI) / 180) * 0.254 * size,
        (v - 0.5) * size - Math.sin((43 * Math.PI) / 180) * 0.254 * size,
      );
      const gapDot = smooth((0.021 - dotRadius / size) / unit);
      r = r * (1 - gapDot) + 244 * gapDot;
      g = g * (1 - gapDot) + 195 * gapDot;
      b = b * (1 - gapDot) + 106 * gapDot;

      // 琥珀色指针与轴心。
      const minuteHand = distanceToSegment(u, v, 0.5, 0.5, 0.5, 0.35);
      const hourHand = distanceToSegment(u, v, 0.5, 0.5, 0.622, 0.556);
      const hand = Math.max(
        smooth((0.0105 - minuteHand) / unit),
        smooth((0.0105 - hourHand) / unit),
      );
      const amber = Math.max(hand, smooth((0.036 - radius) / unit));
      r = r * (1 - amber) + 244 * amber;
      g = g * (1 - amber) + 195 * amber;
      b = b * (1 - amber) + 106 * amber;

      const offset = y * stride + 1 + x * 4;
      raw[offset] = Math.round(clamp01(r / 255) * 255);
      raw[offset + 1] = Math.round(clamp01(g / 255) * 255);
      raw[offset + 2] = Math.round(clamp01(b / 255) * 255);
      raw[offset + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(publicDir, { recursive: true });
for (const size of [192, 512]) {
  const target = join(publicDir, `icon-${size}.png`);
  writeFileSync(target, renderIcon(size));
  console.log(`[icons] ${target} (${size}x${size})`);
}
