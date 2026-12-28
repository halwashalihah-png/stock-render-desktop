const { app } = require('electron');
const path = require('path');
const fs = require('fs');
const AdmZip = require('adm-zip');
const { resolveInputTargets, renderHtmlToMp4 } = require('../src/main/rendererEngine');
const { generateHtmlReport, createZipBundle } = require('../src/main/bundleExporter');

app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  const outDir = path.join(__dirname, '..', 'test-output');
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const sampleHtml = path.join(__dirname, '..', 'samples', 'sample-motion.html');
  const sampleZip = path.join(outDir, 'sample-bundle.zip');

  // Create a sample ZIP containing index.html
  const zip = new AdmZip();
  zip.addLocalFile(sampleHtml, '', 'index.html');
  zip.writeZip(sampleZip);

  const resolved = resolveInputTargets(sampleZip);
  const results = [];

  try {
    for (const target of resolved.targets) {
      const mp4Path = path.join(outDir, `${target.name}_3840x2160_60fps.mp4`);
      console.log('Rendering:', target.htmlPath, '->', mp4Path);
      const info = await renderHtmlToMp4({
        htmlPath: target.htmlPath,
        outputMp4Path: mp4Path,
        width: 3840,
        height: 2160,
        fps: 60,
        durationSec: 1, // 60 frames for fast verification
        qualityId: 'fast',
        onProgress: (p) => {
          if (p.frame % 20 === 0 || p.frame === p.totalFrames) {
            console.log(`Progress: ${p.frame}/${p.totalFrames} (${p.percent}%)`);
          }
        }
      });
      results.push({ name: target.name, status: 'done', ...info });
    }

    const reportPath = generateHtmlReport(outDir, results);
    const zipInfo = await createZipBundle(outDir, results, reportPath);
    console.log('HTML Report:', reportPath);
    console.log('ZIP Bundle:', zipInfo.zipPath, zipInfo.sizeBytes);
    app.exit(0);
  } catch (err) {
    console.error('TEST FAILED:', err);
    app.exit(1);
  } finally {
    if (resolved.tempDir) {
      fs.rmSync(resolved.tempDir, { recursive: true, force: true });
    }
  }
});
