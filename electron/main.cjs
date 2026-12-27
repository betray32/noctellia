const { app, BrowserWindow, ipcMain, protocol, net, shell, Menu } = require('electron');
const { execFile } = require('node:child_process');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const DEV_URL = !app.isPackaged && process.env.NOCTELLIA_DEV_URL;
const DIST = path.join(__dirname, '..', 'dist');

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

function createWindow() {
  const win = new BrowserWindow({
    width: 1600, height: 980, minWidth: 960, minHeight: 640, show: false,
    title: 'Noctellia', backgroundColor: '#0e0b2b',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#fff1c9', height: 44 },
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => { if (!DEV_URL || e.url !== DEV_URL) e.preventDefault(); });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (input.key === 'F12' && !app.isPackaged) win.webContents.toggleDevTools();
  });
  win.loadURL(DEV_URL || 'app://noctellia/index.html');
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  protocol.handle('app', (req) => {
    const file = path.normalize(path.join(DIST, decodeURIComponent(new URL(req.url).pathname)));
    if (!file.startsWith(DIST + path.sep)) return new Response('No encontrado', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  ipcMain.handle('location:read', readLocation);
  ipcMain.handle('location:settings', () => shell.openExternal('ms-settings:privacy-location'));
  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
