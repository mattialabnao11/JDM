// Cropper minimale: mostra l'immagine, permette di trascinare un rettangolo
// di selezione e restituisce un dataURL del ritaglio (opzionalmente upscalato).
// Uso:
//   const h = Cropper.attach(container, imgSrc);
//   h.onSelectionChange(hasSel => ...);
//   const crop = h.getCrop(2);       // dataURL del ritaglio 2x
//   const full = h.getFullImage(2);  // dataURL dell'intera immagine 2x

const Cropper = (() => {
  function attach(container, imageSrc) {
    container.innerHTML = '';

    const wrap = document.createElement('div');
    wrap.className = 'cropper-wrap';
    wrap.style.position = 'relative';
    wrap.style.display = 'inline-block';
    wrap.style.maxWidth = '100%';
    wrap.style.userSelect = 'none';
    wrap.style.border = '1px solid var(--border)';
    wrap.style.borderRadius = '8px';
    wrap.style.overflow = 'hidden';
    wrap.style.lineHeight = '0';

    const displayImg = document.createElement('img');
    displayImg.style.display = 'block';
    displayImg.style.maxWidth = '100%';
    displayImg.style.maxHeight = '380px';
    displayImg.draggable = false;
    wrap.appendChild(displayImg);

    const overlay = document.createElement('div');
    Object.assign(overlay.style, {
      position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
      cursor: 'crosshair',
    });
    wrap.appendChild(overlay);

    const selBox = document.createElement('div');
    Object.assign(selBox.style, {
      position: 'absolute', display: 'none',
      border: '2px solid #ff3c3c',
      background: 'rgba(255,60,60,0.12)',
      boxShadow: '0 0 0 9999px rgba(0,0,0,0.45)',
      pointerEvents: 'none',
    });
    wrap.appendChild(selBox);

    container.appendChild(wrap);

    const state = { startX: 0, startY: 0, curX: 0, curY: 0, selecting: false, hasSel: false };
    const naturalImage = new Image();
    let imageLoaded = false;
    let onSelChange = null;

    const url = typeof imageSrc === 'string' ? imageSrc : URL.createObjectURL(imageSrc);
    displayImg.src = url;
    naturalImage.src = url;

    const ready = new Promise((resolve) => {
      const check = () => { imageLoaded = true; resolve(); };
      if (naturalImage.complete && naturalImage.naturalWidth) check();
      else naturalImage.addEventListener('load', check, { once: true });
    });

    function getPoint(e) {
      const rect = overlay.getBoundingClientRect();
      const ev = e.touches ? e.touches[0] : e;
      return {
        x: Math.max(0, Math.min(rect.width, ev.clientX - rect.left)),
        y: Math.max(0, Math.min(rect.height, ev.clientY - rect.top)),
      };
    }
    function updateBox() {
      const x = Math.min(state.startX, state.curX);
      const y = Math.min(state.startY, state.curY);
      const w = Math.abs(state.curX - state.startX);
      const h = Math.abs(state.curY - state.startY);
      selBox.style.left = x + 'px';
      selBox.style.top = y + 'px';
      selBox.style.width = w + 'px';
      selBox.style.height = h + 'px';
      selBox.style.display = (w > 6 && h > 6) ? 'block' : 'none';
    }

    overlay.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const p = getPoint(e);
      state.startX = state.curX = p.x;
      state.startY = state.curY = p.y;
      state.selecting = true;
      state.hasSel = false;
      if (onSelChange) onSelChange(false);
      updateBox();
    });
    window.addEventListener('mousemove', (e) => {
      if (!state.selecting) return;
      const p = getPoint(e);
      state.curX = p.x; state.curY = p.y;
      updateBox();
    });
    window.addEventListener('mouseup', () => {
      if (!state.selecting) return;
      state.selecting = false;
      const w = Math.abs(state.curX - state.startX);
      const h = Math.abs(state.curY - state.startY);
      state.hasSel = (w > 6 && h > 6);
      if (onSelChange) onSelChange(state.hasSel);
    });

    function drawToDataURL(sx, sy, sw, sh, scale) {
      const s = scale || 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(sw * s));
      canvas.height = Math.max(1, Math.round(sh * s));
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      // Se l'immagine non è ancora caricata, usa l'elemento in pagina (browser-friendly)
      const src = imageLoaded ? naturalImage : displayImg;
      ctx.drawImage(src, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/png');
    }

    return {
      ready,
      onSelectionChange(cb) { onSelChange = cb; },
      hasSelection() { return state.hasSel; },
      reset() {
        state.hasSel = false;
        selBox.style.display = 'none';
        if (onSelChange) onSelChange(false);
      },
      // Imposta la selezione via percentuali (0-100) rispetto all'immagine visualizzata.
      setSelectionPercent(xPct, yPct, wPct, hPct) {
        const rect = displayImg.getBoundingClientRect();
        state.startX = rect.width * (xPct / 100);
        state.startY = rect.height * (yPct / 100);
        state.curX = rect.width * ((xPct + wPct) / 100);
        state.curY = rect.height * ((yPct + hPct) / 100);
        state.hasSel = true;
        updateBox();
        if (onSelChange) onSelChange(true);
      },
      getCrop(scale) {
        if (!state.hasSel) return null;
        const rect = displayImg.getBoundingClientRect();
        const sx = (Math.min(state.startX, state.curX) / rect.width) * naturalImage.naturalWidth;
        const sy = (Math.min(state.startY, state.curY) / rect.height) * naturalImage.naturalHeight;
        const sw = (Math.abs(state.curX - state.startX) / rect.width) * naturalImage.naturalWidth;
        const sh = (Math.abs(state.curY - state.startY) / rect.height) * naturalImage.naturalHeight;
        return drawToDataURL(sx, sy, sw, sh, scale || 2);
      },
      getFullImage(scale) {
        const w = naturalImage.naturalWidth || displayImg.naturalWidth;
        const h = naturalImage.naturalHeight || displayImg.naturalHeight;
        return drawToDataURL(0, 0, w, h, scale || 1);
      },
    };
  }

  return { attach };
})();
