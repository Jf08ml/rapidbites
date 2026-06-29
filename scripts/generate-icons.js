const fs = require("fs");
const path = require("path");

const svg192 = `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 192 192">
  <rect width="192" height="192" rx="32" fill="#f97316"/>
  <text x="96" y="125" font-family="Arial,sans-serif" font-size="80" font-weight="bold" text-anchor="middle" fill="white">RB</text>
</svg>`;

const svg512 = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="80" fill="#f97316"/>
  <text x="256" y="330" font-family="Arial,sans-serif" font-size="210" font-weight="bold" text-anchor="middle" fill="white">RB</text>
</svg>`;

const iconsDir = path.join(__dirname, "..", "public", "icons");
fs.mkdirSync(iconsDir, { recursive: true });

fs.writeFileSync(path.join(iconsDir, "icon-192.svg"), svg192);
fs.writeFileSync(path.join(iconsDir, "icon-512.svg"), svg512);

// Write placeholder PNG files (1x1 orange pixel - real icons should be generated with sharp/canvas in production)
// Minimal valid PNG: 1x1 orange pixel
const png1x1 = Buffer.from(
  "89504e470d0a1a0a0000000d4948445200000001000000010806000000" +
  "1f15c4890000000a494441540x789c6260f8cf000001000001e221bc33" +
  "0000000049454e44ae426082",
  "hex"
);

// Actually write a proper minimal orange PNG using raw bytes
// This is a valid 1x1 PNG with orange color #f97316 (rgb 249,115,22)
const orangePNG = createMinimalPNG(249, 115, 22);
fs.writeFileSync(path.join(iconsDir, "icon-192.png"), orangePNG);
fs.writeFileSync(path.join(iconsDir, "icon-512.png"), orangePNG);

console.log("Icons generated in public/icons/");
console.log("NOTE: Replace icon-192.png and icon-512.png with real icons before production.");

function createMinimalPNG(r, g, b) {
  // CRC32 implementation
  const crcTable = makeCRCTable();
  function crc32(buf) {
    let crc = 0xffffffff;
    for (const byte of buf) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
    return (crc ^ 0xffffffff) >>> 0;
  }
  function makeCRCTable() {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[i] = c;
    }
    return t;
  }

  function chunk(type, data) {
    const typeBytes = Buffer.from(type, "ascii");
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crcData = Buffer.concat([typeBytes, data]);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(crcData), 0);
    return Buffer.concat([len, typeBytes, data, crcBuf]);
  }

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR: 1x1 RGBA
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0); // width
  ihdr.writeUInt32BE(1, 4); // height
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 2;  // color type: RGB
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  // IDAT: zlib-compressed single pixel
  const zlib = require("zlib");
  const raw = Buffer.from([0, r, g, b]); // filter byte 0 + RGB
  const idat = zlib.deflateSync(raw);

  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
