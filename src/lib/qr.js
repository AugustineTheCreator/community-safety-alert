// A small QR code maker for links (text up to about 150 letters). Error level M: it still reads with
// some dirt or a fold on a printed page. Follows the QR standard (ISO 18004), versions 1 to 9.
const EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22]; // error-correction bytes per block, by version
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5];
const ALIGN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46]];
const rawBytes = (v) => {
  let n = (16 * v + 128) * v + 64;
  if (v >= 2) {
    const a = Math.floor(v / 7) + 2;
    n -= (25 * a - 10) * a - 55;
    if (v >= 7) n -= 36;
  }
  return Math.floor(n / 8);
};
const mul = (x, y) => {
  let z = 0;
  for (let i = 7; i >= 0; i -= 1) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
};
function ecBytes(data, n) {
  const gen = new Array(n).fill(0);
  gen[n - 1] = 1;
  let root = 1;
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      gen[j] = mul(gen[j], root);
      if (j + 1 < n) gen[j] ^= gen[j + 1];
    }
    root = mul(root, 2);
  }
  const out = new Array(n).fill(0);
  for (const b of data) {
    const f = b ^ out.shift();
    out.push(0);
    gen.forEach((g, i) => (out[i] ^= mul(g, f)));
  }
  return out;
}

// Returns rows of true (dark) and false.
export function qrRows(text) {
  const bytes = [...new TextEncoder().encode(text)];
  let v = 1;
  while (v <= 9 && rawBytes(v) - EC[v] * BLOCKS[v] < bytes.length + 2) v += 1;
  if (v > 9) throw new Error("Too long for a QR code");
  const room = rawBytes(v) - EC[v] * BLOCKS[v];
  // Header (bytes, how many), the text, then padding.
  const bits = [];
  const put = (value, n) => {
    for (let i = n - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  put(4, 4);
  put(bytes.length, 8);
  bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, room * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let pad = 0xec; data.length < room; pad ^= 0xec ^ 0x11) data.push(pad);
  // Blocks, each with its own error-correction bytes, mixed together.
  const total = rawBytes(v);
  const short = BLOCKS[v] - (total % BLOCKS[v]);
  const len = Math.floor(total / BLOCKS[v]) - EC[v];
  const blocks = [];
  for (let i = 0, k = 0; i < BLOCKS[v]; i += 1) {
    const d = data.slice(k, k + len + (i < short ? 0 : 1));
    k += d.length;
    blocks.push({ d, e: ecBytes(d, EC[v]) });
  }
  const all = [];
  for (let i = 0; i <= len; i += 1) for (const b of blocks) if (i < b.d.length) all.push(b.d[i]);
  for (let i = 0; i < EC[v]; i += 1) for (const b of blocks) all.push(b.e[i]);

  const size = v * 4 + 17;
  const grid = Array.from({ length: size }, () => new Array(size).fill(false));
  const fixed = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, on) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    grid[y][x] = Boolean(on);
    fixed[y][x] = true;
  };
  for (let i = 0; i < size; i += 1) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]])
    for (let dy = -4; dy <= 4; dy += 1)
      for (let dx = -4; dx <= 4; dx += 1) {
        const r = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, r !== 2 && r !== 4);
      }
  const al = ALIGN[v];
  al.forEach((cx, i) =>
    al.forEach((cy, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    })
  );
  const format = (mask) => {
    let rem = mask; // level M is 0
    for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const f = ((mask << 10) | rem) ^ 0x5412;
    const bit = (i) => (f >>> i) & 1;
    for (let i = 0; i <= 5; i += 1) set(8, i, bit(i));
    set(8, 7, bit(6));
    set(8, 8, bit(7));
    set(7, 8, bit(8));
    for (let i = 9; i < 15; i += 1) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i += 1) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i += 1) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  format(0);
  if (v >= 7) {
    let rem = v;
    for (let i = 0; i < 12; i += 1) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const b = (v << 12) | rem;
    for (let i = 0; i < 18; i += 1) {
      const [x, y] = [size - 11 + (i % 3), Math.floor(i / 3)];
      set(x, y, (b >>> i) & 1);
      set(y, x, (b >>> i) & 1);
    }
  }
  let n = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let k = 0; k < size; k += 1)
      for (let j = 0; j < 2; j += 1) {
        const x = right - j;
        const y = ((right + 1) & 2) === 0 ? size - 1 - k : k;
        if (fixed[y][x] || n >= all.length * 8) continue;
        grid[y][x] = Boolean((all[n >>> 3] >>> (7 - (n & 7))) & 1);
        n += 1;
      }
  }
  const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];
  const flip = (m) => {
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) if (!fixed[y][x] && MASKS[m](x, y) === 0) grid[y][x] = !grid[y][x];
  };
  // The mask that gives the most even picture.
  const cost = () => {
    let c = 0;
    let dark = 0;
    for (const get of [(a, b) => grid[a][b], (a, b) => grid[b][a]])
      for (let a = 0; a < size; a += 1) {
        let run = 0;
        for (let b = 0; b < size; b += 1) {
          run = b && get(a, b) === get(a, b - 1) ? run + 1 : 1;
          if (run === 5) c += 3;
          else if (run > 5) c += 1;
        }
      }
    for (let y = 0; y < size; y += 1)
      for (let x = 0; x < size; x += 1) {
        dark += grid[y][x];
        if (x && y && grid[y][x] === grid[y - 1][x] && grid[y][x] === grid[y][x - 1] && grid[y][x] === grid[y - 1][x - 1]) c += 3;
      }
    return c + Math.floor(Math.abs((dark * 20) / (size * size) - 10)) * 10;
  };
  let best = 0;
  let least = Infinity;
  for (let m = 0; m < 8; m += 1) {
    flip(m);
    format(m);
    const c = cost();
    if (c < least) [least, best] = [c, m];
    flip(m);
  }
  flip(best);
  format(best);
  return grid;
}
