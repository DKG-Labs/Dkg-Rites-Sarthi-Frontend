// Burns the geo-tag into an inspection photo: a dark band at the bottom with latitude / longitude, IST date-time
// and (optionally) the call number, so the location travels with the image (downloads, photo PDF, IC page 2).

const MAX_SIDE = 1600; // px; keeps stamped JPEGs small (inspection photos are limited to 2 MB)

const istNow = (date = new Date()) => date.toLocaleString('en-GB', {
  timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
});

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('Not a valid image'));
  img.src = src;
});

/**
 * @param {string} dataUrl  image as data URL
 * @param {{ latitude?: number, longitude?: number, callNo?: string, date?: Date }} tag
 * @returns {Promise<string>} stamped JPEG data URL
 */
export const stampGeoOnImage = async (dataUrl, { latitude, longitude, callNo, date } = {}) => {
  const img = await loadImage(dataUrl);
  const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);

  const hasGps = latitude != null && longitude != null;
  const lines = [
    hasGps ? `Lat ${Number(latitude).toFixed(6)}   Long ${Number(longitude).toFixed(6)}` : 'Location not available',
    `${istNow(date)} IST${callNo ? `   ·   ${callNo}` : ''}`
  ];
  const font = Math.max(12, Math.round(w / 48));
  const pad = Math.round(font * 0.7);
  const band = lines.length * font * 1.35 + pad * 2;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
  ctx.fillRect(0, h - band, w, band);
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'top';
  lines.forEach((line, i) => {
    ctx.font = `${i === 0 ? 600 : 400} ${font}px Arial, sans-serif`;
    ctx.fillText(line, pad, h - band + pad + i * font * 1.35);
  });
  return canvas.toDataURL('image/jpeg', 0.85);
};
