// Genera el logo sin fondo y los iconos a partir de assets/noctellia.png.
import sharp from 'sharp';
const INK = [10, 1, 48], SRC = 'assets/noctellia.png';
const { data, info } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true }), { width, height } = info;
const out = Buffer.alloc(width * height * 4), GOLD = [253, 215, 130], STAR = [187, 166, 233], ORBIT = [150, 127, 202];
const star = (x, y) => Math.abs(x - 670) < 120 && Math.abs(y - 587) < 125;
for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
  // Cada píxel es una mezcla del fondo con uno de los tres colores: se despeja cuánto hay de cada uno.
  const i = y * width + x, d = [0, 1, 2].map((k) => data[i * 3 + k] - INK[k]), c = star(x, y) ? STAR : d[0] > d[2] ? GOLD : ORBIT, f = c.map((v, k) => v - INK[k]);
  const a = (d[0] * f[0] + d[1] * f[1] + d[2] * f[2]) / (f[0] ** 2 + f[1] ** 2 + f[2] ** 2);
  out.set([...c, Math.round(255 * Math.min(1, Math.max(0, (a - 0.06) / 0.9)))], i * 4);
}
const logo = await sharp(out, { raw: { width, height, channels: 4 } }).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 }).png().toBuffer();
const tile = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" rx="112" fill="rgb(${INK})"/></svg>`);
const mark = await sharp(logo).resize(408, 408, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
await sharp(logo).resize(640, 640, { fit: 'inside' }).webp({ quality: 92, alphaQuality: 100 }).toFile('public/img/logo.webp');
await sharp(tile).composite([{ input: mark, gravity: 'center' }]).png().toFile('build/icon.png');
await sharp('build/icon.png').resize(64).png().toFile('public/img/icon.png');
