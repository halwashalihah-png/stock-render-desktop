const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { ASPECT_PRESETS, QUALITY_PRESETS, validateAdobeStockResolution } = require('./presets');
const { resolveInputTargets, renderHtmlToMp4, getFfmpegPath } = require('./rendererEngine');
const { generateHtmlReport, createZipBundle } = require('./bundleExporter');

let mainWindow = null;
let activeAbortController = null;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 960,
    minHeight: 680,
    backgroundColor: '#0d1117',
    title: 'StockRender 4K Studio — Adobe Stock Batch Renderer',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('get-presets', () => {
  return {
    aspectPresets: ASPECT_PRESETS,
    qualityPresets: Object.values(QUALITY_PRESETS),
    ffmpegPath: getFfmpegPath()
  };
});

ipcMain.handle('get-default-output-dir', () => {
  const base = app.getPath('videos') || os.homedir();
  return path.join(base, 'StockRender-4K-Output');
});

ipcMain.handle('select-input-files', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Select HTML or ZIP files',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'HTML & ZIP Bundles', extensions: ['html', 'htm', 'zip'] },
      { name: 'HTML Files', extensions: ['html', 'htm'] },
      { name: 'ZIP Archives', extensions: ['zip'] }
    ]
  });
  return res.canceled ? [] : res.filePaths;
});

ipcMain.handle('select-input-folder', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Folder Containing HTML Files',
    properties: ['openDirectory']
  });
  return res.canceled ? [] : res.filePaths;
});

ipcMain.handle('select-output-dir', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Output Folder',
    properties: ['openDirectory', 'createDirectory']
  });
  return res.canceled ? null : res.filePaths[0];
});

ipcMain.handle('open-path', async (_event, targetPath) => {
  if (targetPath && fs.existsSync(targetPath)) {
    await shell.openPath(targetPath);
    return true;
  }
  return false;
});

ipcMain.handle('cancel-batch-render', () => {
  if (activeAbortController) {
    activeAbortController.abort();
    return true;
  }
  return false;
});

ipcMain.handle('start-batch-render', async (_event, payload) => {
  const {
    inputPaths,
    outputDir,
    width,
    height,
    fps,
    durationSec,
    qualityId,
    exportHtml,
    exportZip
  } = payload;

  const validation = validateAdobeStockResolution(width, height, fps);
  if (!validation.valid) {
    throw new Error(validation.warnings.join(' '));
  }

  fs.mkdirSync(outputDir, { recursive: true });
  activeAbortController = new AbortController();

  const tempDirs = [];
  const expandedTargets = [];

  try {
    for (let i = 0; i < inputPaths.length; i++) {
      const resolved = resolveInputTargets(inputPaths[i]);
      if (resolved.tempDir) tempDirs.push(resolved.tempDir);
      for (const t of resolved.targets) {
        expandedTargets.push({
          ...t,
          inputIndex: i
        });
      }
    }

    const results = [];
    const usedNames = new Set();

    for (let idx = 0; idx < expandedTargets.length; idx++) {
      const target = expandedTargets[idx];
      if (activeAbortController.signal.aborted) {
        results.push({
          name: target.name,
          status: 'cancelled',
          error: 'Cancelled by user'
        });
        continue;
      }

      let safeName = target.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
      let uniqueName = `${safeName}_${width}x${height}_${fps}fps`;
      let counter = 2;
      while (usedNames.has(uniqueName)) {
        uniqueName = `${safeName}_${width}x${height}_${fps}fps_${counter++}`;
      }
      usedNames.add(uniqueName);

      const outputMp4Path = path.join(outputDir, `${uniqueName}.mp4`);

      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('batch-item-update', {
          index: idx,
          total: expandedTargets.length,
          name: target.name,
          status: 'rendering'
        });
      }

      try {
        const info = await renderHtmlToMp4({
          htmlPath: target.htmlPath,
          outputMp4Path,
          width: Number(width),
          height: Number(height),
          fps: Number(fps),
          durationSec: Number(durationSec),
          qualityId,
          abortSignal: activeAbortController.signal,
          onProgress: (prog) => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('render-progress', {
                index: idx,
                total: expandedTargets.length,
                name: target.name,
                ...prog
              });
            }
          }
        });

        const itemResult = {
          name: target.name,
          sourceType: target.sourceType,
          status: 'done',
          ...info
        };
        results.push(itemResult);

        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('batch-item-update', {
            index: idx,
            total: expandedTargets.length,
            ...itemResult
          });
        }
      } catch (err) {
        const errResult = {
          name: target.name,
          sourceType: target.sourceType,
          status: 'error',
          outputMp4Path,
          error: err.message
        };
        results.push(errResult);

        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('batch-item-update', {
            index: idx,
            total: expandedTargets.length,
            ...errResult
          });
        }
      }
    }

    let reportPath = null;
    if (exportHtml) {
      reportPath = generateHtmlReport(outputDir, results);
    }

    let zipInfo = null;
    if (exportZip && results.some((r) => r.status === 'done')) {
      zipInfo = await createZipBundle(outputDir, results, reportPath);
    }

    return {
      outputDir,
      results,
      reportPath,
      zipPath: zipInfo ? zipInfo.zipPath : null,
      zipSizeBytes: zipInfo ? zipInfo.sizeBytes : 0
    };
  } finally {
    activeAbortController = null;
    for (const dir of tempDirs) {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch (_) {}
    }
  }
});
