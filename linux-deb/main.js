
const { app, BrowserWindow, shell } = require("electron");

const APP_URL = "https://abdulgpt.com.tr";

// Aynı anda birden fazla pencere açılmasını önle.
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  let win;

  function focusMessageInput() {
    if (!win || win.isDestroyed()) return;

    win.webContents.executeJavaScript(`
      (() => {
        const input = document.getElementById("t");

        if (!input) return;
        if (document.hidden) return;

        const active = document.activeElement;

        // Kullanıcı başka bir alanda yazıyorsa odağı değiştirme.
        if (
          active &&
          active !== document.body &&
          active !== document.documentElement &&
          active !== input
        ) return;

        // Açık bir pencere veya iletişim kutusu varsa müdahale etme.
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
      webPreferences: {
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false
      }
    });

    win.loadURL(APP_URL);

    win.once("ready-to-show", () => {
      win.show();
      focusMessageInput();
    });

    win.webContents.on("did-finish-load", () => {
      focusMessageInput();
    });

    win.on("focus", () => {
      focusMessageInput();
    });

    win.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith("https://")) {
        shell.openExternal(url);
      }

      return { action: "deny" };
    });

    win.webContents.on("will-navigate", (event, url) => {
      if (!url.startsWith(APP_URL)) {
        event.preventDefault();

        if (url.startsWith("https://")) {
          shell.openExternal(url);
        }
      }
    });

    win.on("closed", () => {
      win = null;
    });
  }

  app.whenReady().then(createWindow);

  app.on("second-instance", () => {
    if (!win) {
      createWindow();
      return;
    }

    if (win.isMinimized()) {
      win.restore();
    }

    win.focus();
    focusMessageInput();
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else if (win) {
      win.focus();
      focusMessageInput();
    }
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });
}
