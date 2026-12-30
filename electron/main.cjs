const { app, BrowserWindow, ipcMain, protocol, net, shell, Menu, screen } = require('electron');
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const DEV_URL = !app.isPackaged && process.env.NOCTELLIA_DEV_URL;
const DIST = path.join(__dirname, '..', 'dist');

app.setAppUserModelId('cl.noctellia.app'); // Windows lo exige para mostrar avisos
app.commandLine.appendSwitch('force_high_performance_gpu');
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

// Lee la ubicación del servicio de Windows. No sale nada a internet desde la app.
const LOCATION_PS = `
Add-Type -AssemblyName System.Device
$w = New-Object System.Device.Location.GeoCoordinateWatcher 'High'
[void]$w.TryStart($true, [TimeSpan]::FromSeconds(2))
$end = (Get-Date).AddSeconds(12)
while ((Get-Date) -lt $end -and $w.Permission -ne 'Denied' -and $w.Position.Location.IsUnknown) { Start-Sleep -Milliseconds 200 }
$l = $w.Position.Location
if ($w.Permission -eq 'Denied') { '{"error":"denied"}' }
elseif ($l.IsUnknown) { '{"error":"unavailable"}' }
else { @{ lat = $l.Latitude; lon = $l.Longitude; accuracy = $l.HorizontalAccuracy } | ConvertTo-Json -Compress }
$w.Stop()`;

function readLocation() {
  if (process.platform !== 'win32') return Promise.resolve({ error: 'unavailable' });
  const encoded = Buffer.from(LOCATION_PS, 'utf16le').toString('base64');
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
      { timeout: 20000, windowsHide: true }, (err, stdout) => {
        try { resolve(JSON.parse(stdout.trim())); } catch { resolve({ error: 'unavailable' }); }
      });
  });
}

const WEB = { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false };
const page = (name) => (DEV_URL ? new URL(name, DEV_URL).href : `app://noctellia/${name}`);
let main = null, widget = null, hoverTimer = null;
const MAC = process.platform === 'darwin';

function guard(win) {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => { if (!DEV_URL || e.url !== win.webContents.getURL()) e.preventDefault(); });
}

function showMain() {
  if (!main) return createWindow();
  if (main.isMinimized()) main.restore();
  main.show(); main.focus();
}

function createWindow() {
  const win = main = new BrowserWindow({
    width: 1600, height: 980, minWidth: 960, minHeight: 640, show: false,
    title: 'Noctellia', backgroundColor: '#0e0b2b',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    titleBarStyle: 'hidden',
    ...(MAC ? { trafficLightPosition: { x: 20, y: 29 } } : { titleBarOverlay: { color: '#00000000', symbolColor: '#fff1c9', height: 44 } }),
    webPreferences: WEB,
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  guard(win);
  win.on('closed', () => { main = null; });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (input.key === 'F12' && !app.isPackaged) win.webContents.toggleDevTools();
  });
  win.loadURL(page('index.html'));
}

// ---------- Widget: ventana flotante que recuerda su lugar ----------
const SIZE = { width: 372, height: 206 };
const widgetFile = () => path.join(app.getPath('userData'), 'widget.json');
function widgetPrefs() { try { return { pinned: true, ...JSON.parse(fs.readFileSync(widgetFile(), 'utf8')) }; } catch { return { pinned: true }; } }
function savePrefs(change) { try { fs.writeFileSync(widgetFile(), JSON.stringify({ ...widgetPrefs(), ...change })); } catch { /* sin permiso de escritura: usa el lugar por defecto */ } }

function openWidget() {
  if (widget) return widget.focus();
  const prefs = widgetPrefs(), area = screen.getDisplayMatching(main ? main.getBounds() : { x: 0, y: 0, ...SIZE }).workArea;
  let spot = { x: area.x + area.width - SIZE.width - 20, y: area.y + area.height - SIZE.height - 20 };
  // Solo se respeta el lugar guardado si sigue dentro de alguna pantalla conectada.
  if (Number.isFinite(prefs.x) && Number.isFinite(prefs.y)) {
    const c = { x: prefs.x + SIZE.width / 2, y: prefs.y + SIZE.height / 2 };
    if (screen.getAllDisplays().some(({ workArea: a }) => c.x > a.x && c.x < a.x + a.width && c.y > a.y && c.y < a.y + a.height)) spot = { x: prefs.x, y: prefs.y };
  }
  const win = widget = new BrowserWindow({
    ...SIZE, ...spot, show: false, frame: false, transparent: true, hasShadow: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    skipTaskbar: true, alwaysOnTop: prefs.pinned, title: 'Noctellia', icon: path.join(__dirname, '..', 'build', 'icon.png'), webPreferences: WEB,
  });
  if (MAC) win.setVisibleOnAllWorkspaces(true, { skipTransformProcessType: true });
  guard(win);
  // La app grande se oculta recién cuando el widget está listo; oculta deja de dibujar y no gasta GPU.
  win.once('ready-to-show', () => { win.showInactive(); main?.hide(); });
  let timer; win.on('move', () => { clearTimeout(timer); timer = setTimeout(() => { if (!win.isDestroyed()) { const [x, y] = win.getPosition(); savePrefs({ x, y }); } }, 400); });
  let over = false; hoverTimer = setInterval(() => {
    const p = screen.getCursorScreenPoint(), b = win.getBounds(), on = p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height;
    if (on !== over) { over = on; win.webContents.send('widget:hover', on); }
  }, 200);
  win.on('closed', () => { clearInterval(hoverTimer); clearTimeout(timer); widget = null; if (main && !main.isVisible()) app.quit(); });
  win.loadURL(page('widget.html'));
}
function closeWidget() { showMain(); widget?.close(); }

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (widget) closeWidget(); else showMain(); });

app.whenReady().then(() => {
  // macOS necesita el menú para copiar, pegar y salir con el teclado.
  Menu.setApplicationMenu(MAC ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);
  protocol.handle('app', (req) => {
    const file = path.normalize(path.join(DIST, decodeURIComponent(new URL(req.url).pathname)));
    if (!file.startsWith(DIST + path.sep)) return new Response('No encontrado', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  ipcMain.handle('location:read', readLocation);
  ipcMain.handle('location:settings', () => shell.openExternal('ms-settings:privacy-location'));
  ipcMain.handle('widget:open', () => { openWidget(); });
  ipcMain.handle('widget:close', () => { closeWidget(); });
  ipcMain.handle('widget:pinned', () => widgetPrefs().pinned);
  ipcMain.handle('widget:pin', (_e, on) => { widget?.setAlwaysOnTop(on); savePrefs({ pinned: on }); return on; });
  ipcMain.handle('app:quit', () => { app.quit(); });
  createWindow();
  app.on('activate', () => { if (widget) closeWidget(); else showMain(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
