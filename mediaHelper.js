// Shared document & media artifact helper (NO code files, NO .md files)

export const DOC_EXTS = new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'tsv', 'ppt', 'pptx', 'txt', 'rtf']);
export const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'heic']);
export const SVG_EXTS = new Set(['svg']);
export const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov', 'm4v']);
export const PLAIN_TEXT_EXTS = new Set(['txt', 'csv', 'tsv']);

export const ALLOWED_ARTIFACT_EXTS = new Set([
  ...DOC_EXTS,
  ...IMAGE_EXTS,
  ...SVG_EXTS,
  ...VIDEO_EXTS
]);

export function fileExt(name) {
  return name && name.includes('.') ? name.split('.').pop().toLowerCase() : 'note';
}

export function isAllowedArtifactFile(name) {
  if (!name || !name.includes('.')) return false;
  return ALLOWED_ARTIFACT_EXTS.has(fileExt(name));
}

export function mediaKindOf(name) {
  const ext = fileExt(name);
  if (IMAGE_EXTS.has(ext)) return 'image';
  if (SVG_EXTS.has(ext)) return 'svg';
  if (VIDEO_EXTS.has(ext)) return 'video';
  return 'doc';
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('File read failed'));
    reader.readAsDataURL(file);
  });
}

function compressImageFile(file, maxDim = 1024, quality = 0.78) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width || 1;
        const h = img.naturalHeight || img.height || 1;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const tw = Math.max(1, Math.round(w * scale));
        const th = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = tw;
        canvas.height = th;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, tw, th);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        URL.revokeObjectURL(url);
        resolve({ dataUrl, mimeType: 'image/jpeg', width: w, height: h });
      } catch {
        URL.revokeObjectURL(url);
        resolve({ dataUrl: '', mimeType: file.type || 'image/jpeg', width: 0, height: 0 });
      }
    };
    img.onerror = async () => {
      URL.revokeObjectURL(url);
      // Fallback (e.g. HEIC on browsers that don't decode it directly)
      try {
        if (file.size <= 350 * 1024) {
          const raw = await readAsDataUrl(file);
          resolve({ dataUrl: raw, mimeType: file.type || 'image/png', width: 0, height: 0 });
          return;
        }
      } catch { /* ignore */ }
      resolve({ dataUrl: '', mimeType: file.type || 'image/jpeg', width: 0, height: 0 });
    };
    img.src = url;
  });
}

function captureVideoPoster(file, maxDim = 720, quality = 0.75) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    let settled = false;
    const finish = (res) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve(res);
    };

    const timer = setTimeout(() => finish({ dataUrl: '', duration: 0, width: 0, height: 0 }), 4500);

    video.onloadeddata = () => {
      try {
        const targetTime = video.duration && isFinite(video.duration) ? Math.min(0.5, video.duration * 0.2) : 0;
        if (targetTime > 0) {
          video.currentTime = targetTime;
        } else {
          grabFrame();
        }
      } catch {
        grabFrame();
      }
    };

    const grabFrame = () => {
      clearTimeout(timer);
      try {
        const w = video.videoWidth || 640;
        const h = video.videoHeight || 360;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        finish({ dataUrl, duration: video.duration || 0, width: w, height: h });
      } catch {
        finish({ dataUrl: '', duration: video.duration || 0, width: video.videoWidth || 0, height: video.videoHeight || 0 });
      }
    };

    video.onseeked = grabFrame;
    video.onerror = () => {
      clearTimeout(timer);
      finish({ dataUrl: '', duration: 0, width: 0, height: 0 });
    };
    video.src = url;
  });
}

function formatDuration(sec) {
  if (!sec || !isFinite(sec)) return 'unknown';
  const s = Math.round(sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export async function buildArtifactFromFile(file, folderPath = 'General', relPath = '') {
  const ext = fileExt(file.name);
  const kind = mediaKindOf(file.name);
  const sizeKb = (file.size / 1024).toFixed(1);
  const sourcePath = relPath || file.name;

  if (kind === 'image') {
    const img = await compressImageFile(file, 1024, 0.78);
    const dimText = img.width && img.height ? `${img.width}x${img.height}` : 'unknown';
    const content = `Photo: ${file.name}\nType: ${ext.toUpperCase()}\nDimensions: ${dimText}\nSize: ${sizeKb} KB\nSource path: ${sourcePath}\n\nNotes:\n- Add visual context or instructions for GAEO here.`;
    return {
      content,
      mediaType: 'image',
      mediaMime: img.mimeType || 'image/jpeg',
      mediaDataUrl: img.dataUrl || ''
    };
  }

  if (kind === 'svg') {
    const svgText = (await file.text()).slice(0, 60000);
    let mediaDataUrl = '';
    try {
      mediaDataUrl = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgText)))}`;
    } catch { /* ignore */ }
    return {
      content: svgText,
      mediaType: 'svg',
      mediaMime: 'image/svg+xml',
      mediaDataUrl
    };
  }

  if (kind === 'video') {
    const vid = await captureVideoPoster(file, 720, 0.75);
    const dimText = vid.width && vid.height ? `${vid.width}x${vid.height}` : 'unknown';
    const content = `Video: ${file.name}\nType: ${ext.toUpperCase()}\nDuration: ${formatDuration(vid.duration)}\nResolution: ${dimText}\nSize: ${sizeKb} KB\nSource path: ${sourcePath}\n\nNotes:\n- Add summary or timestamps from this video here.`;
    return {
      content,
      mediaType: 'video',
      mediaMime: 'image/jpeg',
      mediaDataUrl: vid.dataUrl || ''
    };
  }

  if (PLAIN_TEXT_EXTS.has(ext) && file.size <= 150 * 1024) {
    const content = (await file.text()).slice(0, 80000);
    return { content, mediaType: 'doc', mediaMime: 'text/plain', mediaDataUrl: '' };
  }

  const content = `Document: ${file.name}\nType: ${ext.toUpperCase()}\nSource path: ${sourcePath}\nSize: ${sizeKb} KB\n\nNotes:\n- Add summary or key details from this document here.`;
  return { content, mediaType: 'doc', mediaMime: file.type || 'application/octet-stream', mediaDataUrl: '' };
}
