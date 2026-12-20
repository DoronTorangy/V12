import { MAP_CREEPS, MAP_NEUTRAL, toMessage } from '@v12-engine/engine'
import { createSignal } from 'solid-js'
import { createComponent, render } from 'solid-js/web'
import type { CutEntity, Stage } from '@v12-engine/client'
import { fightsLoaded, nullCinematicStage } from '@v12-engine/client/common'
import type { CinematicDef } from '@v12-engine/client'
import { cinematicDefOf, cinematicLength } from '@v12-engine/client/common'
import type { EaseRegistry } from '@v12-engine/client'
import type { LaneRegistry } from '@v12-engine/client'
import type { CinematicHost, Playing } from '@v12-engine/client'
import { CinematicPlayer } from '@v12-engine/client/common'
import type { CutLoop } from '@v12-engine/client'
import { PreviewWorld } from './cinematicWorld'
import { DialogQueue } from '@v12-engine/client/common'
import type { HudClient } from '@v12-engine/client'
import { clientLog } from '@v12-engine/client/common'
import { wordsFor } from '@v12-engine/client/common'
import type { LiteScreenPass as ScreenPass, LiteTransitionPass as TransitionPass } from '@v12-engine/client/lite-views'
import type { Bus, SoundPlay } from '@v12-engine/client'
import { WorldPins } from '@v12-engine/client/common'
import { Portraits } from '@v12-engine/client/common'
import type { CutInput } from '@v12-engine/client'
import { createUi } from '@v12-engine/client/common'
import type { Ui } from '@v12-engine/client'
import type { Tokens } from '@v12-engine/client'
import { applyTokens, classicTheme } from '@v12-engine/client/common'
import { DialogWidget } from '@v12-engine/client/hud'
import { Choice } from '@v12-engine/client/hud'
import type { EditorClient } from './EditorClient'

/*
 * The Cinematic panel's preview (cinematic plan E2): what you see in the editor is what plays in the game. The panel
 * plays the cinematic it shows with the runtime's own director (`CinematicPlayer`) and a real `Cut`, on a stage made of
 * the editor (`stage` here): the editor's camera, its scene with the screen's pass over it (the letterbox, a fade,
 * a tint: the renderer's, as in the game), a dialog queue drawn by the HUD's own dialog box over the editor's view, and
 * a **world** (E2E plan CN3, decision 8): a game of the map as it is being edited, run in the page as Play here runs
 * one (`PreviewWorld`), with no screen of its own: its units are drawn on the editor's stage in the place of the map's
 * objects, and the cinematic's orders, its director's commands and its fights go to it, so the units walk, fight and
 * die as in the game, and the waits tied to the world (`until`, a sequence's steps) read it. Play in game plays the
 * cinematic on the game played here, with the game's own code around it.
 *
 * The preview stands paused at the playhead while nothing plays: scrubbing is a seek of its clock, so the camera, the
 * letterbox and the line spoken at that moment are there at once, and the world **catches up**: it is loaded from the
 * nearest checkpoint before the moment (a save a tick after every whole second played; the start where there is none)
 * and the cinematic is run again from there to the moment, a tick at a time (`catchUp`), in the background, a slice a
 * frame. The world moves only with the cinematic's clock, and by the same steps whether played or run again (every
 * frame is cut at the world's ticks, `stepBy`), so the same cinematic puts the same orders on the same ticks, and a
 * scrub back shows what was shown. A line that waits is moved on at once while the world catches up (a scrub never
 * waits), and a fight run again kills on its seconds (no blow is drawn meanwhile). An edit of the cinematic, or of
 * the map, plays it again from where the playhead is, the world made anew from the start (its checkpoints were of
 * another cinematic). It never plays past its end: it stops a hair before, so the picture stays as the last moment has
 * it rather than being put back as the end of a cinematic in the game does.
 */

/** How far before its end the preview stops: at the end itself the cinematic would be over, and its frame put away */
const BEFORE_END = 1e-4
/** Frames a moment is wanted before the world catches up to it: a drag of the playhead rests first */
const WANTED_FRAMES = 2
/** Milliseconds of a frame the world's catching up takes before the rest waits for the next */
const SLICE = 12
/** Seconds of the screen's the catching up runs past what the moment asked, on waits that do not come, before it gives up */
const MOST_EXTRA = 60

/** The next frame of the page, or a moment later where there are none (tests, a page out of sight) */
const nextFrame = (): Promise<void> =>
	new Promise((done) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => done()) : setTimeout(done, 0)))

/** A step of a sequence, or an item of the units lane, as the preview reads how long what changes the world lasts */
interface Lasting {
	at?: number
	for?: number
	fight?: { seconds: number }
	steps?: Lasting[]
	together?: Lasting[]
}

/** How long a step of a sequence lasts, or nothing where that cannot be told ahead (an order with no `for`) */
function spanOf(step: Lasting): number | undefined {
	if (step.for !== undefined) return step.for
	if (step.fight) return step.fight.seconds
	if (step.steps) {
		let sum = 0
		for (const each of step.steps) {
			const span = spanOf(each)
			if (span === undefined) return undefined
			sum += span
		}
		return sum
	}
	if (step.together) {
		let most = 0
		for (const each of step.together) {
			const span = spanOf(each)
			if (span === undefined) return undefined
			most = Math.max(most, span)
		}
		return most
	}
	return undefined
}

/**
 * The stretches of a cinematic in which the world is changed by something that is staged only as its item begins (a
 * fight, a sequence): a checkpoint inside one is no moment to run on from, since the cinematic run again from there
 * would not stage it. A sequence whose length cannot be told lasts to the end
 */
function statefulSpans(def: CinematicDef): [number, number][] {
	const spans: [number, number][] = []
	for (const lane of def.lanes) {
		if (lane.kind !== 'units' || lane.muted) continue
		for (const item of lane.items as unknown as Lasting[]) {
			if (!item.fight && !item.steps) continue
			const span = spanOf(item)
			spans.push([item.at ?? 0, span === undefined ? Infinity : (item.at ?? 0) + span])
		}
	}
	return spans
}

/** Whether a cinematic has a fight in it, whose staging is loaded ahead (so that a run again lands its blows on the same tick) */
function hasFight(def: CinematicDef): boolean {
	const fights = (steps: Lasting[]): boolean =>
		steps.some((step) => !!step.fight || (!!step.steps && fights(step.steps)) || (!!step.together && fights(step.together)))
	return def.lanes.some((lane) => lane.kind === 'units' && fights(lane.items as unknown as Lasting[]))
}

/** The game's look, for the dialog box over the view: as Play here draws the game (but its motion, the editor's) */
const GAME_LOOK = (): Partial<Tokens> => Object.fromEntries(Object.entries(classicTheme).filter(([name]) => name !== 'motion'))

/**
 * What the preview is given of the panel: the lanes and the eases it knows (the client's own and the game's)
 *
 * @internal
 */
export interface CinematicPreviewOptions {
	/** The lanes a cinematic is played with: the client's and the game's (`GameView.cinematics.lanes`) */
	lanes: () => LaneRegistry
	/** The eases a key may name: the client's and the game's (`GameView.cinematics.eases`) */
	eases: () => EaseRegistry
	/**
	 * Whether the view's entries' code runs here too: their `hooks`, and the code answering their refs and conditions
	 * (`resolve`, `conditions`), as in the game. Off when left out: the game's code may want a game
	 */
	hooks?: () => boolean
}

/**
 * What a cinematic’s preview reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type CinematicPreviewHost = Pick<
	EditorClient,
	| 'assets'
	| 'camera'
	| 'canvas'
	| 'data'
	| 'drawing'
	| 'doc'
	| 'engine'
	| 'stage'
	| 'keys'
	| 'map'
	| 'options'
	| 'pack'
	| 'panelScene'
	| 'playAs'
	| 'playing'
	| 'redraw'
	| 'registry'
	| 'say'
	| 'scene'
	| 'view'
>

/**
 * The preview of a cinematic in the editor: see the top of this file
 *
 * @beta
 */
export class CinematicPreview {
	/** The HUD's state the dialog box reads: the line shown, the dialog's look, the picture's box between the bars */
	readonly ui: Ui = createUi()
	/** The lines the preview says, drawn by the HUD's dialog box over the editor's view */
	readonly dialog: DialogQueue
	/** The screen's pass over the editor's picture: the bars, a fade, a tint, a blur, as in the game */
	readonly screen: ScreenPass
	/** The transitions between shots, as in the game: armed while the preview plays (a scrub shows none) */
	readonly transitions: TransitionPass
	/** The director the preview plays through, as the game's client has one (`client.cinematics`) */
	readonly director: CinematicPlayer
	/** What the cinematic is played on: the editor, as far as cinematics go */
	readonly stage: Stage
	/** What the HUD's dialog box is handed: the little of a client it reads (`ui`, `dialog`, its key, moving a line on) */
	readonly hud: HudClient
	/** A speaker's face in the box, live on the editor's models or still (C2) */
	readonly portraits: Portraits
	/** The world the preview runs (CN3): the map's game, with no screen of its own, drawn on the editor's stage */
	readonly world: PreviewWorld

	private def: CinematicDef | undefined
	private length = 0
	private playing: Playing | null = null
	private over = false
	private speed = 1
	private region: CutLoop | null = null
	/** What the cinematic is handed, as the game would hand it (`PlayOptions.params`) */
	private params: Record<string, unknown> | undefined
	/** What the world was made for: the cinematic, its params and the map's version; another, and it is made anew */
	private shown: { def: CinematicDef; params: string; version: number } | undefined
	/** The stretches of the cinematic no checkpoint inside is run on from (`statefulSpans`) */
	private spans: [number, number][] = []
	/** The clock's time the world is to catch up to, while it is behind (a seek, an edit, a world to be made) */
	private wanted: number | undefined
	/** Frames the same moment has been wanted: a drag of the playhead rests before the world catches up */
	private wantedFor = 0
	/** Whether the world catches up now (`catchUp`): the clock waits meanwhile, and `time` is the moment it goes to */
	private catching = false
	/** The moment the world catches up to, while it does */
	private target = 0
	/** The clock's time the world stands at, as it was last moved on with the cinematic */
	private worldAt = 0
	/** The clock's whole second after which the next checkpoint is taken */
	private nextCheckpoint = 1
	/** Who waits for the world to have caught up (`settled`) */
	private readonly settledWaiters: (() => void)[] = []
	private readonly runningSignal = createSignal(false)
	/** Whether it plays, as the preview itself reads it: never a signal read, so no effect that calls it hears of it */
	private isRunning = false
	/** What hears a key of the panel's: a wait of the control lane */
	private readonly inputs = new Set<(input: CutInput) => void>()

	/** The cinematic's pins over the editor's view, made when first wanted */
	private pins?: WorldPins

	private pinsOf(): WorldPins {
		if (this.pins) return this.pins
		const { editor } = this
		const layer = document.createElement('div')
		Object.assign(layer.style, { pointerEvents: 'none', position: 'absolute', inset: '0', overflow: 'hidden', zIndex: '10' })
		layer.dataset.cutPins = ''
		editor.canvas.parentElement?.append(layer)
		const { world } = editor.drawing
		this.pins = new WorldPins(
			layer,
			world.state,
			world.terrain,
			(id) => editor.drawing.renderer.spanOf(id).top as number,
			(x, y, z, out) => world.projectTo(x, y, z, out)
		)
		return this.pins
	}

	/** A key or a click for the preview's waits, as the player's would be in the game */
	input(input: CutInput): void {
		for (const listener of [...this.inputs]) listener(input)
	}

	/** The hour the cinematic draws, while it does */
	private hour: number | undefined

	/** Says something the editor does not show, once a preview */
	private tellOnce(key: string, text: string): void {
		if (this.told.has(key)) return
		this.told.add(key)
		this.editor.say(text)
	}

	/** What was said once a preview (`tellOnce`) */
	private readonly told = new Set<string>()

	/** @internal */
	constructor(
		private readonly editor: CinematicPreviewHost,
		private readonly options: CinematicPreviewOptions
	) {
		const kit = editor.drawing.renderer.kit
		// the world (CN3): made as Play here makes its game, of the map as it is, from the seat Play here plays as, drawn on
		// the editor's stage by the editor's own renderer
		this.world = new PreviewWorld({
			game: () => ({ rules: editor.options.rules, view: editor.view }),
			map: () => editor.map,
			pack: () => editor.pack,
			data: () => editor.data.asData(),
			player: () => editor.playAs,
			state: editor.drawing.state,
			show: (snapshot, alpha) => {
				if (snapshot) editor.drawing.showSnapshot(snapshot, alpha)
				else editor.drawing.setAlpha(alpha)
				editor.redraw()
			},
			say: (text) => editor.say(text),
			log: clientLog
		})
		// the lite client's screen and transitions, drawn by the renderer's stages
		const passes = editor.stage.cinematicPasses(kit.timers, (x, z) => editor.doc.terrain.heightAt(x, z))
		this.screen = passes.screen
		this.screen.setLook(editor.view.cinematics?.screen?.look)
		this.screen.resolve = (path: string) => editor.assets.textureUrl(path)
		this.screen.onBox = (box: Parameters<Ui['setScreenBox']>[0]) => this.ui.setScreenBox(box)
		this.transitions = passes.transitions
		for (const transition of editor.view.cinematics?.transitions ?? []) this.transitions.registry.add(transition)
		// nothing of the HUD shows in the editor: the box goes at the foot of the picture, not above a console
		this.ui.setHudHidden(true)
		this.ui.setDialogLook({ ...editor.view.cinematics?.dialog })
		this.dialog = new DialogQueue(
			{
				show: (line) => {
					this.ui.setLine(line)
					// said as it plays, once: not again each time an edit shows the cinematic over (paused, or a key dragged),
					// one voice on top of another
					if (this.isRunning && this.voiced !== line.id) {
						this.voiced = line.id
						editor.drawing.sounds?.say(line.voice, line.id, { always: true })
					}
					return () => {
						if (this.ui.line()?.id === line.id) this.ui.setLine(null)
					}
				}
			},
			{ speakers: () => editor.view.cinematics?.speakers, look: () => this.ui.dialogLook() }
		)
		const state = editor.drawing.state
		const preview = this
		this.stage = {
			// what the editor has none of (tracks, the HUD, the minimap, the game's events): said once in the log when asked
			...nullCinematicStage(clientLog),
			camera: {
				pose: () => editor.camera.pose(),
				// the view is left alone while the world catches up (the cinematic run again from a moment before): the seek
				// put it where the cinematic has it at the moment, and where it was flown since is yours
				setPose: (pose) => {
					if (!this.catching) editor.camera.setPose(pose)
				},
				shake: (strength) => {
					if (!this.catching) editor.camera.shake(editor.camera.focus.x, editor.camera.focus.z, strength)
				}
			},
			view: (name) => {
				const camera = editor.map.cameras.find((each) => each.name === name)
				return camera && { x: camera.x, z: camera.z, distance: camera.distance, yaw: camera.yaw, pitch: camera.pitch }
			},
			path: (name) => editor.map.paths.find((each) => each.name === name)?.points,
			get eases() {
				return options.eases()
			},
			get lanes() {
				return options.lanes()
			},
			transitions: this.transitions.registry,
			// the picture's look and lens (B5), over the editor's picture of the map
			picture: {
				get: () => editor.drawing.picture?.cinematic ?? {},
				set: (state) => {
					if (editor.drawing.picture) editor.drawing.picture.cinematic = { ...editor.drawing.picture.cinematic, ...state }
				},
				reset: () => {
					if (editor.drawing.picture) editor.drawing.picture.cinematic = null
				},
				now: () => editor.drawing.picture?.beneath ?? {},
				finished: () => editor.drawing.picture?.quality === 'on'
			},
			transition: {
				begin: (def, options, at) => this.transitions.begin(def, options, at),
				set: (t, elapsed) => this.transitions.set(t, elapsed),
				end: () => this.transitions.end()
			},
			cinematic: (id) => cinematicDefOf(editor.view.cinematics?.defs?.[id]),
			screen: {
				get: () => this.screen.state,
				set: (changed) => this.screen.set(changed),
				reset: () => this.screen.reset()
			},
			// a unit by its name: the world's while one is drawn (a unit put down by the cinematic is named too), else the map's
			named: (name) => (editor.drawing.worldShown ? this.world.named(name) : editor.map.objects.find((object) => object.name === name)?.id),
			entities: () => {
				const me = this.me()
				if (editor.drawing.worldShown) {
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
							enemy: of.owner !== me && of.owner !== MAP_NEUTRAL,
							...(of.name !== undefined && { name: of.name })
						})
					}
					return out
				}
				return editor.map.objects.map((object) => ({
					id: object.id,
					type: object.type,
					owner: object.owner,
					x: object.x,
					z: object.z,
					mine: object.owner === me,
					enemy: object.owner !== me && object.owner !== MAP_NEUTRAL && object.owner !== MAP_CREEPS,
					...(object.name !== undefined && { name: object.name })
				}))
			},
			region: (name) => {
				const region = editor.map.regions.find((each) => each.name === name)
				return region && { x: region.shape.x, z: region.shape.z }
			},
			units: (who) => {
				const me = this.me()
				const takes = (owner: number) => {
					if (who === 'everyone') return true
					if (who === 'me') return owner === me
					return owner !== me && owner !== MAP_NEUTRAL && owner !== MAP_CREEPS
				}
				if (editor.drawing.worldShown) {
					const out: number[] = []
					for (const entity of state.entities.values()) if (!entity.hidden && takes(entity.owner)) out.push(entity.id)
					return out
				}
				return editor.map.objects.filter((object) => takes(object.owner)).map((object) => object.id)
			},
			// the world's (CN3): an order lands at its next tick, as in the game
			send: (command) => this.world.send(command),
			// the director (CI1): the world takes its commands while the cinematic plays, where the game has it
			directs: () => this.world.directs(),
			direct: (command) => this.world.direct(command),
			directing: (cinematic, playing) => this.directing(cinematic, playing),
			// a fight's blows are the drawn clip's (CN4); none are drawn while the world catches up, so a fight run again
			// takes its seconds for the blow
			marks: (id, listener) => kit.onMark(id, listener),
			swing: (id) => (this.catching ? undefined : kit.swing(id)),
			// what the waits tied to the world read (CN2): the world's snapshots as drawn; none until there is a world
			get world() {
				return preview.world.ready ? preview.world.cutWorld : null
			},
			// slow motion (B6): the world's pace and the editor's animations
			time: {
				local: true,
				rate: (rate, run) => {
					this.world.rate = rate ?? 1
					this.world.runsHeld = rate !== null && !!run
					editor.scene.animationTimeScale = rate ?? 1
				}
			},
			// the hour drawn (B6): the editor's preview of an hour; the map's look is the Look panel's to preview
			env: {
				hour: (hour) => {
					this.hour = hour ?? undefined
					editor.drawing.showHour(hour ?? 12)
				},
				get hourNow() {
					return preview.hour ?? 12
				},
				look: () => preview.tellOnce('look', 'The cinematic changes the map’s look: the editor shows it in Play in game'),
				restore: () => {}
			},
			// a cinematic's sound (D1): the editor's sounds, while the editor is heard (its sound on)
			get audio() {
				const sounds = editor.drawing.sounds
				return sounds
					? {
							music: (tracks: string[], options: { crossfade?: number; volume?: number }) => sounds.setMusic(tracks, options),
							musicNow: () => sounds.musicTracks,
							musicVolume: (level: number, seconds: number) => sounds.musicVolume(level, seconds),
							// held while it plays (CN50): faded, filtered, paused with the preview, reached by code
							play: (name: string, play: SoundPlay) => sounds.sound(name, play),
							scale: (bus: Bus, level: number, seconds: number) => sounds.scale(bus, level, seconds),
							playingMusic: () => sounds.playingMusic(),
							// a video's sound through the editor's (CN52)
							media: (element: HTMLMediaElement, bus: Bus) => sounds.routeMedia(element, bus)
						}
					: null
			},
			// a model for the cinematic alone (B6), on the editor's map
			prop: async (model, at, options) => {
				const def = typeof model === 'string' ? editor.view.units.looks[model]?.model : model
				if (!def) return undefined
				void at
				void options
				return void editor.stage.notYet("a cinematic's own models (its props)")
			},
			// a cinematic's own interface (C4), over the editor's view; pinned to the map's units
			ui: {
				mount: (element, _layer, z) => {
					const host = document.createElement('div')
					Object.assign(host.style, { position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: String(10 + (z ?? 0)) })
					element.style.pointerEvents ||= 'auto'
					host.append(element)
					editor.canvas.parentElement?.append(host)
					return () => host.remove()
				},
				pin: (element, at, pinOptions) => {
					element.style.pointerEvents ||= 'auto'
					const pin = this.pinsOf().pin(element, at, pinOptions)
					return () => pin.remove()
				}
			},
			// a video of the video lane's, from the map's files, the game's, the shared ones; drawn into the editor's
			// picture under the screen's pass, as the game draws it (CI4)
			videoUrl: (path) => editor.assets.videoUrl(path),
			videos: { show: (element, options) => this.screen.video(element, options) },
			// a choice's menu, drawn over the view as the dialog box is (C3)
			choice: {
				show: (menu, pick) => {
					const shown = { ...menu, pick }
					this.ui.setChoice(shown)
					return () => {
						if (this.ui.choice() === shown) this.ui.setChoice(null)
					}
				}
			},
			// the panel's keys a wait hears (Enter where no line shows)
			onInput: (listener) => {
				this.inputs.add(listener)
				return () => this.inputs.delete(listener)
			},
			releaseClip: (id) => kit.releaseClip(id),
			stopClip: (id) => kit.stopClip(id),
			hide: (id, hidden) => kit.hide(id, hidden),
			tint: (id, color) => kit.tint(id, color),
			ink: (id, look) => kit.ink(id, look),
			flash: (id, color, seconds) => kit.flash(id, color, seconds),
			fx: (name, play) => kit.fx.play(name, play),
			where: (id) => {
				const entity = state.get(id)
				return entity ? { x: entity.pos.x, z: entity.pos.z } : undefined
			},
			playClip: (id, clip, play) => kit.playClip(id, clip, play),
			dialog: this.dialog,
			words: (text) => wordsFor(toMessage(text), editor.registry, editor.view.hud?.messages)
		}
		const host: CinematicHost = {
			stage: this.stage,
			log: clientLog,
			// the view's entries are the game's: their hooks are its code, which may want a game (Play in game runs them), run
			// here only where the panel says (`hooks`); their parts of interface are only interface, shown here as the game
			// shows them
			entry: (id) => {
				const entry = editor.view.cinematics?.defs?.[id]
				if (entry && this.options.hooks?.()) return entry
				const ui = entry && typeof entry === 'object' && 'ui' in entry ? entry.ui : undefined
				return ui ? { ui } : undefined
			},
			// the cinematic holds the game (`PlayOptions.hold`): the world stands, but for a tick a director's command asks
			hold: () => {
				this.world.holds++
				let letGo = false
				return () => {
					if (letGo) return
					letGo = true
					this.world.holds--
				}
			},
			lockInput: () => () => {},
			hideHud: () => () => {},
			frame: (info) => this.screen.setFrame(info?.letterbox ?? false),
			// the view stays where the cinematic has it: the panel keys it from there (K)
			camera: { pose: () => editor.camera.pose(), setPose: () => {}, easeTo: () => {} },
			held: () => false,
			preload: () => Promise.resolve()
		}
		this.director = new CinematicPlayer(host)
		// the scene's stand-in gives the portraits' stage (`LiteEditorDrawing`)
		this.portraits = new Portraits({
			stage: editor.scene.portraitStage,
			assets: editor.assets,
			materials: editor.view.units.materials,
			modelOf: (id) => (editor.drawing.worldShown ? kit.drawn(id)?.visual.model : undefined),
			look: (type) => editor.view.units.looks[type],
			kindOf: (type) => (editor.registry.units.has(type) ? editor.registry.unit(type).kind : undefined),
			resolve: (unit) => (typeof unit === 'number' ? unit : this.stage.named?.(unit)),
			typeOf: (id) => (editor.drawing.worldShown ? state.get(id)?.state.type : editor.map.objects.find((object) => object.id === id)?.type),
			still: (type) => {
				const model = editor.view.units.looks[type]?.model
				if (!model) return Promise.resolve(undefined)
				return editor.drawing.modelPreview(model.src)
			}
		})
		const dialog = this.dialog
		const portraits = this.portraits
		this.hud = {
			ui: this.ui,
			dialog,
			keys: { key: (id: string) => (id === 'dialog.next' ? editor.keys.key('cinematic.next-line') : '') },
			view: editor.view,
			// the box is drawn in a layer scaled as the HUD is: over the editor's view, at the size it is made (no player's size)
			hud: { scale: () => 1 },
			skipLine: () => void dialog.next(),
			portraits,
			setDialogLook: (look: Parameters<HudClient['setDialogLook']>[0]) => this.ui.setDialogLook({ ...(look ?? editor.view.cinematics?.dialog) })
		} as unknown as HudClient
	}

	/**
	 * Draws the preview's dialog box (the HUD's own, in the game's look, as Play here draws the game) into an element
	 * over the view: the scene's element, as the Cinematic panel puts it. Gives back what takes it out
	 */
	mount(element: HTMLElement): () => void {
		const layer = document.createElement('div')
		layer.className = 'pointer-events-none absolute inset-0 z-10 [&_button]:pointer-events-auto'
		layer.dataset.cinematicPreviewHud = ''
		applyTokens(layer, GAME_LOOK())
		element.append(layer)
		const dispose = render(() => [createComponent(DialogWidget, { client: this.hud }), createComponent(Choice, { client: this.hud })], layer)
		return () => {
			dispose()
			layer.remove()
		}
	}

	/** The line whose voice was said last, as it played (`DialogQueue`'s show): said again only once ▶ is pressed again */
	private voiced: number | string | undefined

	/** Whether it plays now (the transport's ▶), as a signal */
	running(): boolean {
		this.runningSignal[0]()
		return this.isRunning
	}

	/** Seconds into the cinematic the preview is at: the moment the world catches up to, while it does */
	get time(): number {
		if (this.wanted !== undefined) return this.wanted
		if (this.catching) return this.target
		return this.playing && !this.over ? this.playing.clock.time : 0
	}

	/** Whether the world is behind the playhead and catching up to it (`catchUp`): a scrub, an edit, a world made anew */
	get catchingUp(): boolean {
		return this.catching || this.wanted !== undefined
	}

	/**
	 * Settles once the world has caught up with the playhead (at once where it has): what a test waits on after a seek or
	 * a show. Where no frame comes (a test), the catching up is started here
	 */
	async settled(): Promise<void> {
		while (this.catchingUp) {
			if (!this.catching) void this.catchUp()
			await new Promise<void>((resolve) => this.settledWaiters.push(resolve))
		}
	}

	/** The seat the preview plays from: the world's, else whom Play here plays as, else the map's first player */
	private me(): number | undefined {
		return this.world.playerId ?? this.editor.playAs ?? this.editor.map.players[0]?.id
	}

	/** How many plays of each cinematic say they play here (`Stage.directing`): the preview plays one anew often */
	private readonly directed = new Map<string, number>()

	/**
	 * Says to the world that a cinematic began or ended on this screen, for its director's commands to be taken: once
	 * for the plays of it there are (the preview plays the same cinematic anew at every edit and every scrub, and the
	 * one before ends a moment after the next began: told as it is, the world would hear it end last)
	 */
	private directing(cinematic: string, playing: boolean): void {
		const count = (this.directed.get(cinematic) ?? 0) + (playing ? 1 : -1)
		if (count > 0) this.directed.set(cinematic, count)
		else this.directed.delete(cinematic)
		if ((playing && count === 1) || (!playing && count <= 0)) this.tellDirecting(cinematic, playing)
	}

	/** Tells the world what plays here: as it is said, and again to a world made or loaded anew */
	private tellDirecting(cinematic: string, playing: boolean): void {
		if (this.world.directs()) this.world.send({ type: 'cinematicPlaying', cinematic, playing } as never)
	}

	/** Whether a waiting line stands its clock still now (moved on by Enter, `next`) */
	get held(): boolean {
		return !!this.playing?.clock.held
	}

	/** The cut playing, for a test or a panel of the game's: its clock, its lanes' state */
	get cut(): Playing['cut'] | undefined {
		return this.playing?.cut
	}

	/**
	 * Shows a cinematic at a time: played from there anew, paused unless the transport plays. What the panel calls as it
	 * opens one, and after every edit
	 */
	show(def: CinematicDef, at: number, params?: Record<string, unknown>): void {
		// back with its panel; or one released by a panel that closed is over, as this one shows now
		if (CinematicPreview.released === this) this.reclaim()
		else CinematicPreview.taken()
		this.def = def
		this.params = params && Object.keys(params).length ? params : undefined
		this.length = cinematicLength(def, this.options.lanes().list())
		// the world is of this cinematic as it is, on the map as it is: another, and its checkpoints are of nothing
		const key = JSON.stringify(this.params ?? {})
		const version = this.editor.doc.version
		const same = !!this.shown && this.shown.def === def && this.shown.params === key && this.shown.version === version
		this.shown = { def, params: key, version }
		if (!same) {
			this.spans = statefulSpans(def)
			this.world.forget()
			// a fight's staging loaded ahead: run again, its commands land on the same tick
			if (hasFight(def)) void fightsLoaded()
		}
		this.restart(at)
		this.want(this.clamp(at))
	}

	/** Moves the preview to a time: the camera, the screen, the lines and the units are what the cinematic has then */
	seek(at: number): void {
		// a loop round again, or a jump while it plays: its lines said again
		if (this.isRunning) this.voiced = undefined
		if (!this.playing || this.over) this.restart(at)
		else this.playing.seek(this.clamp(at))
		// the world catches up to the moment, once the drag rests
		this.want(this.clamp(at))
	}

	/** The world is to catch up to a moment of the clock, once the drag of the playhead rests (`WANTED_FRAMES`) */
	private want(at: number): void {
		this.wanted = at
		this.wantedFor = 0
	}

	/** Plays from where it is (from the start of the loop, or of the cinematic, where it stands at the end) */
	play(): void {
		if (!this.def) return
		const loop = this.region
		if (this.time >= this.length - BEFORE_END * 2 || (loop && (this.time < loop.from || this.time >= loop.to))) this.seek(loop?.from ?? 0)
		this.voiced = undefined
		this.setRunning(true)
		this.playing?.resume()
		// the view is the cinematic's while it plays: the editor's keys and dragging do not move it
		this.editor.camera.held = true
	}

	/** Holds it where it is: the picture stands, the view is the editor's to fly again */
	pause(): void {
		this.setRunning(false)
		this.playing?.pause()
		this.editor.camera.held = false
	}

	/** How fast it plays against the editor's time: 2 is twice as fast */
	get rate(): number {
		return this.speed
	}

	/** Sets how fast it plays (`rate`) */
	setRate(rate: number): void {
		this.speed = rate
		this.playing?.rate(rate)
	}

	/** The stretch played over and over (`CutLoop`), or none: it plays on to the end and stops there */
	get loop(): CutLoop | null {
		return this.region
	}

	/** Sets the stretch played over and over (`loop`); none, or one that ends before it starts, plays on to the end */
	setLoop(loop: CutLoop | null): void {
		this.region = loop && loop.to > loop.from ? loop : null
		if (this.playing) this.playing.clock.loop = this.region
	}

	/** Moves the line on screen on, as Enter does in the game. Whether there was one */
	next(): boolean {
		return this.dialog.next()
	}

	/**
	 * A frame of the editor: the cinematic moved on by `dt` while it plays (stopping a hair before its end, unless it
	 * loops), and the screen's pass with it. Gives back whether it reached its end and stopped
	 */
	frame(dt: number): boolean {
		let ended = false
		const playing = this.playing
		if (playing && !this.over) {
			// the map changed under the world: made anew, from the start, as the drag of what changed rests
			if (this.shown && this.shown.version !== this.editor.doc.version) {
				this.shown.version = this.editor.doc.version
				this.world.forget()
				this.want(this.time)
			}
			if (this.wanted !== undefined) {
				// the world is behind the playhead: it catches up once the drag rests, and the clock waits for it
				if (!this.catching && ++this.wantedFor >= WANTED_FRAMES) void this.catchUp()
			} else if (!this.catching && this.isRunning) ended = this.run(playing, dt)
		}
		this.pins?.update(1, this.editor.canvas.clientWidth, this.editor.canvas.clientHeight)
		this.transitions.armed = this.isRunning
		this.transitions.frame()
		this.screen.frame()
		return ended
	}

	/** A frame of the cinematic playing: moved on by `dt` of the screen, stopping a hair before its end unless it loops. Whether it ended */
	private run(playing: Playing, dt: number): boolean {
		const { clock } = playing
		const left = this.length - BEFORE_END - clock.time
		let screen = dt
		let ended = false
		if (!clock.loop && !clock.held && dt * clock.rate >= left) {
			screen = left > 0 && clock.rate > 0 ? left / clock.rate : 0
			ended = true
		}
		if (screen > 0 && clock.rate > 0) this.stepBy(playing, screen * clock.rate)
		if (ended) this.pause()
		return ended
	}

	/**
	 * Moves the cinematic and the world on together by `seconds` of the cinematic's screen (the screen's seconds at the
	 * clock's rate: what its timers count), cut at the world's ticks: the cinematic goes up to the next tick, the tick
	 * runs with what the cinematic sent, and so on, so that an order lands on the same tick however the frames fall. A
	 * checkpoint is taken a tick after every whole second of the clock. A loop gone round is a jump back: the world is run
	 * again from there (`want`)
	 */
	private stepBy(playing: Playing, seconds: number): void {
		const { clock, cut } = playing
		const rate = clock.rate
		if (rate <= 0) return
		let left = seconds
		for (let guard = 0; left > 1e-9 && guard < 100_000; guard++) {
			const sub = Math.min(left, this.world.untilTick())
			const before = clock.time
			cut.frame(sub / rate)
			if (clock.time < before - 1e-9) {
				// (the world stands where the step began: it was not moved on by it)
				this.worldAt = before
				this.want(clock.time)
				return
			}
			if (this.world.advance(sub) && !clock.held && clock.time >= this.nextCheckpoint && this.world.ready) {
				this.world.checkpoint(clock.time)
				this.nextCheckpoint = Math.floor(clock.time) + 1
			}
			this.worldAt = clock.time
			left -= sub
		}
	}

	/** Whether a moment of the clock is one to run the world on from: outside every fight and sequence (`statefulSpans`) */
	private usable(at: number): boolean {
		return !this.spans.some(([from, to]) => at > from + 1e-6 && at < to - 1e-6)
	}

	/** A wait of the cinematic's moved on, as the player's Enter would: a line that waits, or a wait for a key */
	private moveOn(): void {
		if (this.dialog.next()) return
		this.input({ kind: 'key', code: 'Enter', key: 'Enter' })
	}

	/**
	 * The world catches up with the playhead (see the top of this file): loaded from the latest checkpoint before the
	 * moment wanted that is no fight's or sequence's middle (or made anew for the start; or run on from where it stands,
	 * where that is nearer), the cinematic played again from there, and both moved on together a tick at a time to the
	 * moment, in slices of a frame. A moment wanted meanwhile starts it over; the clock, paused, is let go of at the end
	 * where the transport plays
	 */
	private async catchUp(): Promise<void> {
		if (this.catching) return
		this.catching = true
		try {
			while (this.wanted !== undefined) {
				const target = this.wanted
				this.target = target
				this.wanted = undefined
				const def = this.def
				if (!def) break
				const checkpoint = this.world.nearest(target, (at) => this.usable(at))
				// where the world stands, where that is at or before the moment and later than any checkpoint
				const live =
					this.world.ready && this.worldAt <= target + 1e-6 && this.usable(this.worldAt) && (!checkpoint || checkpoint.at <= this.worldAt + 1e-6)
				let from: number
				let made: boolean
				if (live) {
					from = this.worldAt
					made = true
				} else if (checkpoint) {
					from = checkpoint.at
					made = await this.world.load(checkpoint)
				} else {
					from = 0
					made = await this.world.make()
				}
				if (!made) {
					// no world (the map cannot be played here): the cinematic plays without one, as the panel's lines and camera
					this.editor.drawing.showWorld(false)
					this.worldAt = 0
					continue
				}
				// the world's units in the place of the map's objects, as the world stands
				if (!this.editor.drawing.worldShown) {
					this.editor.drawing.showWorld(true)
					this.world.refresh()
				}
				// a fight's staging loaded before the first tick: run again, its commands land on the same tick
				if (hasFight(def)) await fightsLoaded()
				// a newer moment, or another cinematic, while the world was made: over again
				if (this.wanted !== undefined || this.def !== def) continue
				// a world made or loaded anew hears what plays here, before the first command of the director's
				if (!live) for (const cinematic of this.directed.keys()) this.tellDirecting(cinematic, true)
				// the cinematic from where the world stands (the seek put it at the moment wanted; it is run again from here)
				this.restart(from)
				const playing = this.playing
				if (!playing) continue
				const { clock, cut } = playing
				this.worldAt = from
				clock.resume()
				let spent = 0
				let deadline = performance.now() + SLICE
				while (clock.time < target - 1e-6 && this.wanted === undefined && this.playing === playing) {
					// a wait that never comes (a world held still, a unit that cannot arrive): the moment is jumped to
					if (spent > target - from + MOST_EXTRA) {
						cut.seek(target)
						break
					}
					if (clock.held) this.moveOn()
					const tick = 1 / this.world.tickRate
					const sub = Math.min(tick, this.world.untilTick(), clock.held ? tick : Math.max(target - clock.time, 1e-6))
					this.stepBy(playing, sub)
					spent += sub
					// what the lanes do a moment later (a fight staged as its code comes) is done before the next tick, as between frames
					for (let i = 0; i < 4; i++) await Promise.resolve()
					if (performance.now() > deadline) {
						await nextFrame()
						deadline = performance.now() + SLICE
					}
				}
				if (this.playing !== playing) continue
				if (!this.isRunning) clock.pause()
				this.editor.redraw()
			}
		} finally {
			this.catching = false
			for (const waiter of this.settledWaiters.splice(0)) waiter()
		}
	}

	/**
	 * Takes the preview off the editor: nothing plays, the screen and the dialog box are clear, and the view keeps where
	 * it is but goes back to the editor's lens and roll. What the panel does as it closes, or shows no cinematic
	 */
	stop(): void {
		if (!this.def && !this.playing) return
		this.pause()
		this.director.stopAll()
		this.playing = null
		this.def = undefined
		// the world goes with it: the map's things are drawn again
		this.wanted = undefined
		this.shown = undefined
		this.directed.clear()
		this.world.dispose()
		this.editor.drawing.showWorld(false)
		this.transitions.end()
		if (this.editor.drawing.picture) this.editor.drawing.picture.cinematic = null
		this.screen.reset()
		this.screen.setFrame(false, 0)
		this.dialog.skipAll()
		this.told.clear()
		const { distance, pitch } = this.editor.camera.pose()
		this.editor.camera.easeTo({ distance, pitch })
	}

	/** The preview let go of by its panel while it played (`release`): one at most, taken off as another shows */
	private static released: CinematicPreview | undefined
	/** What takes a released preview off: its frames and its dialog box */
	private releasedOff?: () => void

	/**
	 * Lets it play on to its end with no panel: its panel closed (or went behind another's tab) while it played, and a
	 * cinematic that runs runs on, as in the game. It moves on with the editor's frames (`editor.screen.onFrame`), draws its
	 * dialog box into `element` (the scene's), and is taken off for good (`dispose`) at its end, as another preview
	 * shows, or as the editor plays the map. One not playing is taken off at once
	 */
	release(element?: HTMLElement | null, options: { keep?: boolean } = {}): void {
		// (kept: its panel is only hidden, and shows it again; else it is gone for good once over)
		const over = () => (options.keep ? this.reclaim(true) : this.dispose())
		// released already (its panel hid, then closed): released again on these terms
		if (CinematicPreview.released === this) this.reclaim()
		if (!this.isRunning || this.over) return over()
		CinematicPreview.taken()
		CinematicPreview.released = this
		const unmount = element ? this.mount(element) : undefined
		const stopFrames = this.editor.panelScene.onFrame((dt) => {
			if (this.frame(dt) || !this.isRunning || this.editor.playing()) over()
			// (playing: frames go on, whatever the editor does when idle)
			else this.editor.redraw()
		})
		this.releasedOff = () => {
			stopFrames()
			unmount?.()
		}
	}

	/** Takes off the preview released by a panel, if one plays: another is about to show */
	static taken(): void {
		CinematicPreview.released?.dispose()
	}

	/** Back with its panel (shown again), or stopped where it was kept (`stop`): its own frames and dialog box gone */
	private reclaim(stop = false): void {
		if (CinematicPreview.released === this) CinematicPreview.released = undefined
		const off = this.releasedOff
		this.releasedOff = undefined
		off?.()
		if (stop) this.stop()
	}

	/** Takes it off (`stop`) for good, and its screen's pass with it */
	dispose(): void {
		this.reclaim()
		this.stop()
		this.setRunning(false)
		this.portraits.dispose()
		this.pins?.layer.remove()
		this.transitions.dispose()
		this.screen.dispose()
	}

	private setRunning(running: boolean): void {
		this.isRunning = running
		this.runningSignal[1](running)
		if (running) CinematicPreview.running.add(this)
		else CinematicPreview.running.delete(this)
		CinematicPreview.runningCount[1](CinematicPreview.running.size)
	}

	/** The previews playing, whichever panel or none holds them */
	private static readonly running = new Set<CinematicPreview>()
	private static readonly runningCount = createSignal(0)

	/** Whether a cinematic plays in the editor's view now, as a signal: what the empty map's card gives way to */
	static playing(): boolean {
		return CinematicPreview.runningCount[0]() > 0
	}

	private clamp(at: number): number {
		return Math.min(Math.max(at, 0), Math.max(this.length - BEFORE_END, 0))
	}

	/** Plays the cinematic anew from `at`: the one before makes way (its lines, tints and clips taken back) */
	private restart(at: number): void {
		const def = this.def
		if (!def) return
		const playing = this.director.play(def, {
			startAt: this.clamp(at),
			rate: this.speed,
			skippable: false,
			...(this.params && { params: this.params })
		})
		this.playing = playing
		this.over = false
		void playing.done.then(() => {
			if (this.playing === playing) this.over = true
		})
		playing.clock.loop = this.region
		this.nextCheckpoint = Math.floor(this.clamp(at)) + 1
		if (!this.isRunning) playing.pause()
	}
}
