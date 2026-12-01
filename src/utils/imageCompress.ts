import { USER_PROFILE_LIMITS } from '../context/AuthContext.tsx';

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => resolve(img);
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export async function compressAvatarToDataUrl(file: File): Promise<string> {
  const img = await loadImageFromFile(file);
  const size = 224;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas not available');
  }
  const minSide = Math.min(img.width, img.height);
  const sx = (img.width - minSide) / 2;
  const sy = (img.height - minSide) / 2;
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

  for (const quality of [0.84, 0.72, 0.58]) {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= USER_PROFILE_LIMITS.AVATAR_MAX - 2000) {
      return dataUrl;
    }
  }
  throw new Error('Selected profile image is too large.');
}

export async function compressCoverToDataUrl(file: File): Promise<string> {
  const img = await loadImageFromFile(file);
  const targetW = 960;
  const targetH = 300;
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas not available');
  }

  // Center-crop image to cover banner 3.2:1 landscape ratio
  const targetRatio = targetW / targetH;
  const srcRatio = img.width / img.height;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (srcRatio > targetRatio) {
    sw = img.height * targetRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / targetRatio;
    sy = (img.height - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  for (const quality of [0.82, 0.70, 0.58, 0.45]) {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= USER_PROFILE_LIMITS.COVER_MAX - 5000) {
      return dataUrl;
    }
  }
  throw new Error('Selected background image is too large.');
}
