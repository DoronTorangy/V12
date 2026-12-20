/** What the page benchmarks (`benchPage.mjs`, `benchMemory.mjs`, `benchLoad.mjs`, `benchKept.mjs`, `benchDeterminism.mjs`) have in common: a server, a browser with the card, medians */
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

/** The value of `--name` on the command line, or the fallback */
export const arg = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`)
	return at < 0 ? fallback : process.argv[at + 1]
}

/** The example app, whose page `benchMemory` and `benchLoad` measure */
export const EXAMPLE = fileURLToPath(new URL('../../../apps/example', import.meta.url))

/**
 * Starts Vite (the dev server, or `preview` for the built page) of the example app on a port, and settles when it is
 * up. `kill()` stops Vite with `npx`: they are a group of their own, or Vite would keep the port after
 */
export async function serve(port, command = []) {
	const server = spawn('npx', ['vite', ...command, '--port', String(port), '--strictPort'], {
		cwd: EXAMPLE,
		stdio: ['ignore', 'pipe', 'pipe'],
		detached: true
	})
	server.kill = (signal = 'SIGTERM') => {
		try {
			process.kill(-server.pid, signal)
			return true
		} catch {
			return false
		}
	}
	await new Promise((resolve, reject) => {
		server.stdout.on('data', (data) => String(data).includes('Local') && resolve())
		server.on('exit', () => reject(new Error('the server did not start')))
	})
	return server
}

/** Chromium with WebGPU on the real card (Metal), as the page benchmarks measure with it */
export const launchBrowser = () =>
	chromium.launch({
		headless: true,
		args: [
			'--use-angle=metal',
			'--ignore-gpu-blocklist',
			'--enable-gpu',
			'--enable-precise-memory-info',
			'--enable-unsafe-webgpu',
			'--enable-webgpu-developer-features',
			'--enable-features=Vulkan,WebGPU'
		]
	})

/** The middle of the numbers: what other things the machine does move a single run a lot */
export const median = (list) => {
	const sorted = list.filter((value) => value !== undefined && !Number.isNaN(value)).sort((a, b) => a - b)
	return sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : undefined
}

/** The middle of each column over the rounds, as a table on the console and, with `--json`, in a file */
export function report(title, columns, runs, extra = {}) {
	const summary = Object.fromEntries(
		columns.map(([name, path]) => [name, median(runs.map((run) => path.split('.').reduce((at, key) => at?.[key], run)))])
	)
	console.log(`\n${title}, the middle of ${runs.length} rounds:`)
	for (const [name, , digits = 1] of columns)
		console.log(`  ${name.padEnd(28)} ${summary[name] === undefined ? '-' : Number(summary[name]).toFixed(digits)}`)
	return { summary, runs, ...extra }
}
