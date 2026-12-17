/** Q1 장소 사진 크기 조정. 원본은 긴 변 1600px 이하 JPEG, 썸네일은 가운데를 자른 160px 정사각 JPEG. */

export const ORIGINAL_LONG_EDGE = 1600;
export const THUMBNAIL_EDGE = 160;
export const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const JPEG_QUALITY = 0.82;

export type Box = { sx: number; sy: number; sw: number; sh: number; width: number; height: number };

/** 원본 크기: 긴 변이 1600px를 넘으면 비율을 지켜 줄인다. */
export function originalBox(width: number, height: number): Box {
  const scale = Math.min(1, ORIGINAL_LONG_EDGE / Math.max(width, height));
  return {
    sx: 0,
    sy: 0,
    sw: width,
    sh: height,
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** 썸네일 크기: 가운데 정사각을 잘라 160px로. */
export function thumbnailBox(width: number, height: number): Box {
  const side = Math.min(width, height);
  return {
    sx: Math.floor((width - side) / 2),
    sy: Math.floor((height - side) / 2),
    sw: side,
    sh: side,
    width: THUMBNAIL_EDGE,
    height: THUMBNAIL_EDGE,
  };
}

async function draw(image: ImageBitmap, box: Box): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = box.width;
  canvas.height = box.height;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('이 브라우저에서 사진을 줄일 수 없습니다.');
  }
  // JPEG에는 투명이 없으므로 흰 바탕을 깐다.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, box.width, box.height);
  context.drawImage(image, box.sx, box.sy, box.sw, box.sh, 0, 0, box.width, box.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('사진을 저장 형식으로 바꾸지 못했습니다.'))),
      'image/jpeg',
      JPEG_QUALITY,
    );
  });
}

/** 사진 하나를 원본·썸네일 두 장으로 만든다. 이미지가 아니거나 너무 크면 거절한다. */
export async function preparePhoto(input: Blob): Promise<{ original: Blob; thumbnail: Blob }> {
  if (input.type && !input.type.startsWith('image/')) {
    throw new Error('사진 파일이 아닙니다.');
  }
  if (input.size > MAX_INPUT_BYTES) {
    throw new Error('사진이 20MB보다 큽니다. 더 작은 사진을 고르세요.');
  }
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(input);
  } catch {
    throw new Error('사진을 열 수 없습니다. 다른 사진을 고르세요.');
  }
  try {
    const original = await draw(image, originalBox(image.width, image.height));
    const thumbnail = await draw(image, thumbnailBox(image.width, image.height));
    return { original, thumbnail };
  } finally {
    image.close();
  }
}
