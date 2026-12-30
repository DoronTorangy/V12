import { filming } from './film/filming'
import { type Accessor, createSignal } from 'solid-js'
import { type Antialias, antialiasOf } from './antialias'
import type { GameClientApi } from './clientApi'
import type { GraphicsTest } from './qualityProbe'
import {
	deviceInfo,
	KNOBS,
	SHADOW_MAPS,
	type QualityLook,
	QUALITY_PRESETS,
	scaleCap,
	type DeviceInfo,
	type QualityKnobs,
	type QualityParts,
	type QualityPreset,
	type QualitySlowness,
	PRESETS
} from './quality'

/*
 * The class that keeps the quality (`client.quality`), apart from the knobs and presets of `quality`: the settings
 * screen and the page's start know those, and need not have this until a game is drawn
 */

/** Seconds measured at a time, and how many of them in a row under budget make the game slow */
const WINDOW = 10
const SLOW_WINDOWS = 3
/** Seconds after the game starts, or the quality changes, that are not measured: loading, shaders made */
const SETTLE = 8

/**
 * The quality of the game's drawing (`client.quality`): the knobs as they are (`get`), a preset or some knobs set
 * (`set`), which preset that is (`preset`), the device (`device`) and the preset it was guessed to want (`suggested`),
 * and whether the game is too slow for what is set (`slow`, `onSlow`). Kept with the settings, which are its knobs
 *
 * @beta
 */
export class Quality {
	/** The device the quality was guessed for (`DeviceInfo`): its graphics card and screen */
	readonly device: DeviceInfo
	/** The preset the device was guessed to want */
	readonly suggested: QualityPreset
	/** The preset of a first run: the guess, or `high` for a player who played before there were presets */
	readonly first: QualityPreset
	/** Each preset, as the game changed them, its render resolution capped by the game's pixels (`QualityLook.pixels`) */
	presets: Readonly<Record<QualityPreset, QualityKnobs>>
	/** Whether the engine was made with anti-aliasing: the setting changes it from the next game */
	readonly antialiased: boolean
	private readonly slowState = createSignal<QualityPreset | null>(null)
	/** A lower preset offered, as the game keeps missing its budget; null while it keeps it. A signal */
	readonly slow: Accessor<QualityPreset | null> = this.slowState[0]
	private readonly slownessState = createSignal<QualitySlowness | null>(null)
	/** Why the lower preset is offered (`slow`): the frames a second, the card's time and its heaviest pass. A signal @beta */
	readonly slowness: Accessor<QualitySlowness | null> = this.slownessState[0]
	private readonly testState = createSignal<GraphicsTest | 'running' | null>(null)
	/** The graphics test of the settings (`testGraphics`): 'running' while it flies, then its result. A signal @beta */
	readonly test: Accessor<GraphicsTest | 'running' | null> = this.testState[0]
	/** The passes timed for the offer, from the first slow stretch until it is made */
	private timing = false
	private readonly listeners = new Set<(suggested: QualityPreset, slowness?: QualitySlowness) => void>()
	/** A preset is being put on: its knobs are not each a change of the player's own */
	private choosing = false
	private measured = { seconds: 0, frames: 0, slowWindows: 0, settle: SETTLE }
	/** The preset last offered, not offered again until the quality changes */
	private offered?: QualityPreset

	constructor(
		private readonly client: GameClientApi,
		private readonly parts: QualityParts,
		private look: QualityLook = {}
	) {
		this.device = deviceInfo(parts.engine)
		this.presets = this.presetsOf(look)
		let suggested: QualityPreset = 'high'
		try {
			// the highest where the game says nothing (`pickPreset` is the client's guess from the device, for a game to ask for)
			suggested = look.pick?.(this.device) ?? 'high'
		} catch (error) {
			client.log.warn('client', "the game's pick of a preset threw: the highest is used", { error: String(error) })
			suggested = 'high'
		}
		this.suggested = QUALITY_PRESETS.includes(suggested) ? suggested : 'high'
		this.first = parts.start ?? this.suggested
		this.antialiased = parts.antialias
	}

	/** Each preset as the game changes it, its render resolution capped so that no more than the game's pixels are drawn */
	private presetsOf(look: QualityLook): Record<QualityPreset, QualityKnobs> {
		const cap = scaleCap(look.pixels, this.device.pixels)
		const presets = {} as Record<QualityPreset, QualityKnobs>
		for (const name of QUALITY_PRESETS) {
			const knobs = { ...PRESETS[name], ...look.presets?.[name] }
			knobs.renderScale = Math.min(knobs.renderScale, cap)
			presets[name] = knobs
		}
		return presets
	}

	/**
	 * Takes what the game says of the quality anew (the editor's Look panel, as the game's `quality.json` is written):
	 * the presets as the game now changes them, capped by its pixels, and the preset that is on put on again with them.
	 * Knobs the player set by hand are left as they are
	 */
	take(look: QualityLook): void {
		this.look = look
		this.presets = this.presetsOf(look)
		const preset = this.preset()
		if (preset !== 'custom') this.usePreset(preset)
		else this.applyAntialias(antialiasOf(this.client.settings.get('antialias')))
	}

	/**
	 * The first run's probe: the card measured by a two-second flight of the camera at `high`, hidden behind the loading
	 * screen with the game held, and the preset its median frame suits put on (kept with the settings, so that it is once).
	 * Not for a player who kept a quality, a page driven by automation, a game the player cannot pause, one that plays a
	 * cinematic at once, or one that has not asked for it (`QualityLook.probe: true`). Gives the preset put on, else nothing
	 */
	async probe(seconds = 2): Promise<QualityPreset | undefined> {
		const { client } = this
		if (this.parts.kept || this.look.probe !== true || client.settings.get('qualityProbed') || navigator.webdriver) return
		if (!client.session.can.pace || client.cinematics.current || document.hidden) return
		const { fly } = await import('./qualityProbe')
		const result = await fly(client, seconds, 'high', true).catch((error) => {
			client.log.warn('client', 'the first-run probe of the graphics failed', { error: String(error) })
			return null
		})
		if (!result) return
		client.settings.set('qualityProbed', true)
		this.set(result.verdict)
		client.log.info('client', `the card was measured: ${result.verdict}`, {
			fps: Math.round(result.fps),
			low: Math.round(result.low),
			frames: result.frames,
			guess: this.suggested
		})
		return result.verdict
	}

	/**
	 * The graphics test of the settings: the pause menu put away, the camera flown over the map for `seconds` with the game
	 * held, at the quality as it is set, and the menu back on its settings with the verdict (`test`). Null where the page
	 * was hidden or the menu opened meanwhile
	 */
	async testGraphics(seconds = 6): Promise<GraphicsTest | null> {
		const { client } = this
		if (this.testState[0]() === 'running') return null
		this.testState[1]('running')
		let result: GraphicsTest | null = null
		try {
			client.menu.close()
			// a frame or two with the menu gone, before the count
			await new Promise((done) => setTimeout(done, 100))
			const { fly } = await import('./qualityProbe')
			const set = this.preset()
			result = await fly(client, seconds, set === 'custom' ? this.nearest() : set, false)
		} catch (error) {
			client.log.warn('client', 'the graphics test failed', { error: String(error) })
		} finally {
			this.testState[1](result)
			client.menu.show()
			client.menu.go('settings')
		}
		return result
	}

	/** Edges smoothed as `antialias` says (`WorldPicture.antialias`): the setting `antialias` applies it */
	applyAntialias(mode: Antialias): void {
		const picture: { antialias: Antialias } | undefined = this.client.picture as { antialias: Antialias } | undefined
		if (picture) picture.antialias = antialiasOf(mode)
	}

	/**
	 * Hears the settings: a preset chosen puts its knobs on. Only a change does (`onChange`), not the settings put to use
	 * as the game starts, where the knobs kept are the player's
	 */
	listen(): () => void {
		return this.client.settings.onChange((id, value) => {
			if (id === 'quality' && !this.choosing) this.usePreset(value as QualityPreset | 'custom')
		})
	}

	/**
	 * Every knob as it is set now. A signal: what reads it follows it. A knob the game left out of its settings
	 * (`GameSettings.hide`) is as the preset on says (`high` while it is `custom`): it is not the player's to set
	 */
	get(): QualityKnobs {
		const { settings } = this.client
		const knobs = {} as Record<string, unknown>
		let preset: QualityKnobs | undefined
		for (const knob of KNOBS) {
			if (this.has(knob)) knobs[knob] = settings.get(knob)
			else knobs[knob] = (preset ??= this.presets[this.presetOr('high')])[knob]
		}
		return knobs as unknown as QualityKnobs
	}

	/**
	 * Whether a knob is among the settings: a game may leave one out (`GameSettings.hide: ['debris']`), which the
	 * quality then neither reads, sets nor counts when it tells a preset from the knobs
	 */
	private has(knob: string): boolean {
		return this.client.settings.def(knob) !== undefined
	}

	/** The preset set now, or `or` where it is `custom` */
	private presetOr(or: QualityPreset): QualityPreset {
		const preset = this.preset()
		return preset === 'custom' ? or : preset
	}

	/** The preset set now, or `custom` once a knob was set apart from it. A signal */
	preset(): QualityPreset | 'custom' {
		return this.client.settings.get<QualityPreset | 'custom'>('quality')
	}

	/** Puts a preset on (every knob as it says), or some knobs: kept with the settings, as the player's choice */
	set(to: QualityPreset | Partial<QualityKnobs>): void {
		const { settings } = this.client
		if (typeof to === 'string') {
			settings.set('quality', to)
			return
		}
		for (const knob of KNOBS) if (to[knob] !== undefined && this.has(knob)) settings.set(knob, to[knob])
	}

	/** Told when the game keeps missing its budget, with the preset that may do better and why. Gives back what stops it */
	onSlow(listener: (suggested: QualityPreset, slowness?: QualitySlowness) => void): () => void {
		this.listeners.add(listener)
		return () => this.listeners.delete(listener)
	}

	/** Puts every knob of a preset on: the setting `quality` does, as it changes */
	usePreset(preset: QualityPreset | 'custom'): void {
		if (preset === 'custom') return
		const knobs = this.presets[preset]
		this.choosing = true
		try {
			for (const knob of KNOBS) if (this.has(knob)) this.client.settings.set(knob, knobs[knob])
		} finally {
			this.choosing = false
		}
		this.changed()
	}

	/** A knob set on its own: the preset is `custom` from then on, unless the knobs are still one */
	knobChanged(): void {
		if (this.choosing) return
		const { settings } = this.client
		const knobs = this.get()
		const same = QUALITY_PRESETS.find((name) => KNOBS.every((knob) => !this.has(knob) || this.presets[name][knob] === knobs[knob]))
		if ((same ?? 'custom') !== settings.get('quality')) {
			this.choosing = true
			try {
				settings.set('quality', same ?? 'custom')
			} finally {
				this.choosing = false
			}
		}
		this.changed()
	}

	/** The quality changed: measured afresh, offered afresh */
	private changed(): void {
		this.measured = { seconds: 0, frames: 0, slowWindows: 0, settle: SETTLE }
		this.offered = undefined
		this.slowState[1](null)
		this.slownessState[1](null)
		if (this.testState[0]() !== 'running') this.testState[1](null)
		this.timePasses(false)
	}

	/** The shadows the sun casts: off, or a map of a size in so many parts */
	applyShadows(level: QualityKnobs['shadows']): void {
		const { sun, shadows } = this.parts
		sun.shadowEnabled = level !== 'off'
		if (level === 'off') return
		const map = SHADOW_MAPS[level] ?? SHADOW_MAPS.high
		if (shadows.mapSize !== map.size) shadows.mapSize = map.size
		if (shadows.numCascades !== map.cascades) shadows.numCascades = map.cascades
	}

	/**
	 * A frame went by in `dt` seconds: the client calls it each frame. Half a minute under the budget (frames a second,
	 * `GameView.world.quality.budget`) offers the preset below, once; not while the page is out of sight, the menu open or a video made
	 */
	frame(dt: number): void {
		const measured = this.measured
		if (document.hidden || this.client.menu?.open() || filming.now || dt > 0.5) return
		if (measured.settle > 0) {
			measured.settle -= dt
			return
		}
		measured.seconds += dt
		measured.frames++
		if (measured.seconds < WINDOW) return
		const fps = measured.frames / measured.seconds
		measured.seconds = measured.frames = 0
		// a cap of the player's (`maxFps`) under the budget is not the game being slow: the budget is a little under the cap then
		const cap = this.client.maxFps
		const budget = Math.min(this.look.budget ?? 30, cap > 0 ? cap * 0.9 : Infinity)
		measured.slowWindows = fps < budget ? measured.slowWindows + 1 : 0
		// the card's passes timed from the first slow stretch (a cost a game that keeps its budget does not pay), for the offer
		const next = this.lower()
		this.timePasses(measured.slowWindows > 0 && next !== undefined && next !== this.offered)
		if (measured.slowWindows < SLOW_WINDOWS) return
		measured.slowWindows = 0
		const lower = this.lower()
		if (!lower || this.offered === lower) return
		this.offered = lower
		const timed = this.parts.passes?.()?.passesNow()
		this.timePasses(false)
		const slowness: QualitySlowness = { fps, budget, ...(timed && { gpu: timed.gpu, pass: timed.passes[0] }) }
		this.client.log.info('client', `the game runs under its budget: ${lower} may do better`, {
			fps: Math.round(fps),
			preset: this.preset(),
			...(slowness.pass && { gpu: Math.round(slowness.gpu! * 10) / 10, pass: slowness.pass.name, passMs: Math.round(slowness.pass.ms * 10) / 10 })
		})
		this.suggest(lower, slowness)
	}

	private timePasses(on: boolean): void {
		if (on === this.timing) return
		const passes = this.parts.passes?.()
		if (!passes) return
		this.timing = on
		passes.timePasses(on)
	}

	/**
	 * The preset below what is set. When the knobs are the player's own: the highest preset whose render resolution is
	 * under theirs (the resolution costs the most), else the one below the nearest, unless it draws more pixels than they do
	 */
	lower(): QualityPreset | undefined {
		const preset = this.preset()
		if (preset !== 'custom') return QUALITY_PRESETS[QUALITY_PRESETS.indexOf(preset) - 1]
		const scale = this.get().renderScale
		const below = QUALITY_PRESETS.filter((name) => this.presets[name].renderScale < scale - 1e-6).pop()
		if (below) return below
		const under = QUALITY_PRESETS[QUALITY_PRESETS.indexOf(this.nearest()) - 1]
		return under && this.presets[under].renderScale <= scale + 1e-6 ? under : undefined
	}

	/** The preset nearest the knobs as they are: the one most of them are of, the higher of two as near */
	private nearest(): QualityPreset {
		const knobs = this.get()
		const alike = (name: QualityPreset) =>
			(Object.keys(knobs) as (keyof QualityKnobs)[]).filter((knob) => this.presets[name][knob] === knobs[knob]).length
		return QUALITY_PRESETS.reduce((best, name) => (alike(name) >= alike(best) ? name : best))
	}

	/**
	 * Offers a lower preset, with why where it is known: the game first, then whoever listens; put on by itself where the
	 * game asks for that
	 */
	suggest(lower: QualityPreset, slowness?: QualitySlowness): void {
		let own = false
		try {
			own = this.look.onSlow?.(lower, this.client, slowness) === true
		} catch (error) {
			this.client.log.error('client', "the game's onSlow threw", { error: String(error) })
		}
		for (const listener of this.listeners) {
			try {
				listener(lower, slowness)
			} catch (error) {
				this.client.log.error('client', 'a listener of the game being slow threw', { error: String(error) })
			}
		}
		if (this.look.adapt) {
			this.adapt(lower)
			return
		}
		if (own) return
		this.slownessState[1](slowness ?? null)
		this.slowState[1](lower)
	}

	/**
	 * Goes lower by itself (`QualityLook.adapt`): where the next preset draws fewer pixels (a game's own presets), the
	 * render resolution a tenth at a time first, down to that preset's; then that preset, with all its knobs
	 */
	private adapt(lower: QualityPreset): void {
		const scale = this.get().renderScale
		const next = Math.round((scale - 0.1) * 20) / 20
		if (next > this.presets[lower].renderScale + 1e-6 && next >= 0.25) this.set({ renderScale: next })
		else this.set(lower)
	}

	/** The offer put away, as the player said no to it: not offered again until the quality changes */
	dismiss(): void {
		this.slowState[1](null)
		this.slownessState[1](null)
	}
}
