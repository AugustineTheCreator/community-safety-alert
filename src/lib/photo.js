// Makes a chosen photo small before it's sent, so storage stays free: a JPEG of at most 720 px and
// about 90 KB, and a square one of 120 px for lists. Drawing it again also drops the hidden details
// phones put in photos (where and when it was taken, which phone).
const FULL = { side: 720, max: 95e3 };
const THUMB = { side: 120, max: 9e3 };
export const PHOTO_LIMIT = 20e6; // the file the person picks

const toBlob = (canvas, q) => new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", q));
async function shrink(img, w, h, { side, max }, square) {
  let size = side;
  for (;;) {
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d");
    if (square) {
      const s = Math.min(w, h);
      c.width = c.height = size;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, size, size);
      // Portraits: a little from the top, where the face usually is.
      ctx.drawImage(img, (w - s) / 2, h > w ? (h - s) * 0.2 : 0, s, s, 0, 0, size, size);
    } else {
      const k = Math.min(1, size / Math.max(w, h));
      c.width = Math.max(1, Math.round(w * k));
      c.height = Math.max(1, Math.round(h * k));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
    }
    for (const q of [0.82, 0.7, 0.58, 0.46]) {
      const b = await toBlob(c, q);
      if (b && b.size <= max) return new Uint8Array(await b.arrayBuffer());
    }
    size = Math.round(size * 0.75);
    if (size < 60) throw new Error("photo");
  }
}
// Returns { photo, thumb } (bytes), or throws when it isn't a picture this phone can open.
export async function preparePhoto(file) {
  if (!file || file.size > PHOTO_LIMIT) throw new Error("photo");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const [w, h] = [img.naturalWidth, img.naturalHeight];
    if (!w || !h) throw new Error("photo");
    return { photo: await shrink(img, w, h, FULL, false), thumb: await shrink(img, w, h, THUMB, true) };
  } finally {
    URL.revokeObjectURL(url);
  }
}
const raw = (b) => (b?.toUint8Array ? b.toUint8Array() : b);
// Bytes from the database → something an <img> shows. "" when there's none.
export function photoUrl(bytes) {
  const b = raw(bytes);
  if (!b?.length) return "";
  let s = "";
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return `data:image/jpeg;base64,${btoa(s)}`;
}
