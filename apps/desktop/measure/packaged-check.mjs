// The packaged app (`npm run package`: `out/The Long Road.app`), opened as a player opens it, over the screen, and asked
// from outside by the browser's debug port: that its page is there and in the shell, over the screen, and that the
// start menu's Exit ends it. With `--play`, a campaign mission is started first and the window closed by the pause
// menu's Quit, and the autosave it makes is looked for among the app's files. In a data folder of its own
// (`V12_USER_DATA`), which it removes: the player's saves are not touched. macOS only. Kills only the process it started.
import { spawn } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('..', import.meta.url))
const binary = resolve(here, 'out/The Long Road.app/Contents/MacOS/Electron')
const port = Number(process.env.V12_DEBUG_PORT ?? 11701)
const play = process.argv.includes('--play')
const userData = mkdtempSync(join(tmpdir(), 'v12-packaged-check-'))
const startedAt = Date.now()
const child = spawn(binary, [`--remote-debugging-port=${port}`], {
	stdio: ['ignore', 'ignore', 'inherit'],
	env: { ...process.env, V12_USER_DATA: userData }
})
console.log(`started process ${child.pid}`)
const exited = new Promise((done) => child.once('exit', (code, signal) => done({ code, signal })))
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Waits for `test` to give something, asking every 100 ms, for no more than `seconds` */
async function until(what, test, seconds = 30) {
	for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(100)) {
		const found = await test()
		if (found) return found
	}
	throw new Error(`No ${what} within ${seconds} s`)
}

try {
	const target = await until('page', async () => {
		const list = await fetch(`http://127.0.0.1:${port}/json`).then(
			(response) => response.json(),
			() => []
		)
		return list.find((each) => each.type === 'page' && each.url.startsWith('app://'))
	})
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
	const buttons = () => evaluate(`[...document.querySelectorAll('button')].map((each) => each.textContent.trim()).filter(Boolean)`)
	const press = (label) =>
		evaluate(
			`(() => { const found = [...document.querySelectorAll('button')].find((each) => each.textContent.trim() === ${JSON.stringify(label)}); found?.click(); return !!found })()`
		)
	const menu = await until('Exit on the start menu', async () => ((await buttons()) ?? []).includes('Exit') && (await buttons()))
	const menuAt = Date.now() - startedAt
	const state = await evaluate(
		`(async () => ({ title: document.title, url: location.href, inShell: 'v12Shell' in window, over: await window.v12Shell.fullscreen(), inner: [innerWidth, innerHeight], screen: [screen.width, screen.height], node: typeof process, require: typeof require }))()`
	)
	let played
	if (play) {
		// the campaign's first mission, as a player starts it: its menu, then the mission
		await press('Campaign')
		const campaign = await until('the campaign menu', async () => {
			const each = (await buttons()) ?? []
			return !each.includes('Exit') && each.length > 0 && each
		})
		const mission = campaign.find((label) => label.startsWith('Begin with'))
		await press(mission)
		// its briefing
		await until('the briefing', async () => ((await buttons()) ?? []).includes('Begin'))
		await press('Begin')
		// the game being played, its intro talk over: its HUD's Menu button
		await until('the game being played', async () => ((await buttons()) ?? []).some((label) => label.startsWith('Menu')), 90)
		await sleep(2000)
		const before = Date.now()
		// the window closed, as the pause menu's Quit and Cmd+Q close it
		await evaluate(`window.v12Shell.close()`)
		const ended = await Promise.race([exited, sleep(10_000).then(() => 'still running 10 s after the close')])
		const saves = (() => {
			try {
				return readdirSync(join(userData, 'saves')).map((file) => JSON.parse(readFileSync(join(userData, 'saves', file), 'utf8')).name)
			} catch {
				return []
			}
		})()
		played = { campaign, mission, closedIn: Date.now() - before, ended, saves }
	} else {
		await sleep(1200)
		await press('Exit')
		played = { ended: await Promise.race([exited, sleep(8000).then(() => 'still running 8 s after Exit')]) }
	}
	const kept = (() => {
		try {
			return JSON.parse(readFileSync(join(userData, 'window.json'), 'utf8'))
		} catch {
			return undefined
		}
	})()
	console.log(JSON.stringify({ menuAt, buttons: menu, state, ...played, windowKept: kept, logs: readdirSync(userData) }, null, '\t'))
} finally {
	if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM')
	await exited
	rmSync(userData, { recursive: true, force: true })
}
