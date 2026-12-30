/**
 * The cinematics on the renderer of our own (`lite/cinematics`). What plays a cinematic there is the client's own
 * director, cut and lanes, so their tests hold on both; here the stage they are played on is held to the same
 * timelines: the screen's cases (`cinematicScreen.test.ts`) and the transitions' (`cinematicTransition.test.ts`) run
 * against the client's plain stage and against the lite passes, and what the lite passes write for the renderer's
 * stages (`ScreenStages`) is held to the client's arithmetic. Then the bridge: the rules are told how a cinematic
 * ended by its real ending, a skip, the hands off and back, the game held and let go, a game's transition in GLSL or
 * as a Babylon pass refused by name
 */
import { describe, expect, it, vi } from 'vitest'
import { barShares, type CinematicPose, CinematicPlayer, Cut, DEFAULT_SCREEN, EaseRegistry, readCinematic, type ScreenState, type TransitionDef, TransitionRegistry } from '@v12-engine/client'
import { createScreenStages, type ScreenStages, TRANSITION_KINDS } from '@v12-engine/render'
import { nullCinematicStage, type Stage } from '#client/client/cinematic'
import type { CinematicHost } from '#client/client/cinematics/player'
import { createUi } from '#client/client/ui'
import { ViewTimers } from '#client/client/viewTimers'
import { LiteCinematicBridge, LiteScreenPass, LiteTransitionPass, refusedTransition } from '#client/lite/cinematics/index'

const SIZE = { width: 1600, height: 900, clientWidth: 800, clientHeight: 450 }
const POSE: CinematicPose = { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }
const quiet = { info() {}, warn() {}, error() {}, debug() {} } as never

/** The lite screen pass over stages of plain data */
function liteScreen() {
	const stages = createScreenStages()
	const timers = new ViewTimers()
	const pass = new LiteScreenPass({ stages, size: () => SIZE, picture: async () => ({}) as never }, timers)
	return { stages, timers, pass }
}

/** A stage with a screen: the client's plain one (`cinematicScreen.test.ts`), or the lite pass */
function screenStage(kind: 'plain' | 'lite') {
	let screen: ScreenState = { ...DEFAULT_SCREEN }
	const lite = kind === 'lite' ? liteScreen() : undefined
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => POSE, setPose: () => {}, shake: () => {} },
		screen: lite
			? { get: () => lite.pass.state, set: (state: Partial<ScreenState>) => lite.pass.set(state), reset: () => lite.pass.reset() }
			: { get: () => screen, set: (state: Partial<ScreenState>) => (screen = { ...screen, ...state }), reset: () => (screen = { ...DEFAULT_SCREEN }) },
		where: () => undefined,
		playClip: () => true,
		say: () => () => {}
	} as Stage
	const cut = new Cut(stage)
	const run = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			cut.frame(1 / 60)
			lite?.pass.frame()
			await Promise.resolve()
		}
		await Promise.resolve()
	}
	return { cut, stage, run, screen: () => stage.screen!.get(), lite }
}

describe.each(['plain', 'lite'] as const)('the screen of a cinematic on the %s stage', (kind) => {
	it('plays from a def onto the stage, sampled at the cut’s time', async () => {
		const { cut, run, screen, lite } = screenStage(kind)
		const def = readCinematic({
			id: 'bars',
			lanes: [
				{
					id: 's',
					kind: 'screen',
					items: [
						{ at: 0, for: 2, letterbox: 2.39, in: 0.5, out: 0.5, ease: 'linear' },
						{ at: 1, for: 1, fade: 1, in: 0, out: 0 }
					]
				}
			]
		})
		const done = cut.play(def)
		await run(0.25)
		expect(screen().bars.amount).toBeCloseTo(0.5, 1)
		if (lite) {
			// what the renderer's frame is told: the bars as shares by side, by the client's arithmetic
			const shares = barShares(screen().bars, SIZE.width / SIZE.height)
			expect(lite.stages.frame?.bars).toEqual([shares.top, shares.bottom, 0, 0])
			expect(shares.top).toBeGreaterThan(0)
			expect(lite.pass.box).toEqual({ x: 0, y: shares.top, w: 1, h: 1 - shares.top - shares.bottom })
		}
		await run(1)
		expect(screen().bars.amount).toBe(1)
		expect(screen().fade.opacity).toBe(1)
		if (lite) expect(lite.stages.frame?.fade).toEqual({ colour: [0, 0, 0], opacity: 1 })
		await run(1)
		await done
		expect(screen().bars.amount).toBe(0)
		expect(screen().fade.opacity).toBe(0)
		if (lite) {
			// nothing asked: the stages draw no frame, and the HUD has the whole screen again
			lite.pass.frame()
			expect(lite.stages.frame).toBeUndefined()
			expect(lite.pass.on).toBe(false)
			expect(lite.pass.box).toEqual({ x: 0, y: 0, w: 1, h: 1 })
		}
	})

	it('cut.screen eases on the cut’s clock, and a pause holds it', async () => {
		const { cut, run, screen, lite } = screenStage(kind)
		const done = cut.screen.letterbox(2.39, 1, { color: 'white', soft: 0.02 })
		await run(0.5)
		expect(screen().bars).toMatchObject({ kind: 'letterbox', ratio: 2.39 })
		expect(screen().bars.amount).toBeCloseTo(0.5)
		cut.clock.pause()
		await run(0.5)
		expect(screen().bars.amount).toBeCloseTo(0.5)
		cut.clock.resume()
		await run(0.6)
		await done
		expect(screen().bars.amount).toBe(1)
		void cut.screen.vignette(0.7, 0.3, 0)
		void cut.screen.tint('#00f', 0.4, 0)
		void cut.screen.blur(6, 0)
		void cut.screen.crop({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 }, 0)
		await run(0.1)
		expect(screen()).toMatchObject({ vignette: { amount: 0.7, softness: 0.3 }, tint: { color: [0, 0, 1], amount: 0.4 }, blur: 6 })
		if (lite) {
			expect(lite.stages.blur).toBe(6)
			expect(lite.stages.frame).toMatchObject({
				barColour: [1, 1, 1],
				barSoft: 0.02,
				vignette: { amount: 0.7, softness: 0.3 },
				tint: { colour: [0, 0, 1], amount: 0.4 },
				crop: [0.1, 0.1, 0.8, 0.8],
				stretch: [1, 1]
			})
		}
	})

	it('is put back when the cinematic is over, but its fade', async () => {
		const { stage, lite } = screenStage(kind)
		const host: CinematicHost = {
			stage,
			log: quiet,
			entry: () => undefined,
			hold: () => () => {},
			lockInput: () => () => {},
			hideHud: () => () => {},
			frame: () => {},
			camera: { pose: () => POSE, setPose: () => {}, easeTo: () => {} },
			held: () => false,
			preload: async () => {}
		}
		const player = new CinematicPlayer(host)
		const playing = player.play(async (cut) => {
			await cut.screen.letterbox(2.39, 0)
			await cut.screen.vignette(0.5, 0.5, 0)
			await cut.fade(1, 0)
		})
		for (let i = 0; i < 10; i++) {
			player.frame(1 / 60)
			await Promise.resolve()
		}
		await playing.done
		const screen = stage.screen!
		expect(screen.get().bars.amount).toBe(0)
		expect(screen.get().vignette.amount).toBe(0)
		expect(screen.get().fade.opacity).toBe(1)
		if (lite) {
			lite.pass.frame()
			expect(lite.stages.frame).toMatchObject({ bars: [0, 0, 0, 0], fade: { opacity: 1 } })
		}
	})

	it('skipped mid-fade, leaves the screen as its end would: the lane’s fade is not kept half way', async () => {
		const { stage, lite } = screenStage(kind)
		const host: CinematicHost = {
			stage,
			log: quiet,
			entry: () => undefined,
			hold: () => () => {},
			lockInput: () => () => {},
			hideHud: () => () => {},
			frame: () => {},
			camera: { pose: () => POSE, setPose: () => {}, easeTo: () => {} },
			held: () => false,
			preload: async () => {}
		}
		const player = new CinematicPlayer(host)
		// in from black, as the Hill Moot's opening does, and out to it at the very end
		const def = readCinematic({
			id: 'from-black',
			length: 6,
			lanes: [
				{
					id: 's',
					kind: 'screen',
					items: [
						{ at: 0, for: 6, letterbox: 2.39, in: 0.5, out: 0.5 },
						{ at: 0, for: 1.4, fade: 1, in: 0, out: 1.4 },
						{ at: 5, for: 1, fade: 1, in: 1, out: 0 }
					]
				}
			]
		})
		const playing = player.play(def)
		for (let i = 0; i < 30; i++) {
			player.frame(1 / 60)
			await Promise.resolve()
		}
		expect(stage.screen!.get().fade.opacity).toBeGreaterThan(0.4)
		playing.stop('skipped')
		expect(await playing.done).toBe('skipped')
		expect(stage.screen!.get().fade.opacity).toBe(0)
		expect(stage.screen!.get().bars.amount).toBe(0)
		if (lite) {
			lite.pass.frame()
			expect(lite.stages.frame).toBeUndefined()
		}
	})
})

describe('the lite screen pass', () => {
	it('draws the client’s own fade and frame over a cinematic’s, eased on the screen’s timers, and nothing when nothing is asked', () => {
		const { stages, timers, pass } = liteScreen()
		pass.frame()
		expect(stages.frame).toBeUndefined()
		expect(stages.blur).toBe(0)
		pass.setLook({ fadeColor: '#ff0000', barShare: 0.1 })
		pass.fadeTo(1, 1)
		timers.update(0.5)
		pass.frame()
		expect(stages.frame?.fade.colour).toEqual([1, 0, 0])
		expect(stages.frame?.fade.opacity).toBeGreaterThan(0.2)
		expect(stages.frame?.fade.opacity).toBeLessThan(0.8)
		timers.update(0.6)
		pass.frame()
		expect(stages.frame?.fade.opacity).toBe(1)
		// the cinematic's frame (`PlayOptions.letterbox`): the look's share above and below
		pass.setFrame(true, 0)
		pass.frame()
		expect(stages.frame?.bars).toEqual([0.1, 0.1, 0, 0])
		let box = pass.box
		pass.onBox = (next) => (box = next)
		pass.setFrame(false, 0)
		pass.fadeTo(0, 0)
		pass.frame()
		expect(stages.frame).toBeUndefined()
		expect(box).toEqual({ x: 0, y: 0, w: 1, h: 1 })
	})

	it('hands the videos to the stages in their stacking, with the page’s size, until removed', () => {
		const { stages, pass } = liteScreen()
		const asked: unknown[] = []
		const frame = (screen: unknown, video: unknown) => (asked.push([screen, video]), null)
		const top = pass.video({ id: 'top' } as never, { z: 2, frame })
		const under = pass.video({ id: 'under' } as never, { z: 1, frame })
		pass.frame()
		expect(stages.videos.map((video) => (video.element as unknown as { id: string }).id)).toEqual(['under', 'top'])
		expect(stages.videos[0].screen()).toEqual({ width: 800, height: 450 })
		stages.videos[0].box({ width: 800, height: 450 }, { width: 64, height: 36 })
		expect(asked).toEqual([[{ width: 800, height: 450 }, { width: 64, height: 36 }]])
		under.remove()
		top.remove()
		pass.frame()
		expect(stages.videos).toEqual([])
	})
})

/** A stage whose transition pass is the lite one, over stages of plain data and a renderer that writes down what it is asked */
function transitionStage() {
	let pose: CinematicPose = { ...POSE }
	const stages = createScreenStages()
	const views: { options: Record<string, unknown>; camera: Record<string, unknown>; live: boolean; picture: object; disposed: boolean }[] = []
	const pass = new LiteTransitionPass(
		{
			stages,
			settings: () => ({ taa: true, fxaa: true, screen: stages }) as never,
			view: async (options) => {
				const view = { options: options as Record<string, unknown>, camera: {}, live: false, picture: { resource: {} }, disposed: false, dispose: () => (view.disposed = true) }
				views.push(view)
				return view as never
			},
			planes: () => ({ near: 1, far: 400 }),
			size: () => SIZE,
			project: (x, _y, z) => ({ x: x / 100, y: z / 100 })
		},
		() => 2
	)
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => pose, setPose: (next: CinematicPose) => void (pose = next), shake: () => {} },
		where: (id: number) => (id === 7 ? { x: 30, z: 40 } : undefined),
		named: (name: string) => (name === 'hero' ? 7 : undefined),
		playClip: () => false,
		transitions: pass.registry,
		transition: { begin: pass.begin.bind(pass), set: pass.set.bind(pass), end: pass.end.bind(pass) }
	} as Stage
	const cut = new Cut(stage)
	const frames = (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			cut.frame(1 / 60)
			pass.frame()
		}
	}
	return { cut, pass, stages, frames, views, pose: () => pose }
}

describe('a transition at a cut on the lite stage', () => {
	it('begins, goes from 0 to 1 over its seconds on the cut’s clock, and ends', async () => {
		const { cut, pass, stages, frames } = transitionStage()
		pass.armed = true
		pass.frame()
		expect(stages.keep).toBe(true)
		expect(stages.transition).toBeUndefined()
		let over = false
		const done = cut.transition('fade', { seconds: 1 }).then(() => (over = true))
		// the stages' own fade, through the def's colour, from the kept frame
		const drawn = stages.transition
		expect(drawn).toMatchObject({ kind: TRANSITION_KINDS.fade, t: 0, colour: [0, 0, 0], old: 'kept' })
		frames(0.5)
		expect(stages.transition).toBe(drawn)
		expect(drawn?.t).toBeCloseTo(0.5, 1)
		cut.clock.pause()
		frames(1)
		expect(over).toBe(false)
		expect(drawn?.t).toBeCloseTo(0.5, 1)
		cut.clock.resume()
		frames(0.6)
		await done
		expect(stages.transition).toBeUndefined()
		expect(pass.active).toBe(false)
		pass.armed = false
		pass.frame()
		expect(stages.keep).toBe(false)
	})

	it('a skip lets go of it at once, and a cut is no transition', async () => {
		const { cut, stages, frames } = transitionStage()
		const played = cut.transition('dissolve').catch((error: Error) => error.message)
		frames(0.2)
		expect(stages.transition?.kind).toBe(TRANSITION_KINDS.dissolve)
		cut.skip()
		expect(await played).toMatch(/skipped/)
		expect(stages.transition).toBeUndefined()
		const again = transitionStage()
		void again.cut.transition('cut').catch(() => {})
		expect(again.stages.transition).toBeUndefined()
	})

	it('a wipe’s way, and an iris that finds its unit where it is on the screen, counted from the bottom', () => {
		const { cut, stages, frames, pose } = transitionStage()
		void cut.shot({ at: { x: 50, z: 50 } }, { transition: { id: 'iris', at: { unit: 'hero' }, shape: 'star', reverse: true, seconds: 0.4 } }).catch(() => {})
		frames(0.1)
		expect(pose().x).toBe(50)
		expect(stages.transition).toMatchObject({ kind: TRANSITION_KINDS.iris, shape: 2, reverse: true, soft: 0.02 })
		expect(stages.transition?.at[0]).toBeCloseTo(0.3)
		expect(stages.transition?.at[1]).toBeCloseTo(0.6)
		const wipe = transitionStage()
		void wipe.cut.transition('wipe', { direction: 'up' }).catch(() => {})
		expect(wipe.stages.transition).toMatchObject({ kind: TRANSITION_KINDS.wipe, angle: Math.PI / 2, soft: 0.05, at: [0.5, 0.5] })
	})

	it('a game’s mask in WGSL is drawn as it is; one in GLSL alone or a post-process of its own is refused by name', () => {
		const { cut, pass, stages } = transitionStage()
		// what an old file may still carry: its mask in GLSL beside the WGSL one
		const shards = { id: 'td.shards', mask: 'return step(fract(uv.x * 8.0), 1.0 - t);', maskWGSL: 'return step(fract(uv.x * 8.0), 1.0 - t);' } as TransitionDef
		expect(refusedTransition(shards)).toBeUndefined()
		pass.registry.add(shards)
		void cut.transition('td.shards').catch(() => {})
		expect(stages.transition?.mask).toEqual({ id: 'td_shards', wgsl: 'return step(fract(uv.x * 8.0), 1.0 - t);' })
		expect(refusedTransition({ id: 'td.glsl', mask: 'return 1.0 - t;' } as TransitionDef)).toMatch(/"td\.glsl".*GLSL.*maskWGSL/)
		expect(refusedTransition({ id: 'td.node', process: () => undefined } as TransitionDef)).toMatch(/"td\.node".*post-process/)
		expect(refusedTransition(new TransitionRegistry().get('dissolve')!)).toBeUndefined()
	})

	it('a live one draws the old shot from its own camera through a view of the world, the kept frame until the view is there', async () => {
		const { cut, pass, stages, frames, views } = transitionStage()
		pass.armed = true
		const def = readCinematic({
			id: 'moving',
			lanes: [
				{
					id: 'camera',
					kind: 'camera',
					items: [
						{ at: 0, value: { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 } },
						{ at: 1, value: { x: 10, z: 0, distance: 20, yaw: 0, pitch: 0.8 }, hold: true },
						{ at: 2, value: { x: 50, z: 0, distance: 20, yaw: 0, pitch: 0.8 }, transition: { id: 'dissolve', source: 'live', seconds: 1 } }
					]
				}
			]
		})
		void cut.play(def).catch(() => {})
		frames(2.05)
		// asked for as the transition begins: the world from another camera, through the picture's passes less the blend and the screen's own
		expect(views).toHaveLength(1)
		expect(views[0].options).toMatchObject({ shows: 'world', width: 1600, height: 900, post: { taa: false, fxaa: true, screen: undefined } })
		expect(stages.transition?.old).toBe('kept')
		await Promise.resolve()
		await Promise.resolve()
		frames(0.2)
		expect(stages.transition?.old).toBe(views[0].picture)
		expect(views[0].live).toBe(true)
		// the old shot held at 10 before the cut: its camera stays over it, on the ground's height
		const camera = views[0].camera as { position: number[]; target: number[]; near: number }
		expect(camera.target[0]).toBeCloseTo(10, 1)
		expect(camera.target[1]).toBe(2)
		expect(camera.position[1]).toBeCloseTo(2 + Math.sin(0.8) * 20)
		expect(camera.near).toBe(1)
		frames(1)
		expect(stages.transition).toBeUndefined()
		expect(views[0].live).toBe(false)
		expect(views[0].disposed).toBe(false)
		// the cinematic over: the view is let go of
		pass.armed = false
		pass.frame()
		expect(views[0].disposed).toBe(true)
	})
})

/** The bridge over a client of plain data: a session that writes down what it is sent, the client's own HUD state */
function bridged(cinematics: Record<string, unknown> = {}) {
	const sent: Record<string, unknown>[] = []
	const pace = { speed: 1, advance: vi.fn() }
	const told: string[] = []
	const errors: string[] = []
	const terrain = { width: 64, depth: 64, heightAt: () => 0 }
	const session = {
		terrain,
		paths: [],
		regions: [],
		cameras: [],
		can: { pace },
		registry: { commands: new Set<string>(), units: new Map() },
		tickRate: 20,
		playerId: 1,
		alpha: 0,
		fog: () => ({}),
		send: (command: Record<string, unknown>) => sent.push(command)
	}
	const world = document.createElement('div')
	document.body.append(world)
	const settings: { screen?: ScreenStages } = {}
	let pose: CinematicPose = { ...POSE }
	const camera = {
		view: { near: 1, far: 400 },
		focus: { x: 0, z: 0 },
		pose: () => pose,
		setPose: (next: CinematicPose) => void (pose = next),
		easeTo: () => {},
		shake: () => {}
	}
	const ui = createUi()
	const client = {
		session,
		state: { entities: new Map(), get: () => undefined, hour: 12, tick: 0 },
		view: { units: { looks: {} }, cinematics },
		ui,
		sounds: { preload: () => {} },
		assets: { textureUrl: (path: string) => path, videoUrl: (path: string) => path },
		dialog: null,
		menu: { open: () => false },
		root: document.body,
		log: { info() {}, warn() {}, debug() {}, error: (_area: string, message: string) => errors.push(message) },
		disposed: false,
		layers: { world, bars: document.createElement('canvas'), scene: document.createElement('canvas'), root: document.body },
		minimapPing: () => {},
		lockInput: () => (told.push('locked'), () => told.push('unlocked')),
		hideHud: () => (told.push('hud hidden'), () => told.push('hud shown')),
		viewNamed: () => undefined,
		onDispose: () => {},
		words: { message: (text: unknown) => String(text) }
	}
	const bridge = new LiteCinematicBridge(client as never, {
		renderer: { post: { settings }, picture: async () => ({}), view: async () => ({}) } as never,
		canvas: Object.assign(document.createElement('canvas'), { width: 1600, height: 900 }),
		camera: camera as never,
		started: () => true,
		look: { now: {}, set: () => {}, replace: () => {} } as never,
		projectTo: () => false,
		eases: new EaseRegistry(),
		timers: new ViewTimers(),
		units: () => undefined,
		heightOf: () => 2,
		fx: () => undefined,
		notYet: (what) => told.push(`not yet: ${what}`)
	})
	const frames = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			bridge.frame(1 / 60)
			await Promise.resolve()
		}
		for (let i = 0; i < 6; i++) await Promise.resolve()
	}
	return { bridge, client, sent, pace, told, errors, settings, frames, ui, pose: () => pose }
}

const INTRO = {
	id: 'intro',
	length: 2,
	lanes: [
		{
			id: 'camera',
			kind: 'camera',
			items: [
				{ at: 0, value: { x: 10, z: 10, distance: 30, yaw: 0, pitch: 1 } },
				{ at: 1, value: { x: 20, z: 10, distance: 30, yaw: 0, pitch: 1 } },
				{ at: 1.2, value: { x: 40, z: 40, distance: 12, yaw: 1, pitch: 0.5 }, transition: 'dissolve' }
			]
		},
		{ id: 'screen', kind: 'screen', items: [{ at: 0, for: 2, letterbox: 2.39, in: 0.2, out: 0.2 }] }
	]
}

describe('the cinematics’ side of the lite client', () => {
	it('plays a cinematic of the rules’ to its real ending and tells the rules how it ended', async () => {
		const { bridge, sent, pace, told, settings, frames, pose } = bridged({ defs: { intro: { def: readCinematic(INTRO) } } })
		// the stages are the renderer's settings', made ahead for a game that has cinematics
		expect(settings.screen).toBe(bridge.stages)
		expect(bridge.stages.prepare).toBe(true)
		bridge.player.fromRules({ cinematic: 'intro', hold: true, skippable: true })
		expect(bridge.playing).toBe(true)
		expect(told).toEqual(['locked', 'hud hidden'])
		// the game held where it runs in this page
		expect(pace.speed).toBe(0)
		await frames(0.5)
		expect(sent).toEqual([])
		expect(bridge.stages.keep).toBe(true)
		expect(bridge.stages.frame?.bars[0]).toBeGreaterThan(0)
		expect(pose().x).toBeCloseTo(15, 0)
		await frames(0.8)
		// the cut at 1.2 s: the new shot comes in over the kept frame
		expect(bridge.stages.transition).toMatchObject({ kind: 2, old: 'kept' })
		expect(pose()).toMatchObject({ x: 40, z: 40, distance: 12 })
		await frames(1)
		expect(bridge.playing).toBe(false)
		expect(sent).toEqual([{ type: 'cinematic', cinematic: 'intro', outcome: 'ended' }])
		expect(told).toEqual(['locked', 'hud hidden', 'unlocked', 'hud shown'])
		expect(pace.speed).toBe(1)
		// nothing left on the screen
		bridge.frame(1 / 60)
		expect(bridge.stages).toMatchObject({ keep: false, transition: undefined, frame: undefined, blur: 0 })
	})

	it('a skip ends it at once and the rules hear it was skipped; one that may not be skipped plays on', async () => {
		const { bridge, sent, told, frames, ui } = bridged({ defs: { intro: { def: readCinematic(INTRO) } } })
		bridge.player.fromRules({ cinematic: 'intro', hold: false, skippable: false })
		await frames(0.3)
		expect(ui.cinematic()?.skippable).toBe(false)
		bridge.skip()
		await frames(0.1)
		expect(bridge.playing).toBe(true)
		await frames(2)
		expect(sent).toEqual([{ type: 'cinematic', cinematic: 'intro', outcome: 'ended' }])
		bridge.player.fromRules({ cinematic: 'intro', hold: false, skippable: true })
		await frames(0.3)
		bridge.skip()
		await frames(0.1)
		expect(bridge.playing).toBe(false)
		expect(sent[1]).toEqual({ type: 'cinematic', cinematic: 'intro', outcome: 'skipped' })
		expect(told.filter((each) => each === 'unlocked')).toHaveLength(2)
	})

	it('draws a cinematic’s hour only while it plays: over, or skipped, the world’s is drawn again', async () => {
		const DUSK = { ...INTRO, lanes: [...INTRO.lanes, { id: 'env', kind: 'env', items: [{ at: 0, value: { hour: 18 } }] }] }
		const { bridge, frames } = bridged({ defs: { intro: { def: readCinematic(DUSK) } } })
		bridge.player.fromRules({ cinematic: 'intro', hold: true, skippable: true })
		await frames(0.3)
		expect(bridge.hour).toBe(18)
		await frames(2)
		expect(bridge.playing).toBe(false)
		expect(bridge.hour).toBeUndefined()
		bridge.player.fromRules({ cinematic: 'intro', hold: true, skippable: true })
		await frames(0.3)
		expect(bridge.hour).toBe(18)
		bridge.skip()
		await frames(0.1)
		expect(bridge.playing).toBe(false)
		expect(bridge.hour).toBeUndefined()
		// an hour some code left set is not drawn once nothing plays
		bridge.hour = 3
		expect(bridge.hourDrawn).toBeUndefined()
	})

	it('a cinematic the view has not is over at once, and the rules are told', async () => {
		const { bridge, sent, frames } = bridged()
		expect(bridge.stages.prepare).toBe(false)
		bridge.player.fromRules({ cinematic: 'nope', hold: true, skippable: true })
		await frames(0.05)
		expect(sent).toHaveLength(1)
		expect(sent[0]).toMatchObject({ type: 'cinematic', cinematic: 'nope' })
		expect(sent[0].outcome).not.toBe('ended')
	})

	it('takes a game’s transitions it can draw, and refuses the others by name', () => {
		const { bridge, errors } = bridged({
			transitions: [
				{ id: 'game.wgsl', maskWGSL: 'return 1.0 - t;' },
				{ id: 'game.glsl', mask: 'return 1.0 - t;' } as TransitionDef,
				{ id: 'game.node', process: () => undefined } as TransitionDef
			],
			screen: { process: () => undefined }
		})
		expect(bridge.transitions.get('game.wgsl')).toBeDefined()
		expect(bridge.transitions.get('game.glsl')).toBeUndefined()
		expect(bridge.transitions.get('game.node')).toBeUndefined()
		expect(errors.some((each) => /"game\.glsl"/.test(each) && /GLSL/.test(each))).toBe(true)
		expect(errors.some((each) => /"game\.node"/.test(each) && /post-process/.test(each))).toBe(true)
		expect(errors.some((each) => /screen\.process/.test(each))).toBe(true)
	})
})
