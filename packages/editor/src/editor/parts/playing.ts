import { type CellLayerDef, cellLayerValues, cloneMap, type PlayerId, type Replay, startingTerrain, withoutEditor, type WorldSave } from '@v12-engine/engine'
import { cellStylesCommand } from '@v12-engine/engine/debug'
import { LocalSession } from '@v12-engine/engine'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { EditorOptions, MapBeingEdited } from '#editor/editor/options'
import {
	freeName,
	isTestPointPath,
	momentName,
	momentWords,
	type PlayTo,
	playToHolds,
	playToWords,
	readTestPoint,
	testPointBytes,
	testPointName,
	testPointOf,
	testPointPath,
	testPointProblem,
	testPointsIn
} from '#editor/editor/testPoints'
import { mapPushCommands, objectsById, type PushedMap } from '#editor/editor/mapPush'
import { isReplayPath, readReplayFile, replayBytes, replayName, replayPath, replaysIn } from '#editor/editor/mapReplays'

/** Milliseconds of every frame Play to runs the game on for: the rest is the frame's, to draw where it has come to */
const PLAY_TO_SLICE = 40
/** The most Play to runs before it gives up: an hour of the game */
const PLAY_TO_MOST = 60 * 60

/** The values of a layer of cells (its styles) as text: what tells a push that they changed */
const stylesText = (def: CellLayerDef) => JSON.stringify(cellLayerValues(def))

/** The next frame of the page, or a moment later where there are none (tests, a page out of sight) */
const nextFrame = (): Promise<void> =>
	new Promise((done) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => done()) : setTimeout(done, 0)))

/**
 * What the plays part reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type PlayingHost = Pick<
	EditorClient,
	| 'camera'
	| 'changes'
	| 'checks'
	| 'data'
	| 'doc'
	| 'drawing'
	| 'engine'
	| 'frame'
	| 'keys'
	| 'framing'
	| 'map'
	| 'mapFiles'
	| 'mapId'
	| 'options'
	| 'pack'
	| 'played'
	| 'problems'
	| 'registry'
	| 'resize'
	| 'say'
	| 'scenes'
	| 'shell'
	| 'styles'
>

/**
 * Playing the map: here, over the editor (paused, stepped, stopped), or in a scene of its own.
 *
 * A part of the editor, as it gives it (`editor.plays`)
 *
 * @beta
 */
export class EditorPlaying {
	/** Whether the editor stopped drawing for a game played over it */
	paused = false
	/** How fast the game played here went before it was paused */
	private playPace = 1
	/** What Play to runs the game on to while it does, and how far it has come: what the Cheats panel shows */
	playingTo?: { until: PlayTo; seconds: number }
	/** Whether Play to was asked to stop */
	private playToStopped = false
	/**
	 * Whether what is changed of the map while it is played here goes into the game too (`pushEdits`, EQ10): what is
	 * placed, moved and taken away, the ground. On unless turned off (Play › Push map edits into the game)
	 */
	pushingEdits = true
	/** Whether the map is shown while it is played here, to be edited (`showMap`): the game plays on out of sight */
	mapShown = false
	/** The map as the game played here was last given it (`pushEdits`), and the seat it was given to */
	private pushed?: PushedMap & { terrainVersion: number; local: LocalSession }
	/**
	 * The styles of each layer of cells as the game played here was last given them (`pushStyles`), by layer, as text:
	 * what a push compares with, and the game they were given to
	 */
	private pushedStyles?: { game: object; layers: Map<string, string> }

	/** @internal */
	constructor(private readonly host: PlayingHost) {}

	/** Opens another scene of the app (`EditorOptions.goTo`): nothing, in an editor that is no scene of one */
	private get goTo(): NonNullable<EditorOptions['goTo']> {
		return this.host.options.goTo ?? (() => {})
	}

	/** Stops drawing and listening while a game is played over the editor (`playHere`): it is left just as it was */
	pause(): void {
		this.host.engine.stopRenderLoop()
		this.paused = true
		// nothing of the game's keys or clicks reaches it, and its sounds wait: it is left just as it was
		this.host.camera.enabled = false
		this.host.keys.release()
		this.host.drawing.sounds?.hold(true)
	}

	/** Draws and listens again, after a game played over it */
	resume(): void {
		if (!this.paused) return
		this.paused = false
		this.host.camera.enabled = true
		this.host.drawing.sounds?.hold(false)
		this.host.engine.runRenderLoop(() => this.host.frame())
		this.host.resize()
	}

	/**
	 * What a game of this map played over the editor needs (`MapBeingEdited`): the map as it is now, without
	 * saving it, its files, who plays, the view where the editor's camera looks, and whether all is seen
	 */
	playHere(options: { player?: PlayerId; reveal?: boolean } = {}): MapBeingEdited | undefined {
		this.host.checks.checked = undefined
		const error = this.host.problems.find((problem) => problem.error)
		if (error) {
			this.host.say(error.message)
			if (error.at) this.host.framing.focusOn(error.at)
			return undefined
		}
		const data = this.host.data.asData()
		// (its test points and replays are the editor's, not files the game reads)
		const pack = Object.fromEntries(Object.entries(this.host.pack).filter(([path]) => !isTestPointPath(path) && !isReplayPath(path)))
		return {
			// (what the editor keeps of its own with the map, hidden things and groups, is no game's)
			map: withoutEditor(cloneMap(this.host.map)),
			pack,
			...(Object.keys(data).length && { data }),
			...options,
			lookAt: { ...this.host.camera.focus }
		}
	}

	/** Where Play here is: no game, one being made, one running, one paused */
	get playState(): 'stopped' | 'starting' | 'running' | 'paused' {
		if (!this.host.played) return this.paused ? 'starting' : 'stopped'
		const local = this.host.played.session instanceof LocalSession ? this.host.played.session : undefined
		return local?.speed === 0 ? 'paused' : 'running'
	}

	/** Plays the map here, or, while it is played, stops it: the bar's ▶ and ■, Ctrl+P */
	playOrStop(): void {
		if (this.playState === 'stopped') this.host.shell.playHere?.()
		else this.host.shell.stop?.()
	}

	/**
	 * Pauses the game played here, or lets it go on (`paused` says which, the other of now when left out): Ctrl+Shift+P.
	 * For a game played in the page; one played elsewhere goes at its server's pace
	 */
	pausePlay(paused?: boolean): void {
		const local = this.host.played?.session instanceof LocalSession ? this.host.played.session : undefined
		if (!local) return
		const now = local.speed === 0
		const want = paused ?? !now
		if (want === now) return
		if (want) {
			this.playPace = local.speed
			local.speed = 0
		} else local.speed = this.playPace || 1
		this.host.changes.mark('play')
	}

	/** Moves the game played here on by a tick (or `ticks`), paused first: Ctrl+Alt+P */
	stepPlay(ticks = 1): void {
		const local = this.host.played?.session instanceof LocalSession ? this.host.played.session : undefined
		if (!local) return
		this.pausePlay(true)
		local.advance(ticks)
		this.host.changes.mark('play')
	}

	/**
	 * The map as it is now is what the game played here is pushed from, from here on (`pushEdits`): as a game starts
	 * here, its world made of the map as it is, or loaded from a test point (what stood on the map before is not followed
	 * then: only what is placed after)
	 */
	followEdits(): void {
		const local = this.local
		this.pushed = local && {
			objects: objectsById(this.host.map.objects),
			ground: startingTerrain(this.host.map, this.host.registry.module ?? this.host.options.rules),
			terrainVersion: this.host.doc.terrainVersion,
			local
		}
		// the styles as the game has them: its world's, in this page; else as the editor has them now
		const game = this.host.played
		this.pushedStyles = game && {
			game,
			layers: new Map((local ? local.world.registry.cellLayers : this.host.styles.layers()).map((def) => [def.id, stylesText(def)]))
		}
		// what was written for every map since the game's module read its data, or set while it was being made
		this.pushStyles()
	}

	/**
	 * Pushes the styles of the game's layers of grass and bushes, as the editor has them now, into the game played here
	 * (`debug.cellStyles`): what a style is to the rules (whether it hides, burns, slows), its name and colour, set in
	 * the Terrain panel for this map or every map, taken by the game at once. A layer whose styles did not change since
	 * the last push is not sent. Done as each step of the history is made, whether map edits are pushed or not (as the
	 * Data panel's changes are), for a game that may use the debug tools. Gives back how many layers were sent
	 */
	pushStyles(): number {
		const game = this.host.played
		const pushed = this.pushedStyles
		if (!game || !pushed || pushed.game !== game || this.host.doc.history.open) return 0
		// (a game made without its debug tools takes none)
		if (!game.debugTools?.allowed || !game.state?.debug) return 0
		let sent = 0
		for (const def of this.host.styles.layers()) {
			const text = stylesText(def)
			if (pushed.layers.get(def.id) === text) continue
			game.session.send(cellStylesCommand.make({ layer: def.id, values: cellLayerValues(def).map((each) => structuredClone(each)) }))
			pushed.layers.set(def.id, text)
			sent++
		}
		return sent
	}

	/**
	 * Pushes what was changed of the map since the last push into the game played here, without stopping it (EQ10): a
	 * thing placed is put down as the map has it, one moved is moved (a structure, or one changed in more than where it
	 * stands, is taken away and put down again), one taken off the map is taken out of the world, and the ground (its
	 * heights, cliffs, water, paint, the game's layers of cells) is reshaped where it changed, the ways cut again of it.
	 * Each a debug command, through the simulation: a replay and a test point saved after hold them. Done as each step
	 * of the history is made, while `pushingEdits`; for a game played in this page that may use the debug tools.
	 * Markers, scenery, the players and the map's settings are read as the world is made, and not pushed: a rule that
	 * read them is not told. Gives back how many commands were sent
	 */
	pushEdits(): number {
		// the styles' rules are the game's data: pushed whether map edits are or not
		this.pushStyles()
		const pushed = this.pushed
		const local = this.local
		if (!this.pushingEdits || !pushed || !local || pushed.local !== local || this.host.doc.history.open) return 0
		if (!local.world.debugPlayers.has(local.playerId)) return 0
		const objects = this.host.map.objects
		const terrainVersion = this.host.doc.terrainVersion
		const ground =
			terrainVersion === pushed.terrainVersion ? pushed.ground : startingTerrain(this.host.map, this.host.registry.module ?? this.host.options.rules)
		const now = { objects: objectsById(objects), ground }
		const push = mapPushCommands(pushed, now, this.host.registry)
		if (push.resized) {
			this.host.say('The map is another size now: the game played here goes on on the ground it had. Stop and play again for the new one')
			now.ground = pushed.ground
		}
		for (const command of push.commands) local.send(command)
		this.pushed = { ...now, terrainVersion, local }
		if (push.commands.length && local.speed * local.world.cheats.speed === 0)
			this.host.say('Pushed into the game played here: it takes it as it goes on')
		return push.commands.length
	}

	/**
	 * Shows the map while it is played here, to be edited (`on`; the other of now when left out): the game plays on out
	 * of sight, the editor draws and listens again, the Hierarchy and the Inspector are the map's, and what is changed is
	 * pushed into the game (`pushEdits`). Back to the game, the editor waits under it again. Ctrl+Shift+E
	 */
	showMap(on = !this.mapShown): boolean {
		if (!this.host.played || on === this.mapShown) return false
		this.mapShown = on
		if (on) this.resume()
		else this.pause()
		this.host.changes.mark('play', 'inspected')
		return true
	}

	/** The seat of the game played here in this page, where it is (`LocalSession`): none for one played elsewhere */
	private get local(): LocalSession | undefined {
		const session = this.host.played?.session
		return session instanceof LocalSession ? session : undefined
	}

	/** The names of the map's test points (`tests/<name>.save.json` in its files), in order */
	testPoints(): string[] {
		return testPointsIn(this.host.pack)
	}

	/**
	 * Saves the game played here, as it stands, as a test point of the map (`tests/<name>.save.json` in its files, with
	 * the map at once: into the project, or this browser): Ctrl+Shift+S while it plays. `name` is made of the moment
	 * when left out (`2m05s`, with a number where that is taken); a name given that is taken is saved over. Gives back
	 * its name, none where nothing is played in the page
	 */
	async saveTestPoint(name?: string): Promise<string | undefined> {
		const local = this.local
		if (!local) {
			this.host.say(
				this.host.played ? 'A test point is saved of a game played in this page' : 'Play the map here first: a test point is a moment of it'
			)
			return undefined
		}
		const seconds = local.world.tick * local.world.dt
		// a name said is that test point, again where it was one; none, the moment's, with a number where it is taken
		const named = (name && testPointName(name)) || freeName(momentName(seconds), this.testPoints())
		let save: WorldSave
		try {
			save = testPointOf(await local.save(), local.world)
		} catch (error) {
			this.host.say(`The game could not be saved here: ${error instanceof Error ? error.message : String(error)}`)
			return undefined
		}
		this.host.mapFiles.addToPack(testPointPath(named), testPointBytes(save))
		if (await this.host.mapFiles.save()) this.host.say(`Saved the test point ${named}, at ${momentWords(seconds)}`)
		this.host.changes.mark('play')
		return named
	}

	/** Takes a test point out of the map's files: gone at the next save */
	removeTestPoint(name: string): void {
		const path = testPointPath(name)
		if (!(path in this.host.pack)) return
		this.host.mapFiles.removeFromPack(path)
		this.host.changes.mark('play')
	}

	/**
	 * The save a test point keeps, read; or why it is not one to play from (`problem`)
	 */
	testPoint(name: string): { save: WorldSave } | { problem: string } {
		const bytes = this.host.pack[testPointPath(name)]
		if (!bytes) return { problem: `The map has no test point ${name}` }
		let save: WorldSave
		try {
			save = readTestPoint(bytes)
		} catch {
			return { problem: `The test point ${name} is not a save the editor reads` }
		}
		const problem = testPointProblem(save, this.host.registry)
		return problem ? { problem: `The test point ${name} is not one to play from. ${problem}` } : { save }
	}

	/**
	 * Plays the map here from a test point: its world loaded (`loadWorld`) in the place of a new one, as the map's play
	 * scene loads a save, from its seat unless Play here as says another. A game played here already starts again from
	 * it. One that is not this game's, or of saves it does not read, is refused with why; one made with other rules (the
	 * Data panel changed since, the game's code) is the game's to refuse as it loads, its screen says why
	 */
	playFrom(name: string): boolean {
		const read = this.testPoint(name)
		if ('problem' in read) {
			this.host.say(read.problem)
			return false
		}
		if (!this.host.shell.playHere) {
			this.host.say('This editor was given no way to play its maps here (playHere)')
			return false
		}
		this.stopPlayingTo()
		this.host.shell.playHere(read.save)
		return true
	}

	/**
	 * Runs the game played here on, as fast as the page can, until the moment asked (`PlayTo`: a time, an objective given,
	 * done or failed, a computer's wave), then pauses it there to be looked at: a slice of ticks every frame
	 * (`LocalSession.runUntil`), the ticks the game would run at its own pace, so the same game comes to the same moment.
	 * Gives back whether it came to it: not where it was stopped (`stopPlayingTo`, the game stopped), where the game
	 * ended first, or after an hour of the game. For a game played in the page
	 */
	async playTo(until: PlayTo): Promise<boolean> {
		const local = this.local
		if (!local) {
			this.host.say(this.host.played ? 'Play to runs a game played in this page' : 'Play the map here first, or from a test point')
			return false
		}
		const player = local.playerId
		const holds = (world: typeof local.world) => playToHolds(until, world, player)
		const words = playToWords(until)
		if (holds(local.world)) {
			this.host.say(`The game is at ${words} already`)
			return true
		}
		this.pausePlay(true)
		const most = Math.round(PLAY_TO_MOST / local.world.dt)
		let ran = 0
		this.playToStopped = false
		this.playingTo = { until, seconds: local.world.tick * local.world.dt }
		this.host.changes.mark('play')
		try {
			for (;;) {
				await nextFrame()
				// stopped, or the game played here is another now (stopped, started again)
				if (this.playToStopped || this.local !== local) return false
				const result = local.runUntil(holds, { most: most - ran, deadline: performance.now() + PLAY_TO_SLICE })
				ran += result.ticks
				this.playingTo = { until, seconds: local.world.tick * local.world.dt }
				this.host.changes.mark('play')
				if (result.reached) {
					this.host.say(`Played to ${words}, at ${momentWords(local.world.tick * local.world.dt)}: paused there`)
					return true
				}
				if (result.over) {
					this.host.say(`The game ended before ${words}`)
					return false
				}
				if (ran >= most) {
					this.host.say(`An hour of the game went by without ${words}`)
					return false
				}
			}
		} finally {
			this.playingTo = undefined
			this.host.changes.mark('play')
		}
	}

	/** The replay of the map played back here, by its name, while one is (`watchReplay`) */
	watching?: string

	/** The names of the map's replays (`replays/<name>.json` in its files), the newest first */
	replays(): string[] {
		return replaysIn(this.host.pack)
	}

	/**
	 * Keeps a replay of the game played here among the map's files (`replays/<date>.json`), written there at once
	 * (the project's `<map>.files/replays/`, the browser's pack of the map) without saving the map: what the editor's
	 * page does with the replay of each game played here as it is stopped (one that lasted more than a few seconds).
	 * A map kept nowhere yet holds it until it is saved. Its name
	 */
	async keepReplay(replay: Replay, at = new Date()): Promise<string> {
		const name = replayName(at, this.replays())
		const written = await this.host.mapFiles.keepFile(replayPath(name), replayBytes(replay))
		this.host.say(written ? `Kept the replay ${name} with the map` : `Kept the replay ${name} with the map: it is written with it as it is saved`)
		this.host.changes.mark('play')
		return name
	}

	/** Takes a replay out of the map's files: gone at the next save */
	removeReplay(name: string): void {
		const path = replayPath(name)
		if (!(path in this.host.pack)) return
		this.host.mapFiles.removeFromPack(path)
		this.host.changes.mark('play')
	}

	/** The replay a file of the map keeps, read; or why it is none to open (`problem`) */
	replay(name: string): { replay: Replay } | { problem: string } {
		const bytes = this.host.pack[replayPath(name)]
		if (!bytes) return { problem: `The map has no replay ${name}` }
		const read = readReplayFile(bytes, this.host.registry)
		return 'problem' in read ? { problem: `The replay ${name} is not one to open. ${read.problem}` } : read
	}

	/**
	 * Plays a replay of the map back here, in the game's place, with its bar (hold, faster, on to any moment): in the
	 * place of a game played here; Stop (Ctrl+P) is back to the map. It is watched, not played: no cheats, no test
	 * points, nothing pushed. Whether it opened
	 */
	watchReplay(name: string): boolean {
		const read = this.replay(name)
		if ('problem' in read) {
			this.host.say(read.problem)
			return false
		}
		if (!this.host.shell.watchReplay) {
			this.host.say('This editor was given no way to play its maps here (playHere)')
			return false
		}
		this.stopPlayingTo()
		this.host.shell.watchReplay(read.replay, name)
		return true
	}

	/** Stops Play to where it has come: the game stays paused there */
	stopPlayingTo(): void {
		if (this.playingTo) this.playToStopped = true
	}

	/** Saves the map and starts a game on it */
	async play(): Promise<void> {
		const { play } = this.host.scenes
		if (play === undefined) return
		// what the game says is wrong with the map: an error keeps it from being played, a warning is said
		this.host.checks.checked = undefined
		const error = this.host.problems.find((problem) => problem.error)
		if (error) {
			this.host.say(error.message)
			if (error.at) this.host.framing.focusOn(error.at)
			return
		}
		if (!(await this.host.mapFiles.ready())) return
		this.goTo(play, { map: this.host.mapId })
	}

	/** Saves the map and opens the dev sandbox on it: the champions, the dummies and the debug panel, on this ground */
	async sandbox(): Promise<void> {
		const error = this.host.options.sandboxCheck?.(this.host.map)
		if (error) {
			this.host.say(error)
			return
		}
		const { sandbox } = this.host.scenes
		if (sandbox !== undefined && (await this.host.mapFiles.ready())) this.goTo(sandbox, { map: this.host.mapId })
	}
}
