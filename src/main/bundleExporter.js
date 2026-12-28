const fs = require('fs');
const path = require('path');
const archiver = require('archiver');

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(2)} ${units[i]}`;
}

/**
 * Generate a self-contained HTML gallery & Adobe Stock compliance report.
 */
function generateHtmlReport(outputDir, results) {
  const reportPath = path.join(outputDir, 'render-report.html');
  const cardsHtml = results
    .map((item) => {
      const fileName = path.basename(item.outputMp4Path);
      const isSuccess = item.status === 'done';
      return `
      <div class="card ${isSuccess ? 'ok' : 'err'}">
        <div class="card-header">
          <h3>${escapeHtml(item.name)}</h3>
          <span class="badge ${isSuccess ? 'badge-ok' : 'badge-err'}">
            ${isSuccess ? 'Adobe Stock Ready' : 'Failed'}
          </span>
        </div>
        ${
          isSuccess
            ? `
          <video controls preload="metadata" src="./${encodeURIComponent(fileName)}"></video>
          <div class="meta">
            <div><span>Resolution:</span> <strong>${item.width} × ${item.height}</strong></div>
            <div><span>Frame Rate:</span> <strong>${item.fps} fps (CFR)</strong></div>
            <div><span>Duration:</span> <strong>${item.durationSec}s (${item.totalFrames} frames)</strong></div>
            <div><span>Codec:</span> <strong>${escapeHtml(item.codec)}</strong></div>
            <div><span>Size:</span> <strong>${formatBytes(item.fileSizeBytes)}</strong></div>
          </div>
          <a class="btn" href="./${encodeURIComponent(fileName)}" download>Download MP4</a>
        `
            : `<p class="error-msg">${escapeHtml(item.error || 'Unknown error')}</p>`
        }
      </div>`;
    })
    .join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>StockRender 4K Studio — Batch Render Report</title>
  <style>
    :root {
      --bg: #0d1117;
      --card: #161b22;
      --border: #30363d;
      --text: #e6edf3;
      --muted: #8b949e;
      --accent: #3b82f6;
      --ok: #10b981;
      --err: #ef4444;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 32px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
    }
    header {
      max-width: 1280px;
      margin: 0 auto 28px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px solid var(--border);
      padding-bottom: 16px;
    }
    h1 { margin: 0; font-size: 24px; }
    .sub { color: var(--muted); font-size: 14px; margin-top: 4px; }
    .grid {
      max-width: 1280px;
      margin: 0 auto;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
      gap: 20px;
    }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .card-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    .card-header h3 {
      margin: 0;
      font-size: 16px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .badge {
      font-size: 11px;
      padding: 4px 8px;
      border-radius: 999px;
      font-weight: 600;
    }
    .badge-ok { background: rgba(16,185,129,0.15); color: var(--ok); }
    .badge-err { background: rgba(239,68,68,0.15); color: var(--err); }
    video {
      width: 100%;
      max-height: 240px;
      background: #000;
      border-radius: 8px;
    }
    .meta {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px 12px;
      font-size: 12px;
      color: var(--muted);
    }
    .meta strong { color: var(--text); }
    .btn {
      display: inline-block;
      text-align: center;
      padding: 9px 14px;
      background: var(--accent);
      color: #fff;
      text-decoration: none;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
    }
    .error-msg { color: var(--err); font-size: 13px; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>StockRender 4K Studio — Batch Output</h1>
      <div class="sub">Generated on ${new Date().toISOString()} • ${results.filter((r) => r.status === 'done').length} / ${results.length} succeeded</div>
    </div>
  </header>
  <div class="grid">
    ${cardsHtml}
  </div>
</body>
</html>`;

  fs.writeFileSync(reportPath, html, 'utf8');
  return reportPath;
}

/**
 * Package rendered MP4s and HTML report into a single portable .zip archive.
 */
async function createZipBundle(outputDir, results, reportPath) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const zipPath = path.join(outputDir, `StockRender-Batch-${timestamp}.zip`);

  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(zipPath);
    const archive = archiver('zip', { zlib: { level: 6 } });

    output.on('close', () => resolve({ zipPath, sizeBytes: archive.pointer() }));
    archive.on('error', (err) => reject(err));

    archive.pipe(output);

    for (const item of results) {
      if (item.status === 'done' && fs.existsSync(item.outputMp4Path)) {
        archive.file(item.outputMp4Path, { name: path.basename(item.outputMp4Path) });
      }
    }

    if (reportPath && fs.existsSync(reportPath)) {
      archive.file(reportPath, { name: path.basename(reportPath) });
    }

    archive.append(JSON.stringify(results, null, 2), { name: 'manifest.json' });
    archive.finalize();
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

module.exports = {
  generateHtmlReport,
  createZipBundle
};
