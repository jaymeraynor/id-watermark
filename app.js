(() => {
  'use strict';

  const MAX_IMAGES = 6;
  const MAX_LONG_EDGE = 2400;
  const PREVIEW_LONG_EDGE = 900;
  const JPEG_QUALITY = 0.9;
  const PRESETS = ['銀行開戶', '申辦門號', '租屋', '求職應徵', '保險理賠', '旅行社/機票', '飯店入住', '政府申辦', '自訂'];

  const $ = (id) => document.getElementById(id);
  const els = {
    camera: $('file-camera'), album: $('file-album'), thumbs: $('thumbs'),
    presets: $('presets'), customWrap: $('custom-wrap'), custom: $('custom-purpose'), target: $('target'),
    wmPreview: $('wm-preview'),
    dateOn: $('date-on'), dateOpts: $('date-opts'), dateVal: $('date-val'),
    opacity: $('opacity'), size: $('size'), density: $('density'), angle: $('angle'),
    btnMask: $('btn-mask'), avoidOn: $('avoid-on'), btnKeep: $('btn-keep'), btnUndo: $('btn-undo'), empty: $('empty'), previews: $('previews'),
    modeWrap: $('mode-wrap'), btnExport: $('btn-export'), status: $('status'),
  };

  const state = {
    items: [],            // { img, w, h, url, masks: [{x,y,w,h}], keep: {x,y,w,h} } (masks normalized 0..1)
    preset: PRESETS[0],
    masking: false,
    avoid: true,
    editingKeep: false,
    undoStack: [],        // item references, most recent last
    drag: null,           // { item, x0, y0, x1, y1 }
  };

  /* ---------- helpers ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function formatDate() {
    const [y, m, d] = (els.dateVal.value || todayStr()).split('-').map(Number);
    const fmt = document.querySelector('input[name=datefmt]:checked').value;
    return fmt === 'roc' ? `${y - 1911}.${pad(m)}.${pad(d)}` : `${y}.${pad(m)}.${pad(d)}`;
  }
  function purposeText() {
    if (state.preset === '自訂') return els.custom.value.trim() || '指定用途';
    return state.preset;
  }
  function watermarkText() {
    const t = els.target.value.trim();
    let s = `僅供${t}${purposeText()}使用，他用無效`;
    if (els.dateOn.checked) s += ` ${formatDate()}`;
    return s;
  }
  function setStatus(msg, isErr) {
    els.status.textContent = msg || '';
    els.status.classList.toggle('err', !!isErr);
  }
  function currentOpts() {
    return {
      text: watermarkText(),
      color: document.querySelector('input[name=color]:checked').value,
      opacity: Number(els.opacity.value) / 100,
      size: Number(els.size.value),
      density: Number(els.density.value),
      angle: Number(els.angle.value),
    };
  }

  /* ---------- rendering ---------- */
  function defaultKeep(w, h) {
    return w > h
      ? { x: 0.62, y: 0.12, w: 0.33, h: 0.76 }
      : { x: 0.25, y: 0.05, w: 0.5, h: 0.4 };
  }

  function drawWatermark(ctx, w, h, o, keep) {
    const fontPx = Math.max(10, (w * o.size) / 100);
    ctx.save();
    if (keep) {
      // 以 evenodd 裁切：整張圖扣掉保留區，保留區內不畫浮水印
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.rect(keep.x * w, keep.y * h, keep.w * w, keep.h * h);
      ctx.clip('evenodd');
    }
    ctx.font = `700 ${fontPx}px -apple-system, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = o.color;
    ctx.globalAlpha = o.opacity;
    const tw = ctx.measureText(o.text).width;
    const stepX = tw * (1 + [0.6, 0.45, 0.3, 0.2, 0.1][o.density - 1]);
    const stepY = fontPx * [3.4, 2.6, 2.0, 1.5, 1.2][o.density - 1];
    const R = Math.hypot(w, h) / 2 + stepY;
    ctx.translate(w / 2, h / 2);
    ctx.rotate((o.angle * Math.PI) / 180);
    let row = 0;
    for (let y = -R; y <= R; y += stepY, row++) {
      const offset = (row % 2) * (stepX / 2);
      for (let x = -R - stepX + offset; x <= R; x += stepX) {
        ctx.fillText(o.text, x, y);
      }
    }
    ctx.restore();
  }

  function renderItem(item, targetW, o, dragRect, guide) {
    const cw = Math.max(1, Math.round(targetW));
    const ch = Math.max(1, Math.round((targetW * item.h) / item.w));
    const c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    const ctx = c.getContext('2d');
    ctx.drawImage(item.img, 0, 0, cw, ch);
    const keep = state.avoid ? (guide && guide.keep) || item.keep : null;
    drawWatermark(ctx, cw, ch, o, keep);
    if (keep && guide) {
      ctx.save();
      ctx.setLineDash([Math.max(6, cw / 60), Math.max(4, cw / 90)]);
      ctx.lineWidth = Math.max(2, cw / 300);
      ctx.strokeStyle = 'rgba(255,255,255,.9)';
      ctx.strokeRect(keep.x * cw, keep.y * ch, keep.w * cw, keep.h * ch);
      ctx.lineDashOffset = ctx.getLineDash()[0];
      ctx.strokeStyle = 'rgba(29,78,216,.8)';
      ctx.strokeRect(keep.x * cw, keep.y * ch, keep.w * cw, keep.h * ch);
      ctx.restore();
    }
    ctx.fillStyle = '#000';
    for (const m of item.masks) ctx.fillRect(m.x * cw, m.y * ch, m.w * cw, m.h * ch);
    if (dragRect && !(guide && guide.keep)) {
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(dragRect.x * cw, dragRect.y * ch, dragRect.w * cw, dragRect.h * ch);
    }
    return c;
  }

  let rafId = 0;
  function schedule() {
    if (rafId) return;
    rafId = requestAnimationFrame(() => { rafId = 0; refresh(); });
  }

  function refresh() {
    els.wmPreview.textContent = watermarkText();
    $('o-opacity').textContent = `${els.opacity.value}%`;
    $('o-size').textContent = els.size.value;
    $('o-density').textContent = els.density.value;
    $('o-angle').textContent = `${els.angle.value}°`;
    els.dateOpts.classList.toggle('off', !els.dateOn.checked);
    els.customWrap.hidden = state.preset !== '自訂';
    els.modeWrap.hidden = state.items.length < 2;
    els.empty.hidden = state.items.length > 0;
    els.btnExport.disabled = state.items.length === 0;
    els.btnKeep.disabled = !state.avoid;
    els.btnUndo.disabled = state.undoStack.length === 0;

    const o = currentOpts();
    const canvases = els.previews.querySelectorAll('canvas');
    state.items.forEach((item, i) => {
      const scale = Math.min(1, PREVIEW_LONG_EDGE / Math.max(item.w, item.h));
      const dragging = state.drag && state.drag.item === item;
      const r = dragging ? normRect(state.drag) : null;
      const src = renderItem(item, item.w * scale, o,
        r && state.drag.kind === 'mask' ? r : null,
        { keep: r && state.drag.kind === 'keep' ? r : null });
      const cv = canvases[i];
      cv.width = src.width; cv.height = src.height;
      cv.getContext('2d').drawImage(src, 0, 0);
    });
  }

  function normRect(d) {
    return { x: Math.min(d.x0, d.x1), y: Math.min(d.y0, d.y1), w: Math.abs(d.x1 - d.x0), h: Math.abs(d.y1 - d.y0) };
  }

  /* ---------- images ---------- */
  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => resolve({ img, url, w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('load')); };
      img.src = url;
    });
  }

  /* 內容指紋：優先 SHA-256；crypto.subtle 不可用時退回 name+size+lastModified+前 64KB 簡易雜湊 */
  async function fingerprint(file) {
    if (globalThis.crypto && crypto.subtle && crypto.subtle.digest) {
      const buf = await file.arrayBuffer();
      const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
      return 'sha256:' + Array.from(d, (x) => x.toString(16).padStart(2, '0')).join('');
    }
    const head = new Uint8Array(await file.slice(0, 65536).arrayBuffer());
    let h = 2166136261;
    for (let i = 0; i < head.length; i++) { h ^= head[i]; h = Math.imul(h, 16777619) >>> 0; }
    return `weak:${file.name}|${file.size}|${file.lastModified}|${h.toString(16)}`;
  }

  // 單一 Promise 佇列：所有選圖批次依序處理，避免並發超過 MAX_IMAGES 或重複加入
  let addQueue = Promise.resolve();
  function addFiles(fileList) {
    const files = Array.from(fileList || []); // 入列前複製，input.value 清空後仍有效
    if (!files.length) return addQueue;
    const run = () => processFiles(files).catch((e) => {
      console.error(e);
      setStatus('加入照片時發生錯誤，請再試一次', true);
    });
    addQueue = addQueue.then(run, run);
    return addQueue;
  }

  async function processFiles(files) {
    let failed = 0, skipped = 0, dup = 0;
    for (const f of files) {
      if (state.items.length >= MAX_IMAGES) { skipped++; continue; }
      let r = null;
      try {
        const fp = await fingerprint(f);
        if (state.items.some((it) => it.fp === fp)) { dup++; continue; }
        r = await loadImage(f);
        if (!r.w || !r.h) throw new Error('size');
        // 成功加入才記錄指紋（存於 item.fp，removeItem 時隨項目一併解除）
        state.items.push({ ...r, fp, masks: [], keep: defaultKeep(r.w, r.h) });
      } catch (e) {
        if (r && r.url) URL.revokeObjectURL(r.url);
        failed++;
      }
    }
    const msgs = [];
    if (failed) msgs.push(`${failed} 張照片無法讀取（可能是不支援的格式）`);
    if (dup) msgs.push(`已略過重複照片 ${dup} 張`);
    if (skipped) msgs.push(`最多可放 ${MAX_IMAGES} 張，已略過 ${skipped} 張`);
    setStatus(msgs.join('；'), msgs.length > 0);
    rebuildLists();
  }

  function removeItem(idx) {
    const [it] = state.items.splice(idx, 1);
    URL.revokeObjectURL(it.url);
    state.undoStack = state.undoStack.filter((x) => x !== it);
    rebuildLists();
  }

  function rebuildLists() {
    els.thumbs.textContent = '';
    els.previews.textContent = '';
    state.items.forEach((item, i) => {
      const t = document.createElement('div');
      t.className = 'thumb';
      const im = document.createElement('img');
      im.src = item.url; im.alt = `照片 ${i + 1}`;
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = '×'; b.setAttribute('aria-label', `移除照片 ${i + 1}`);
      b.addEventListener('click', () => removeItem(i));
      t.append(im, b);
      els.thumbs.append(t);

      const cv = document.createElement('canvas');
      cv.setAttribute('aria-label', `照片 ${i + 1} 預覽`);
      attachMaskHandlers(cv, item);
      els.previews.append(cv);
    });
    refresh();
  }

  /* ---------- masking ---------- */
  function attachMaskHandlers(cv, item) {
    const pos = (e) => {
      const r = cv.getBoundingClientRect();
      return {
        x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
        y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
      };
    };
    cv.addEventListener('pointerdown', (e) => {
      if (!state.masking && !state.editingKeep) return;
      e.preventDefault();
      cv.setPointerCapture(e.pointerId);
      const p = pos(e);
      state.drag = { kind: state.editingKeep ? 'keep' : 'mask', item, x0: p.x, y0: p.y, x1: p.x, y1: p.y };
    });
    cv.addEventListener('pointermove', (e) => {
      if (!state.drag || state.drag.item !== item) return;
      const p = pos(e);
      state.drag.x1 = p.x; state.drag.y1 = p.y;
      schedule();
    });
    const end = (e) => {
      if (!state.drag || state.drag.item !== item) return;
      const p = pos(e);
      state.drag.x1 = p.x; state.drag.y1 = p.y;
      const r = normRect(state.drag);
      state.drag0Kind = state.drag.kind;
      state.drag = null;
      if (r.w > 0.01 && r.h > 0.01) {
        if (state.drag0Kind === 'keep') item.keep = r;
        else { item.masks.push(r); state.undoStack.push(item); }
      }
      schedule();
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', () => { state.drag = null; schedule(); });
  }

  function setModes(masking, editingKeep) {
    state.masking = masking;
    state.editingKeep = editingKeep && state.avoid;
    els.btnMask.setAttribute('aria-pressed', String(state.masking));
    els.btnMask.textContent = `🟦 遮蔽模式：${state.masking ? '開' : '關'}`;
    els.btnKeep.setAttribute('aria-pressed', String(state.editingKeep));
    els.btnKeep.textContent = `🟩 調整保留區：${state.editingKeep ? '開' : '關'}`;
    document.body.classList.toggle('masking', state.masking || state.editingKeep);
  }
  els.btnMask.addEventListener('click', () => setModes(!state.masking, false));
  els.btnKeep.addEventListener('click', () => setModes(false, !state.editingKeep));
  els.avoidOn.addEventListener('change', () => {
    state.avoid = els.avoidOn.checked;
    if (!state.avoid) setModes(state.masking, false);
    schedule();
  });
  els.btnUndo.addEventListener('click', () => {
    const it = state.undoStack.pop();
    if (it) it.masks.pop();
    schedule();
  });

  /* ---------- export ---------- */
  function toBlob(canvas) {
    return new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('blob'))), 'image/jpeg', JPEG_QUALITY));
  }

  async function buildOutputs() {
    const o = currentOpts();
    const mode = document.querySelector('input[name=outmode]:checked').value;
    const items = state.items;
    if (items.length === 1 || mode === 'separate') {
      return items.map((it) => {
        const s = Math.min(1, MAX_LONG_EDGE / Math.max(it.w, it.h));
        return renderItem(it, it.w * s, o, null, null);
      });
    }
    // combine: stack vertically at a common width
    let W = Math.max(...items.map((it) => it.w));
    const total = items.reduce((a, it) => a + (it.h * W) / it.w, 0);
    W = Math.round(W * Math.min(1, MAX_LONG_EDGE / Math.max(W, total)));
    const parts = items.map((it) => renderItem(it, W, o));
    const H = parts.reduce((a, c) => a + c.height, 0);
    const out = document.createElement('canvas');
    out.width = W; out.height = H;
    const ctx = out.getContext('2d');
    let y = 0;
    for (const p of parts) { ctx.drawImage(p, 0, y); y += p.height; }
    return [out];
  }

  function download(files) {
    files.forEach((f, i) => {
      setTimeout(() => {
        const url = URL.createObjectURL(f);
        const a = document.createElement('a');
        a.href = url; a.download = f.name;
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      }, i * 300);
    });
  }

  els.btnExport.addEventListener('click', async () => {
    if (!state.items.length) return;
    els.btnExport.disabled = true;
    setStatus('處理中…');
    try {
      const canvases = await buildOutputs();
      const stamp = todayStr().replace(/-/g, '');
      const files = [];
      for (let i = 0; i < canvases.length; i++) {
        const blob = await toBlob(canvases[i]);
        files.push(new File([blob], `id-watermark-${stamp}-${i + 1}.jpg`, { type: 'image/jpeg' }));
      }
      if (navigator.canShare && navigator.canShare({ files })) {
        try {
          await navigator.share({ files, title: '證件影本' });
          setStatus('已開啟分享選單。');
          return;
        } catch (e) {
          if (e && e.name === 'AbortError') { setStatus('已取消分享。'); return; }
          // fall through to download
        }
      }
      download(files);
      setStatus(`已下載 ${files.length} 張圖片，請到「下載」或「照片」中查看。`);
    } catch (e) {
      setStatus('輸出失敗，照片可能過大，請改用較小的照片再試。', true);
    } finally {
      els.btnExport.disabled = state.items.length === 0;
    }
  });

  /* ---------- init ---------- */
  PRESETS.forEach((p) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = p;
    b.setAttribute('aria-pressed', String(p === state.preset));
    b.addEventListener('click', () => {
      state.preset = p;
      els.presets.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c === b)));
      schedule();
    });
    els.presets.append(b);
  });

  els.dateVal.value = todayStr();
  [els.custom, els.target, els.dateOn, els.dateVal, els.opacity, els.size, els.density, els.angle]
    .forEach((el) => el.addEventListener('input', schedule));
  document.querySelectorAll('input[name=datefmt], input[name=color]')
    .forEach((el) => el.addEventListener('change', schedule));
  [els.camera, els.album].forEach((inp) => inp.addEventListener('change', async () => {
    await addFiles(inp.files);
    inp.value = '';
  }));

  refresh();

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }
})();
