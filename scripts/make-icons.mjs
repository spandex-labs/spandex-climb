// Makes build/icon.icns and build/icon.ico from build/icon.png. Pixel art, so it is scaled without smoothing.
// The .icns step uses Apple's iconutil and is skipped elsewhere; both files are kept in the project.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync, inflateSync } from 'node:zlib';

/** Reads an 8-bit RGB or RGBA PNG without interlacing. */
function decode(file) {
  let at = 8;
  let width = 0;
  let height = 0;
  let channels = 0;
  const data = [];
  while (at < file.length) {
    const length = file.readUInt32BE(at);
    const type = file.toString('latin1', at + 4, at + 8);
    const body = file.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      channels = body[9] === 6 ? 4 : body[9] === 2 ? 3 : 0;
      if (body[8] !== 8 || !channels || body[12]) throw new Error('icon.png must be a plain 8-bit RGB or RGBA PNG');
    }
    if (type === 'IDAT') data.push(body);
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? pixels[y * stride + x - channels] : 0;
      const up = y ? pixels[(y - 1) * stride + x] : 0;
      const corner = y && x >= channels ? pixels[(y - 1) * stride + x - channels] : 0;
      const p = left + up - corner;
      const [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
      const paeth = a <= b && a <= c ? left : b <= c ? up : corner;
      const add = [0, left, up, (left + up) >> 1, paeth][filter];
      pixels[y * stride + x] = raw[y * (stride + 1) + 1 + x] + add;
    }
  }
  return { width, height, channels, pixels };
}

/** The image at another square size, as an RGBA PNG. */
function resized(image, size) {
  const rows = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sx = Math.floor(((x + 0.5) * image.width) / size);
      const sy = Math.floor(((y + 0.5) * image.height) / size);
      const from = (sy * image.width + sx) * image.channels;
      const to = y * (size * 4 + 1) + 1 + x * 4;
      image.pixels.copy(rows, to, from, from + 3);
      rows[to + 3] = image.channels === 4 ? image.pixels[from + 3] : 255;
    }
  }
  const chunk = (type, body) => {
    const out = Buffer.alloc(body.length + 12);
    out.writeUInt32BE(body.length, 0);
    out.write(type, 4, 'latin1');
    body.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, body.length + 8)), body.length + 8);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const image = decode(readFileSync('build/icon.png'));

// An .ico is a small directory followed by PNG files.
const sizes = [16, 24, 32, 48, 64, 128, 256];
const pngs = sizes.map((s) => resized(image, s));
const head = Buffer.alloc(6 + sizes.length * 16);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let offset = head.length;
sizes.forEach((size, i) => {
  const at = 6 + i * 16;
  head[at] = head[at + 1] = size % 256;
  head.writeUInt16LE(1, at + 4);
  head.writeUInt16LE(32, at + 6);
  head.writeUInt32LE(pngs[i].length, at + 8);
  head.writeUInt32LE(offset, at + 12);
  offset += pngs[i].length;
});
writeFileSync('build/icon.ico', Buffer.concat([head, ...pngs]));

if (process.platform === 'darwin') {
  const temp = mkdtempSync(join(tmpdir(), 'icon-'));
  const set = join(temp, 'icon.iconset');
  mkdirSync(set);
  for (const size of [16, 32, 128, 256, 512]) {
    writeFileSync(join(set, `icon_${size}x${size}.png`), resized(image, size));
    writeFileSync(join(set, `icon_${size}x${size}@2x.png`), resized(image, size * 2));
  }
  execFileSync('iconutil', ['-c', 'icns', set, '-o', 'build/icon.icns']);
  rmSync(temp, { recursive: true, force: true });
}
console.log('Icons written to build/');
