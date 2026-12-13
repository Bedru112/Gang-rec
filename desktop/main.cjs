const {
  app,
  BrowserWindow,
  Menu,
  desktopCapturer,
  ipcMain,
  session,
  shell,
} = require('electron');
const { execFile } = require('child_process');
const path = require('path');

const TARGET_URL = (process.env.GANGREC_URL || 'https://gang-rec.onrender.com').replace(/\/+$/, '');

// Optimize GPU rasterization & prevent Chromium from throttling screen-sharing when minimized or behind fullscreen games
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-webrtc-hide-local-ips-with-mdns');
app.commandLine.appendSwitch('enable-features', 'RestrictOwnAudio,ChromeWideEchoCancellation');

let mainWindow = null;

const KNOWN_GAMES = new Map([
  ['valorant-win64-shipping.exe', 'Valorant'],
  ['cs2.exe', 'Counter-Strike 2'],
  ['csgo.exe', 'Counter-Strike'],
  ['league of legends.exe', 'League of Legends'],
  ['gta5.exe', 'GTA V'],
  ['gta5_enhanced.exe', 'GTA V'],
  ['gta_sa.exe', 'GTA San Andreas'],
  ['gta-sa.exe', 'GTA San Andreas'],
  ['samp.exe', 'GTA San Andreas (SA-MP)'],
  ['multi theft auto.exe', 'GTA San Andreas (MTA)'],
  ['gtaiv.exe', 'GTA IV'],
  ['bully.exe', 'Bully'],
  ['fivem.exe', 'FiveM'],
  ['fortniteclient-win64-shipping.exe', 'Fortnite'],
  ['robloxplayerbeta.exe', 'Roblox'],
  ['minecraft.windows.exe', 'Minecraft'],
  ['rocketleague.exe', 'Rocket League'],
  ['r5apex.exe', 'Apex Legends'],
  ['overwatch.exe', 'Overwatch 2'],
  ['rainbowsix.exe', 'Rainbow Six Siege'],
  ['rainbowsix_be.exe', 'Rainbow Six Siege'],
  ['deadbydaylight-win64-shipping.exe', 'Dead by Daylight'],
  ['rustclient.exe', 'Rust'],
  ['lethal company.exe', 'Lethal Company'],
  ['repo.exe', 'R.E.P.O.'],
  ['eldenring.exe', 'Elden Ring'],
  ['cyberpunk2077.exe', 'Cyberpunk 2077'],
  ['rdr2.exe', 'Red Dead Redemption 2'],
  ['osu!.exe', 'osu!'],
  ['genshinimpact.exe', 'Genshin Impact'],
  ['dota2.exe', 'Dota 2'],
  ['tslgame.exe', 'PUBG'],
  ['fc25.exe', 'EA Sports FC 25'],
  ['fc24.exe', 'EA Sports FC 24'],
  ['brawlhalla.exe', 'Brawlhalla'],
  ['palworld-win64-shipping.exe', 'Palworld'],
  ['helldivers2.exe', 'Helldivers 2'],
  ['marvel-win64-shipping.exe', 'Marvel Rivals'],
  ['terraria.exe', 'Terraria'],
  ['stardew valley.exe', 'Stardew Valley'],
  ['hollow_knight.exe', 'Hollow Knight'],
  ['phobia.exe', 'Phasmophobia'],
  ['phasmophobia.exe', 'Phasmophobia'],
  ['among us.exe', 'Among Us'],
  ['arc raiders.exe', 'ARC Raiders'],
]);

function detectRunningWindowsGame() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      resolve(null);
      return;
    }

    execFile('tasklist', ['/FO', 'CSV', '/NH'], { timeout: 3000 }, (err, stdout) => {
      if (err || !stdout) {
        resolve(null);
        return;
      }
      const lines = stdout.split(/\r?\n/);
      for (const line of lines) {
        const match = line.match(/^"([^"]+)"/);
        if (!match) continue;
        const procName = match[1].toLowerCase();
        const found = KNOWN_GAMES.get(procName);
        if (found) {
          resolve(found);
          return;
        }
      }
      resolve(null);
    });
  });
}

function isTrustedOrigin(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const targetHost = new URL(TARGET_URL).host;
    return (
      parsed.host === targetHost ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1'
    );
  } catch {
    return false;
  }
}

function openSourcePicker(sources) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      ipcMain.removeListener('gangrec:picker-select', onSelect);
      if (pickerWin && !pickerWin.isDestroyed()) {
        pickerWin.close();
      }
      resolve(result);
    };

    const pickerWin = new BrowserWindow({
      width: 680,
      height: 520,
      resizable: false,
      minimizable: false,
      maximizable: false,
      parent: mainWindow || undefined,
      modal: Boolean(mainWindow),
      backgroundColor: '#0A0B0F',
      title: 'Escolher tela ou janela — gang rec',
      icon: path.join(__dirname, 'icon.png'),
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'pickerPreload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });

    const onSelect = (_event, payload) => {
      finish(payload || null);
    };

    ipcMain.on('gangrec:picker-select', onSelect);
    pickerWin.on('closed', () => finish(null));

    pickerWin.loadFile(path.join(__dirname, 'picker.html')).then(() => {
      if (!pickerWin.isDestroyed()) {
        pickerWin.webContents.send(
          'gangrec:picker-sources',
          sources.map((s) => ({
            id: s.id,
            name: s.name,
            isScreen: s.id.startsWith('screen:'),
            thumbnail: s.thumbnail.toDataURL(),
          }))
        );
      }
    }).catch(() => finish(null));
  });
}

async function clearStaleWebCaches() {
  try {
    await session.defaultSession.clearCache();
  } catch {
    // ignore
  }
  try {
    await session.defaultSession.clearStorageData({
      storages: ['serviceworkers', 'cachestorage', 'shadercache'],
    });
  } catch {
    // ignore
  }
}

function loadTargetUrl(win, target = TARGET_URL) {
  if (!win || win.isDestroyed()) return;
  win.loadURL(target).catch(() => {});
}

function loadFreshTargetUrl(win, target = TARGET_URL) {
  if (!win || win.isDestroyed()) return;
  win
    .loadURL(target, {
      extraHeaders:
        'pragma: no-cache\nCache-Control: no-cache, no-store, must-revalidate\n',
    })
    .catch(() => {});
}

function createMainWindow() {
  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 880,
    minHeight: 600,
    backgroundColor: '#070709',
    title: 'gang rec',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    const key = (input.key || '').toLowerCase();
    const isHardReload =
      key === 'f5' || ((input.control || input.meta) && key === 'r');
    if (input.type === 'keyDown' && isHardReload) {
      event.preventDefault();
      clearStaleWebCaches().finally(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.reloadIgnoringCache();
        }
      });
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isTrustedOrigin(url)) {
      loadTargetUrl(mainWindow, url);
      return { action: 'deny' };
    }
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        shell.openExternal(parsed.toString()).catch(() => {});
      }
    } catch {
      // ignore invalid URLs
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, _desc, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    if (validatedURL.startsWith('http')) {
      mainWindow.loadFile(path.join(__dirname, 'offline.html'), {
        query: { url: TARGET_URL },
      });
    }
  });

  loadTargetUrl(mainWindow, TARGET_URL);
}

app.whenReady().then(async () => {
  app.setName('gang rec');

  const allowedPermissions = new Set([
    'media',
    'display-capture',
    'audioCapture',
    'videoCapture',
    'clipboard-sanitized-write',
    'fullscreen',
    'notifications',
  ]);

  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const url = webContents.getURL();
    callback(allowedPermissions.has(permission) && (isTrustedOrigin(url) || url.startsWith('file://')));
  });

  session.defaultSession.setPermissionCheckHandler((webContents, permission) => {
    if (!webContents) return false;
    const url = webContents.getURL();
    return allowedPermissions.has(permission) && (isTrustedOrigin(url) || url.startsWith('file://'));
  });

  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    try {
      const rawSources = await desktopCapturer.getSources({
        types: ['screen', 'window'],
        thumbnailSize: { width: 320, height: 180 },
      });

      const filtered = rawSources.filter(
        (s) => !s.name.includes('Escolher tela ou janela — gang rec')
      );

      if (filtered.length === 0) {
        callback({});
        return;
      }

      const selection = await openSourcePicker(filtered);
      if (!selection || !selection.sourceId) {
        callback({});
        return;
      }

      const chosen = filtered.find((s) => s.id === selection.sourceId);
      if (!chosen) {
        callback({});
        return;
      }

      const shareAudio = Boolean(selection.shareAudio && request.audioRequested);
      if (shareAudio && process.platform === 'win32') {
        callback({ video: chosen, audio: 'loopback' });
      } else {
        callback({ video: chosen });
      }
    } catch {
      callback({});
    }
  });

  ipcMain.handle('gangrec:detect-game', () => detectRunningWindowsGame());
  ipcMain.handle('gangrec:get-version', () => app.getVersion());
  ipcMain.handle('gangrec:reload-app', async () => {
    await clearStaleWebCaches();
    if (mainWindow && !mainWindow.isDestroyed()) {
      const currentUrl = mainWindow.webContents.getURL();
      if (currentUrl.startsWith('http') && isTrustedOrigin(currentUrl)) {
        mainWindow.webContents.reloadIgnoringCache();
      } else {
        loadFreshTargetUrl(mainWindow, TARGET_URL);
      }
    }
    return true;
  });

  createMainWindow();
  // Strip any stale Service Workers in the background without nuking Chromium asset/shader caches
  session.defaultSession
    .clearStorageData({ storages: ['serviceworkers'] })
    .catch(() => {});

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
