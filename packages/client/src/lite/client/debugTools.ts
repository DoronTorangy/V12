/**
 * The debug tools on the renderer of our own: the client's `DebugTools` (`client/debug/DebugTools.ts`) as far as it
 * is the game's and the screen's. What changes the game goes to the simulation as debug
 * commands, as there (the fog lifted, the map explored, the cheats, the hour, the spawn tool and its brush, the
 * resources, the levels, the items); what only changes the screen is the routes drawn over the map and on the minimap
 * (`PathDebug`, the client's own), the debug view of the sun's reach (`renderer.debug`), the formation of the
 * player's orders, and the effect tool on the world's effects.
 *
 * The 📊 window is fed by `LitePerf`: the frame's phases (`PhaseTimes`, the client's own, timed while it is looked
 * at), the frames a second, and what the renderer says of its frame while it is looked at (`renderer.stats()`, the
 * frame timed with `timePasses`): draws, copies, triangles; the card's time of a frame, from its first pass's start
 * to its last pass's end; and the renderer's own parts on the processor after the game's phases (`drawing`: culling,
 * the cascades, the uploads, encoding the frame graph and submitting it). The card works on a frame while the
 * processor makes the next, so the processor's time and the card's overlap, and the frame's time is the interval
 * between two frames, the wait for the screen in it.
 *
 * The debug views (`debugViews.ts`): the sun's reach, the navmesh and the levels of detail drawn over the world with
 * the line stream (each a switch of its own too, as the client's), what a click takes and the fog's texture over the
 * view; the shadows' cascades, the wireframe and the overdraw (the renderer's `debug` 2, 3, 4). Not here: the ink,
 * the game's own AI overlay (`GameView.hud.debug.ai`: made for Babylon's scene), the first-seen report.
 * Copied from `DebugTools` less those: to be one file again once the client is on the renderer.
 */
import type { EntityId, GameSession, LocalSession, PlayerId, SystemTiming, Vec2 } from '@v12-engine/engine'
import type { ComputerTiming } from '@v12-engine/engine/ai'
import {
	cheatCommand,
	experienceCommand,
	exploreCommand,
	giveCommand,
	giveItemCommand,
	hourCommand,
	loseCommand,
	paintCommand,
	revealCommand,
	setLevelCommand,
	spawnCommand,
	spawnPrefabCommand,
	winCommand
} from '@v12-engine/engine/debug'
import type { Renderer } from '@v12-engine/render'
import type { FxLaunchAt, FxOption, FxTool, SpawnTool } from '#client/client/debug/tools'
import { PathDebug } from '#client/client/debug/PathDebug'
import { clientLog } from '#client/client/log'
import type { PerfSample } from '#client/client/debug/PerfStats'
import type { PhaseTimes } from '#client/client/debug/PhaseTimes'
import { PRESET_FX } from '#client/client/fx/presets'
import type { FxDef, FxHandle, FxParams, FxPlay } from '#client/client/fx/types'
import type { GameState } from '#client/client/GameState'
import type { PlayerController } from '#client/client/PlayerController'
import type { DebugAction, DebugChoice, DebugNumber, DebugToggle, Ui } from '#client/client/ui'
import type { GameView } from '#client/client/view'
import { LiteDebugViews, type LiteDebugViewsHost } from './debugViews'
import { wantFrameTimes } from './passTimes'

type DebugCheat = 'noCooldowns' | 'noManaCosts' | 'invulnerable'

/** The effects as the tools play them (`FxView`) */
interface DebugFx {
	play(effect: string | FxDef, options?: FxPlay): FxHandle
	names(): string[]
	get(effect: string | FxDef): FxDef | undefined
	stats(): unknown
}

/** What the debug tools reach of the client */
export interface LiteDebugHost {
	readonly lite: Renderer
	readonly session: GameSession
	readonly state: GameState
	readonly controller: PlayerController
	readonly view: GameView
	readonly ui: Ui
	readonly debug?: LocalSession
	/** The frames a second, as the client counts them */
	fps(): number
	/** Where the camera looks on the ground */
	focus(): Vec2
	/** The effects, where the client has them */
	fx(): DebugFx | undefined
	/** What the debug views draw with besides the renderer: the canvas, the navigation, the picks, the fog, the levels (`debugViews.ts`) */
	readonly views?: Omit<LiteDebugViewsHost, 'renderer'>
	/** What the scenery draws, by how; what the work done in pieces took; how many particles are alive */
	scenery?(): PerfSample['scenery']
	budget?(): PerfSample['budget']
	/** The first-seen report's frames over the budget and counts (`client.firstSeen`): the list's first-seen rows */
	firstSeen?(): PerfSample['firstSeen']
	particles?(): number
}

/** How long the simulation, the client and the drawing take, on the renderer: what the 📊 window reads */
export class LitePerf {
	private on = false
	/** The frames of the last second: when each began, and how long it was */
	private readonly frames: { at: number; ms: number }[] = []
	private last = 0

	constructor(
		private readonly host: LiteDebugHost,
		/** The frame's phases, timed while this is on */
		readonly phases: PhaseTimes
	) {}

	get enabled(): boolean {
		return this.on
	}

	set enabled(on: boolean) {
		this.on = on
		this.phases.enabled = on
		// (the renderer's frame timed while the window is open: its passes stamped on the card, its parts lapped)
		wantFrameTimes(this.host.lite, 'stats', on)
		if (!on) {
			this.phases.clear()
			this.frames.length = 0
			this.last = 0
		}
	}

	/** A frame began: how long the one before it was, kept for a second */
	frame(): void {
		if (!this.on) return
		const now = performance.now()
		if (this.last) this.frames.push({ at: now, ms: now - this.last })
		this.last = now
		while (this.frames.length && now - this.frames[0].at > 1000) this.frames.shift()
	}

	/** The card's passes are timed by the renderer, for the quality's offer as for this (`litePassTimes`): none here */
	passesNow(): undefined {
		return undefined
	}

	timePasses(): void {}

	sample(entities: number, worker?: { tick: number; tickMax: number }): PerfSample | undefined {
		if (!this.on) return undefined
		const { host } = this
		const stats = host.lite.stats()
		const timed = this.phases.sample()
		const of = (name: string) => timed.phases.find((phase) => phase.name === name && !phase.of)?.ms ?? 0
		let phases = 0
		for (const phase of timed.phases) if (!phase.of) phases += phase.ms
		let slowFrames = 0
		let slowestFrame = 0
		let total = 0
		for (const frame of this.frames) {
			if (frame.ms > 20) slowFrames++
			slowestFrame = Math.max(slowestFrame, frame.ms)
			total += frame.ms
		}
		const fps = host.fps()
		const frameTime = this.frames.length ? total / this.frames.length : fps > 0 ? 1000 / fps : 0
		const simulationTime = of('simulate')
		const clientTime = Math.max(0, phases - simulationTime)
		// the renderer's own parts after the game's frame (its `game` part is the phases, timed above)
		const drawing = (stats.cpu ?? []).filter((part) => part.name !== 'game')
		let drawn = 0
		for (const part of drawing) drawn += part.ms
		const adapter = (host.lite.card.device as GPUDevice & { adapterInfo?: { vendor?: string; architecture?: string; device?: string } }).adapterInfo
		const memory = (performance as Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory
		let shadowDraws = 0
		for (const cascade of stats.cascades) shadowDraws += cascade.draws
		return {
			renderer: 'webgpu',
			gpu: [adapter?.vendor, adapter?.architecture || adapter?.device].filter(Boolean).join(' · '),
			fps,
			frameTime,
			cpuTime: phases + drawn,
			...(worker && { workerTick: worker.tick, workerTickMax: worker.tickMax }),
			simulationTime,
			clientTime,
			// (the renderer's frame after the phases: by its parts, `drawing`)
			sceneTime: drawn,
			...(stats.cpu && { drawing }),
			gpuTime: stats.gpuMs,
			slowFrames,
			slowestFrame,
			drawCalls: stats.draws,
			activeMeshes: stats.copies,
			// (batches are not counted by the renderer: the view's draws and the cascades' stand for them)
			meshes: stats.draws + shadowDraws,
			vertices: 0,
			activeTriangles: stats.triangles,
			textures: 0,
			materials: 0,
			particles: host.particles?.() ?? 0,
			clips: 0,
			animations: 0,
			heapUsed: memory ? memory.usedJSHeapSize / 1048576 : undefined,
			heapLimit: memory ? memory.jsHeapSizeLimit / 1048576 : undefined,
			entities,
			phases: timed.phases,
			hitches: timed.hitches,
			scenery: host.scenery?.(),
			budget: host.budget?.(),
			firstSeen: host.firstSeen?.()
		} as PerfSample
	}

	dispose(): void {
		this.enabled = false
	}
}

/** An effect the panel threw that flies from one place to another */
interface Flight {
	handle: FxHandle
	at: { x: number; y: number; z: number }
	to: { x: number; y: number; z: number }
	speed: number
}

const FLIGHT_SPEED = 12
const FLIGHT_HEIGHT = 1.2

export class LiteDebugTools {
	/** Whether the player may use the debug tools at all: the game was made with `debug`, or the simulation allows it */
	readonly allowed: boolean
	readonly toggles: DebugToggle[] = []
	readonly actions: DebugAction[] = []
	readonly numbers: DebugNumber[] = []
	readonly choices: DebugChoice[] = []
	/** What the next click on the map creates (`setSpawnTool`) */
	spawnTool: SpawnTool | null = null
	/** What the next click on the map plays: an effect (`setFxTool`) */
	fxTool: FxTool | null = null
	readonly perf: LitePerf
	/** The routes of what is selected (or everyone's), drawn over the map and on the minimap */
	readonly pathDebug: PathDebug
	/** The scene drawn to look into it: the sun's reach, the navmesh, the levels, the picks, the fog, or none (`debugViews.ts`) */
	readonly view: LiteDebugViews
	private launched: FxHandle[] = []
	private flights: Flight[] = []
	private seen = ''

	constructor(
		private readonly client: LiteDebugHost,
		phases: PhaseTimes
	) {
		this.perf = new LitePerf(client, phases)
		this.pathDebug = new PathDebug(client.session, client.state, client.controller)
		const { pathDebug } = this
		const { state, session, lite } = client
		const send = (command: Parameters<typeof session.send>[0]) => session.send(command)
		const view = (this.view = new LiteDebugViews({ ...client.views, renderer: lite }))
		// (one the client cannot show here is refused by its name: said, nothing shown)
		const show = (kind: string | null) => void view.show(kind).catch((error: Error) => clientLog.warn('debug', error.message))
		this.allowed = !!state.debug || !!client.debug
		if (state.debug) {
			this.toggles.push(
				{
					id: 'fog',
					label: 'Fog of war',
					get: () => !session.fog().revealed,
					// lifts the fog in the simulation itself, so units react to what is shown
					set: (value) => send(revealCommand.make({ on: !value }))
				},
				{
					id: 'explored',
					label: 'Map explored (the fog stays)',
					get: () => !!state.debug?.explored,
					set: (value) => send(exploreCommand.make({ on: value }))
				},
				{
					id: 'no-cooldowns',
					label: 'No cooldowns',
					get: () => !!state.debug?.noCooldowns,
					set: (value) => send(cheatCommand.make({ cheat: 'noCooldowns', on: value }))
				},
				{
					id: 'no-mana-costs',
					label: 'No mana costs',
					get: () => !!state.debug?.noManaCosts,
					set: (value) => send(cheatCommand.make({ cheat: 'noManaCosts', on: value }))
				},
				{
					id: 'invulnerable',
					label: 'Invulnerable (yours take no harm)',
					get: () => !!state.debug?.invulnerable,
					set: (value) => send(cheatCommand.make({ cheat: 'invulnerable', on: value }))
				}
			)
			if (session.registry.day) {
				this.numbers.push({
					id: 'hour',
					label: 'Time of day (hour)',
					min: 0,
					max: 23.75,
					step: 0.25,
					get: () => Math.round((state.hour ?? 0) * 4) / 4,
					set: (value) => send(hourCommand.make({ hour: value }))
				})
			}
		}
		// the navmesh and the levels as switches of their own, as the client's are: the debug views of theirs (one at a time)
		if (view.can('navmesh')) this.toggles.push({ id: 'navmesh', label: 'Show navmesh', get: () => view.shown === 'navmesh', set: (value) => show(value ? 'navmesh' : null) })
		this.toggles.push(
			{ id: 'paths', label: 'Show paths', get: () => pathDebug.enabled, set: (value) => (pathDebug.enabled = value) },
			{ id: 'paths-minimap', label: 'Show paths on minimap', get: () => pathDebug.onMinimap, set: (value) => (pathDebug.onMinimap = value) }
		)
		if (view.can('detail'))
			this.toggles.push({ id: 'detail-levels', label: 'Show detail levels', get: () => view.shown === 'detail', set: (value) => show(value ? 'detail' : null) })
		this.choices.push({
			id: 'debug-view',
			label: 'Debug view',
			options: [{ value: '', label: 'None' }, ...view.views.map(({ kind, label }) => ({ value: kind, label }))],
			get: () => view.shown ?? '',
			set: (value) => show(value || null)
		})
		this.choices.push({
			id: 'formation',
			label: 'Formation',
			options: [
				{ value: '', label: 'As the rules say' },
				...session.registry.formations.all().map((formation) => ({ value: formation.id, label: formation.name }))
			],
			get: () => client.controller.formation ?? '',
			set: (value) => client.controller.setFormation(value || undefined)
		})
	}

	/** Measures where the frame's time goes, or stops measuring: the frame's numbers (`perf`), and the simulation's systems */
	profile(on: boolean): void {
		this.perf.enabled = on
		const scheduler = this.client.debug?.world.scheduler
		if (scheduler) scheduler.profiling = on
		else this.client.session.can.timing?.profile?.(on)
	}

	/** What the simulation's systems and its computer players took, as last measured (`profile`) */
	timing(): { systems: SystemTiming[]; computers: ({ name: string } & ComputerTiming)[] } {
		const world = this.client.debug?.world
		if (!world) return { systems: this.client.session.can.timing?.timing()?.systems ?? [], computers: [] }
		const computers = world.computers.list().flatMap((player) => {
			const seat = world.computers.get(player)
			return seat ? [{ name: world.players.get(player)?.name ?? `Player ${player}`, ...seat.timing() }] : []
		})
		return { systems: world.scheduler.timing(), computers }
	}

	/** Every stat of every player counted, read live from the world where the simulation runs in this page */
	liveScore(): { players(): { id: PlayerId; name: string | undefined }[]; get(player: PlayerId, stat: string): number } | undefined {
		const world = this.client.debug?.world
		if (!world) return undefined
		return {
			players: () => world.score.players().map((id) => ({ id, name: world.players.get(id)?.name })),
			get: (player, stat) => world.score.get(player, stat)
		}
	}

	/** Tells the panel when a switch or a number is other than it showed */
	sync(): void {
		const { toggles, numbers, choices } = this
		if (toggles.length === 0 && numbers.length === 0 && choices.length === 0) return
		let seen = ''
		for (const toggle of toggles) seen += toggle.get() ? '1' : '0'
		for (const number of numbers) seen += `,${number.get()}`
		for (const choice of choices) seen += `,${choice.get()}`
		if (seen === this.seen) return
		this.seen = seen
		this.client.ui.touchDebug()
	}

	/** The game's own AI overlay is made for Babylon's scene: none here */
	get aiOverlayAvailable(): boolean {
		return false
	}

	get aiOverlay(): boolean {
		return false
	}

	set aiOverlay(_on: boolean) {}

	// ---- the effects

	/** Every effect the panel can play: the game's by name, then every ready-made one as `preset:` and its name */
	fxOptions(): FxOption[] {
		const fx = this.client.fx()
		if (!fx) return []
		const words = (def: FxDef | undefined) => [def?.about ?? '', ...(def?.tags ?? [])].join(' ')
		const game = fx.names().map((name) => ({ value: name, label: name, detail: 'Game', words: words(fx.get(name)) }))
		const presets = Object.entries(PRESET_FX).map(([name, def]) => ({ value: `preset:${name}`, label: name, detail: 'Ready-made', words: words(def as FxDef) }))
		return [...game, ...presets]
	}

	/** An effect as `fxOptions` names it: the game's, or a ready-made one as it is */
	private effectOf(name: string): string | FxDef | undefined {
		if (name.startsWith('preset:')) return PRESET_FX[name.slice('preset:'.length) as keyof typeof PRESET_FX]
		return this.client.fx()?.get(name) ? name : undefined
	}

	/**
	 * Plays an effect where it says (`FxLaunchAt`): on every unit selected, where the camera looks, or at a place. A
	 * projectile played at a place flies there from the first unit selected (or from where the camera looks). Only on
	 * this screen: what the panel plays is not the simulation's
	 */
	playFx(name: string, where: FxLaunchAt, params?: FxParams): FxHandle[] {
		const { client } = this
		const fx = client.fx()
		const effect = this.effectOf(name)
		if (!fx || !effect) return []
		const def = fx.get(effect)
		const handles: FxHandle[] = []
		const ground = (x: number, z: number) => client.session.terrain.heightAt(x, z)
		if (where === 'selected') {
			for (const id of client.controller.selection) handles.push(fx.play(effect, { on: id, params }))
		} else {
			const at = where === 'focus' ? client.focus() : where
			if (def?.tags?.includes('projectile')) {
				const from = client.state.get(client.controller.selection[0] ?? -1)?.pos ?? (where === 'focus' ? undefined : client.focus())
				const to = { x: at.x, y: ground(at.x, at.z) + FLIGHT_HEIGHT, z: at.z }
				if (from && Math.hypot(from.x - at.x, from.z - at.z) > 0.5) {
					const start = { x: from.x, y: ground(from.x, from.z) + FLIGHT_HEIGHT, z: from.z }
					const handle = fx.play(effect, { at: start, params })
					this.flights.push({ handle, at: start, to, speed: FLIGHT_SPEED })
					handles.push(handle)
				} else handles.push(fx.play(effect, { at: to, params }))
			} else handles.push(fx.play(effect, { at: { x: at.x, z: at.z }, params }))
		}
		this.launched = [...this.launched.filter((handle) => handle.alive), ...handles]
		return handles
	}

	/** Stops every effect the panel played, at once */
	stopFx(): void {
		for (const handle of this.launched) handle.stop({ mode: 'at-once' })
		this.launched = []
		this.flights = []
	}

	/** What is alive of every effect now: nothing where the client has no effects */
	fxStats(): unknown {
		return this.client.fx()?.stats()
	}

	/** The effects the panel played that still play */
	get fxPlaying(): readonly FxHandle[] {
		return this.launched.filter((handle) => handle.alive)
	}

	/** Arms the click: the next click on the map plays the effect there (on a unit under it, following it). Null puts it away */
	setFxTool(tool: FxTool | null): void {
		const { controller } = this.client
		this.fxTool = tool
		if (tool) this.spawnTool = null
		controller.hintOverride = tool
			? `Effect ${tool.fx.replace(/^preset:/, '')}: click the map (or a unit) to play it, hold Shift to keep playing, Esc to stop`
			: undefined
	}

	/** Plays what the click tool says where the map was clicked: on the unit clicked, if one was */
	fxAt(point: Vec2, entity?: number): void {
		const tool = this.fxTool
		if (!tool) return
		const fx = this.client.fx()
		const effect = this.effectOf(tool.fx)
		const def = effect ? fx?.get(effect) : undefined
		if (entity !== undefined && !def?.tags?.includes('projectile')) {
			if (fx && effect) this.launched.push(fx.play(effect, { on: entity, params: tool.params }))
			return
		}
		this.playFx(tool.fx, point, tool.params)
	}

	private fly(dt: number): void {
		if (!this.flights.length) return
		const fx = this.client.fx()
		this.flights = this.flights.filter((flight) => {
			if (!flight.handle.alive) return false
			const { at, to } = flight
			const left = Math.hypot(to.x - at.x, to.y - at.y, to.z - at.z)
			const step = flight.speed * dt
			if (left <= step) {
				flight.handle.stop()
				const impact = flight.handle.params.impact
				if (fx && typeof impact === 'string' && impact) {
					const effect = this.effectOf(fx.get(impact) ? impact : `preset:${impact}`)
					if (effect) this.launched.push(fx.play(effect, { at: { x: to.x, z: to.z }, params: { size: flight.handle.params.impactSize ?? 1 } }))
				}
				return false
			}
			at.x += ((to.x - at.x) / left) * step
			at.y += ((to.y - at.y) / left) * step
			at.z += ((to.z - at.z) / left) * step
			flight.handle.move({ at: { x: at.x, y: at.y, z: at.z } })
			return true
		})
	}

	/** Every frame, before the picture: the effects thrown fly on, the routes are read */
	update(dt: number): void {
		this.perf.frame()
		this.view.frame()
		this.fly(dt)
		this.pathDebug.update(dt)
	}

	dispose(): void {
		this.perf.dispose()
		this.view.dispose()
		this.client.lite.debug = 0
	}

	// ---- what changes the game: debug commands, where the player may use them

	private cheatWith(command: Parameters<GameSession['send']>[0]): boolean {
		if (!this.client.state.debug) return false
		this.client.session.send(command)
		return true
	}

	get revealed(): boolean {
		return !!this.client.session.fog().revealed
	}

	reveal(on = true): boolean {
		return this.cheatWith(revealCommand.make({ on }))
	}

	cheating(cheat: DebugCheat): boolean {
		return !!this.client.state.debug?.[cheat]
	}

	cheat(cheat: DebugCheat, on: boolean): boolean {
		return this.cheatWith(cheatCommand.make({ cheat, on }))
	}

	setHour(hour: number): boolean {
		return !!this.client.session.registry.day && this.cheatWith(hourCommand.make({ hour }))
	}

	giveResources(amount: number): boolean {
		return this.cheatWith(giveCommand.make({ amount }))
	}

	giveExperience(amount: number): boolean {
		return this.cheatWith(experienceCommand.make({ amount }))
	}

	win(): boolean {
		return this.cheatWith(winCommand.make({}))
	}

	lose(): boolean {
		return this.cheatWith(loseCommand.make({}))
	}

	itemOptions(): { id: string; name: string }[] {
		return this.client.session.registry.items.all().map((def) => ({ id: def.id, name: def.name ?? def.id }))
	}

	giveItem(item: string, entities: readonly EntityId[] = this.client.controller.selection): number {
		if (!this.client.session.registry.items.has(item)) return 0
		const to = entities.filter((id) => this.client.state.get(id)?.inventory?.includes(null))
		for (const entity of to) this.cheatWith(giveItemCommand.make({ entity, item }))
		return this.client.state.debug ? to.length : 0
	}

	setLevel(level: number, entities: readonly EntityId[] = this.client.controller.selection): number {
		const heroes = entities.filter((id) => this.client.state.get(id)?.level !== undefined)
		return heroes.length && this.cheatWith(setLevelCommand.make({ entities: heroes, level })) ? heroes.length : 0
	}

	levelUp(entities: readonly EntityId[] = this.client.controller.selection): number {
		let raised = 0
		for (const id of entities) {
			const level = this.client.state.get(id)?.level
			if (level !== undefined) raised += this.setLevel(level + 1, [id])
		}
		return raised
	}

	/** Everything that can be created with the spawn tool, or null when this player may not create things */
	spawnOptions(): { players: { id: PlayerId; name: string }[]; types: { id: string; name: string }[]; prefabs: { id: string; name: string }[] } | null {
		const { state, session } = this.client
		if (!state.debug) return null
		return {
			players: [...state.players.values()].map((player) => ({ id: player.id, name: player.name })),
			types: session.registry.units.all().map((def) => ({ id: def.id, name: def.name })),
			prefabs: session.registry.prefabs.all().map((def) => ({ id: def.id, name: def.name ?? def.id }))
		}
	}

	/** Arms the spawn tool: the next click on the map creates what it describes. Null puts it away */
	setSpawnTool(tool: SpawnTool | null): void {
		const { controller, session, state } = this.client
		this.spawnTool = state.debug ? tool : null
		if (this.spawnTool) this.fxTool = null
		if (!tool || !state.debug) {
			controller.hintOverride = undefined
			return
		}
		if (tool.prefab) {
			controller.hintOverride = `Spawn ${tool.prefab} for ${state.player(tool.player).name}: click the map, hold Shift to keep placing, Esc to stop`
			return
		}
		const def = session.registry.unit(tool.unitType)
		const amount = def.kind === 'unit' && tool.count > 1 ? `${tool.count} x ` : ''
		const owner = state.player(tool.player).name
		if (tool.brush) {
			controller.hintOverride = `Brush, ${def.name}: drag to fill, hold Shift to clear instead, Esc to stop`
			return
		}
		const hidden = tool.hidden && def.invisible ? ', out of sight' : ''
		controller.hintOverride = `Spawn ${amount}${def.name} for ${owner}${hidden}: click the map, hold Shift to keep placing, Esc to stop`
	}

	/** Fills the circle of the brush with what the tool describes, wherever there is room, or clears it of them */
	paintAt(point: Vec2, erase = false): void {
		const tool = this.spawnTool
		if (!tool?.brush) return
		this.client.session.send(paintCommand.make({ unitType: tool.unitType, owner: tool.player, point, radius: tool.brush, erase }))
	}

	/** Creates what the spawn tool describes at a point of the map */
	spawnAt(point: Vec2): void {
		const tool = this.spawnTool
		if (!tool) return
		if (tool.prefab) {
			this.client.session.send(spawnPrefabCommand.make({ prefab: tool.prefab, at: point }))
			return
		}
		this.client.session.send(spawnCommand.make({ unitType: tool.unitType, owner: tool.player, point, count: tool.count, hidden: tool.hidden }))
	}
}
