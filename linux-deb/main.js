
const { app, BrowserWindow, shell, session, dialog } = require("electron");
const http = require("http");
const fs = require("fs");
const path = require("path");
const httpProxy = require("http-proxy");

const BACKEND = "https://abdulgpt.com.tr";
const APP_DIR = path.join(__dirname, "app");

let win = null;
let localServer = null;
let localOrigin = null;

const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  const proxy = httpProxy.createProxyServer({
    target: BACKEND,
    changeOrigin: true,
    secure: true,
    ws: true,
    xfwd: true
  });

  proxy.on("error", (error, req, socket) => {
    if (socket && !socket.destroyed) {
      socket.destroy();
    }
    console.error("AbdulGPT bağlantı hatası:", error.message);
  });

  function sendError(res, status, message) {
    res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(message);
  }

  function serveFile(req, res) {
    let pathname;

    try {
      pathname = decodeURIComponent(new URL(req.url, localOrigin).pathname);
    } catch {
      return sendError(res, 400, "Geçersiz adres.");
    }

    if (pathname === "/") pathname = "/index.html";

    const filePath = path.resolve(APP_DIR, "." + pathname);
    const basePath = path.resolve(APP_DIR) + path.sep;

    if (!filePath.startsWith(basePath)) {
      return sendError(res, 403, "Erişim reddedildi.");
    }

    const mimeTypes = {
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".mjs": "text/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".json": "application/json; charset=utf-8",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".svg": "image/svg+xml",
      ".ico": "image/x-icon",
      ".webp": "image/webp",
      ".woff": "font/woff",
      ".woff2": "font/woff2",
      ".txt": "text/plain; charset=utf-8",
      ".webmanifest": "application/manifest+json"
    };

    fs.stat(filePath, (error, stats) => {
      if (error || !stats.isFile()) {
        return sendError(res, 404, "Dosya bulunamadı.");
      }

      res.writeHead(200, {
        "Content-Type": mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream",
        "X-Content-Type-Options": "nosniff"
      });

      if (req.method === "HEAD") return res.end();

      const stream = fs.createReadStream(filePath);
      stream.on("error", () => {
        if (!res.headersSent) sendError(res, 500, "Dosya okunamadı.");
        else res.destroy();
      });
      stream.pipe(res);
    });
  }

  function startLocalServer() {
    return new Promise((resolve, reject) => {
      localServer = http.createServer((req, res) => {
        const host = req.headers.host;

        if (host !== new URL(localOrigin).host) {
          return sendError(res, 403, "Erişim reddedildi.");
        }

        if (req.headers.origin && req.headers.origin !== localOrigin) {
          return sendError(res, 403, "Kaynak reddedildi.");
        }

        if (req.url.startsWith("/api/")) {
          return proxy.web(req, res);
        }

        serveFile(req, res);
      });

      localServer.on("upgrade", (req, socket, head) => {
        const host = req.headers.host;
        const origin = req.headers.origin;

        if (
          host !== new URL(localOrigin).host ||
          origin !== localOrigin ||
          !req.url.startsWith("/voice")
        ) {
          socket.destroy();
          return;
        }

        proxy.ws(req, socket, head);
      });

      localServer.listen(0, "127.0.0.1", () => {
        const address = localServer.address();
        localOrigin = `http://127.0.0.1:${address.port}`;
        resolve();
      });

      localServer.on("error", reject);
    });
  }

  function focusMessageInput() {
    if (!win || win.isDestroyed()) return;

    win.webContents.executeJavaScript(`
      (() => {
        const input = document.getElementById("t");
        if (!input || document.hidden) return;

        const active = document.activeElement;
        if (
          active &&
          active !== document.body &&
          active !== document.documentElement &&
          active !== input
        ) return;

        if (document.querySelector("dialog[open]")) return;
        input.focus({ preventScroll: true });
      })();
    `).catch(() => {});
  }

  function createWindow() {
    win = new BrowserWindow({
      width: 1366,
      height: 850,
      minWidth: 900,
      minHeight: 600,
      show: false,
      autoHideMenuBar: true,
      icon: path.join(__dirname, "icons", "512x512.png"),
      webPreferences: {
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false
      }
    });

    win.loadURL(localOrigin);

    win.once("ready-to-show", () => {
      win.show();
      focusMessageInput();
    });

    win.webContents.on("did-finish-load", focusMessageInput);
    win.on("focus", focusMessageInput);

    win.webContents.setWindowOpenHandler(({ url }) => {
      try {
        if (new URL(url).protocol === "https:") {
          shell.openExternal(url);
        }
      } catch {}
      return { action: "deny" };
    });

    win.webContents.on("will-navigate", (event, url) => {
      if (url !== localOrigin && url !== localOrigin + "/") {
        event.preventDefault();
        try {
          if (new URL(url).protocol === "https:") {
            shell.openExternal(url);
          }
        } catch {}
      }
    });

    win.on("closed", () => {
      win = null;
    });
  }

  app.whenReady().then(async () => {
    const indexFile = path.join(APP_DIR, "index.html");

    if (!fs.existsSync(indexFile)) {
      dialog.showErrorBox(
        "AbdulGPT",
        "Uygulama dosyaları bulunamadı. Kurulum paketini yeniden oluşturun."
      );
      app.quit();
      return;
    }

    session.defaultSession.setPermissionRequestHandler(
      (webContents, permission, callback, details) => {
        const requestingOrigin = details.requestingUrl
          ? new URL(details.requestingUrl).origin
          : "";

        callback(
          permission === "media" &&
          requestingOrigin === localOrigin
        );
      }
    );

    try {
      await startLocalServer();
      createWindow();
    } catch (error) {
      dialog.showErrorBox("AbdulGPT başlatılamadı", error.message);
      app.quit();
    }
  });

  app.on("second-instance", () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
    focusMessageInput();
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0 && localOrigin) {
      createWindow();
    } else if (win) {
      win.focus();
    }
  });

  app.on("before-quit", () => {
    if (localServer) localServer.close();
    proxy.close();
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
          }
