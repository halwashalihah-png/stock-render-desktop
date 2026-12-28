const ASPECT_PRESETS = [
  {
    id: '16:9-uhd',
    label: '16:9 — 4K UHD Landscape',
    ratio: '16:9',
    width: 3840,
    height: 2160,
    adobeStockCompliant: true,
    note: 'Standard Adobe Stock 4K UHD'
  },
  {
    id: '16:9-dci',
    label: '16:9 — DCI 4K Cinema',
    ratio: '16:9 (DCI)',
    width: 4096,
    height: 2160,
    adobeStockCompliant: true,
    note: 'DCI 4K Cinema'
  },
  {
    id: '9:16-uhd',
    label: '9:16 — 4K Vertical / Portrait',
    ratio: '9:16',
    width: 2160,
    height: 3840,
    adobeStockCompliant: true,
    note: 'Reels / Shorts / Vertical 4K'
  },
  {
    id: '1:1-4k',
    label: '1:1 — 4K Square (2160×2160)',
    ratio: '1:1',
    width: 2160,
    height: 2160,
    adobeStockCompliant: true,
    note: 'Square 4K (2160p)'
  },
  {
    id: '1:1-ultra',
    label: '1:1 — Ultra 4K Square (3840×3840)',
    ratio: '1:1',
    width: 3840,
    height: 3840,
    adobeStockCompliant: true,
    note: 'Full 3840px Square'
  },
  {
    id: '4:5-4k',
    label: '4:5 — 4K Portrait Social',
    ratio: '4:5',
    width: 3072,
    height: 3840,
    adobeStockCompliant: true,
    note: 'Portrait 4:5 (3840px tall)'
  },
  {
    id: '4:3-4k',
    label: '4:3 — 4K Classic',
    ratio: '4:3',
    width: 3840,
    height: 2880,
    adobeStockCompliant: true,
    note: 'Classic 4:3 4K'
  },
  {
    id: '21:9-4k',
    label: '21:9 — 4K Ultrawide',
    ratio: '21:9',
    width: 3840,
    height: 1646,
    adobeStockCompliant: true,
    note: 'Ultrawide Cinema 4K'
  }
];

const QUALITY_PRESETS = {
  master: {
    id: 'master',
    label: 'Adobe Stock Master (CRF 12, Slow)',
    crf: 12,
    preset: 'medium',
    description: 'Near-lossless quality, ideal for Adobe Stock 4K 60fps'
  },
  standard: {
    id: 'standard',
    label: 'Adobe Stock Standard (CRF 15, Medium)',
    crf: 15,
    preset: 'medium',
    description: 'Balanced high quality & faster render speed'
  },
  fast: {
    id: 'fast',
    label: 'Fast Preview / Draft (CRF 18, Fast)',
    crf: 18,
    preset: 'fast',
    description: 'Faster encoding for quick checks'
  }
};

function validateAdobeStockResolution(width, height, fps) {
  const warnings = [];
  const w = Math.floor(Number(width));
  const h = Math.floor(Number(height));
  const f = Number(fps);

  if (w % 2 !== 0 || h % 2 !== 0) {
    warnings.push('Width and height must be even numbers for yuv420p MP4 encoding.');
  }
  if (Math.max(w, h) < 3840 && Math.min(w, h) < 2160) {
    warnings.push('Resolution is below 4K minimum (3840px long edge or 2160px short edge).');
  }
  if (f < 60) {
    warnings.push('Frame rate is below 60 fps.');
  }
  return {
    valid: w % 2 === 0 && h % 2 === 0 && w >= 64 && h >= 64,
    is4K: Math.max(w, h) >= 3840 || Math.min(w, h) >= 2160,
    is60fps: f >= 60,
    warnings
  };
}

module.exports = {
  ASPECT_PRESETS,
  QUALITY_PRESETS,
  validateAdobeStockResolution
};
