import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import electron from 'electron';
const server = await createServer();
await server.listen();
const child = spawn(electron, ['.', ...process.argv.slice(2)], {
  stdio: 'inherit', env: { ...process.env, NOCTELLIA_DEV_URL: server.resolvedUrls.local[0] },
});
child.on('exit', async (code) => { await server.close(); process.exit(code ?? 0); });
