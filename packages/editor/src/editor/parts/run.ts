import { batch, createSignal } from 'solid-js'
import type { RunMessage } from '@v12-engine/client'
import { appBase, RUN_CHANNEL } from '@v12-engine/client/common'
import type { EditorClient } from '#editor/editor/EditorClient'
import { onRunEvent, type RunEvent } from '#editor/editor/projectEvents'
import type { RunScript } from '#editor/editor/project'

/**
 * What the run reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type RunHost = Pick<EditorClient, 'logs' | 'project' | 'say'>

/**
 * A web game opened from the editor (`EditorRun.openGame`), as it last said
 *
 * @beta
 */
export interface RunGame {
	/** The game's id, which its address and scene are told from */
	id: string
	/** The address it was opened at, where this editor opened it */
	url?: string
	/** `opening` until it first speaks; `alive`, speaking; `quiet` when it has said nothing for a while (a tab in the background may be slowed that much) */
	state: 'opening' | 'alive' | 'quiet'
	/** The scene it shows */
	scene?: string
	/** Frames a second, over its last second: 0 in a tab that is not drawn */
	fps?: number
	/** Its tab is not the one shown */
	hidden?: boolean
}

/** A game that has said nothing for this long is quiet, in milliseconds */
const QUIET_AFTER = 5000
/** How often the games are looked at, in milliseconds */
const LOOK_EVERY = 1000
/** How many lines of a script are kept here */
const KEPT_LINES = 200

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

/**
 * The project run from the editor (E2E plan EDF5, decision 4): the scripts its list lets the editor run
 * (`editorFiles({ run })`), started and stopped by the dev server, what they print (here, and in the Console); the web
 * game opened in a tab at a scene and a map, watched as it says how it goes (`watchRun`), and closed from here. What the
 * Run panel shows, in code
 *
 * A part of the editor, as it gives it (`editor.run`)
 *
 * @beta
 */
export class EditorRun {
	private readonly scriptsRead = createSignal<readonly RunScript[]>([])
	private readonly loadedYet = createSignal(false)
	private readonly gamesKnown = createSignal<readonly RunGame[]>([])
	private readonly windows = new Map<string, Window>()
	private readonly heard = new Map<string, number>()
	private channel?: BroadcastChannel
	private made = 0

	/** @internal */
	constructor(private readonly host: RunHost) {}

	/** The scripts the project lets the editor run, as they stand. A signal */
	scripts(): readonly RunScript[] {
		return this.scriptsRead[0]()
	}

	/** Whether `load` has answered once. A signal */
	loaded(): boolean {
		return this.loadedYet[0]()
	}

	/** The games opened and not closed. A signal */
	games(): readonly RunGame[] {
		return this.gamesKnown[0]()
	}

	/** Reads the scripts from the dev server again. What cannot be read is said */
	async load(): Promise<void> {
		const { project } = this.host
		const scripts = project.has() ? await project.runScripts().catch((error: unknown) => (this.host.say(message(error)), [])) : []
		batch(() => {
			this.scriptsRead[1](scripts)
			this.loadedYet[1](true)
		})
	}

	/** Starts a script of the list. Whether it started; why not is said */
	async start(script: string): Promise<boolean> {
		return this.ask(() => this.host.project.startScript(script))
	}

	/** Stops a script and all it started. Whether it could be asked; why not is said */
	async stop(script: string): Promise<boolean> {
		return this.ask(() => this.host.project.stopScript(script))
	}

	private async ask(work: () => Promise<RunScript[]>): Promise<boolean> {
		try {
			this.scriptsRead[1](await work())
			return true
		} catch (error) {
			this.host.say(message(error))
			return false
		}
	}

	/**
	 * Opens the web game in a tab of this browser, at a scene and a map where they are said, and watches it. The game
	 * started with `startApp` or `launch` on a page being developed says how it goes by itself. What was opened, or nothing
	 * where the browser would not open it (it blocks what no click asked for; why is said)
	 */
	openGame(where: { scene?: string; map?: string } = {}): RunGame | undefined {
		const id = `run-${Date.now().toString(36)}-${++this.made}`
		const url = new URL(appBase(), location.href)
		url.search = new URLSearchParams({ run: id, ...(where.scene && { scene: where.scene }), ...(where.map && { map: where.map }) }).toString()
		const opened = window.open(url.href, id)
		if (!opened) {
			this.host.say('The browser would not open the game’s tab: let this page open tabs')
			return undefined
		}
		this.windows.set(id, opened)
		this.heard.set(id, Date.now())
		const game: RunGame = { id, url: url.href, state: 'opening' }
		this.gamesKnown[1]((games) => [...games, game])
		return game
	}

	/** Closes a game opened from here: it is told to, and the tab closed where this page opened it. It leaves the list as it goes */
	closeGame(id: string): void {
		this.channel?.postMessage({ kind: 'close', id } satisfies RunMessage)
		this.windows.get(id)?.close()
	}

	private forget(id: string): void {
		this.windows.delete(id)
		this.heard.delete(id)
		this.gamesKnown[1]((games) => games.filter((game) => game.id !== id))
	}

	private hear(said: RunMessage): void {
		if (said.kind === 'gone') {
			// (a page loaded again goes, and comes back with its next beat)
			this.forget(said.id)
			return
		}
		if (said.kind !== 'beat') return
		this.heard.set(said.id, Date.now())
		const heard: RunGame = { id: said.id, state: 'alive', fps: said.fps, hidden: said.hidden, ...(said.scene !== undefined && { scene: said.scene }) }
		this.gamesKnown[1]((games) =>
			games.some((game) => game.id === said.id) ? games.map((game) => (game.id === said.id ? { ...game, ...heard } : game)) : [...games, heard]
		)
	}

	/** A game whose tab is closed goes; one that says nothing is quiet */
	private look(): void {
		for (const [id, opened] of this.windows) if (opened.closed) this.forget(id)
		const now = Date.now()
		const quiet = (game: RunGame) => now - (this.heard.get(game.id) ?? 0) > QUIET_AFTER
		if (this.games().some((game) => game.state !== 'quiet' && quiet(game)))
			this.gamesKnown[1]((games) => games.map((game) => (quiet(game) ? { ...game, state: 'quiet' } : game)))
	}

	private heardScript(event: RunEvent): void {
		const { script, state, code, lines } = event
		for (const line of lines ?? [])
			this.host.logs.sink({ level: 'info', category: 'run', message: `${script}: ${line}`, fields: { script }, time: Date.now() })
		if (state === 'stopped' && typeof code === 'number' && code !== 0)
			this.host.logs.sink({ level: 'warn', category: 'run', message: `${script} ended with code ${code}`, fields: { script }, time: Date.now() })
		const known = this.scripts().some((each) => each.script === script)
		if (!known) return void this.load()
		this.scriptsRead[1]((scripts) =>
			scripts.map((each) => {
				if (each.script !== script) return each
				const next: RunScript = { ...each, ...(state && { state }), ...(lines && { lines: [...each.lines, ...lines].slice(-KEPT_LINES) }) }
				if (state === 'running') delete next.code
				if (code !== undefined) next.code = code
				return next
			})
		)
	}

	/**
	 * Hears the dev server of the scripts and the channel of the games, whether the panel is open or not. What the editor
	 * calls as it starts; gives back what stops it. The game's tabs and the scripts stay as they are: they are not this page's
	 *
	 * @internal
	 */
	listen(): () => void {
		const stopScripts = onRunEvent((event) => this.heardScript(event))
		const channel = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel(RUN_CHANNEL)
		if (channel) channel.onmessage = (event: MessageEvent<RunMessage>) => this.hear(event.data)
		this.channel = channel
		const timer = setInterval(() => this.look(), LOOK_EVERY)
		return () => {
			stopScripts?.()
			channel?.close()
			this.channel = undefined
			clearInterval(timer)
		}
	}
}
