/**
 * The lights of a world besides the sun and the sky, on the renderer's lamps (`renderer.lamps`): the client's
 * `WorldLights` and `MapLights` (`client/lights.ts`) as far as they are numbers. A light is described as the client
 * describes it (`LightDef`) and comes up as the sun goes down (`when`), flickers, is put out and lit again; each
 * frame its lamp on the renderer is told how bright it is now. The renderer bins them by tiles of the screen and
 * lights the nearest 256 along the view, so none is chosen here.
 *
 * A light's glowing ball (`halo`) is a ball of the halos' (`halos.ts`) where the lamps are given them, as big as the
 * client's makes it: its width, more as the light is brighter and as it flickers, none while it is out.
 *
 * The quality (`client.lights.quality`, the client's `WorldLights.quality`): none lit at `off` (each as it was once
 * back on); at `low` none flickers and no more are lit than the game's cap (`limits.lights`, 32), the first by their
 * priority, then the nearest to what the camera looks at (`target`), their balls shown whatever is lit.
 *
 * A light a unit's model carries rides its point (`UnitsView` `lamps`: a hand, a torch, a staff), moved each frame;
 * `LightDef.follow` itself names a node of Babylon's scene, which there is none of here.
 */
import type { CellRect } from '@v12-engine/engine'
import type { Lamp, Lamps } from '@v12-engine/render'
import type { LightDef, LightHandle, LightsQuality, LightWhen } from '#client/client/lights'
import type { MapLamps as LampsLook, MapLightSource } from '#client/client/maps/looks'
import type { Halo, LampHalos } from './halos'

/** How dark it is when a light that is on at night is fully on, and from how dark it starts to come up */
const NIGHT_FROM = 0.25
const NIGHT_FULL = 0.75
const WARM: readonly [number, number, number] = [1, 0.78, 0.5]

/**
 * How much it is night, 0..1, for what comes up as the sun goes down: 0 until it is as dark as `lamps.from` says, 1
 * once it is as dark as `full`, smoothly between. `daylight` is 1 by day, 0 at night
 */
export function nightOf(daylight: number, lamps: Pick<LampsLook, 'from' | 'full'> = {}): number {
	const from = lamps.from ?? NIGHT_FROM
	const full = lamps.full ?? NIGHT_FULL
	const t = Math.min(1, Math.max(0, (1 - daylight - from) / Math.max(1e-3, full - from)))
	return t * t * (3 - 2 * t)
}

const levelOf = (when: LightWhen | undefined, hour: number | undefined, daylight: number, look: Required<LampsLook>): number => {
	if (when === 'always') return 1
	if (typeof when === 'function') return Math.min(1, Math.max(0, when({ hour, daylight })))
	return nightOf(daylight, look)
}

/** A flicker of 0..1 at a time: two waves out of step, so it does not look like a beat */
const flickerAt = (time: number, phase: number): number => 0.5 + 0.3 * Math.sin(time * 13 + phase) + 0.2 * Math.sin(time * 31 + phase * 1.7)

interface Entry {
	def: LightDef
	lamp: Lamp
	/** Where its flicker starts, so lamps side by side do not flicker together */
	phase: number
	handle: LightHandle
	/** Its glowing ball, while it has one, and the colour it was made in */
	halo?: Halo
	haloColour?: string
}

/** Whether a map's light is on by the hour (`MapLightSource.when`): the client's `mapLightWhen` */
export function mapLightWhen(when: MapLightSource['when']): LightWhen | undefined {
	if (!when || typeof when === 'string') return when
	const { from, to } = when
	// between two hours, over midnight when the first is the later
	return ({ hour }) => (hour === undefined ? 1 : (from <= to ? hour >= from && hour < to : hour >= from || hour < to) ? 1 : 0)
}

/** A game's and a map's lamps, torches and runes: none casts a shadow, the sun's are the only ones */
export class WorldLamps {
	private readonly entries: Entry[] = []
	private time = 0
	private hour: number | undefined
	private daylight = 1
	private look: Required<LampsLook> = { brightness: 1, from: NIGHT_FROM, full: NIGHT_FULL }

	/** Whether any of them is lit at all: off where the quality's `lights` is (`client.lights.quality`), each as it was once back on */
	enabled = true
	/**
	 * How many are lit and how (the client's `LightsQuality`): every one, flickering (`high`); none (`off`, as
	 * `enabled` false); at `low` none flickers, and at most `most` of them lit
	 */
	quality: LightsQuality = 'high'
	/** How many at most are lit at `low` (the game's `limits.lights`) */
	most = 32
	/** What the camera looks at, which those lit at `low` are the nearest to (the middle of the world when left out) */
	target?: () => { x: number; y: number; z: number }

	constructor(
		private readonly store: Lamps,
		/** What draws the lights' glowing balls (`LightDef.halo`): none drawn where left out */
		private readonly halos?: LampHalos
	) {}

	/** How the lamps that are on at night come up, and how bright they all are, as the map says (`MapEnvironment.lamps`) */
	set lamps(look: LampsLook | undefined) {
		this.look = { brightness: look?.brightness ?? 1, from: look?.from ?? NIGHT_FROM, full: look?.full ?? NIGHT_FULL }
	}

	get count(): number {
		return this.entries.length
	}

	/** Adds a light: on at once, as bright as the hour last told makes it */
	add(def: LightDef): LightHandle {
		const lamp = this.store.add({ position: [def.x, def.y, def.z] })
		const entry: Entry = {
			def: { ...def },
			lamp,
			phase: Math.random() * Math.PI * 2,
			handle: {
				get def() {
					return entry.def
				},
				set: (change) => {
					Object.assign(entry.def, change)
					this.write(entry)
				},
				dispose: () => {
					const at = this.entries.indexOf(entry)
					if (at < 0) return
					this.entries.splice(at, 1)
					lamp.remove()
					if (entry.halo) this.halos?.remove(entry.halo)
				}
			}
		}
		this.entries.push(entry)
		this.write(entry)
		return entry.handle
	}

	/** The lights of a name */
	named(name: string): LightHandle[] {
		return this.entries.filter((entry) => entry.def.name === name).map((entry) => entry.handle)
	}

	/** A light's lamp as its description says now: where, which way, how far, what colour, how bright at this hour */
	private write(entry: Entry, flickering = 1, chosen = true): void {
		const { def, lamp } = entry
		lamp.position[0] = def.x
		lamp.position[1] = def.y
		lamp.position[2] = def.z
		const colour = def.color ?? WARM
		lamp.colour[0] = colour[0]
		lamp.colour[1] = colour[1]
		lamp.colour[2] = colour[2]
		lamp.range = def.range ?? 8
		lamp.specular = def.specular ?? 0.25
		lamp.direction = def.kind === 'spot' ? [...(def.direction ?? [0, -1, 0])] as [number, number, number] : undefined
		lamp.angle = def.angle ?? 0.8
		lamp.focus = def.focus ?? 2
		const lit = def.on === false ? 0 : levelOf(def.when, this.hour, this.daylight, this.look)
		const level = this.enabled && this.quality !== 'off' && chosen ? lit : 0
		lamp.on = level > 0.001
		lamp.intensity = (def.intensity ?? 1) * level * flickering * this.look.brightness
		// (its ball shows while it is on, whatever the quality draws of its light)
		this.haloOf(entry, lit * flickering * this.look.brightness)
	}

	/** Its glowing ball as its light says: made, coloured again or taken away, as big as how much it shows (the client's) */
	private haloOf(entry: Entry, shown: number): void {
		const { halos } = this
		if (!halos) return
		const { def } = entry
		const size = def.halo ?? 0
		const colour = def.color ?? WARM
		const key = size > 0 ? `${colour[0]},${colour[1]},${colour[2]}` : undefined
		if (entry.halo && entry.haloColour !== key) {
			halos.remove(entry.halo)
			entry.halo = entry.haloColour = undefined
		}
		if (!key) return
		if (!entry.halo) {
			entry.halo = halos.add(colour)
			entry.haloColour = key
		}
		const wide = shown > 0.01 ? size * Math.sqrt(Math.min(1.5, shown * Math.max(0.5, Math.min(2, def.intensity ?? 1)))) : 0
		halos.place(entry.halo, def.x, def.y, def.z, wide)
	}

	/** A frame: each light on as its `when` says, at its flicker. `daylight` 1 by day, 0 at night */
	frame(dt: number, daylight: number, hour?: number): void {
		this.time += dt
		this.daylight = daylight
		this.hour = hour
		// (at low: of those on, the game's cap of them, by their priority, then the nearest to what the camera looks at)
		let chosen: Set<Entry> | undefined
		if (this.quality === 'low' && this.entries.length > this.most) {
			const at = this.target?.() ?? { x: 0, y: 0, z: 0 }
			chosen = new Set(
				this.entries
					.filter((entry) => entry.def.on !== false && levelOf(entry.def.when, hour, daylight, this.look) > 0.001)
					.map((entry) => ({ entry, far: (entry.def.x - at.x) ** 2 + (entry.def.y - at.y) ** 2 + (entry.def.z - at.z) ** 2 }))
					.sort((a, b) => (b.entry.def.priority ?? 0) - (a.entry.def.priority ?? 0) || a.far - b.far)
					.slice(0, this.most)
					.map(({ entry }) => entry)
			)
		}
		for (const entry of this.entries) {
			const { flicker } = entry.def
			const amount = this.quality === 'high' ? (typeof flicker === 'number' ? flicker : (flicker?.amount ?? 0)) : 0
			const speed = typeof flicker === 'object' ? (flicker.speed ?? 1) : 1
			this.write(entry, amount > 0 ? 1 - amount * flickerAt(this.time * speed, entry.phase) : 1, !chosen || chosen.has(entry))
		}
		this.halos?.flush()
	}

	dispose(): void {
		for (const entry of this.entries) entry.lamp.remove()
		this.entries.length = 0
		this.halos?.dispose()
	}
}

/**
 * The lights standing on a map (`MapEnvironment.lights`): each over the ground where it stands, as high as it says.
 * Set again with the map's list as it changes: a light of the same id is moved and changed, not made again
 */
export class MapLamps {
	private readonly shown = new Map<number, { source: MapLightSource; handle: LightHandle }>()

	constructor(
		private readonly lights: WorldLamps,
		private readonly heightAt: (x: number, z: number) => number
	) {}

	set(sources: readonly MapLightSource[] = []): void {
		const ids = new Set(sources.map((source) => source.id))
		for (const [id, shown] of this.shown) {
			if (ids.has(id)) continue
			shown.handle.dispose()
			this.shown.delete(id)
		}
		for (const source of sources) {
			const shown = this.shown.get(source.id)
			if (shown && shown.source === source) continue
			const def = this.defOf(source)
			if (shown) {
				shown.handle.set(def)
				shown.source = source
			} else this.shown.set(source.id, { source, handle: this.lights.add(def) })
		}
	}

	/** After the ground changed, all of it or an area: each light there as high over it as it says */
	groundChanged(area?: CellRect): void {
		for (const { source, handle } of this.shown.values()) {
			if (area && (source.x < area.x - 1 || source.x > area.x + area.width + 1 || source.z < area.z - 1 || source.z > area.z + area.depth + 1)) continue
			const y = this.heightAt(source.x, source.z) + (source.height ?? 1.5)
			if (handle.def.y !== y) handle.set({ y })
		}
	}

	/** The world's light of a map's light, by its id */
	of(id: number): LightHandle | undefined {
		return this.shown.get(id)?.handle
	}

	dispose(): void {
		for (const shown of this.shown.values()) shown.handle.dispose()
		this.shown.clear()
	}

	private defOf(source: MapLightSource): LightDef {
		const { id: _, height, when, x, z, ...rest } = source
		return { ...rest, x, z, y: this.heightAt(x, z) + (height ?? 1.5), when: mapLightWhen(when) }
	}
}
