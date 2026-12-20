// `npm run dev:app`: the dev sandbox (`npm run dev`, apps/example on port 3000) in the desktop app's shell
// (`apps/desktop`, its `electron/dev.mjs --page`). The sandbox is started unless one already answers on its port;
// closing the shell stops what this started.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const ADDRESS = 'http://localhost:3000/'
/** How long the sandbox has to answer, the first start optimising its dependencies */
const WITHIN = 180_000

const answers = () =>
	fetch(ADDRESS).then(
		(response) => response.ok,
		() => false
	)

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
let dev
if (!(await answers())) {
	// (a group of its own, so that turbo and the Vite under it stop with it)
	dev = spawn(npm, ['run', 'dev'], { cwd: root, stdio: 'inherit', detached: process.platform !== 'win32', shell: process.platform === 'win32' })
	const until = Date.now() + WITHIN
	while (!(await answers())) {
		if (dev.exitCode !== null || Date.now() > until) {
			console.error(`The sandbox did not answer at ${ADDRESS}`)
			stopDev()
			process.exit(1)
		}
		await new Promise((resolve) => setTimeout(resolve, 500))
	}
}

function stopDev() {
	if (!dev || dev.exitCode !== null) return
	try {
		if (process.platform === 'win32') spawn('taskkill', ['/pid', String(dev.pid), '/t', '/f'])
		else process.kill(-dev.pid, 'SIGTERM')
	} catch {
		// gone already
	}
}

const shell = spawn(process.execPath, ['electron/dev.mjs', '--page', ADDRESS], { cwd: `${root}apps/desktop`, stdio: 'inherit' })
shell.on('exit', (code) => {
	stopDev()
	process.exit(code ?? 0)
})
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => shell.kill(signal))
