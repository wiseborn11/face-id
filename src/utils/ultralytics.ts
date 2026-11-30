export interface Detection {
  name: string;
  confidence: number;
  box: { x1: number; y1: number; x2: number; y2: number };
}

export async function runFaceInference(params: {
  imageSrc: string;
  endpoint: string;
  apiKey: string;
  confThreshold: number;
}): Promise<{ detections: Detection[]; width: number; height: number }> {
  const { imageSrc, endpoint, apiKey, confThreshold } = params;

  const img = new Image();
  img.src = imageSrc;
  await new Promise((res, rej) => {
    img.onload = res;
    img.onerror = rej;
  });

  const maxDim = 1280;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const width = Math.round(img.width * scale);
  const height = Math.round(img.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx?.drawImage(img, 0, 0, width, height);

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image encoding failed'))), 'image/jpeg', 0.9)
  );

  const formData = new FormData();
  formData.append('file', blob, 'frame.jpg');
  formData.append('conf', String(confThreshold));
  formData.append('iou', '0.45');
  formData.append('imgsz', '640');

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`Inference failed (HTTP ${response.status})`);
  }

  const data = await response.json();
  const results: Detection[] = data?.images?.[0]?.results || [];
  return { detections: results, width, height };
}
