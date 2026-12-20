/**
 * A project made with `--desktop`, past its page: its app packaged (`npm run package`, Electron fetched as it is first
 * asked for), and, where there is a screen to open it on (macOS, Windows, a Linux with `DISPLAY`), the packaged app
 * started as a player starts it, in a data folder of its own: its page there and in the shell, and closed by the page as
 * its Exit closes it. Only the process this started is stopped, by its id, should it not close
 */
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** The packaged app's executable, by the system's way of packaging (`electron/package.mjs`) */
function executableOf(where, name) {
	if (process.platform === 'darwin') return join(where, 'out', `${name}.app`, 'Contents/MacOS/Electron')
	const folder = join(where, 'out', `${name}-${process.platform}-${process.arch}`)
	return join(folder, process.platform === 'win32' ? `${name}.exe` : name)
}

/** Packages the project's app, and starts it where it can be: what it read of the page, or why it was not started */
export async function packageAndStart(where) {
	execFileSync('npm', ['run', 'package', '--silent'], { cwd: where, stdio: 'inherit', shell: process.platform === 'win32' })
	const { NAME } = await import(pathToFileURL(join(where, 'electron/config.mjs')).href)
	const executable = executableOf(where, NAME)
	if (!existsSync(executable)) throw new Error(`npm run package made no ${executable}`)
	if (process.platform === 'linux' && !process.env.DISPLAY) return { packaged: executable, started: 'not started: no screen (DISPLAY)' }

	const userData = mkdtempSync(join(tmpdir(), 'v12-desktop-start-'))
	const startedAt = Date.now()
	const child = spawn(executable, ['--remote-debugging-port=0'], {
		stdio: ['ignore', 'ignore', 'pipe'],
		env: { ...process.env, V12_USER_DATA: userData }
	})
	const exited = new Promise((done) => child.once('exit', (code, signal) => done({ code, signal })))
	try {
		const port = await new Promise((resolve, reject) => {
			let said = ''
			child.stderr.on('data', (chunk) => {
				said += chunk
				const found = /DevTools listening on ws:\/\/[\d.]+:(\d+)\//.exec(said)
				if (found) resolve(found[1])
			})
			child.once('exit', (code) => reject(new Error(`the app stopped (${code}) before it was asked anything: ${said}`)))
			setTimeout(() => reject(new Error(`the app gave no debug port within 30 s: ${said}`)), 30_000)
		})
		let target
		for (const end = Date.now() + 30_000; !target; await sleep(100)) {
			if (Date.now() > end) throw new Error('the app showed no page within 30 s')
			const list = await fetch(`http://127.0.0.1:${port}/json`).then(
				(response) => response.json(),
				() => []
			)
			target = list.find((each) => each.type === 'page' && each.url.startsWith('app://'))
		}
		const socket = new WebSocket(target.webSocketDebuggerUrl)
		await new Promise((open) => socket.addEventListener('open', open, { once: true }))
		let id = 0
		const evaluate = (expression) =>
			new Promise((answered) => {
				const asked = ++id
				const heard = (event) => {
					const message = JSON.parse(event.data)
					if (message.id !== asked) return
					socket.removeEventListener('message', heard)
					answered(message.result?.result?.value)
				}
				socket.addEventListener('message', heard)
				socket.send(JSON.stringify({ id: asked, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }))
			})
		// the start screen, with its Exit: the page is the game's, and knows it is in the shell
		let buttons = []
		for (const end = Date.now() + 60_000; !buttons.includes('Exit'); await sleep(100)) {
			if (Date.now() > end) throw new Error(`no Exit on the start screen within 60 s: ${buttons}`)
			buttons = (await evaluate(`[...document.querySelectorAll('button')].map((each) => each.textContent.trim())`)) ?? []
		}
		const page = await evaluate(
			`(async () => ({ title: document.title, inShell: 'v12Shell' in window, over: await window.v12Shell.fullscreen(), node: typeof process }))()`
		)
		if (!page.inShell || page.node !== 'undefined') throw new Error(`the page is not the shell's as it should be: ${JSON.stringify(page)}`)
		const menuIn = Date.now() - startedAt
		await evaluate(`[...document.querySelectorAll('button')].find((each) => each.textContent.trim() === 'Exit').click()`)
		const ended = await Promise.race([exited, sleep(10_000).then(() => undefined)])
		if (!ended) throw new Error('the app was still running 10 s after its Exit')
		return { packaged: executable, started: { pid: child.pid, menuIn, page, ended } }
	} finally {
		if (child.exitCode === null && child.signalCode === null) process.kill(child.pid, 'SIGTERM')
		await exited
		rmSync(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
	}
}
