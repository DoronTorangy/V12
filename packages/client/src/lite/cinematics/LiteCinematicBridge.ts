/**
 * The cinematics' side of a client on the renderer of our own: `client/cinematics/bridge.ts`'s `CinematicBridge` again
 * over `LiteGameClient`'s parts. What plays a cinematic is the client's own, as it is: the director
 * (`CinematicPlayer`), the cut and its clock (`Cut`), the lanes, the shots and their camera, the dialogue, the waits,
 * the sound. What is here is what that code is played on (the `Stage`) where the stage reached Babylon: the screen's
 * frame and the transitions are the renderer's stages (`LiteScreenPass`, `LiteTransitionPass`), the units are
 * `lite/units`', and the parts that are not on this path yet are left out of the stage, which says once what it has
 * not got (`notYet`).
 *
 * A cinematic's own look and lens of the picture (the picture lane, `cut.picture`: a grade, depth of field, grain, the
 * colours split) are the lite world's picture's (`LitePicture.cinematic`, `litePictureStage`), drawn by the renderer's
 * chain (`PictureSettings.lens`).
 *
 * A model placed for a cinematic alone (the props lane, `Stage.prop`) is the units' view's (`UnitsView.prop`).
 *
 * Not on this path yet, each a `TODO(lite)` below: a unit inked or flashed,
 * Babylon GUI's layer (there is none), a speaker's portrait drawn live (the dialog box shows the type's picture or the
 * speaker's own).
 *
 * The bridge's own lines are `bridge.ts`'s where the two do the same (the pins' layer, the game held and slowed, the
 * director's commands, what a cinematic's waits hear, the entities it asks about, what is loaded ahead): one file
 * again once the client is on the renderer.
 */
import { type MapEnvironment, type SessionEvent, toMessage } from '@v12-engine/engine'
import { createScreenStages, type Renderer, type ScreenStages } from '@v12-engine/render'
import type { Cinematic, PlayOptions, Stage } from '#client/client/cinematic'
import { type CinematicDef, type Clip, cinematicDefOf, isKey } from '#client/client/cinematics/def'
import type { EaseRegistry } from '#client/client/cinematics/eases'
import { LaneRegistry } from '#client/client/cinematics/lanes'
import { BUILT_IN_LANES } from '#client/client/cinematics/lanes/index'
import { CinematicPlayer } from '#client/client/cinematics/player'
import type { CutEntity } from '#client/client/cinematics/refs'
import type { TransitionRegistry } from '#client/client/cinematics/transitionDefs'
import type { CutInput } from '#client/client/cinematics/waits'
import { cutWorldOf } from '#client/client/cinematics/worldWaits'
import type { FxHandle, FxPlay } from '#client/client/fx/types'
import type { MapLook } from '#client/client/game/mapLook'
import { WorldPins } from '#client/client/game/pins'
import type { ProjectTo } from '#client/client/game/unitHud'
import type { GameClient } from '#client/client/GameClient'
import type { HudWidget } from '#client/client/view'
import type { ViewTimers } from '#client/client/viewTimers'
import type { RtsCamera } from '../camera/RtsCamera'
import type { UnitsView } from '../units/UnitsView'
import type { StageSight } from '#client/client/cinematics/sight'
import type { StagePicture } from '#client/client/cinematics/cutPicture'
import type { CinematicPicture } from '#client/client/picture'
import type { MapPictureLook } from '#client/client/maps/looks'
import { LiteScreenPass, refusedScreenProcess } from './LiteScreenPass'
import { LiteTransitionPass, refusedTransition } from './LiteTransitionPass'

/**
 * What the cinematics' side reaches of the client: its parts by the names `GameClient` has them under (the lite
 * client is handed as one), less what was Babylon's (the scene, the engine, the picture's pipeline, the kit)
 */
export type LiteCinematicHost = Pick<
	GameClient,
	| 'session'
	| 'state'
	| 'view'
	| 'ui'
	| 'sounds'
	| 'assets'
	| 'dialog'
	| 'menu'
	| 'root'
	| 'log'
	| 'disposed'
	| 'layers'
	| 'minimapPing'
	| 'lockInput'
	| 'hideHud'
	| 'viewNamed'
	| 'onDispose'
	| 'words'
>

/** What the bridge is given of the lite client's own besides the host */
export interface LiteCinematicParts {
	/** What draws: its stages take the screen's frame and the transitions, its side view a transition's live old shot */
	renderer: Renderer
	canvas: HTMLCanvasElement
	/** The canvas's size on the page, as the client keeps it (0 until it knows) */
	size?: { readonly width: number; readonly height: number }
	camera: RtsCamera
	/** Whether the game is on, and no longer drawn only to get ready (`GameClient.start`) */
	started: () => boolean
	/** The map's look to change and put back */
	look: MapLook
	/** Where a point of the world is on the screen */
	projectTo: ProjectTo
	/** The client's eases and the screen's timers (`kit.eases`, `kit.timers`) */
	eases: EaseRegistry
	timers: ViewTimers
	/** The units as they are drawn, where the game gave their looks */
	units(): Partial<UnitsView> | undefined
	/** How tall a unit is drawn: where a pin over it goes */
	heightOf(id: number): number
	/** An effect played by its name (`client.fx.play`): nothing where the effects are not there */
	fx(name: string, options: FxPlay): FxHandle | undefined
	/** What stands in the camera's way, asked and taken out (`WorldSight`) */
	sight?: StageSight
	/** Says once that something is not on this path yet */
	notYet(what: string): void
	/** The world's picture, for a cinematic's say over it (`LitePicture`), and whether it is finished at all: none, no picture lane */
	picture?: LiteStagedPicture
}

/** What a cinematic's say over the picture reaches of the lite world's (`LitePicture`) */
export interface LiteStagedPicture {
	cinematic: CinematicPicture | null
	readonly beneath: MapPictureLook
	/** Whether the picture is finished at all (`client.picture.quality` on) */
	finished(): boolean
}

/**
 * The stage's picture (`Stage.picture`, the client's bridge's): a cinematic's look and lens laid over the world's
 * picture, its parts merged as they are set, taken away at its reset; the look beneath it the game's and the map's
 */
export function litePictureStage(picture: LiteStagedPicture): StagePicture {
	return {
		get: () => picture.cinematic ?? {},
		set: (state) => {
			picture.cinematic = { ...picture.cinematic, ...state }
		},
		reset: () => {
			picture.cinematic = null
		},
		now: () => picture.beneath,
		finished: () => picture.finished()
	}
}

export class LiteCinematicBridge {
	/** What a cinematic is played on: the client, as far as cinematics go */
	readonly stage: Stage
	/** What plays cinematics (`client.cinematics`) */
	readonly player: CinematicPlayer
	/** The screen's frame over the picture: the bars, a fade, what a cinematic puts on it */
	readonly screenPass: LiteScreenPass
	/** The transitions between a cinematic's shots */
	readonly transitionPass: LiteTransitionPass
	/** What the renderer's stages draw (`renderer.post.settings.screen`): written by the two passes */
	readonly stages: ScreenStages
	/** The lanes a cinematic is made of: the client's own, and the game's over them */
	readonly lanes = new LaneRegistry()
	/** The units as they are drawn (`LiteCinematicParts.units`): their clips slowed with a cinematic */
	private readonly units: LiteCinematicParts['units']
	/** The hour a cinematic draws on this screen, over the world's; none outside one */
	hour: number | undefined
	/** The hour the world is drawn at over its own (the frame's `hour`): the cinematic's, while one plays and only then */
	get hourDrawn(): number | undefined {
		return this.player.current ? this.hour : undefined
	}
	/** A cinematic's own pins (`Stage.ui.pin`), on a layer of their own that the HUD's hiding leaves */
	private readonly pins: WorldPins
	private readonly layer: HTMLElement
	/** The map's look before a cinematic changed it on this screen: what is put back */
	private envBefore: MapEnvironment | undefined
	/** The game's speed before a cinematic slowed it */
	private speed: number | undefined
	/** How many cinematics hold the game now, and whether one ran it while held (`StageTime.rate`'s `run`) */
	private holds = 0
	/** The game's pace as the first of the holds there are found it */
	private heldPace = 1
	private ranHeld = false
	/** What hears a key or a click while the player's hands are off: the cinematic's waits (`Stage.onInput`) */
	private readonly inputs = new Set<(input: CutInput) => void>()
	/** What hears the game's events as they come: a cinematic's waits for one (`Stage.onEvent`) */
	private readonly events = new Set<(event: SessionEvent) => void>()
	private readonly projected = { x: 0, y: 0 }

	constructor(
		private readonly client: LiteCinematicHost,
		parts: LiteCinematicParts
	) {
		const { session, state, view, ui, assets } = client
		const { terrain } = session
		const { look, renderer, canvas, camera } = parts
		this.units = parts.units
		// a cinematic's own pins: a layer of their own, over the world's, not hidden with the HUD
		const layer = (this.layer = document.createElement('div'))
		Object.assign(layer.style, { pointerEvents: 'none', position: 'absolute', inset: '0', overflow: 'hidden' })
		layer.dataset.cutPins = ''
		client.layers.world.after(layer)
		this.pins = new WorldPins(layer, state, terrain, (id) => parts.heightOf(id), parts.projectTo)
		// what the renderer's stages draw after the picture's own passes: written here every frame, read there. Their
		// targets are made ahead where the game has cinematics: one that begins faded has its first frame faded
		const stages = (this.stages = renderer.post.settings.screen ??= createScreenStages())
		stages.prepare = !!view.cinematics?.defs && Object.keys(view.cinematics.defs).length > 0
		const size = () => ({
			width: canvas.width,
			height: canvas.height,
			clientWidth: parts.size?.width || canvas.clientWidth,
			clientHeight: parts.size?.height || canvas.clientHeight
		})
		// the screen's frame over the finished picture: the bars, a fade, what a cinematic dresses the frame with
		const screenPass = (this.screenPass = new LiteScreenPass({ stages, size, picture: (source) => renderer.picture(source) }, parts.timers))
		if ((view.cinematics?.screen as { process?: unknown } | undefined)?.process) client.log.error('cinematic', refusedScreenProcess())
		screenPass.setLook(view.cinematics?.screen?.look)
		screenPass.resolve = (path) => assets.textureUrl(path)
		screenPass.onBox = (box) => ui.setScreenBox(box)
		screenPass.onLayers = (transform) => {
			const { bars, world } = client.layers
			bars.style.transform = world.style.transform = layer.style.transform = transform
			bars.style.transformOrigin = world.style.transformOrigin = layer.style.transformOrigin = '0 0'
		}
		// the transitions between a cinematic's shots, before the frame: the last frame kept at a cut, mixed with the new
		const transitionPass = (this.transitionPass = new LiteTransitionPass(
			{
				stages,
				settings: () => renderer.post.settings,
				view: (options) => renderer.view(options),
				planes: () => ({ near: camera.view.near, far: camera.view.far }),
				size,
				project: (x, y, z) => {
					const { clientWidth: width, clientHeight: height } = size()
					if (!width || !height || !parts.projectTo(x, y, z, this.projected)) return undefined
					return { x: this.projected.x / width, y: this.projected.y / height }
				}
			},
			(x, z) => terrain.heightAt(x, z)
		))
		this.takeTransitions(view)
		const bridge = this
		this.stage = {
			camera: {
				pose: () => camera.pose(),
				setPose: (pose, cut) => camera.setPose(pose, cut),
				shake: (strength) => camera.shake(camera.focus.x, camera.focus.z, strength)
			},
			view: (name) => client.viewNamed(name),
			path: (name) => session.paths.find((path) => path.name === name)?.points,
			track: (name) => view.tracks?.[name],
			cinematic: (id) => cinematicDefOf(view.cinematics?.defs?.[id]),
			preload: (def) => this.preload(def),
			lanes: this.lanes,
			eases: parts.eases,
			transitions: transitionPass.registry,
			// the picture's look and lens in a cinematic, over the game's and the map's
			picture: parts.picture ? litePictureStage(parts.picture) : null,
			transition: {
				begin: (def, options, at) => transitionPass.begin(def, options, at),
				set: (t, elapsed) => transitionPass.set(t, elapsed),
				end: () => transitionPass.end()
			},
			screen: {
				get: () => screenPass.state,
				set: (screen) => screenPass.set(screen),
				reset: () => screenPass.reset()
			},
			// slow motion: the units' clips, and the game's speed where it runs in this page
			time: {
				local: session.can.pace !== undefined,
				rate: (rate, run) => this.rate(rate, run)
			},
			// the hour drawn and the map's look on this screen, the map's own kept to put back
			env: {
				hour: (hour) => {
					this.hour = hour ?? undefined
				},
				get hourNow() {
					return bridge.hour ?? state.hour ?? 12
				},
				look: (change, seconds) => {
					this.envBefore ??= look.now
					look.set(change, { over: seconds })
				},
				restore: (seconds) => {
					const before = this.envBefore
					if (!before) return
					this.envBefore = undefined
					look.replace(before, { over: seconds })
				}
			},
			hud: {
				kept: () => [...(ui.hudKept() ?? [])] as HudWidget[],
				keep: (kept) => ui.setHudKept(new Set(kept))
			},
			sight: parts.sight,
			ping: (at, color) => client.minimapPing(at.x, at.z, color),
			// a cinematic's sound: the client's sounds, over the map's music and the player's mix
			audio: {
				music: (tracks, musicOptions) => client.sounds.setMusic(tracks, musicOptions),
				musicNow: () => client.sounds.musicTracks,
				musicVolume: (level, seconds) => client.sounds.musicVolume(level, seconds),
				play: (name, play) => client.sounds.sound(name, play),
				scale: (bus, level, seconds) => client.sounds.scale(bus, level, seconds),
				playingMusic: () => client.sounds.playingMusic(),
				media: (element, bus) => client.sounds.routeMedia(element, bus),
				seconds: (name) => client.sounds.secondsOf(name)
			},
			// a model for a cinematic alone (the props lane): drawn by the units' view as a unit of its model, gone with the cut
			prop: async (model, at, propOptions) => {
				const def = typeof model === 'string' ? view.units.looks[model]?.model : model
				const units = this.units()
				if (!def || typeof def === 'string' || !units?.prop) return undefined
				const placed = await units.prop(def, at, propOptions)
				return client.disposed ? (placed?.remove(), undefined) : placed
			},
			// a cinematic's own interface: over the picture, over everything, pinned in the world. No Babylon GUI
			ui: {
				mount: (element, where, z) => {
					const host = document.createElement('div')
					Object.assign(host.style, { position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: String(z ?? 0) })
					host.dataset.cutLayer = where
					element.style.pointerEvents ||= 'auto'
					host.append(element)
					if (where === 'hud') client.root.append(host)
					else layer.after(host)
					return () => host.remove()
				},
				pin: (element, at, pinOptions) => {
					element.style.pointerEvents ||= 'auto'
					const pin = this.pins.pin(element, at, pinOptions)
					return () => pin.remove()
				}
			},
			// a video of the video lane's, drawn into the picture under the screen's frame
			videoUrl: (path) => assets.videoUrl(path),
			videos: { show: (element, options) => screenPass.video(element, options) },
			// a choice's menu, the HUD's
			choice: {
				show: (menu, pick) => {
					const shown = { ...menu, pick }
					ui.setChoice(shown)
					return () => {
						if (ui.choice() === shown) ui.setChoice(null)
					}
				}
			},
			onInput: (listener) => {
				this.inputs.add(listener)
				return () => this.inputs.delete(listener)
			},
			onEvent: (listener) => {
				this.events.add(listener)
				return () => this.events.delete(listener)
			},
			// what the screen sees, for a cinematic's queries: what, whose, where
			entities: () => {
				const me = session.playerId
				const out: CutEntity[] = []
				for (const entity of state.entities.values()) {
					if (entity.hidden) continue
					const { state: of } = entity
					out.push({
						id: entity.id,
						type: of.type,
						owner: of.owner,
						x: entity.pos.x,
						z: entity.pos.z,
						mine: of.owner === me,
						enemy: of.owner !== me && of.owner !== 0,
						...(of.name !== undefined && { name: of.name })
					})
				}
				return out
			},
			// what the waits tied to the world read: the snapshots, as the screen has them
			world: cutWorldOf({
				entity: (id) => state.get(id)?.state,
				tick: () => state.tick,
				tickRate: session.tickRate,
				fog: () => session.fog()
			}),
			region: (name) => {
				const region = session.regions.find((each) => each.name === name)
				return region && { x: region.shape.x, z: region.shape.z }
			},
			named: (name) => this.named(name),
			units: (who) => {
				const me = session.playerId
				const out: number[] = []
				for (const entity of state.entities.values()) {
					if (entity.hidden) continue
					const mine = entity.owner === me
					if (who === 'everyone' || (who === 'me' ? mine : !mine && entity.owner !== 0)) out.push(entity.id)
				}
				return out
			},
			// none once the game is put away: a cinematic stopped by it says nothing to a session gone
			send: (command) => {
				if (!client.disposed) session.send(command)
			},
			// the director: the rules take its commands while a cinematic plays here, in a game that has it
			directs: () => session.registry.commands.has('director'),
			direct: (command) => this.direct({ type: 'director', ...command }),
			directing: (cinematic, playing) => {
				if (session.registry.commands.has('director')) this.direct({ type: 'cinematicPlaying', cinematic, playing })
			},
			swing: (id) => parts.units()?.swing?.(id),
			releaseClip: (id) => parts.units()?.releaseClip?.(id),
			stopClip: (id) => void parts.units()?.stopClip?.(id),
			hide: (id, hidden) => parts.units()?.hide?.(id, hidden),
			tint: (id, color) => parts.units()?.tint?.(id, color),
			// TODO(lite) the line around a unit and its flash: `lite/units` has neither yet
			ink: () => parts.notYet('a unit inked by a cinematic (Stage.ink)'),
			flash: () => parts.notYet('a unit flashed by a cinematic (Stage.flash)'),
			fx: (name, options) => parts.fx(name, options),
			where: (id) => {
				const entity = state.get(id)
				return entity && !entity.hidden ? { ...entity.at(session.alpha, this.scratch) } : undefined
			},
			playClip: (id, clip, options) => parts.units()?.playClip?.(id, clip, options) ?? false,
			fade: (opacity, seconds) => this.fade(opacity, seconds),
			dialog: client.dialog,
			// (never asked: the lines go into the client's dialog queue)
			say: () => () => {},
			words: (text) => client.words.message(toMessage(text))
		}
		// the lanes a cinematic is made of: the client's own, and the game's over them
		for (const lane of [...BUILT_IN_LANES, ...(view.cinematics?.lanes ?? [])]) this.lanes.add(lane)
		for (const [name, ease] of Object.entries(view.cinematics?.eases ?? {})) parts.eases.add(name, ease)
		this.player = new CinematicPlayer({
			stage: this.stage,
			log: client.log,
			entry: (id) => view.cinematics?.defs?.[id],
			hold: () => this.hold(),
			lockInput: () => client.lockInput(),
			hideHud: (kept) => client.hideHud(kept),
			frame: (info) => {
				ui.setCinematic(info)
				screenPass.setFrame(info?.letterbox ?? false)
			},
			filmed: () => ({
				canvas,
				root: client.root,
				beneath: [client.layers.scene, client.layers.bars],
				mixer: client.sounds.mixer,
				started: parts.started
			}),
			camera: { pose: () => camera.pose(), setPose: (pose) => camera.setPose(pose), easeTo: (pose) => camera.easeTo(pose) },
			// the pause menu holds every cinematic, as it holds the game
			held: () => client.menu.open(),
			preload: (def) => this.preload(def)
		})
		client.onDispose(() => this.dispose())
	}

	private readonly scratch = { x: 0, z: 0 }

	/** The transitions a cinematic may name: the client's own, and the game's (`GameView.cinematics.transitions`) */
	get transitions(): TransitionRegistry {
		return this.transitionPass.registry
	}

	/** Whether a cinematic is playing: the player's hands are off */
	get playing(): boolean {
		return this.player.current !== null
	}

	/** A game's transitions into the registry: those this renderer draws, the others refused by name */
	private takeTransitions(view: Pick<GameClient['view'], 'cinematics'>): void {
		for (const transition of view.cinematics?.transitions ?? []) {
			const refused = refusedTransition(transition)
			if (refused) this.client.log.error('cinematic', refused, { transition: transition.id })
			else this.transitionPass.registry.add(transition)
		}
	}

	/** A unit by the name the map or the rules gave it, as the screen sees it */
	private named(name: string): number | undefined {
		for (const entity of this.client.state.entities.values()) if (entity.state.name === name && !entity.hidden) return entity.id
		return undefined
	}

	/**
	 * The frame's `cinematic` phase: the cinematic playing moves on (the camera is its), the transitions between its
	 * shots kept armed while one plays (a cut has the last frame to keep), and the screen's frame
	 */
	frame(dt: number): void {
		this.player.frame(dt)
		// the picture kept through the stages while a cinematic plays, so a cut has the last frame
		this.transitionPass.armed = this.player.current !== null
		this.transitionPass.frame()
		this.screenPass.frame()
	}

	/** Each frame's pins moved with the view */
	update(alpha: number, width: number, height: number): void {
		this.pins.update(alpha, width, height)
	}

	/** Plays a cinematic to its end, skipped or not (see `GameClient.play`) */
	async play(cinematic: Cinematic | CinematicDef | string, options: PlayOptions = {}): Promise<boolean> {
		return (await this.player.play(cinematic, options).done) === 'ended'
	}

	/** Skips the cinematic playing, when it may be */
	skip(): void {
		const playing = this.player.current
		if (playing && this.client.ui.cinematic()?.skippable) playing.stop('skipped')
	}

	/** A key or a click while the player's hands are off, for whatever of the cinematic waits for one */
	input(input: CutInput): void {
		for (const listener of [...this.inputs]) listener(input)
	}

	/** An event of the game as it comes, for whatever of the cinematic waits for one */
	heard(event: SessionEvent): void {
		if (this.events.size) for (const listener of [...this.events]) listener(event)
	}

	/**
	 * Blacks the screen out (`opacity` 1) or brings it back (0) over `seconds`: the end of a story, a cut between two
	 * places. Over the view and under the HUD's end of the game; it stays as it is left
	 */
	fade(opacity: number, seconds = 1): void {
		this.client.ui.setFade({ opacity: Math.min(Math.max(opacity, 0), 1), seconds: Math.max(seconds, 0) })
		this.screenPass.fadeTo(opacity, Math.max(seconds, 0))
	}

	/** Whether a tick is to be stepped for the director's commands sent while the game is held, this frame */
	private stepping = false

	/**
	 * Sends a command of the director's as the player. Where a cinematic holds the game here, the game is moved on a
	 * tick (once for every command of the frame), so that it lands at once and not when the hold lets go
	 */
	private direct(command: Record<string, unknown>): void {
		if (this.client.disposed) return
		this.client.session.send(command as never)
		const local = this.client.session.can.pace
		if (!local || this.holds === 0 || this.stepping) return
		this.stepping = true
		queueMicrotask(() => {
			this.stepping = false
			if (!this.client.disposed && this.holds > 0) local.advance(1)
		})
	}

	/**
	 * Holds the game where it runs in this page, for a cinematic that has it wait: its session stops stepping, at once
	 * and without a command. What it returns lets it go again, at the pace it had. Nothing to hold for a game played
	 * elsewhere
	 */
	hold(): () => void {
		const local = this.client.session.can.pace
		if (!local) return () => {}
		// the pace it had before the first hold: one held under another saw it at 0, and would leave the game still
		if (this.holds === 0) this.heldPace = local.speed
		local.speed = 0
		this.holds++
		let gone = false
		return () => {
			if (gone) return
			gone = true
			this.holds--
			if (this.holds === 0) local.speed = this.heldPace
		}
	}

	/** Slow motion: the units' clips at `rate` (`UnitsView.animationRate`), and the game's speed where it runs in this page; null as it was */
	private rate(rate: number | null, run = false): void {
		this.units()?.animationRate?.('cinematic', rate)
		const local = this.client.session.can.pace
		if (!local) return
		if (rate === null) {
			// run while held: still again while it is held; a hold let go of meanwhile gave the game its speed back
			if (this.ranHeld) {
				if (this.holds > 0) local.speed = 0
			} else if (this.speed !== undefined) local.speed = this.speed
			this.speed = undefined
			this.ranHeld = false
			return
		}
		if (run) {
			this.ranHeld ||= this.holds > 0 && this.speed === undefined
			this.speed ??= local.speed
			local.speed = rate
			return
		}
		// held by the cinematic: the game waits anyway
		if (this.speed === undefined && local.speed === 0) return
		this.speed ??= local.speed
		local.speed = this.speed * rate
	}

	/**
	 * Loads ahead what a cinematic names: the voices of its speakers, the sounds and music of its audio lane, and the
	 * same of the cinematics it includes. TODO(lite) its types and models, its effects played once out of sight
	 */
	private async preload(def: CinematicDef, seen = new Set<string>()): Promise<void> {
		const { view, sounds } = this.client
		seen.add(def.id)
		const names = new Set<string>(def.preload?.sounds)
		const included: Promise<void>[] = []
		for (const lane of def.lanes) {
			for (const item of lane.items) {
				if (isKey(item)) continue
				if (lane.kind === 'dialog' && typeof item.speaker === 'string') {
					const voice = view.cinematics?.speakers?.[item.speaker]?.voice
					if (voice) names.add(voice)
				} else if (lane.kind === 'audio') {
					for (const key of ['sound', 'music', 'stinger', 'voice']) if (typeof item[key] === 'string') names.add(item[key] as string)
				} else if (lane.kind === 'control' && typeof (item as Clip).include === 'string' && !seen.has((item as Clip).include as string)) {
					const inner = cinematicDefOf(view.cinematics?.defs?.[(item as Clip).include as string])
					if (inner) included.push(this.preload(inner, seen))
				}
			}
		}
		if (names.size) sounds.preload(names)
		await Promise.all(included)
	}

	/** A new version of the game's view (hot reload): its lanes and transitions, for the next cinematic played */
	takeView(next: Pick<GameClient['view'], 'cinematics'>): void {
		for (const lane of next.cinematics?.lanes ?? []) this.lanes.add(lane)
		this.takeTransitions(next)
	}

	/** The passes and the cinematic's layer taken apart: as the client is. The cinematics playing were stopped first (`player.stopAll`) */
	private dispose(): void {
		this.screenPass.dispose()
		this.transitionPass.dispose()
		this.pins.clear()
		this.layer.remove()
	}
}
