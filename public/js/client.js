/**
 * KyrnOptic Studio - Frontend Client Logic
 */

document.addEventListener('DOMContentLoaded', () => {
  let originalFile = null;
  let originalBase64 = null;
  let originalMeta = null;
  let processedDataUrl = null;
  let processedMeta = null;
  let activeFormat = 'webp';
  let isDraggingCompare = false;
  let zoomLevel = 1.0;

  // DOM Elements
  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('file-input');
  const btnUploadTrigger = document.getElementById('btn-upload-trigger');
  const btnDropzoneBrowse = document.getElementById('btn-dropzone-browse');
  const canvasViewport = document.getElementById('canvas-viewport');
  const imgOriginal = document.getElementById('img-original');
  const imgProcessed = document.getElementById('img-processed');
  const compareOverlay = document.getElementById('compare-overlay');
  const compareHandle = document.getElementById('compare-handle');
  const compareContainer = document.getElementById('compare-container');
  const processingOverlay = document.getElementById('processing-overlay');
  const btnDownload = document.getElementById('btn-download');
  const btnApplyProcess = document.getElementById('btn-apply-process');

  // Stats Elements
  const quickSavingsBar = document.getElementById('quick-savings-bar');
  const topOrigSize = document.getElementById('top-orig-size');
  const topProcSize = document.getElementById('top-proc-size');
  const topSavingsBadge = document.getElementById('top-savings-badge');

  // Metadata Table Elements
  const metaFormat = document.getElementById('meta-format');
  const metaDim = document.getElementById('meta-dim');
  const metaSpace = document.getElementById('meta-space');
  const metaChannels = document.getElementById('meta-channels');
  const metaSize = document.getElementById('meta-size');

  // Sliders and Inputs
  const sliderQuality = document.getElementById('slider-quality');
  const valQuality = document.getElementById('val-quality');
  const sliderEffort = document.getElementById('slider-effort');
  const valEffort = document.getElementById('val-effort');
  const toggleLossless = document.getElementById('toggle-lossless');
  const toggleProgressive = document.getElementById('toggle-progressive');
  const inputWidth = document.getElementById('input-width');
  const inputHeight = document.getElementById('input-height');
  const btnLockAspect = document.getElementById('btn-lock-aspect');
  const selectFit = document.getElementById('select-fit');
  const sliderBrightness = document.getElementById('slider-brightness');
  const valBrightness = document.getElementById('val-brightness');
  const sliderSaturation = document.getElementById('slider-saturation');
  const valSaturation = document.getElementById('val-saturation');
  const sliderHue = document.getElementById('slider-hue');
  const valHue = document.getElementById('val-hue');
  const sliderBlur = document.getElementById('slider-blur');
  const valBlur = document.getElementById('val-blur');
  const sliderSharpen = document.getElementById('slider-sharpen');
  const valSharpen = document.getElementById('val-sharpen');
  const toggleGrayscale = document.getElementById('toggle-grayscale');
  const toggleNegate = document.getElementById('toggle-negate');
  const toggleNormalize = document.getElementById('toggle-normalize');
  const inputWatermark = document.getElementById('input-watermark');
  const sliderWmSize = document.getElementById('slider-wm-size');
  const valWmSize = document.getElementById('val-wm-size');
  const sliderWmOpacity = document.getElementById('slider-wm-opacity');
  const valWmOpacity = document.getElementById('val-wm-opacity');
  const selectWmPos = document.getElementById('select-wm-pos');
  const toggleStripExif = document.getElementById('toggle-strip-exif');

  let rotationAngle = 0;
  let flipV = false;
  let flopH = false;
  let lockAspectRatio = true;
  let aspectRatio = 1.0;

  // Tool Tabs
  const toolTabs = document.querySelectorAll('.tool-tab-btn');
  const toolPanes = document.querySelectorAll('.tool-pane');

  toolTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tabTarget = btn.getAttribute('data-tab');
      toolTabs.forEach((b) => b.classList.remove('active'));
      toolPanes.forEach((p) => p.classList.remove('active'));

      btn.classList.add('active');
      document.getElementById(`pane-${tabTarget}`)?.classList.add('active');
    });
  });

  // Format Chips Selection
  const formatChips = document.querySelectorAll('.format-chip');
  formatChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      formatChips.forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      activeFormat = chip.getAttribute('data-format');
    });
  });

  // Slider Value Displays
  sliderQuality?.addEventListener('input', () => {
    valQuality.textContent = `${sliderQuality.value}%`;
  });
  sliderEffort?.addEventListener('input', () => {
    valEffort.textContent = `Nivel ${sliderEffort.value}`;
  });
  sliderBrightness?.addEventListener('input', () => {
    valBrightness.textContent = `${sliderBrightness.value}x`;
  });
  sliderSaturation?.addEventListener('input', () => {
    valSaturation.textContent = `${sliderSaturation.value}x`;
  });
  sliderHue?.addEventListener('input', () => {
    valHue.textContent = `${sliderHue.value}°`;
  });
  sliderBlur?.addEventListener('input', () => {
    valBlur.textContent = sliderBlur.value;
  });
  sliderSharpen?.addEventListener('input', () => {
    valSharpen.textContent = sliderSharpen.value;
  });
  sliderWmSize?.addEventListener('input', () => {
    valWmSize.textContent = `${sliderWmSize.value}px`;
  });
  sliderWmOpacity?.addEventListener('input', () => {
    valWmOpacity.textContent = `${Math.round(sliderWmOpacity.value * 100)}%`;
  });

  // Aspect Ratio Lock
  btnLockAspect?.addEventListener('click', () => {
    lockAspectRatio = !lockAspectRatio;
    btnLockAspect.classList.toggle('active', lockAspectRatio);
  });

  inputWidth?.addEventListener('input', () => {
    if (lockAspectRatio && aspectRatio && inputWidth.value) {
      inputHeight.value = Math.round(parseInt(inputWidth.value, 10) / aspectRatio);
    }
  });

  inputHeight?.addEventListener('input', () => {
    if (lockAspectRatio && aspectRatio && inputHeight.value) {
      inputWidth.value = Math.round(parseInt(inputHeight.value, 10) * aspectRatio);
    }
  });

  // Orientation Buttons
  document.getElementById('btn-rotate-90')?.addEventListener('click', () => {
    rotationAngle = (rotationAngle + 90) % 360;
    triggerTransform();
  });
  document.getElementById('btn-rotate-180')?.addEventListener('click', () => {
    rotationAngle = (rotationAngle + 180) % 360;
    triggerTransform();
  });
  document.getElementById('btn-flip-v')?.addEventListener('click', () => {
    flipV = !flipV;
    triggerTransform();
  });
  document.getElementById('btn-flop-h')?.addEventListener('click', () => {
    flopH = !flopH;
    triggerTransform();
  });

  // File Upload Handlers
  btnUploadTrigger?.addEventListener('click', () => fileInput.click());
  btnDropzoneBrowse?.addEventListener('click', () => fileInput.click());

  fileInput?.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      loadFile(e.target.files[0]);
    }
  });

  // Drag & Drop
  dropzone?.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.querySelector('.dropzone-card')?.classList.add('dragover');
  });

  dropzone?.addEventListener('dragleave', () => {
    dropzone.querySelector('.dropzone-card')?.classList.remove('dragover');
  });

  dropzone?.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.querySelector('.dropzone-card')?.classList.remove('dragover');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      loadFile(e.dataTransfer.files[0]);
    }
  });

  // Load Image File
  function loadFile(file) {
    originalFile = file;
    const reader = new FileReader();

    reader.onload = async (e) => {
      originalBase64 = e.target.result;
      imgOriginal.src = originalBase64;
      imgProcessed.src = originalBase64;

      dropzone.style.display = 'none';
      canvasViewport.style.display = 'flex';
      btnDownload.disabled = false;

      // Inspect metadata
      await inspectOriginalImage();
      // Auto-trigger first optimization
      await triggerTransform();
    };

    reader.readAsDataURL(file);
  }

  // Inspect Original Image
  async function inspectOriginalImage() {
    try {
      const response = await fetch('/api/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ base64: originalBase64 })
      });

      const data = await response.json();
      if (data.success) {
        originalMeta = data;
        aspectRatio = data.width / data.height;

        if (inputWidth) inputWidth.value = data.width;
        if (inputHeight) inputHeight.value = data.height;

        if (metaFormat) metaFormat.textContent = data.format.toUpperCase();
        if (metaDim) metaDim.textContent = `${data.width} × ${data.height} px`;
        if (metaSpace) metaSpace.textContent = data.space || 'sRGB';
        if (metaChannels) metaChannels.textContent = `${data.channels} (${data.hasAlpha ? 'Con Alpha' : 'Sin Alpha'})`;
        if (metaSize) metaSize.textContent = data.sizeFormatted;

        if (topOrigSize) topOrigSize.textContent = data.sizeFormatted;
      }
    } catch (err) {
      console.error('Error inspecting image:', err);
    }
  }

  // Build transformation options from UI inputs
  function getOptions() {
    return {
      format: activeFormat,
      quality: parseInt(sliderQuality.value, 10),
      effort: parseInt(sliderEffort.value, 10),
      lossless: toggleLossless.checked,
      progressive: toggleProgressive.checked,
      width: parseInt(inputWidth.value, 10) || null,
      height: parseInt(inputHeight.value, 10) || null,
      fit: selectFit.value,
      rotate: rotationAngle,
      flip: flipV,
      flop: flopH,
      brightness: parseFloat(sliderBrightness.value),
      saturation: parseFloat(sliderSaturation.value),
      hue: parseInt(sliderHue.value, 10),
      blur: parseFloat(sliderBlur.value),
      sharpen: parseFloat(sliderSharpen.value),
      grayscale: toggleGrayscale.checked,
      negate: toggleNegate.checked,
      normalize: toggleNormalize.checked,
      watermarkText: inputWatermark.value,
      watermarkFontSize: parseInt(sliderWmSize.value, 10),
      watermarkOpacity: parseFloat(sliderWmOpacity.value),
      watermarkPosition: selectWmPos.value,
      keepMetadata: !toggleStripExif.checked
    };
  }

  // Trigger Transformation Pipeline
  async function triggerTransform() {
    if (!originalBase64) return;

    processingOverlay.style.display = 'flex';
    const options = getOptions();

    try {
      const response = await fetch('/api/transform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base64: originalBase64,
          options
        })
      });

      const data = await response.json();
      if (data.success) {
        processedDataUrl = data.dataUrl;
        processedMeta = data;

        imgProcessed.src = processedDataUrl;

        // Update Top Stats
        if (quickSavingsBar) quickSavingsBar.style.display = 'flex';
        if (topOrigSize) topOrigSize.textContent = data.originalFormatted;
        if (topProcSize) topProcSize.textContent = data.processedFormatted;

        const isReduction = data.savedBytes >= 0;
        if (topSavingsBadge) {
          topSavingsBadge.textContent = isReduction
            ? `-${data.savingsPercent}%`
            : `+${Math.abs(data.savingsPercent)}%`;
          topSavingsBadge.style.color = isReduction ? 'var(--accent-emerald)' : 'var(--accent-amber)';
        }
      }
    } catch (err) {
      console.error('Error transforming image:', err);
    } finally {
      processingOverlay.style.display = 'none';
    }
  }

  btnApplyProcess?.addEventListener('click', triggerTransform);

  // Split Screen Comparison Slider Dragging
  function updateSplitPosition(clientX) {
    const rect = compareContainer.getBoundingClientRect();
    let x = clientX - rect.left;
    x = Math.max(0, Math.min(x, rect.width));

    const percent = (x / rect.width) * 100;
    compareOverlay.style.clipPath = `polygon(0 0, ${percent}% 0, ${percent}% 100%, 0 100%)`;
    compareHandle.style.left = `${percent}%`;
  }

  compareHandle?.addEventListener('mousedown', (e) => {
    isDraggingCompare = true;
    e.preventDefault();
  });

  window.addEventListener('mousemove', (e) => {
    if (!isDraggingCompare) return;
    updateSplitPosition(e.clientX);
  });

  window.addEventListener('mouseup', () => {
    isDraggingCompare = false;
  });

  // Touch Support for Comparator
  compareHandle?.addEventListener('touchstart', (e) => {
    isDraggingCompare = true;
  });
  window.addEventListener('touchmove', (e) => {
    if (!isDraggingCompare || !e.touches[0]) return;
    updateSplitPosition(e.touches[0].clientX);
  });
  window.addEventListener('touchend', () => {
    isDraggingCompare = false;
  });

  // Mode Toggles (Split / Side-by-Side / Result Only)
  const btnModeSplit = document.getElementById('btn-mode-split');
  const btnModeSide = document.getElementById('btn-mode-side');
  const btnModeResult = document.getElementById('btn-mode-result');

  btnModeSplit?.addEventListener('click', () => {
    btnModeSplit.classList.add('active');
    btnModeSide.classList.remove('active');
    btnModeResult.classList.remove('active');

    compareOverlay.style.display = 'flex';
    compareHandle.style.display = 'block';
    compareOverlay.style.clipPath = 'polygon(0 0, 50% 0, 50% 100%, 0 100%)';
    compareHandle.style.left = '50%';
  });

  btnModeResult?.addEventListener('click', () => {
    btnModeResult.classList.add('active');
    btnModeSplit.classList.remove('active');
    btnModeSide.classList.remove('active');

    compareOverlay.style.display = 'none';
    compareHandle.style.display = 'none';
  });

  btnModeSide?.addEventListener('click', () => {
    btnModeSide.classList.add('active');
    btnModeSplit.classList.remove('active');
    btnModeResult.classList.remove('active');

    compareOverlay.style.display = 'flex';
    compareHandle.style.display = 'none';
    compareOverlay.style.clipPath = 'none';
  });

  // Zoom Tools
  const btnZoomIn = document.getElementById('btn-zoom-in');
  const btnZoomOut = document.getElementById('btn-zoom-out');
  const btnZoomReset = document.getElementById('btn-zoom-reset');
  const labelZoom = document.getElementById('label-zoom');

  function updateZoom(newZoom) {
    zoomLevel = Math.min(Math.max(newZoom, 0.3), 3.0);
    imgOriginal.style.transform = `scale(${zoomLevel})`;
    imgProcessed.style.transform = `scale(${zoomLevel})`;
    if (labelZoom) labelZoom.textContent = `${Math.round(zoomLevel * 100)}%`;
  }

  btnZoomIn?.addEventListener('click', () => updateZoom(zoomLevel + 0.2));
  btnZoomOut?.addEventListener('click', () => updateZoom(zoomLevel - 0.2));
  btnZoomReset?.addEventListener('click', () => updateZoom(1.0));

  // Download Processed Image
  btnDownload?.addEventListener('click', () => {
    if (!processedDataUrl) return;

    const originalName = originalFile ? originalFile.name.replace(/\.[^/.]+$/, '') : 'imagen';
    const filename = `${originalName}-opt.${activeFormat}`;

    const link = document.createElement('a');
    link.href = processedDataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  });
});
