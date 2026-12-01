// Client-side actual file renderer for GAEO Artifacts:
// - PDF: PDF.js multi-page high-DPI canvas renderer (works natively on iOS Safari & Android)
// - PPTX: Visual slide renderer via JSZip (slides, layouts, theme colors, embedded media, shapes, tables)
// - DOCX: Formatted Word document renderer via docx-preview
// - XLSX/XLS/CSV/TSV: Multi-sheet spreadsheet viewer via SheetJS
// - Images, SVGs, Videos, Text: Direct native full-resolution view (no metadata summary)

import { fileExt } from './mediaHelper.js?v=40';

const CDN = {
  pdfjs: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
  pdfWorker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js',
  jszip: 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',
  docxPreview: 'https://cdn.jsdelivr.net/npm/docx-preview@0.1.15/dist/docx-preview.js',
  xlsx: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'
};

const scriptPromises = new Map();

function loadScript(src) {
  if (scriptPromises.has(src)) return scriptPromises.get(src);
  const p = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      scriptPromises.delete(src);
      reject(new Error(`Failed to load ${src}`));
    };
    document.head.appendChild(s);
  });
  scriptPromises.set(src, p);
  return p;
}

async function ensurePdfJs() {
  if (!window.pdfjsLib) await loadScript(CDN.pdfjs);
  if (window.pdfjsLib?.GlobalWorkerOptions) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = CDN.pdfWorker;
  }
  return window.pdfjsLib;
}

async function ensureJsZip() {
  if (!window.JSZip) await loadScript(CDN.jszip);
  return window.JSZip;
}

async function ensureDocxPreview() {
  await ensureJsZip();
  if (!window.docx) await loadScript(CDN.docxPreview);
  return window.docx;
}

async function ensureXlsx() {
  if (!window.XLSX) await loadScript(CDN.xlsx);
  return window.XLSX;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderCsvTableHtml(text, delimiter = ',') {
  const rows = String(text || '').trim().split(/\r?\n/).slice(0, 300).map((line) => line.split(delimiter));
  if (!rows.length) return '<div class="viewer-empty-msg">Empty spreadsheet.</div>';
  const head = rows[0].map((c) => `<th>${escapeHtml(c.trim())}</th>`).join('');
  const body = rows.slice(1).map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c.trim())}</td>`).join('')}</tr>`).join('');
  return `<div class="viewer-table-wrap"><table class="viewer-csv-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

// ---------- PDF Viewer (PDF.js multi-page canvas renderer) ----------

async function renderPdfFile({ blob, objectUrl, container, signal }) {
  container.innerHTML = '<div class="viewer-loading">Rendering PDF pages...</div>';
  try {
    const pdfjsLib = await ensurePdfJs();
    const data = await blob.arrayBuffer();
    if (signal.aborted) return;

    const pdf = await pdfjsLib.getDocument({ data }).promise;
    if (signal.aborted) return;

    const total = pdf.numPages;
    container.innerHTML = `
      <div class="pdf-toolbar">
        <span class="pdf-page-pill">${total} page${total === 1 ? '' : 's'}</span>
      </div>
      <div class="pdf-pages-stack"></div>
    `;
    const stack = container.querySelector('.pdf-pages-stack');
    const availW = Math.max(280, Math.min(920, (container.clientWidth || window.innerWidth) - 24));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    for (let pNum = 1; pNum <= total; pNum++) {
      if (signal.aborted) return;
      const page = await pdf.getPage(pNum);
      if (signal.aborted) return;

      const baseVp = page.getViewport({ scale: 1 });
      const cssScale = availW / baseVp.width;
      const renderVp = page.getViewport({ scale: cssScale * dpr });

      const wrap = document.createElement('div');
      wrap.className = 'pdf-page-card';

      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(renderVp.width);
      canvas.height = Math.floor(renderVp.height);
      canvas.style.width = `${Math.floor(baseVp.width * cssScale)}px`;
      canvas.style.height = `${Math.floor(baseVp.height * cssScale)}px`;

      const badge = document.createElement('span');
      badge.className = 'pdf-page-num';
      badge.textContent = `${pNum} / ${total}`;

      wrap.appendChild(canvas);
      wrap.appendChild(badge);
      stack.appendChild(wrap);

      const ctx = canvas.getContext('2d', { alpha: false });
      await page.render({ canvasContext: ctx, viewport: renderVp }).promise;
    }
  } catch (err) {
    if (signal.aborted) return;
    if (objectUrl) {
      container.innerHTML = `<iframe class="viewer-pdf-frame" src="${escapeHtml(objectUrl)}" title="PDF"></iframe>`;
    } else {
      container.innerHTML = `<div class="viewer-empty-msg">Could not render PDF (${escapeHtml(err.message)}).</div>`;
    }
  }
}

// ---------- PPTX Presentation Visual Renderer (JSZip) ----------

function xmlFirst(parent, localName) {
  if (!parent) return null;
  for (const el of parent.getElementsByTagName('*')) {
    if (el.localName === localName) return el;
  }
  return null;
}

function xmlDirectChildren(parent, localName) {
  const out = [];
  if (!parent) return out;
  for (const ch of parent.children) {
    if (!localName || ch.localName === localName) out.push(ch);
  }
  return out;
}

function resolveZipPath(baseDir, target) {
  const clean = String(target || '').replace(/\\/g, '/');
  if (clean.startsWith('/')) return clean.slice(1);
  const parts = (baseDir ? baseDir.split('/') : []).concat(clean.split('/'));
  const stack = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') stack.pop();
    else stack.push(p);
  }
  return stack.join('/');
}

function parseColorFromNode(colorParent, themeColors) {
  if (!colorParent) return null;
  const srgb = xmlFirst(colorParent, 'srgbClr');
  if (srgb && srgb.getAttribute('val')) {
    return '#' + srgb.getAttribute('val');
  }
  const scheme = xmlFirst(colorParent, 'schemeClr');
  if (scheme && scheme.getAttribute('val')) {
    const key = scheme.getAttribute('val');
    const mapKey = { tx1: 'dk1', tx2: 'dk2', bg1: 'lt1', bg2: 'lt2' }[key] || key;
    return themeColors[mapKey] || null;
  }
  return null;
}

function isLightHex(hex) {
  const clean = String(hex || '').replace('#', '');
  if (clean.length !== 6) return true;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 150;
}

async function parseRels(zip, relsPath) {
  const map = new Map();
  const file = zip.file(relsPath);
  if (!file) return map;
  const xmlText = await file.async('text');
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  for (const rel of doc.getElementsByTagName('*')) {
    if (rel.localName === 'Relationship') {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target');
      const type = rel.getAttribute('Type') || '';
      if (id && target) map.set(id, { target, type });
    }
  }
  return map;
}

async function parseThemeColors(zip) {
  const defaults = {
    dk1: '#111827', lt1: '#ffffff', dk2: '#1f2937', lt2: '#f3f4f6',
    accent1: '#2563eb', accent2: '#ea580c', accent3: '#64748b',
    accent4: '#eab308', accent5: '#0ea5e9', accent6: '#16a34a',
    hlink: '#2563eb', folHlink: '#7c3aed'
  };
  const themeFile = zip.file('ppt/theme/theme1.xml');
  if (!themeFile) return defaults;
  try {
    const text = await themeFile.async('text');
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    const clrScheme = xmlFirst(doc, 'clrScheme');
    if (!clrScheme) return defaults;
    for (const ch of clrScheme.children) {
      const srgb = xmlFirst(ch, 'srgbClr');
      const sys = xmlFirst(ch, 'sysClr');
      const val = srgb?.getAttribute('val') || sys?.getAttribute('lastClr');
      if (val && /^[0-9a-fA-F]{6}$/.test(val)) {
        defaults[ch.localName] = '#' + val;
      }
    }
  } catch { /* fallback to defaults */ }
  return defaults;
}

function getTransformBox(node, parentTransform) {
  const spPr = xmlDirectChildren(node, 'spPr')[0] || xmlDirectChildren(node, 'grpSpPr')[0];
  const xfrm = xmlFirst(spPr || node, 'xfrm');
  if (!xfrm) return null;
  const off = xmlDirectChildren(xfrm, 'off')[0];
  const ext = xmlDirectChildren(xfrm, 'ext')[0];
  if (!off || !ext) return null;

  let x = Number(off.getAttribute('x') || 0);
  let y = Number(off.getAttribute('y') || 0);
  let w = Number(ext.getAttribute('cx') || 0);
  let h = Number(ext.getAttribute('cy') || 0);

  if (parentTransform) {
    const sx = parentTransform.chW > 0 ? parentTransform.w / parentTransform.chW : 1;
    const sy = parentTransform.chH > 0 ? parentTransform.h / parentTransform.chH : 1;
    x = parentTransform.x + (x - parentTransform.chX) * sx;
    y = parentTransform.y + (y - parentTransform.chY) * sy;
    w = w * sx;
    h = h * sy;
  }

  const rot = Number(xfrm.getAttribute('rot') || 0) / 60000;
  return { x, y, w, h, rot };
}

function renderParagraphsHtml(txBody, themeColors, slideBgIsLight, slideHeightEmu, isTitlePlaceholder) {
  const paragraphs = xmlDirectChildren(txBody, 'p');
  const htmlParts = [];
  // Scale pt font size into percentage of slide height (1 pt = 12700 EMU)
  // Using cqh (container query height) or relative px via CSS var --slide-h!
  for (const p of paragraphs) {
    const pPr = xmlDirectChildren(p, 'pPr')[0];
    const algnAttr = pPr?.getAttribute('algn') || '';
    const align = { ctr: 'center', r: 'right', just: 'justify', l: 'left' }[algnAttr] || '';
    const hasBullet = pPr && !xmlDirectChildren(pPr, 'buNone').length && (
      xmlDirectChildren(pPr, 'buChar').length || xmlDirectChildren(pPr, 'buAutoNum').length || Number(pPr.getAttribute('lvl') || 0) > 0
    );
    const buChar = xmlDirectChildren(pPr, 'buChar')[0]?.getAttribute('char') || '•';
    const lvl = Number(pPr?.getAttribute('lvl') || 0);

    const runHtmls = [];
    for (const ch of p.children) {
      if (ch.localName === 'br') {
        runHtmls.push('<br/>');
        continue;
      }
      if (ch.localName !== 'r' && ch.localName !== 'fld') continue;
      const tNode = xmlDirectChildren(ch, 't')[0];
      const text = tNode?.textContent ?? '';
      if (!text) continue;

      const rPr = xmlDirectChildren(ch, 'rPr')[0];
      const szAttr = Number(rPr?.getAttribute('sz') || 0); // hundredths of a point
      const pt = szAttr > 0 ? szAttr / 100 : (isTitlePlaceholder ? 34 : 18);
      // Fraction of slide height: (pt * 12700) / slideHeightEmu
      const heightRatio = Math.max(0.018, Math.min(0.14, (pt * 12700) / slideHeightEmu));
      const bold = rPr?.getAttribute('b') === '1' || isTitlePlaceholder;
      const italic = rPr?.getAttribute('i') === '1';
      const underline = rPr?.getAttribute('u') && rPr.getAttribute('u') !== 'none';

      const solidFill = rPr ? xmlDirectChildren(rPr, 'solidFill')[0] : null;
      let color = parseColorFromNode(solidFill, themeColors);
      if (!color) color = slideBgIsLight ? '#111827' : '#f8fafc';
      // Ensure contrast if theme text color matches slide background
      if (slideBgIsLight && color.toLowerCase() === '#ffffff') color = '#111827';

      const style = [
        `font-size:calc(var(--slide-h) * ${heightRatio.toFixed(4)})`,
        `color:${color}`,
        bold ? 'font-weight:700' : '',
        italic ? 'font-style:italic' : '',
        underline ? 'text-decoration:underline' : ''
      ].filter(Boolean).join(';');

      runHtmls.push(`<span style="${style}">${escapeHtml(text)}</span>`);
    }

    if (!runHtmls.length) {
      htmlParts.push('<div class="pptx-p pptx-p-empty"></div>');
    } else {
      const padLeft = lvl > 0 ? `padding-left:${lvl * 1.1}em;` : '';
      const alignCss = align ? `text-align:${align};` : '';
      const bulletHtml = hasBullet
        ? `<span class="pptx-bullet" style="color:${slideBgIsLight ? '#334155' : '#cbd5e1'}">${escapeHtml(buChar)} </span>`
        : '';
      htmlParts.push(`<div class="pptx-p" style="${alignCss}${padLeft}">${bulletHtml}${runHtmls.join('')}</div>`);
    }
  }
  return htmlParts.join('');
}

async function renderPptxFile({ blob, container, registerCleanup, signal }) {
  container.innerHTML = '<div class="viewer-loading">Opening presentation slides...</div>';
  const createdUrls = [];
  registerCleanup(() => {
    for (const u of createdUrls) URL.revokeObjectURL(u);
  });

  try {
    const JSZip = await ensureJsZip();
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    if (signal.aborted) return;

    const themeColors = await parseThemeColors(zip);
    const presFile = zip.file('ppt/presentation.xml');
    if (!presFile) throw new Error('Invalid PPTX file');
    const presDoc = new DOMParser().parseFromString(await presFile.async('text'), 'application/xml');
    const presRels = await parseRels(zip, 'ppt/_rels/presentation.xml.rels');

    // Slide dimensions in EMUs (default 16:9 widescreen 12192000 x 6858000)
    const sldSz = xmlFirst(presDoc, 'sldSz');
    const slideW = Number(sldSz?.getAttribute('cx') || 12192000);
    const slideH = Number(sldSz?.getAttribute('cy') || 6858000);
    const aspectRatio = slideW / slideH;

    // Ordered slide paths
    const slidePaths = [];
    const sldIdLst = xmlFirst(presDoc, 'sldIdLst');
    if (sldIdLst) {
      for (const sldId of sldIdLst.children) {
        const rid = sldId.getAttribute('r:id') || sldId.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
        const rel = rid ? presRels.get(rid) : null;
        if (rel?.target) slidePaths.push(resolveZipPath('ppt', rel.target));
      }
    }
    if (!slidePaths.length) {
      zip.forEach((relPath) => {
        if (/^ppt\/slides\/slide\d+\.xml$/i.test(relPath)) slidePaths.push(relPath);
      });
      slidePaths.sort((a, b) => {
        const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0);
        const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0);
        return na - nb;
      });
    }
    if (!slidePaths.length) throw new Error('No slides found in presentation');

    // Cache media object URLs
    const mediaUrlCache = new Map();
    async function getMediaUrl(zipPath) {
      if (mediaUrlCache.has(zipPath)) return mediaUrlCache.get(zipPath);
      const mf = zip.file(zipPath);
      if (!mf) return null;
      const ext = fileExt(zipPath);
      const mimeMap = {
        png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
        webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', emf: 'image/emf', wmf: 'image/wmf'
      };
      const arr = await mf.async('uint8array');
      const u = URL.createObjectURL(new Blob([arr], { type: mimeMap[ext] || 'image/png' }));
      createdUrls.push(u);
      mediaUrlCache.set(zipPath, u);
      return u;
    }

    const slideHtmls = [];

    for (let idx = 0; idx < slidePaths.length; idx++) {
      if (signal.aborted) return;
      const spath = slidePaths[idx];
      const sfile = zip.file(spath);
      if (!sfile) continue;

      const sdir = spath.split('/').slice(0, -1).join('/');
      const sname = spath.split('/').pop();
      const srels = await parseRels(zip, `${sdir}/_rels/${sname}.rels`);
      const sdoc = new DOMParser().parseFromString(await sfile.async('text'), 'application/xml');

      // Background detection (slide -> layout -> white fallback)
      let bgColor = '#ffffff';
      let bgImageUrl = null;
      const bgNode = xmlFirst(sdoc, 'bg');
      if (bgNode) {
        const solid = xmlFirst(bgNode, 'solidFill');
        const grad = xmlFirst(bgNode, 'gradFill');
        const blip = xmlFirst(bgNode, 'blip');
        if (blip) {
          const rid = blip.getAttribute('r:embed') || blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
          const rel = rid ? srels.get(rid) : null;
          if (rel?.target) bgImageUrl = await getMediaUrl(resolveZipPath(sdir, rel.target));
        } else if (solid) {
          const c = parseColorFromNode(solid, themeColors);
          if (c) bgColor = c;
        } else if (grad) {
          const gs = xmlFirst(grad, 'gs');
          const c = parseColorFromNode(gs, themeColors);
          if (c) bgColor = c;
        }
      }
      const bgLight = bgImageUrl ? false : isLightHex(bgColor);

      const elementsHtml = [];
      const fallbackTextBoxes = [];

      async function walkTree(containerNode, parentTransform = null) {
        if (!containerNode) return;
        for (const ch of containerNode.children) {
          const tag = ch.localName;

          if (tag === 'grpSp') {
            const grpPr = xmlDirectChildren(ch, 'grpSpPr')[0];
            const xfrm = xmlFirst(grpPr, 'xfrm');
            let nextParent = parentTransform;
            if (xfrm) {
              const box = getTransformBox(ch, parentTransform);
              const chOff = xmlDirectChildren(xfrm, 'chOff')[0];
              const chExt = xmlDirectChildren(xfrm, 'chExt')[0];
              if (box && chOff && chExt) {
                nextParent = {
                  x: box.x,
                  y: box.y,
                  w: box.w,
                  h: box.h,
                  chX: Number(chOff.getAttribute('x') || 0),
                  chY: Number(chOff.getAttribute('y') || 0),
                  chW: Number(chExt.getAttribute('cx') || box.w || 1),
                  chH: Number(chExt.getAttribute('cy') || box.h || 1)
                };
              }
            }
            await walkTree(ch, nextParent);
            continue;
          }

          if (tag === 'pic') {
            const box = getTransformBox(ch, parentTransform);
            const blip = xmlFirst(ch, 'blip');
            const rid = blip?.getAttribute('r:embed') || blip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
            const rel = rid ? srels.get(rid) : null;
            if (box && box.w > 0 && box.h > 0 && rel?.target) {
              const imgUrl = await getMediaUrl(resolveZipPath(sdir, rel.target));
              if (imgUrl) {
                const l = (box.x / slideW) * 100;
                const t = (box.y / slideH) * 100;
                const w = (box.w / slideW) * 100;
                const h = (box.h / slideH) * 100;
                const rotCss = box.rot ? `transform:rotate(${box.rot.toFixed(1)}deg);` : '';
                elementsHtml.push(
                  `<img class="pptx-el pptx-pic" src="${escapeHtml(imgUrl)}" alt="" style="left:${l.toFixed(2)}%;top:${t.toFixed(2)}%;width:${w.toFixed(2)}%;height:${h.toFixed(2)}%;${rotCss}" />`
                );
              }
            }
            continue;
          }

          if (tag === 'sp') {
            const box = getTransformBox(ch, parentTransform);
            const spPr = xmlDirectChildren(ch, 'spPr')[0];
            const txBody = xmlDirectChildren(ch, 'txBody')[0];
            const nvSpPr = xmlDirectChildren(ch, 'nvSpPr')[0];
            const ph = xmlFirst(nvSpPr, 'ph');
            const phType = ph?.getAttribute('type') || '';
            const isTitle = phType === 'title' || phType === 'ctrTitle';

            const fillNode = spPr ? xmlDirectChildren(spPr, 'solidFill')[0] : null;
            const shapeBg = parseColorFromNode(fillNode, themeColors);
            const effectiveBgLight = shapeBg ? isLightHex(shapeBg) : bgLight;
            const innerHtml = txBody ? renderParagraphsHtml(txBody, themeColors, effectiveBgLight, slideH, isTitle) : '';
            const hasVisibleText = innerHtml && innerHtml.replace(/<[^>]+>/g, '').trim().length > 0;

            if (box && box.w > 0 && box.h > 0) {
              if (!shapeBg && !hasVisibleText) continue;
              const l = (box.x / slideW) * 100;
              const t = (box.y / slideH) * 100;
              const w = (box.w / slideW) * 100;
              const h = (box.h / slideH) * 100;
              const bgCss = shapeBg ? `background:${shapeBg};border-radius:4px;` : '';
              const rotCss = box.rot ? `transform:rotate(${box.rot.toFixed(1)}deg);` : '';
              elementsHtml.push(
                `<div class="pptx-el pptx-shape" style="left:${l.toFixed(2)}%;top:${t.toFixed(2)}%;width:${w.toFixed(2)}%;height:${h.toFixed(2)}%;${bgCss}${rotCss}">${innerHtml}</div>`
              );
            } else if (hasVisibleText) {
              fallbackTextBoxes.push({ isTitle, html: innerHtml });
            }
            continue;
          }

          if (tag === 'graphicFrame') {
            const tbl = xmlFirst(ch, 'tbl');
            if (!tbl) continue;
            const box = getTransformBox(ch, parentTransform);
            const rows = xmlDirectChildren(tbl, 'tr');
            const rowHtmls = rows.map((tr) => {
              const cells = xmlDirectChildren(tr, 'tc').map((tc) => {
                const txBody = xmlDirectChildren(tc, 'txBody')[0];
                const tcPr = xmlDirectChildren(tc, 'tcPr')[0];
                const cellBg = parseColorFromNode(tcPr ? xmlDirectChildren(tcPr, 'solidFill')[0] : null, themeColors);
                const cellLight = cellBg ? isLightHex(cellBg) : bgLight;
                const content = txBody ? renderParagraphsHtml(txBody, themeColors, cellLight, slideH, false) : '';
                return `<td style="${cellBg ? `background:${cellBg};` : ''}">${content}</td>`;
              });
              return `<tr>${cells.join('')}</tr>`;
            });
            const tableHtml = `<table class="pptx-table"><tbody>${rowHtmls.join('')}</tbody></table>`;
            if (box && box.w > 0 && box.h > 0) {
              const l = (box.x / slideW) * 100;
              const t = (box.y / slideH) * 100;
              const w = (box.w / slideW) * 100;
              const h = (box.h / slideH) * 100;
              elementsHtml.push(
                `<div class="pptx-el pptx-table-box" style="left:${l.toFixed(2)}%;top:${t.toFixed(2)}%;width:${w.toFixed(2)}%;height:${h.toFixed(2)}%;">${tableHtml}</div>`
              );
            }
          }
        }
      }

      const spTree = xmlFirst(sdoc, 'spTree');
      await walkTree(spTree, null);

      // Position any master-inherited placeholder text boxes (like title/body without explicit slide xfrm)
      fallbackTextBoxes.forEach((fb, fIdx) => {
        if (fb.isTitle) {
          elementsHtml.push(`<div class="pptx-el pptx-shape" style="left:6%;top:7%;width:88%;height:18%;">${fb.html}</div>`);
        } else {
          const topPct = 26 + fIdx * 24;
          elementsHtml.push(`<div class="pptx-el pptx-shape" style="left:6%;top:${Math.min(72, topPct)}%;width:88%;height:62%;">${fb.html}</div>`);
        }
      });

      const bgStyle = bgImageUrl
        ? `background:url('${escapeHtml(bgImageUrl)}') center/cover no-repeat;`
        : `background:${bgColor};`;

      slideHtmls.push(`
        <div class="pptx-slide-wrap" data-slide-idx="${idx}">
          <div class="pptx-slide" style="aspect-ratio:${aspectRatio.toFixed(4)};${bgStyle}">
            ${elementsHtml.join('')}
          </div>
          <span class="pptx-slide-num">${idx + 1} / ${slidePaths.length}</span>
        </div>
      `);
    }

    if (signal.aborted) return;

    let currentSlide = 0;
    let singleMode = false;

    container.innerHTML = `
      <div class="pptx-bar">
        <div class="pptx-nav">
          <button type="button" class="icon-btn pptx-prev-btn" title="Previous slide" aria-label="Previous slide">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
          </button>
          <span class="pptx-counter">1 / ${slideHtmls.length}</span>
          <button type="button" class="icon-btn pptx-next-btn" title="Next slide" aria-label="Next slide">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </button>
        </div>
        <button type="button" class="icon-btn pptx-layout-btn" title="Toggle single slide / scroll all" aria-label="Toggle slide view mode">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="4" width="18" height="14" rx="2"></rect>
            <line x1="8" y1="21" x2="16" y2="21"></line>
          </svg>
        </button>
      </div>
      <div class="pptx-deck">${slideHtmls.join('')}</div>
    `;

    const deckEl = container.querySelector('.pptx-deck');
    const counterEl = container.querySelector('.pptx-counter');
    const prevBtn = container.querySelector('.pptx-prev-btn');
    const nextBtn = container.querySelector('.pptx-next-btn');
    const layoutBtn = container.querySelector('.pptx-layout-btn');

    const updateSlideHeightVars = () => {
      deckEl.querySelectorAll('.pptx-slide').forEach((s) => {
        const h = s.getBoundingClientRect().height;
        if (h > 0) s.style.setProperty('--slide-h', `${h}px`);
      });
    };

    const syncDeckMode = () => {
      deckEl.classList.toggle('single-mode', singleMode);
      layoutBtn.classList.toggle('active-mode', singleMode);
      deckEl.querySelectorAll('.pptx-slide-wrap').forEach((w, i) => {
        w.classList.toggle('hidden', singleMode && i !== currentSlide);
      });
      counterEl.textContent = `${currentSlide + 1} / ${slideHtmls.length}`;
      prevBtn.disabled = currentSlide <= 0;
      nextBtn.disabled = currentSlide >= slideHtmls.length - 1;
      requestAnimationFrame(updateSlideHeightVars);
    };

    const goSlide = (idx) => {
      currentSlide = Math.max(0, Math.min(slideHtmls.length - 1, idx));
      if (singleMode) {
        syncDeckMode();
      } else {
        counterEl.textContent = `${currentSlide + 1} / ${slideHtmls.length}`;
        prevBtn.disabled = currentSlide <= 0;
        nextBtn.disabled = currentSlide >= slideHtmls.length - 1;
        deckEl.querySelector(`.pptx-slide-wrap[data-slide-idx="${currentSlide}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    };

    prevBtn.addEventListener('click', () => goSlide(currentSlide - 1));
    nextBtn.addEventListener('click', () => goSlide(currentSlide + 1));
    layoutBtn.addEventListener('click', () => {
      singleMode = !singleMode;
      syncDeckMode();
    });

    // Update slide font scale whenever container resizes (e.g. mobile rotation)
    const ro = new ResizeObserver(updateSlideHeightVars);
    ro.observe(deckEl);
    registerCleanup(() => ro.disconnect());

    syncDeckMode();
  } catch (err) {
    if (signal.aborted) return;
    container.innerHTML = `<div class="viewer-empty-msg">Could not render presentation (${escapeHtml(err.message)}).</div>`;
  }
}

// ---------- DOCX Word Document Viewer (docx-preview) ----------

async function renderDocxFile({ blob, container, signal }) {
  container.innerHTML = '<div class="viewer-loading">Opening Word document...</div>';
  try {
    const docx = await ensureDocxPreview();
    if (signal.aborted) return;
    container.innerHTML = '<div class="docx-stage"></div>';
    const stage = container.querySelector('.docx-stage');
    await docx.renderAsync(blob, stage, null, {
      className: 'gaeo-docx',
      inWrapper: true,
      ignoreWidth: window.innerWidth <= 820,
      ignoreHeight: true,
      breakPages: true
    });
  } catch (err) {
    if (signal.aborted) return;
    container.innerHTML = `<div class="viewer-empty-msg">Could not render Word document (${escapeHtml(err.message)}).</div>`;
  }
}

// ---------- XLSX / XLS Spreadsheet Viewer (SheetJS) ----------

async function renderSpreadsheetFile({ blob, ext, container, signal }) {
  container.innerHTML = '<div class="viewer-loading">Opening spreadsheet...</div>';
  try {
    if (ext === 'csv' || ext === 'tsv') {
      const raw = await blob.text();
      if (signal.aborted) return;
      container.innerHTML = renderCsvTableHtml(raw, ext === 'tsv' ? '\t' : ',');
      return;
    }
    const XLSX = await ensureXlsx();
    const wb = XLSX.read(await blob.arrayBuffer(), { type: 'array' });
    if (signal.aborted) return;
    const names = wb.SheetNames || [];
    if (!names.length) {
      container.innerHTML = '<div class="viewer-empty-msg">Empty workbook.</div>';
      return;
    }

    let activeIdx = 0;
    const renderSheet = () => {
      const sheet = wb.Sheets[names[activeIdx]];
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }).slice(0, 400);
      const tabsHtml = names.length > 1
        ? `<div class="sheet-tabs">${names.map((n, i) => `<button type="button" class="sheet-tab ${i === activeIdx ? 'active' : ''}" data-sidx="${i}">${escapeHtml(n)}</button>`).join('')}</div>`
        : '';
      const maxCols = Math.max(1, ...rows.map((r) => r.length));
      const headRow = rows[0] || [];
      const head = Array.from({ length: maxCols }, (_, c) => `<th>${escapeHtml(headRow[c] ?? '')}</th>`).join('');
      const body = rows.slice(1).map((r) => `<tr>${Array.from({ length: maxCols }, (_, c) => `<td>${escapeHtml(r[c] ?? '')}</td>`).join('')}</tr>`).join('');
      container.innerHTML = `${tabsHtml}<div class="viewer-table-wrap"><table class="viewer-csv-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
      container.querySelectorAll('.sheet-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeIdx = Number(btn.dataset.sidx);
          renderSheet();
        });
      });
    };
    renderSheet();
  } catch (err) {
    if (signal.aborted) return;
    container.innerHTML = `<div class="viewer-empty-msg">Could not render spreadsheet (${escapeHtml(err.message)}).</div>`;
  }
}

// ---------- Main Dispatcher ----------

export async function renderActualFile({ item, blob, objectUrl, container, registerCleanup, onAttachFile, signal }) {
  const ext = fileExt(item.name);

  // Images & SVGs — show ONLY the actual image
  if (item.mediaType === 'image' || item.mediaType === 'svg' ||
      ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'avif', 'heic'].includes(ext)) {
    const src = objectUrl || item.mediaDataUrl;
    if (src) {
      container.innerHTML = `<img class="viewer-image" src="${escapeHtml(src)}" alt="${escapeHtml(item.name)}" ${ext === 'svg' ? 'style="padding:16px;"' : ''} />`;
      return;
    }
  }

  // Videos — show ONLY the actual video player
  if (item.mediaType === 'video' || ['mp4', 'webm', 'mov', 'm4v'].includes(ext)) {
    if (objectUrl) {
      container.innerHTML = `<video class="viewer-video" src="${escapeHtml(objectUrl)}" controls playsinline></video>`;
      return;
    }
  }

  // Plain text / notes
  if (ext === 'txt' || ext === 'note' || !item.name.includes('.')) {
    const rawText = blob ? await blob.text() : (item.content || '');
    container.innerHTML = `<pre class="viewer-text-pre">${escapeHtml(rawText || 'Empty note.')}</pre>`;
    return;
  }

  // Missing binary blob (e.g. uploaded on another device before binary vault sync)
  if (!blob) {
    container.innerHTML = `
      <div class="viewer-missing-box">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
          <polyline points="17 8 12 3 7 8"></polyline>
          <line x1="12" y1="3" x2="12" y2="15"></line>
        </svg>
        <p>Tap <strong>Sync</strong> on the device where this file was uploaded to view it here, or attach it now.</p>
        <label class="primary-btn viewer-attach-btn" title="Attach file">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
            <polyline points="17 8 12 3 7 8"></polyline>
            <line x1="12" y1="3" x2="12" y2="15"></line>
          </svg>
          <input type="file" class="hidden viewer-reattach-input" />
        </label>
      </div>
    `;
    const input = container.querySelector('.viewer-reattach-input');
    input?.addEventListener('change', () => {
      const f = input.files?.[0];
      if (f && onAttachFile) onAttachFile(f);
    });
    return;
  }

  if (ext === 'pdf') {
    await renderPdfFile({ blob, objectUrl, container, signal });
    return;
  }

  if (ext === 'pptx') {
    await renderPptxFile({ blob, container, registerCleanup, signal });
    return;
  }

  if (ext === 'docx') {
    await renderDocxFile({ blob, container, signal });
    return;
  }

  if (['xlsx', 'xls', 'csv', 'tsv'].includes(ext)) {
    await renderSpreadsheetFile({ blob, ext, container, signal });
    return;
  }

  // Legacy binary formats (.ppt, .doc, .rtf) that browsers cannot parse directly
  container.innerHTML = `
    <div class="viewer-missing-box">
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
        <polyline points="14 2 14 8 20 8"></polyline>
      </svg>
      <p>Tap the download icon above to open this <strong>.${escapeHtml(ext.toUpperCase())}</strong> file natively.</p>
    </div>
  `;
}
