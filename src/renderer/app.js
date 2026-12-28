const api = window.stockRenderAPI;

const state = {
  queue: [],
  presets: [],
  rendering: false,
  lastOutputDir: null,
  lastReportPath: null
};

const els = {
  dropZone: document.getElementById('dropZone'),
  queueList: document.getElementById('queueList'),
  btnAddFiles: document.getElementById('btnAddFiles'),
  btnAddFolder: document.getElementById('btnAddFolder'),
  btnClearQueue: document.getElementById('btnClearQueue'),
  aspectPreset: document.getElementById('aspectPreset'),
  widthInput: document.getElementById('widthInput'),
  heightInput: document.getElementById('heightInput'),
  fpsInput: document.getElementById('fpsInput'),
  durationInput: document.getElementById('durationInput'),
  qualityPreset: document.getElementById('qualityPreset'),
  outputDirInput: document.getElementById('outputDirInput'),
  btnSelectOutput: document.getElementById('btnSelectOutput'),
  exportHtmlCheck: document.getElementById('exportHtmlCheck'),
  exportZipCheck: document.getElementById('exportZipCheck'),
  complianceBadge: document.getElementById('complianceBadge'),
  validationWarning: document.getElementById('validationWarning'),
  progressLabel: document.getElementById('progressLabel'),
  progressStats: document.getElementById('progressStats'),
  progressBar: document.getElementById('progressBar'),
  btnStartRender: document.getElementById('btnStartRender'),
  btnCancelRender: document.getElementById('btnCancelRender'),
  postActions: document.getElementById('postActions'),
  btnOpenFolder: document.getElementById('btnOpenFolder'),
  btnOpenReport: document.getElementById('btnOpenReport')
};

async function init() {
  const [{ aspectPresets, qualityPresets }, defaultOut] = await Promise.all([
    api.getPresets(),
    api.getDefaultOutputDir()
  ]);

  state.presets = aspectPresets;
  els.outputDirInput.value = defaultOut;

  aspectPresets.forEach((p) => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = `${p.label} (${p.width}×${p.height})`;
    els.aspectPreset.appendChild(opt);
  });
  const customOpt = document.createElement('option');
  customOpt.value = 'custom';
  customOpt.textContent = 'Custom Resolution…';
  els.aspectPreset.appendChild(customOpt);

  qualityPresets.forEach((q) => {
    const opt = document.createElement('option');
    opt.value = q.id;
    opt.textContent = q.label;
    els.qualityPreset.appendChild(opt);
  });
  els.qualityPreset.value = 'standard';

  updateComplianceUI();
  renderQueue();
}

function updateComplianceUI() {
  const w = Number(els.widthInput.value);
  const h = Number(els.heightInput.value);
  const fps = Number(els.fpsInput.value);

  const warnings = [];
  if (w % 2 !== 0 || h % 2 !== 0) {
    warnings.push('Width & Height must be even numbers for MP4 (yuv420p).');
  }
  if (Math.max(w, h) < 3840 && Math.min(w, h) < 2160) {
    warnings.push('Resolution is below Adobe Stock 4K minimum (3840px long edge / 2160px short edge).');
  }
  if (fps < 60) {
    warnings.push('Frame rate is below 60 fps.');
  }

  if (warnings.length > 0) {
    els.validationWarning.textContent = warnings.join(' ');
    els.validationWarning.classList.remove('hidden');
    els.complianceBadge.textContent = 'Below 4K 60fps Standard';
    els.complianceBadge.className = 'compliance-pill warn';
  } else {
    els.validationWarning.classList.add('hidden');
    els.complianceBadge.textContent = `Adobe Stock 4K ${fps}fps Ready`;
    els.complianceBadge.className = 'compliance-pill ok';
  }
}

function addPathsToQueue(paths) {
  for (const p of paths) {
    if (!state.queue.some((item) => item.path === p)) {
      const name = p.split(/[\\/]/).pop();
      state.queue.push({ path: p, name, status: 'pending' });
    }
  }
  renderQueue();
}

function renderQueue() {
  els.queueList.innerHTML = '';
  state.queue.forEach((item, idx) => {
    const li = document.createElement('li');
    li.className = 'queue-item';
    li.innerHTML = `
      <div class="queue-item-info">
        <div class="queue-item-name">${escapeHtml(item.name)}</div>
        <div class="queue-item-path">${escapeHtml(item.path)}</div>
      </div>
      <div class="queue-item-right">
        <span class="status-tag status-${item.status}">${item.status.toUpperCase()}</span>
        ${state.rendering ? '' : `<button class="remove-btn" data-idx="${idx}" title="Remove">✕</button>`}
      </div>
    `;
    els.queueList.appendChild(li);
  });

  els.btnStartRender.disabled = state.rendering || state.queue.length === 0;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Event Listeners
els.aspectPreset.addEventListener('change', () => {
  const preset = state.presets.find((p) => p.id === els.aspectPreset.value);
  if (preset) {
    els.widthInput.value = preset.width;
    els.heightInput.value = preset.height;
  }
  updateComplianceUI();
});

[els.widthInput, els.heightInput].forEach((input) => {
  input.addEventListener('input', () => {
    els.aspectPreset.value = 'custom';
    updateComplianceUI();
  });
});

els.fpsInput.addEventListener('input', updateComplianceUI);

els.btnAddFiles.addEventListener('click', async () => {
  const files = await api.selectInputFiles();
  addPathsToQueue(files);
});

els.btnAddFolder.addEventListener('click', async () => {
  const folders = await api.selectInputFolder();
  addPathsToQueue(folders);
});

els.btnClearQueue.addEventListener('click', () => {
  if (state.rendering) return;
  state.queue = [];
  renderQueue();
});

els.queueList.addEventListener('click', (e) => {
  if (e.target.classList.contains('remove-btn') && !state.rendering) {
    const idx = Number(e.target.dataset.idx);
    state.queue.splice(idx, 1);
    renderQueue();
  }
});

els.btnSelectOutput.addEventListener('click', async () => {
  const dir = await api.selectOutputDir();
  if (dir) els.outputDirInput.value = dir;
});

// Drag & Drop
els.dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  els.dropZone.classList.add('drag-over');
});

els.dropZone.addEventListener('dragleave', () => {
  els.dropZone.classList.remove('drag-over');
});

els.dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  els.dropZone.classList.remove('drag-over');
  const dropped = Array.from(e.dataTransfer.files).map((f) => f.path).filter(Boolean);
  addPathsToQueue(dropped);
});

api.onRenderProgress((prog) => {
  els.progressLabel.textContent = `[${prog.index + 1}/${prog.total}] Rendering ${prog.name} (Frame ${prog.frame}/${prog.totalFrames})`;
  els.progressStats.textContent = `${prog.percent}% • ETA ${prog.etaSec}s`;
  els.progressBar.style.width = `${prog.percent}%`;
});

api.onBatchItemUpdate((update) => {
  if (state.queue[update.index]) {
    state.queue[update.index].status = update.status;
    renderQueue();
  }
});

els.btnStartRender.addEventListener('click', async () => {
  if (state.queue.length === 0 || state.rendering) return;

  state.rendering = true;
  state.queue.forEach((q) => (q.status = 'pending'));
  renderQueue();

  els.btnStartRender.classList.add('hidden');
  els.btnCancelRender.classList.remove('hidden');
  els.postActions.classList.add('hidden');
  els.progressBar.style.width = '0%';
  els.progressLabel.textContent = 'Starting batch render…';
  els.progressStats.textContent = '0%';

  try {
    const res = await api.startBatchRender({
      inputPaths: state.queue.map((q) => q.path),
      outputDir: els.outputDirInput.value,
      width: Number(els.widthInput.value),
      height: Number(els.heightInput.value),
      fps: Number(els.fpsInput.value),
      durationSec: Number(els.durationInput.value),
      qualityId: els.qualityPreset.value,
      exportHtml: els.exportHtmlCheck.checked,
      exportZip: els.exportZipCheck.checked
    });

    state.lastOutputDir = res.outputDir;
    state.lastReportPath = res.reportPath;

    const okCount = res.results.filter((r) => r.status === 'done').length;
    els.progressLabel.textContent = `Batch complete: ${okCount}/${res.results.length} succeeded`;
    els.progressStats.textContent = '100%';
    els.progressBar.style.width = '100%';

    els.postActions.classList.remove('hidden');
    if (res.reportPath) {
      els.btnOpenReport.classList.remove('hidden');
    } else {
      els.btnOpenReport.classList.add('hidden');
    }
  } catch (err) {
    els.progressLabel.textContent = `Error: ${err.message}`;
  } finally {
    state.rendering = false;
    els.btnStartRender.classList.remove('hidden');
    els.btnCancelRender.classList.add('hidden');
    renderQueue();
  }
});

els.btnCancelRender.addEventListener('click', async () => {
  await api.cancelBatchRender();
  els.progressLabel.textContent = 'Cancelling…';
});

els.btnOpenFolder.addEventListener('click', () => {
  if (state.lastOutputDir) api.openPath(state.lastOutputDir);
});

els.btnOpenReport.addEventListener('click', () => {
  if (state.lastReportPath) api.openPath(state.lastReportPath);
});

init();
