const { app, BrowserWindow, globalShortcut } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const APP_DIR = path.join(__dirname, 'app');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

let server = null;
let mainWindow = null;

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let relPath = decodeURIComponent(urlPath);
      if (relPath === '/' || relPath === '') relPath = '/index.html';

      const targetPath = path.resolve(APP_DIR, '.' + relPath);
      // Guard against directory traversal outside app/
      if (targetPath !== APP_DIR && !targetPath.startsWith(APP_DIR + path.sep)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      fs.stat(targetPath, (err, stats) => {
        const finalPath =
          !err && stats.isFile() ? targetPath : path.join(APP_DIR, 'index.html');
        fs.readFile(finalPath, (readErr, data) => {
          if (readErr) {
            res.writeHead(404);
            res.end('Not found');
            return;
          }
          const ext = path.extname(finalPath).toLowerCase();
          res.writeHead(200, {
            'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
            'Cache-Control':
              ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
          });
          res.end(data);
        });
      });
    });

    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({ server: srv, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function createWindow() {
  const started = await startStaticServer();
  server = started.server;

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 720,
    minHeight: 520,
    title: 'Heliocentric Orrery',
    backgroundColor: '#060606',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.ico'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  // Keep navigation strictly inside the local offline app
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (!targetUrl.startsWith(started.url)) {
      event.preventDefault();
    }
  });

  await mainWindow.loadURL(started.url);

  // Allow F11 fullscreen toggle for clean monitor / desk-clock presentation
  mainWindow.webContents.on('before-input-event', (_event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  globalShortcut.unregisterAll();
  if (server) {
    server.close();
    server = null;
  }
  app.quit();
});
