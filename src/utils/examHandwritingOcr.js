const MAX_IMAGE_FILE_BYTES = 20 * 1024 * 1024;
const MAX_DIMENSION_PX = 1800;
const MAX_OCR_PAGES = 4;

const ACCEPTED_IMAGE_EXTENSIONS = /\.(?:jpe?g|png|webp|gif|bmp)$/i;
const ACCEPTED_PDF_EXTENSION = /\.pdf$/i;

export function isSupportedHandwritingFile(file) {
  if (!file) return false;
  const type = String(file.type || '').toLowerCase();
  const name = String(file.name || '');
  return (
    type.startsWith('image/')
    || type === 'application/pdf'
    || ACCEPTED_IMAGE_EXTENSIONS.test(name)
    || ACCEPTED_PDF_EXTENSION.test(name)
  );
}

export function isPdfHandwritingFile(file) {
  if (!file) return false;
  const type = String(file.type || '').toLowerCase();
  const name = String(file.name || '');
  return type === 'application/pdf' || ACCEPTED_PDF_EXTENSION.test(name);
}

function loadImageFromUrl(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('无法解码图像文件，请确认文件未损坏'));
    img.src = src;
  });
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`读取文件失败：${file?.name || '未知文件'}`));
    reader.readAsDataURL(file);
  });
}

/**
 * Apply lightweight adaptive paper-whitening & ink-contrast enhancement
 * so camera photos of draft paper stay readable without losing thin strokes.
 */
function enhanceScanImageData(imageData) {
  const data = imageData.data;
  const len = data.length;
  // Estimate 85th-percentile paper luminance quickly on strided samples
  const hist = new Uint32Array(256);
  for (let i = 0; i < len; i += 16) {
    const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    hist[lum] += 1;
  }
  let totalSamples = 0;
  for (let k = 0; k < 256; k += 1) totalSamples += hist[k];
  const targetRank = Math.floor(totalSamples * 0.85);
  let cumulative = 0;
  let paperLum = 220;
  for (let k = 0; k < 256; k += 1) {
    cumulative += hist[k];
    if (cumulative >= targetRank) {
      paperLum = Math.max(150, Math.min(248, k));
      break;
    }
  }

  const blackFloor = Math.max(18, Math.round(paperLum * 0.16));
  const span = Math.max(40, paperLum - blackFloor);
  for (let i = 0; i < len; i += 4) {
    for (let c = 0; c < 3; c += 1) {
      const normalized = ((data[i + c] - blackFloor) / span) * 255;
      // Gentle S-curve boost while keeping paper bright white
      const clamped = Math.max(0, Math.min(255, normalized));
      const curved = clamped > 224 ? 255 : Math.round(Math.pow(clamped / 255, 1.08) * 255);
      data[i + c] = curved;
    }
  }
  return imageData;
}

/**
 * Render a raw image URL with rotation (0/90/180/270), bounding resize,
 * and optional scan contrast enhancement into a crisp JPEG data URL.
 */
export async function renderHandwritingCanvasUrl(rawSrc, { rotationDeg = 0, enhance = true } = {}) {
  const img = await loadImageFromUrl(rawSrc);
  const normRot = ((rotationDeg % 360) + 360) % 360;
  const swapAxes = normRot === 90 || normRot === 270;

  const srcW = img.naturalWidth || img.width || 1;
  const srcH = img.naturalHeight || img.height || 1;
  const scale = Math.min(1, MAX_DIMENSION_PX / Math.max(srcW, srcH));
  const drawW = Math.max(1, Math.round(srcW * scale));
  const drawH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = swapAxes ? drawH : drawW;
  canvas.height = swapAxes ? drawW : drawH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('浏览器未启用 Canvas 2D 上下文');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((normRot * Math.PI) / 180);
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  if (enhance) {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    enhanceScanImageData(imgData);
    ctx.putImageData(imgData, 0, 0);
  }

  return canvas.toDataURL('image/jpeg', 0.88);
}

/**
 * Process user-selected/dropped handwriting files (JPG/PNG/WEBP/PDF <= 20MB each)
 * into previewable page items ready for multimodal OCR.
 */
export async function prepareHandwritingUploadFiles(fileList, { enhance = true } = {}) {
  const files = Array.from(fileList || []).filter(Boolean);
  if (files.length === 0) {
    throw new Error('未检测到有效文件');
  }

  const pages = [];
  const extractedTexts = [];
  const notices = [];

  for (const file of files) {
    if (!isSupportedHandwritingFile(file)) {
      throw new Error(`暂不支持文件「${file.name}」，请上传 JPG、PNG、WEBP 或 PDF 文件`);
    }
    if (file.size > MAX_IMAGE_FILE_BYTES) {
      throw new Error(`文件「${file.name}」超过 20MB 上限，请裁剪或压缩后再试`);
    }

    if (isPdfHandwritingFile(file)) {
      const [pdfjsLib, workerModule] = await Promise.all([
        import('pdfjs-dist/legacy/build/pdf.mjs'),
        import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')
      ]);
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;

      const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
      const remainingSlots = MAX_OCR_PAGES - pages.length;
      if (remainingSlots <= 0) {
        notices.push(`已达单次上传上限（${MAX_OCR_PAGES} 页），已跳过 PDF「${file.name}」`);
        continue;
      }
      const limit = Math.min(pdf.numPages, remainingSlots);
      if (pdf.numPages > limit) {
        notices.push(`PDF「${file.name}」共 ${pdf.numPages} 页，已自动选取前 ${limit} 页进行识图`);
      }

      for (let pageNo = 1; pageNo <= limit; pageNo += 1) {
        const page = await pdf.getPage(pageNo);
        const textContent = await page.getTextContent().catch(() => null);
        const rawText = textContent?.items
          ?.map((it) => ('str' in it ? it.str.trim() : ''))
          .filter(Boolean)
          .join(' ')
          .trim();
        if (rawText) {
          extractedTexts.push(`[第 ${pageNo} 页文本] ${rawText}`);
        }

        const baseViewport = page.getViewport({ scale: 1 });
        const targetScale = Math.min(2.2, Math.max(1.2, MAX_DIMENSION_PX / Math.max(baseViewport.width, baseViewport.height)));
        const viewport = page.getViewport({ scale: targetScale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;

        const rawDataUrl = canvas.toDataURL('image/png');
        const processedDataUrl = rawDataUrl;

        pages.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: `${file.name} · 第 ${pageNo} 页`,
          sourceType: 'pdf',
          rotationDeg: 0,
          rawDataUrl,
          processedDataUrl
        });
      }
    } else {
      if (pages.length >= MAX_OCR_PAGES) {
        notices.push(`单次最多支持 ${MAX_OCR_PAGES} 张答卷图片，多余页面已忽略`);
        break;
      }
      const rawDataUrl = await readFileAsDataUrl(file);
      const processedDataUrl = await renderHandwritingCanvasUrl(rawDataUrl, { rotationDeg: 0, enhance });
      pages.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name || `手写答卷 ${pages.length + 1}`,
        sourceType: 'image',
        rotationDeg: 0,
        rawDataUrl,
        processedDataUrl
      });
    }
  }

  return {
    pages,
    pdfExtractedText: extractedTexts.join('\n').trim(),
    notices
  };
}
