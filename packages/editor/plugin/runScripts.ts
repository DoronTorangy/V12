/**
 * The project's scripts started and stopped from the editor's Run panel, by the dev server (E2E plan EDF5, decision 4):
 * `POST __editor/run` with `{ "script": "server" }`, `GET __editor/run`, `DELETE __editor/run?script=server`, and what they
 * print sent to the page over the dev server's socket.
 *
 * It starts processes, so it asks more than any other route of the plugin:
 * - It is the plugin's alone, in `configureServer`: `vite preview` and a build have none of it.
 * - Only a page of this dev server, on this machine: the connection comes from the machine itself, the `Host` says
 *   localhost (a site whose name was pointed at 127.0.0.1 says its own name), and a request that changes something
 *   carries the `Origin` of that same address. A web page open next to the editor can POST to localhost: its `Origin`
 *   is its own, and it is refused before its request is read.
 * - A script is run only by a name of the list the project wrote (`editorFiles({ run: [...] })`), and that name is taken
 *   from the list, not from the request. A request that says anything but the name is refused: no arguments go through.
 */
import { type ChildProcess, spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

/** The event of the page (`src/editor/projectEvents.ts` names the same): a script's new lines, or its new state */
export const RUN_EVENT = 'v12:run'

/**
 * Where a script of the Run panel is: never started (or ended with `code`), running, or on its way to stop
 *
 * @beta
 */
export type RunState = 'stopped' | 'running' | 'stopping'

/**
 * A script the project lets the editor run, as the dev server has it
 *
 * @beta
 */
export interface RunStatus {
	script: string
	/** What `package.json` says it runs. None where it has no such script */
	command?: string
	state: RunState
	/** How it last ended, where it ended by itself */
	code?: number | null
	/** Its last lines of output */
	lines: string[]
}

/** What the page is told: a script's state, with its new lines */
export interface RunEvent {
	script: string
	state?: RunState
	code?: number | null
	lines?: string[]
}

interface Refusal {
	status: number
	body: { error: string }
}

/** Letters, numbers and `:_.-`, not starting with a `-`: a name that is a name in any shell, never a flag */
const SCRIPT_NAME = /^[A-Za-z0-9][A-Za-z0-9:_.-]*$/
/** How many of a script's last lines are kept for a page that opens later */
const KEPT_LINES = 200
/** A line longer than this is cut */
const LONGEST_LINE = 2000
/** How long a script is given to stop before it is killed, in milliseconds */
const STOP_WAIT = 3000
/** How long after the scripts stopped a signal to the dev server is sent on, in milliseconds */
const RAISE_AGAIN = 200
/** The colours and cursor moves a script prints */
const TERMINAL_CODES = /\u001b\[[0-9;?]*[ -/]*[@-~]/g
const LOCAL_NAMES = new Set(['localhost', '127.0.0.1', '[::1]'])
/** A connection from this machine, as Node says its address */
const fromThisMachine = (address: string | undefined) => address !== undefined && /^(127\.|::1$|::ffff:127\.)/.test(address)

const refuse = (status: number, error: string): Refusal => ({ status, body: { error } })

/** Whether what comes after `/__editor/` asks for the scripts: `run`, and nothing under it */
export function isRunRequest(request: string): boolean {
	return new URL(request, 'http://editor').pathname === '/run'
}

/**
 * Why a request may not reach the scripts, or nothing where it may. Before anything of it is read
 *
 * @internal
 */
export function refusedRun(method: string, headers: Record<string, string | string[] | undefined>, address: string | undefined): Refusal | undefined {
	if (!fromThisMachine(address)) return refuse(403, 'Only this machine runs the project’s scripts')
	const host = typeof headers.host === 'string' ? headers.host.toLowerCase() : ''
	if (!LOCAL_NAMES.has(host.replace(/:\d+$/, ''))) return refuse(403, 'The project’s scripts are run at localhost alone')
	const origin = headers.origin
	const same = origin === `http://${host}` || origin === `https://${host}`
	if (origin !== undefined && !same) return refuse(403, 'Only the editor of this project runs its scripts')
	const site = headers['sec-fetch-site']
	if (site !== undefined && site !== 'same-origin' && !(site === 'none' && method === 'GET'))
		return refuse(403, 'Only the editor of this project runs its scripts')
	if (method === 'GET') return undefined
	// (a browser's POST and DELETE always say where they come from: what says nothing is not the editor)
	if (!same) return refuse(403, 'Only the editor of this project runs its scripts')
	return undefined
}

/** A script running: its process, and what ends with it */
interface Running {
	child: ChildProcess
	closed: Promise<void>
	stopping?: Promise<void>
}

/** What a process's group is sent, or its tree where there are no groups. A process gone by now is nothing to stop */
function signalTree(child: ChildProcess, signal: 'SIGTERM' | 'SIGKILL'): void {
	const { pid } = child
	if (pid === undefined) return
	if (process.platform === 'win32') {
		spawn('taskkill', ['/pid', String(pid), '/t', ...(signal === 'SIGKILL' ? ['/f'] : [])], { stdio: 'ignore', windowsHide: true }).on(
			'error',
			() => {}
		)
		return
	}
	try {
		process.kill(-pid, signal)
	} catch {
		// gone
	}
}

/** Whether any process of the script's group is still there. Where there are no groups, its first alone is known of */
function treeAlive(child: ChildProcess): boolean {
	const { pid } = child
	if (pid === undefined) return false
	if (process.platform === 'win32') return child.exitCode === null && child.signalCode === null
	try {
		process.kill(-pid, 0)
		return true
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === 'EPERM'
	}
}

const later = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Runs the scripts of a project that its list lets the editor run: one of each at a time, each in a process group of its
 * own, so that stopping `npm run` stops what it started. They stop with the dev server: as it closes, on a signal to it, as
 * its process exits. (A dev server killed with SIGKILL is told nothing, and leaves them running.)
 *
 * @internal
 */
export class ScriptRunner {
	private readonly running = new Map<string, Running>()
	private readonly lines = new Map<string, string[]>()
	private readonly ended = new Map<string, number | null>()
	private readonly root: string
	private readonly scripts: readonly string[]
	private readonly tell: (event: RunEvent) => void
	private readonly stopWait: number
	/** What was put on the process, while a script runs */
	private watchingProcess?: () => void

	constructor(options: { root: string; scripts: readonly string[]; tell: (event: RunEvent) => void; stopWait?: number }) {
		ScriptRunner.check(options.scripts)
		this.root = options.root
		this.scripts = options.scripts
		this.tell = options.tell
		this.stopWait = options.stopWait ?? STOP_WAIT
	}

	/** Throws on a list that names what is not a script's name */
	static check(scripts: readonly string[]): void {
		for (const script of scripts)
			if (!SCRIPT_NAME.test(script)) throw new Error(`editorFiles: run: "${script}" is not the name of a script of package.json`)
	}

	/** Answers `run`, once `refused` has let the request through */
	async answer(method: string, request: string, body: string): Promise<{ status: number; body: unknown }> {
		const params = [...new URL(request, 'http://editor').searchParams.keys()]
		if (method === 'GET') return { status: 200, body: { scripts: await this.status() } }
		if (method === 'POST') {
			if (params.length) return refuse(400, 'A script is run as the project wrote it: nothing goes with its name')
			let asked: unknown
			try {
				asked = JSON.parse(body)
			} catch {
				return refuse(400, 'Which script? { "script": "<name>" }')
			}
			if (typeof asked !== 'object' || asked === null || Array.isArray(asked) || Object.keys(asked).join() !== 'script')
				return refuse(400, 'A script is run as the project wrote it: { "script": "<name>" }, and nothing else')
			return this.start((asked as { script: unknown }).script)
		}
		if (method === 'DELETE') {
			if (params.join() !== 'script') return refuse(400, 'Which script? run?script=<name>, and nothing else')
			const script = this.allowed(new URL(request, 'http://editor').searchParams.get('script'))
			if (script === undefined) return refuse(403, 'That is not a script the project lets the editor run')
			await this.stop(script)
			return { status: 200, body: { scripts: await this.status() } }
		}
		return refuse(405, `The editor cannot ${method} the project’s scripts`)
	}

	/** The name of the list that is what was asked: what is run comes from the list, never from what was sent */
	private allowed(asked: unknown): string | undefined {
		return this.scripts.find((script) => script === asked)
	}

	private async packageScripts(): Promise<Record<string, string>> {
		try {
			const read = JSON.parse(await readFile(join(this.root, 'package.json'), 'utf8')) as { scripts?: Record<string, string> }
			return read.scripts ?? {}
		} catch {
			return {}
		}
	}

	/** The scripts of the list, each as it stands */
	async status(): Promise<RunStatus[]> {
		const written = await this.packageScripts()
		return this.scripts.map((script) => {
			const running = this.running.get(script)
			const ended = this.ended.get(script)
			return {
				script,
				...(Object.hasOwn(written, script) && { command: written[script] }),
				state: running ? (running.stopping ? 'stopping' : 'running') : 'stopped',
				...(ended !== undefined && { code: ended }),
				lines: this.lines.get(script) ?? []
			}
		})
	}

	private async start(asked: unknown): Promise<{ status: number; body: unknown }> {
		const script = this.allowed(asked)
		if (script === undefined) return refuse(403, 'That is not a script the project lets the editor run')
		if (this.running.has(script)) return refuse(409, `${script} is running already`)
		const written = await this.packageScripts()
		if (!Object.hasOwn(written, script)) return refuse(404, `The project’s package.json has no script "${script}"`)
		// (a look at the disk stood between: it may have been started meanwhile)
		if (this.running.has(script)) return refuse(409, `${script} is running already`)
		// as from a terminal: what the dev server set for itself is not the script's
		const env: NodeJS.ProcessEnv = { ...process.env, FORCE_COLOR: '0' }
		delete env.NODE_ENV
		const windows = process.platform === 'win32'
		// the name is one of the list's, of letters and numbers and `:_.-` (`check`): on Windows, npm is a batch file
		const child = spawn(windows ? 'npm.cmd' : 'npm', ['run', script], {
			cwd: this.root,
			env,
			stdio: ['ignore', 'pipe', 'pipe'],
			detached: !windows,
			shell: windows,
			windowsHide: true
		})
		this.lines.set(script, [])
		this.ended.delete(script)
		const closed = new Promise<void>((resolve) => {
			let done = false
			const end = (code: number | null) => {
				if (done) return
				done = true
				resolve()
				// (stopped, and maybe started again, by now: `stopping` said so)
				const mine = this.running.get(script)
				if (mine?.child !== child) return
				const stopped = mine.stopping !== undefined
				this.running.delete(script)
				if (!stopped) this.ended.set(script, code)
				if (!this.running.size) this.unwatchProcess()
				this.tell({ script, state: 'stopped', ...(!stopped && { code }) })
			}
			child.on('error', (error) => {
				this.take(script, `${error.message}\n`, () => {})
				end(null)
			})
			child.on('close', (code) => end(code))
		})
		this.running.set(script, { child, closed })
		this.watchProcess()
		for (const stream of [child.stdout, child.stderr]) {
			let rest = ''
			stream?.setEncoding('utf8')
			stream?.on('data', (chunk: string) => {
				rest = this.take(script, rest + chunk, (left) => left)
			})
			stream?.on('end', () => {
				if (rest) this.take(script, `${rest}\n`, () => {})
				rest = ''
			})
		}
		this.tell({ script, state: 'running' })
		return { status: 202, body: { scripts: await this.status() } }
	}

	/** Takes what a script printed: its whole lines are kept and sent, and what comes after the last goes back */
	private take<T>(script: string, text: string, left: (rest: string) => T): T {
		const parts = text.split(/\r?\n/)
		const rest = parts.pop() ?? ''
		const lines = parts.map((line) => line.replace(TERMINAL_CODES, '').slice(0, LONGEST_LINE)).filter((line) => line.trim())
		if (lines.length) {
			const kept = this.lines.get(script) ?? []
			kept.push(...lines)
			kept.splice(0, Math.max(0, kept.length - KEPT_LINES))
			this.lines.set(script, kept)
			this.tell({ script, lines: lines.slice(-KEPT_LINES) })
		}
		return left(rest)
	}

	/** Stops a script and all it started: asked first, killed after a while. Over when nothing of it is left */
	stop(script: string): Promise<void> {
		const running = this.running.get(script)
		if (!running) return Promise.resolve()
		return (running.stopping ??= this.stopping(script, running))
	}

	private async stopping(script: string, running: Running): Promise<void> {
		this.tell({ script, state: 'stopping' })
		signalTree(running.child, 'SIGTERM')
		const until = Date.now() + this.stopWait
		// (what it started may outlive `npm run`, and may have closed its output)
		while (treeAlive(running.child) && Date.now() < until) await later(25)
		if (treeAlive(running.child)) signalTree(running.child, 'SIGKILL')
		// (what is killed is gone at once, and its output with it. What holds its output open elsewhere does not hold this)
		await Promise.race([running.closed, later(1000)])
		running.child.stdout?.destroy()
		running.child.stderr?.destroy()
		if (this.running.get(script) === running) {
			this.running.delete(script)
			if (!this.running.size) this.unwatchProcess()
			this.tell({ script, state: 'stopped' })
		}
	}

	/** Stops every script. What the plugin calls as the dev server closes */
	async stopAll(): Promise<void> {
		await Promise.all([...this.running.keys()].map((script) => this.stop(script)))
		this.unwatchProcess()
	}

	/**
	 * While a script runs, the dev server's process ending ends it too. Its group is its own, so a Ctrl+C at the terminal
	 * does not reach it. The signal goes on as it would have, once the scripts are stopped
	 */
	private watchProcess(): void {
		if (this.watchingProcess) return
		const onExit = () => {
			for (const { child } of this.running.values()) signalTree(child, 'SIGKILL')
		}
		const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const
		const handlers = signals.map((signal) => {
			const handler = () => {
				// sent again once they are stopped, and this listener gone: what would have ended the process ends it, and a
				// listener that holds back while it is not the last one (`signal-exit`) goes on. A moment first, for one that
				// is closing the server by itself (Vite on SIGTERM)
				void this.stopAll().finally(() => setTimeout(() => process.kill(process.pid, signal), RAISE_AGAIN).unref())
			}
			process.once(signal, handler)
			return [signal, handler] as const
		})
		process.on('exit', onExit)
		this.watchingProcess = () => {
			process.off('exit', onExit)
			for (const [signal, handler] of handlers) process.off(signal, handler)
		}
	}

	private unwatchProcess(): void {
		this.watchingProcess?.()
		this.watchingProcess = undefined
	}
}
