/**
 * The project's scripts run by the dev server (EDF5): what starts a process refuses what is not the editor of this
 * project on this machine, takes nothing from the request into the command, stops what it started, with the server too,
 * and is not there outside a dev server. Against real `npm run`, a real dev server and real processes, each stopped.
 */
import { type ChildProcess, spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createServer, preview, resolveConfig, type ViteDevServer } from 'vite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { editorFiles } from '../plugin/editorFiles'
import { isRunRequest, refusedRun, type RunEvent, ScriptRunner } from '../plugin/runScripts'

const posix = process.platform !== 'win32'
const vitePackage = resolve(import.meta.dirname, '../../../node_modules/vite/bin/vite.js')

/** A script that says its pid into a file, prints, and goes on until stopped. `stubborn` does not stop when asked */
const STUB = `
import { writeFileSync } from 'node:fs'
const name = process.argv[2]
writeFileSync(name + '.pid', String(process.pid))
writeFileSync(name + '.argv', JSON.stringify(process.argv.slice(3)))
if (process.argv[3] === 'stubborn') process.on('SIGTERM', () => {})
console.log('\\u001b[32mstarted\\u001b[0m ' + name)
console.error('on stderr')
setInterval(() => {}, 1000)
`

let root = ''
const started: number[] = []
beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), 'vg-run-'))
	await writeFile(join(root, 'stub.mjs'), STUB)
	await writeFile(join(root, 'index.html'), '<!doctype html><title>x</title>')
	await writeFile(
		join(root, 'package.json'),
		JSON.stringify({
			scripts: {
				good: 'node stub.mjs good',
				stubborn: 'node stub.mjs stubborn stubborn',
				quick: 'node -e "console.log(1);process.exit(3)"',
				// on no list
				other: 'node stub.mjs other'
			}
		})
	)
})
afterEach(async () => {
	for (const pid of started.splice(0)) {
		try {
			process.kill(pid, 'SIGKILL')
		} catch {
			// gone, as it should be
		}
	}
	await rm(root, { recursive: true, force: true })
})

const alive = (pid: number) => {
	try {
		process.kill(pid, 0)
		return true
	} catch {
		return false
	}
}
async function until(what: () => boolean, ms = 20_000): Promise<void> {
	const end = Date.now() + ms
	while (!what()) {
		if (Date.now() > end) throw new Error(`never: ${what}`)
		await new Promise((done) => setTimeout(done, 25))
	}
}
const pidOf = (name: string) => {
	const pid = Number(readFileSync(join(root, `${name}.pid`), 'utf8'))
	started.push(pid)
	return pid
}
/** Whether a script was started at all, by what the stub leaves */
const nothingRan = async () => expect((await readdir(root)).filter((file) => file.endsWith('.pid'))).toEqual([])

const SAME = { host: 'localhost:5000', origin: 'http://localhost:5000', 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' }
const HERE = '127.0.0.1'

describe('who may ask', () => {
	it('lets the editor of this project, at localhost, on this machine', () => {
		expect(refusedRun('POST', SAME, HERE)).toBeUndefined()
		expect(refusedRun('POST', { host: '127.0.0.1:5000', origin: 'http://127.0.0.1:5000' }, '::ffff:127.0.0.1')).toBeUndefined()
		expect(refusedRun('DELETE', { host: '[::1]:5000', origin: 'http://[::1]:5000' }, '::1')).toBeUndefined()
		expect(refusedRun('GET', { host: 'localhost:5000' }, HERE)).toBeUndefined()
	})

	it.each([
		['a page of another site', 'POST', { ...SAME, origin: 'https://evil.example' }, HERE],
		['a page of another port of this machine', 'POST', { ...SAME, origin: 'http://localhost:6000' }, HERE],
		['127.0.0.1 for localhost', 'POST', { ...SAME, origin: 'http://127.0.0.1:5000' }, HERE],
		['a sandboxed page or a file (Origin: null)', 'POST', { ...SAME, origin: 'null' }, HERE],
		['a request that says no Origin', 'POST', { host: 'localhost:5000' }, HERE],
		['a stop that says no Origin', 'DELETE', { host: 'localhost:5000' }, HERE],
		['a site whose name was pointed at this machine', 'POST', { host: 'evil.example:5000', origin: 'http://evil.example:5000' }, HERE],
		['a name under localhost that is not it', 'POST', { host: 'localhost.evil.example:5000', origin: 'http://localhost.evil.example:5000' }, HERE],
		['no Host', 'POST', { origin: 'http://localhost:5000' }, HERE],
		['a browser that says it is from another site', 'POST', { ...SAME, 'sec-fetch-site': 'cross-site' }, HERE],
		['a browser that says it is from the same site, another page', 'POST', { ...SAME, 'sec-fetch-site': 'same-site' }, HERE],
		['another machine, calling itself localhost', 'POST', SAME, '192.168.1.20'],
		['another machine, at ::ffff', 'POST', SAME, '::ffff:192.168.1.20'],
		['no address', 'POST', SAME, undefined],
		['a look from another site', 'GET', { host: 'localhost:5000', origin: 'https://evil.example' }, HERE],
		['a look by a script tag of another site', 'GET', { host: 'localhost:5000', 'sec-fetch-site': 'cross-site' }, HERE],
		['a look through another name', 'GET', { host: 'evil.example:5000' }, HERE],
		['a look from another machine', 'GET', { host: 'localhost:5000' }, '10.0.0.3']
	] as const)('refuses %s', (_, method, headers, address) => {
		expect(refusedRun(method, headers, address)?.status).toBe(403)
	})

	it('knows the route by its path alone', () => {
		expect(isRunRequest('run')).toBe(true)
		expect(isRunRequest('run?script=x')).toBe(true)
		expect(isRunRequest('./run')).toBe(true)
		expect(isRunRequest('run/')).toBe(false)
		expect(isRunRequest('runs')).toBe(false)
	})
})

describe('what is run', () => {
	const events: RunEvent[] = []
	const runner = (scripts: readonly string[] = ['good', 'stubborn', 'quick', 'absent'], stopWait = 400) => {
		events.length = 0
		return new ScriptRunner({ root, scripts, stopWait, tell: (event) => void events.push(event) })
	}
	const post = (run: ScriptRunner, body: unknown, query = '') =>
		run.answer('POST', `run${query}`, typeof body === 'string' ? body : JSON.stringify(body))

	it('takes nothing but the name of a script on the list', async () => {
		const run = runner()
		for (const body of [
			{ script: 'other' }, // in package.json, not on the list
			{ script: 'good --evil' },
			{ script: 'good; touch evil' },
			{ script: '../good' },
			{ script: 'constructor' },
			{ script: ['good'] },
			{ script: 1 }
		])
			expect((await post(run, body)).status, JSON.stringify(body)).toBe(403)
		for (const body of [
			{ script: 'good', args: ['--evil'] },
			{ script: 'good', cwd: '/' },
			{ script: 'good', env: { NODE_OPTIONS: '--require evil' } },
			{},
			['good'],
			null,
			'not json'
		])
			expect((await post(run, body)).status, JSON.stringify(body)).toBe(400)
		expect((await post(run, { script: 'good' }, '?args=--evil')).status).toBe(400)
		expect((await post(run, { script: 'good' }, '?script=other')).status).toBe(400)
		expect((await run.answer('DELETE', 'run?script=other', '')).status).toBe(403)
		expect((await run.answer('DELETE', 'run?script=good&force=1', '')).status).toBe(400)
		expect((await run.answer('PUT', 'run', '')).status).toBe(405)
		expect((await post(run, { script: 'absent' })).status).toBe(404)
		await nothingRan()
	})

	it('will not have on its list what is not a name', () => {
		for (const name of ['--flag', 'good; rm -rf /', 'a b', '', '$(x)', 'a&b']) expect(() => runner([name]), name).toThrow(/not the name/)
		expect(() => editorFiles({ run: ['-x'] })).toThrow(/not the name/)
		expect(() => runner(['dev', 'server:rooms', 'app_2', 'a.b'])).not.toThrow()
	})

	it('runs a script with nothing added to it, sends what it prints without colours, and stops it and what it started', async () => {
		const run = runner()
		const { status } = await post(run, { script: 'good' })
		expect(status).toBe(202)
		await until(() => existsSync(join(root, 'good.argv')))
		const pid = pidOf('good')
		// nothing went into the command: `node stub.mjs good`, and no argument after
		await until(() => readFileSync(join(root, 'good.argv'), 'utf8') === '[]')
		await until(() => events.some((event) => event.lines?.includes('started good')))
		await until(() => events.some((event) => event.lines?.includes('on stderr')))
		expect(events[0]).toEqual({ script: 'good', state: 'running' })
		const [good] = await run.status()
		expect(good).toMatchObject({ script: 'good', command: 'node stub.mjs good', state: 'running' })
		expect(good.lines).toContain('started good')
		// one at a time
		expect((await post(run, { script: 'good' })).status).toBe(409)
		await run.answer('DELETE', 'run?script=good', '')
		await until(() => !alive(pid), 3000)
		expect((await run.status())[0].state).toBe('stopped')
		expect(events.at(-1)).toEqual({ script: 'good', state: 'stopped' })
	})

	it('kills what does not stop when asked', async () => {
		const run = runner()
		await post(run, { script: 'stubborn' })
		await until(() => existsSync(join(root, 'stubborn.pid')))
		const pid = pidOf('stubborn')
		await new Promise((done) => setTimeout(done, 300))
		expect(alive(pid)).toBe(true)
		await run.stop('stubborn')
		await until(() => !alive(pid), 3000)
	})

	it('says how a script ended by itself', async () => {
		const run = runner()
		await post(run, { script: 'quick' })
		await until(() => events.some((event) => event.state === 'stopped'))
		expect(events.at(-1)).toEqual({ script: 'quick', state: 'stopped', code: 3 })
		expect((await run.status()).find((each) => each.script === 'quick')).toMatchObject({
			state: 'stopped',
			code: 3,
			lines: expect.arrayContaining(['1'])
		})
	})

	it('leaves nothing on the process once nothing runs', async () => {
		const before = process.listenerCount('SIGINT')
		const run = runner()
		await post(run, { script: 'good' })
		expect(process.listenerCount('SIGINT')).toBe(before + 1)
		await until(() => existsSync(join(root, 'good.pid')))
		pidOf('good')
		await run.stopAll()
		expect(process.listenerCount('SIGINT')).toBe(before)
	})
})

/** A request as a browser or anything else may send it: nothing added to it */
function send(
	port: number,
	method: string,
	path: string,
	headers: Record<string, string>,
	body = ''
): Promise<{ status: number; text: string; allows?: string }> {
	return new Promise((done, failed) => {
		const req = httpRequest({ host: '127.0.0.1', port, method, path, headers }, (res) => {
			let text = ''
			res.setEncoding('utf8')
			res.on('data', (chunk: string) => (text += chunk))
			res.on('end', () => done({ status: res.statusCode ?? 0, text, allows: res.headers['access-control-allow-origin'] }))
		})
		req.on('error', failed)
		req.end(body)
	})
}

describe('on a real dev server', () => {
	let server: ViteDevServer | undefined
	afterEach(async () => {
		await server?.close()
		server = undefined
	})
	const up = async (run: string[] = ['good']) => {
		server = await createServer({
			root,
			configFile: false,
			logLevel: 'silent',
			plugins: [editorFiles({ run })],
			server: { port: 0, host: '127.0.0.1', watch: null, hmr: false },
			optimizeDeps: { noDiscovery: true, include: [] }
		})
		await server.listen()
		const { port } = server.httpServer!.address() as { port: number }
		const own = { host: `localhost:${port}`, origin: `http://localhost:${port}`, 'content-type': 'application/json' }
		return { port, own }
	}

	it('refuses, before anything runs, a POST from another origin, another host, or with arguments', async () => {
		const { port, own } = await up()
		const body = JSON.stringify({ script: 'good' })
		const asks: [string, Record<string, string>, string, string, number][] = [
			['another site', { ...own, origin: 'https://evil.example' }, 'run', body, 403],
			['Origin: null', { ...own, origin: 'null' }, 'run', body, 403],
			['no Origin', { host: own.host, 'content-type': 'application/json' }, 'run', body, 403],
			[
				'a name pointed here',
				{ host: `evil.example:${port}`, origin: `http://evil.example:${port}`, 'content-type': 'application/json' },
				'run',
				body,
				403
			],
			['a form of another site', { host: own.host, origin: 'https://evil.example', 'content-type': 'text/plain' }, 'run', body, 403],
			['a page of another port', { ...own, origin: 'http://localhost:1' }, 'run', body, 403],
			['arguments in the body', own, 'run', JSON.stringify({ script: 'good', args: ['--evil'] }), 400],
			['arguments in the address', own, 'run?args=--evil', body, 400],
			['one not on the list', own, 'run', JSON.stringify({ script: 'other' }), 403]
		]
		for (const [what, headers, path, sent, status] of asks) {
			expect((await send(port, 'POST', `/__editor/${path}`, headers, sent)).status, what).toBe(status)
		}
		// a preflight of another site is not let through either (the dev server answers it, allowing nothing)
		const preflight = await send(port, 'OPTIONS', '/__editor/run', {
			host: own.host,
			origin: 'https://evil.example',
			'access-control-request-method': 'POST'
		})
		expect(preflight.allows).toBeUndefined()
		await nothingRan()
		// and what is asked by the editor itself runs, and stops
		expect((await send(port, 'POST', '/__editor/run', own, body)).status).toBe(202)
		await until(() => existsSync(join(root, 'good.pid')))
		const pid = pidOf('good')
		expect((await send(port, 'DELETE', '/__editor/run?script=good', { ...own, origin: 'https://evil.example' })).status).toBe(403)
		expect(alive(pid)).toBe(true)
		expect((await send(port, 'DELETE', '/__editor/run?script=good', own)).status).toBe(200)
		await until(() => !alive(pid), 3000)
	})

	it('runs nothing where the project lists nothing', async () => {
		const { port, own } = await up([])
		expect(JSON.parse((await send(port, 'GET', '/__editor/run', { host: own.host })).text)).toEqual({ scripts: [] })
		expect((await send(port, 'POST', '/__editor/run', own, JSON.stringify({ script: 'good' }))).status).toBe(403)
		await nothingRan()
	})

	it('stops what it started as the server closes', async () => {
		const { port, own } = await up()
		await send(port, 'POST', '/__editor/run', own, JSON.stringify({ script: 'good' }))
		await until(() => existsSync(join(root, 'good.pid')))
		const pid = pidOf('good')
		expect(alive(pid)).toBe(true)
		await server!.close()
		server = undefined
		expect(alive(pid)).toBe(false)
	})
})

describe('outside a dev server', () => {
	it('is not in a build', async () => {
		const config = await resolveConfig({ root, configFile: false, logLevel: 'silent', plugins: [editorFiles({ run: ['good'] })] }, 'build')
		expect(config.plugins.some((plugin) => plugin.name === 'editor-files')).toBe(false)
	})

	it('is not on `vite preview`', async () => {
		await mkdir(join(root, 'dist'))
		await writeFile(join(root, 'dist/index.html'), '<!doctype html><title>built</title>')
		const server = await preview({
			root,
			configFile: false,
			logLevel: 'silent',
			plugins: [editorFiles({ run: ['good'] })],
			preview: { port: 0, host: '127.0.0.1' }
		})
		try {
			const { port } = server.httpServer.address() as { port: number }
			const own = { host: `localhost:${port}`, origin: `http://localhost:${port}`, 'content-type': 'application/json' }
			const post = await send(port, 'POST', '/__editor/run', own, JSON.stringify({ script: 'good' }))
			expect(post.status).not.toBe(202)
			expect(post.text).not.toContain('scripts')
			expect((await send(port, 'GET', '/__editor/run', own)).text).not.toContain('scripts')
			await new Promise((done) => setTimeout(done, 200))
			await nothingRan()
		} finally {
			await server.close()
		}
	})
})

describe.runIf(posix)('as the dev server’s process ends', () => {
	let vite: ChildProcess | undefined
	afterEach(() => {
		vite?.kill('SIGKILL')
		vite = undefined
	})

	it.each(['SIGTERM', 'SIGINT', 'SIGHUP'] as const)(
		'%s stops the scripts, and the server ends',
		async (signal) => {
			const plugin = resolve(import.meta.dirname, '../plugin/editorFiles.ts')
			await writeFile(
				join(root, 'vite.config.mjs'),
				`import { editorFiles } from ${JSON.stringify(plugin)}\nexport default { plugins: [editorFiles({ run: ['good'] })], optimizeDeps: { noDiscovery: true, include: [] } }\n`
			)
			// (a config that imports TypeScript is read as Vite reads a project's: bundled)
			await writeFile(join(root, 'vite.config.ts'), readFileSync(join(root, 'vite.config.mjs'), 'utf8'))
			await rm(join(root, 'vite.config.mjs'))
			vite = spawn(process.execPath, [vitePackage, '--port', '0', '--host', '127.0.0.1', '--strictPort=false'], {
				cwd: root,
				stdio: ['pipe', 'pipe', 'pipe']
			})
			let said = ''
			vite.stdout?.on('data', (chunk: Buffer) => (said += chunk.toString().replace(/\u001b\[[0-9;]*m/g, '')))
			vite.stderr?.on('data', (chunk: Buffer) => (said += chunk.toString()))
			await until(() => /http:\/\/127\.0\.0\.1:\d+/.test(said), 60_000)
			const port = Number(/http:\/\/127\.0\.0\.1:(\d+)/.exec(said)![1])
			const own = { host: `localhost:${port}`, origin: `http://localhost:${port}`, 'content-type': 'application/json' }
			expect((await send(port, 'POST', '/__editor/run', own, JSON.stringify({ script: 'good' }))).status).toBe(202)
			await until(() => existsSync(join(root, 'good.pid')))
			const pid = pidOf('good')
			const ended = new Promise<void>((done) => vite!.once('exit', () => done()))
			vite.kill(signal)
			await ended
			await until(() => !alive(pid), 3000)
		},
		90_000
	)
})
