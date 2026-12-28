const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const https = require('https');

const TARGET_DIR = path.join(__dirname, '..', 'resources', 'ffmpeg');
const TARGET_EXE = path.join(TARGET_DIR, 'ffmpeg.exe');
const URL = 'https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1/ffmpeg-win32-x64.gz';

if (fs.existsSync(TARGET_EXE) && fs.statSync(TARGET_EXE).size > 10 * 1024 * 1024) {
  console.log('Windows ffmpeg.exe already present:', TARGET_EXE);
  process.exit(0);
}

fs.mkdirSync(TARGET_DIR, { recursive: true });

function download(url, dest) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return download(res.headers.location, dest).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`HTTP ${res.statusCode} downloading ${url}`));
      }
      const gunzip = zlib.createGunzip();
      const out = fs.createWriteStream(dest);
      res.pipe(gunzip).pipe(out);
      out.on('finish', resolve);
      out.on('error', reject);
      gunzip.on('error', reject);
    }).on('error', reject);
  });
}

console.log('Downloading Windows x64 ffmpeg.exe...');
download(URL, TARGET_EXE)
  .then(() => {
    console.log('Saved Windows ffmpeg.exe:', TARGET_EXE, fs.statSync(TARGET_EXE).size, 'bytes');
  })
  .catch((err) => {
    console.error('Failed:', err);
    process.exit(1);
  });
