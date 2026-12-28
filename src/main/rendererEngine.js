const { BrowserWindow, app } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');
const AdmZip = require('adm-zip');
const { QUALITY_PRESETS } = require('./presets');

function getFfmpegPath() {
  const exeName = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';

  if (process.resourcesPath) {
    const bundled = path.join(process.resourcesPath, 'ffmpeg', exeName);
    if (fs.existsSync(bundled)) return bundled;
  }

  try {
    let staticPath = require('ffmpeg-static');
    if (staticPath) {
      staticPath = staticPath.replace('app.asar', 'app.asar.unpacked');
      if (fs.existsSync(staticPath)) return staticPath;
    }
  } catch (_) {}

  return 'ffmpeg';
}

/**
 * Resolve an input path (.html file, .zip archive, or folder) into one or more renderable HTML targets.
 */
function resolveInputTargets(inputPath) {
  const stat = fs.statSync(inputPath);
  const ext = path.extname(inputPath).toLowerCase();
  const baseName = path.basename(inputPath, ext);

  if (stat.isFile() && (ext === '.html' || ext === '.htm')) {
    return {
      tempDir: null,
      targets: [
        {
          name: baseName,
          htmlPath: inputPath,
          sourceType: 'html',
          sourcePath: inputPath
        }
      ]
    };
  }

  if (stat.isFile() && ext === '.zip') {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stockrender-zip-'));
    const zip = new AdmZip(inputPath);
    zip.extractAllTo(tempDir, true);

    const htmlFiles = findHtmlFiles(tempDir);
    if (htmlFiles.length === 0) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      throw new Error(`No .html file found inside ZIP: ${path.basename(inputPath)}`);
    }

    // Prefer root index.html if present; otherwise render all found HTML files
    const rootIndex = htmlFiles.find(
      (f) => path.basename(f).toLowerCase() === 'index.html' && path.dirname(f) === tempDir
    );
    if (rootIndex) {
      return {
        tempDir,
        targets: [
          {
            name: baseName,
            htmlPath: rootIndex,
            sourceType: 'zip',
            sourcePath: inputPath
          }
        ]
      };
    }

    return {
      tempDir,
      targets: htmlFiles.map((htmlPath, idx) => {
        const relName = path.basename(htmlPath, path.extname(htmlPath));
        const suffix = htmlFiles.length > 1 ? `_${relName}_${idx + 1}` : '';
        return {
          name: `${baseName}${suffix}`,
          htmlPath,
          sourceType: 'zip',
          sourcePath: inputPath
        };
      })
    };
  }

  if (stat.isDirectory()) {
    const htmlFiles = findHtmlFiles(inputPath);
    if (htmlFiles.length === 0) {
      throw new Error(`No .html files found in folder: ${inputPath}`);
    }
    return {
      tempDir: null,
      targets: htmlFiles.map((htmlPath) => ({
        name: path.basename(htmlPath, path.extname(htmlPath)),
        htmlPath,
        sourceType: 'folder',
        sourcePath: inputPath
      }))
    };
  }

  throw new Error(`Unsupported input type: ${inputPath}`);
}

function findHtmlFiles(dir) {
  const results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === '__MACOSX' || entry.name === 'node_modules') {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findHtmlFiles(fullPath));
    } else if (entry.isFile() && /\.(html|htm)$/i.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

/**
 * Render a single HTML file to an Adobe Stock compliant MP4 (4K+, 60fps, H.264 High, yuv420p).
 */
async function renderHtmlToMp4({
  htmlPath,
  outputMp4Path,
  width,
  height,
  fps = 60,
  durationSec = 5,
  qualityId = 'standard',
  onProgress,
  abortSignal
}) {
  const totalFrames = Math.max(1, Math.round(durationSec * fps));
  const frameIntervalMs = 1000 / fps;
  const quality = QUALITY_PRESETS[qualityId] || QUALITY_PRESETS.standard;
  const ffmpegBin = getFfmpegPath();

  fs.mkdirSync(path.dirname(outputMp4Path), { recursive: true });

  const win = new BrowserWindow({
    width,
    height,
    useContentSize: true,
    show: false,
    frame: false,
    transparent: false,
    backgroundColor: '#000000',
    webPreferences: {
      offscreen: true,
      preload: path.join(__dirname, 'timeControlPreload.js'),
      contextIsolation: false,
      nodeIntegration: false,
      backgroundThrottling: false,
      webSecurity: false
    }
  });

  win.webContents.setFrameRate(fps);

  const ffmpegArgs = [
    '-y',
    '-f', 'rawvideo',
    '-pix_fmt', 'bgra',
    '-s', `${width}x${height}`,
    '-r', String(fps),
    '-i', '-',
    '-c:v', 'libx264',
    '-profile:v', 'high',
    '-level:v', '5.2',
    '-pix_fmt', 'yuv420p',
    '-r', String(fps),
    '-vsync', 'cfr',
    '-crf', String(quality.crf),
    '-preset', quality.preset,
    '-movflags', '+faststart',
    '-an',
    outputMp4Path
  ];

  const ffmpeg = spawn(ffmpegBin, ffmpegArgs, {
    stdio: ['pipe', 'ignore', 'pipe']
  });

  let ffmpegStderr = '';
  ffmpeg.stderr.on('data', (chunk) => {
    ffmpegStderr += chunk.toString();
    if (ffmpegStderr.length > 8000) {
      ffmpegStderr = ffmpegStderr.slice(-4000);
    }
  });

  const ffmpegDone = new Promise((resolve, reject) => {
    ffmpeg.on('error', (err) => reject(new Error(`FFmpeg spawn error: ${err.message}`)));
    ffmpeg.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg exited with code ${code}: ${ffmpegStderr.slice(-600)}`));
    });
  });

  try {
    await win.loadFile(htmlPath);

    // Wait briefly for fonts/images/canvas initialization
    await win.webContents.executeJavaScript(`
      (async () => {
        if (document.fonts && document.fonts.ready) {
          await document.fonts.ready;
        }
        if (window.__STOCK_RENDER_TIME__) {
          window.__STOCK_RENDER_TIME__.enable();
        }
      })();
    `);

    const startMs = Date.now();

    for (let frame = 0; frame < totalFrames; frame++) {
      if (abortSignal && abortSignal.aborted) {
        throw new Error('Render cancelled by user');
      }

      const virtualMs = frame * frameIntervalMs;
      await win.webContents.executeJavaScript(
        `window.__STOCK_RENDER_TIME__ && window.__STOCK_RENDER_TIME__.stepTo(${virtualMs.toFixed(4)});`,
        true
      );

      // Give Chromium offscreen compositor a micro-tick to flush the frame
      await new Promise((r) => setTimeout(r, 4));

      let image = await win.webContents.capturePage({
        x: 0,
        y: 0,
        width,
        height
      });

      const imgSize = image.getSize();
      if (imgSize.width !== width || imgSize.height !== height) {
        image = image.resize({ width, height, quality: 'best' });
      }

      const rawBuffer = image.toBitmap();
      const canContinue = ffmpeg.stdin.write(rawBuffer);
      if (!canContinue) {
        await new Promise((resolve) => ffmpeg.stdin.once('drain', resolve));
      }

      if (onProgress && (frame % 3 === 0 || frame === totalFrames - 1)) {
        const elapsedSec = (Date.now() - startMs) / 1000;
        const pct = ((frame + 1) / totalFrames) * 100;
        const etaSec = frame > 0 ? (elapsedSec / (frame + 1)) * (totalFrames - frame - 1) : 0;
        onProgress({
          frame: frame + 1,
          totalFrames,
          percent: Math.round(pct * 10) / 10,
          etaSec: Math.round(etaSec)
        });
      }
    }

    ffmpeg.stdin.end();
    await ffmpegDone;

    const stat = fs.statSync(outputMp4Path);
    return {
      outputMp4Path,
      fileSizeBytes: stat.size,
      width,
      height,
      fps,
      durationSec,
      totalFrames,
      codec: 'H.264 High@L5.2 (yuv420p, CFR)'
    };
  } catch (err) {
    try {
      ffmpeg.stdin.destroy();
      ffmpeg.kill('SIGKILL');
    } catch (_) {}
    throw err;
  } finally {
    if (!win.isDestroyed()) {
      win.destroy();
    }
  }
}

module.exports = {
  getFfmpegPath,
  resolveInputTargets,
  renderHtmlToMp4
};
