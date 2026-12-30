/**
 * A `ParticleDef` played on a system of our own (`particles.ts`), field for field, its numbers put on a
 * `ParticleSystem`. The def is the games' own format: every field is read as it is written, the knobs again when they
 * change (`set`).
 *
 * What is not played, and refused by name: a texture that is not a picture's name. `gpu` is not read: every system is
 * moved on the processor here.
 */
import type { WindNow } from '#client/client/wind'
import { pooledCapacity } from '#client/client/fx/pool'
import type { EmitterShape, Flipbook, FxCurve, FxParams, Param, ParticleDef } from '#client/client/fx/types'
import { at, colorAt, type ColorKey, colorKeys, type Key, keys, range, read } from '#client/client/fx/values'
import { BLEND, type Emitter, FACING, ParticleSystem, type Random } from './particles'

/** What a run is made in and lives by */
export interface ParticleHost {
	groundAt(x: number, z: number): number
	/** The wind as it blows now */
	wind(): WindNow
	/** How much the scene is lit, 0 night to 1 noon, for what is `lit` */
	light(): number
	/** How many of what the def says there are, 0 to 1: the quality's `effects` */
	amount(): number
	/** The layers a picture has in the sheets: its first, and how many frames (1: one picture) */
	layers(texture: string, flipbook?: Flipbook, fallback?: string): { first: number; frames: number }
	/** The noise's clock */
	noiseTime(): number
	/** A system of a capacity, one put away if there is one; and one given back */
	take(capacity: number): ParticleSystem
	give(system: ParticleSystem): void
	/** A system made for an emitter that rides another's particles: never put away */
	own(system: ParticleSystem): void
	disown(system: ParticleSystem): void
	/** The triangles of the entity the effect is on, for a `mesh` shape: none where it has no model here */
	surface?(): { positions: ArrayLike<number>; indices: ArrayLike<number>; normals?: ArrayLike<number> } | undefined
}

/** How the part is played: how much bigger, turned how, by what random */
export interface ParticlePlay {
	scale: number
	rotation: number
	random: Random
	/** Seconds its part lasts, what its def's `over` goes over (Infinity for one with no end). No `over` played when left out */
	life?: number
}

/** The most a system holds */
const MOST = 20_000
const UP: readonly [number, number, number] = [0, 1, 0]

type Shape = Exclude<EmitterShape, string>

/** The shape as said, with what a word means */
export function shapeOf(shape: EmitterShape | undefined): Shape {
	if (!shape) return { type: 'point' }
	return typeof shape === 'string' ? ({ type: shape } as Shape) : shape
}

/**
 * How many of a def's particles are alive at most, from its rate, its bursts and how long each lasts (the client's)
 *
 * @beta
 */
export function capacityOf(def: ParticleDef, params: FxParams, amount = 1): number {
	if (def.capacity) return Math.min(def.capacity, MOST)
	const life = range(read(def.lifetime, params), 1)[1]
	const over = read(def.over?.rate, params)
	const most = over === undefined ? 1 : Math.max(0, ...keys(over).map(([, least, top]) => Math.max(least, top)))
	const rate = (read(def.rate, params) ?? 0) * most * amount
	const bursts = (read(def.bursts, params) ?? []).reduce((sum, burst) => sum + Math.ceil(burst.count * amount), 0)
	return Math.max(1, Math.min(MOST, Math.ceil(rate * life * 1.25) + bursts + 1))
}

/** Whether a def makes particles for as long as it plays: a rate above 0, or one its knobs say */
export const hasRate = (def: ParticleDef): boolean => typeof def.rate === 'function' || (def.rate ?? 0) > 0

/** Refuses what this renderer does not play, by its name: nothing now (every field of a `ParticleDef` is read) */
export function refuse(_def: ParticleDef): void {}

/** Curve keys as the system reads them: (when, least, most) a key */
const packed = (curve: readonly (readonly [number, number, number])[]): Float64Array => {
	const out = new Float64Array(curve.length * 3)
	curve.forEach(([t, least, most], k) => out.set([t, least, most], k * 3))
	return out
}

interface OverKeys {
	rate?: Key[]
	size?: readonly [Key[], Key[]]
	speed?: readonly [Key[], Key[]]
	shape?: Key[]
	color?: ColorKey[]
}

function overKeys(def: ParticleDef, params: FxParams): OverKeys | undefined {
	const over = def.over
	if (!over) return undefined
	const curve = (field: Param<FxCurve> | undefined) => {
		const said = read(field, params)
		return said === undefined ? undefined : keys(said)
	}
	const both = (field: Param<FxCurve> | undefined): readonly [Key[], Key[]] | undefined => {
		const least = curve(field)
		return least && [least, least.map(([t, , most]): Key => [t, most, most])]
	}
	const color = read(over.color, params)
	return {
		rate: curve(over.rate),
		size: both(over.size),
		speed: both(over.speed),
		shape: curve(over.shape),
		color: color === undefined ? undefined : colorKeys(color)
	}
}

export class ParticleRun {
	readonly system: ParticleSystem
	private readonly shape: Shape
	private readonly flat: boolean
	private params: FxParams
	private amountNow: number
	private detailNow = 1
	private paused = false
	private pooled: boolean
	private gravityNow = 0
	private windNow = 0
	private age = 0
	private bursts: { at: number; count: number }[] = []
	private nextBurst = 0
	private rate = 0
	private over?: OverKeys
	private rateTimes = 1
	private shapeTimes = 1
	private speedSaid: readonly [number, number] = [1, 1]
	private scaleSaid: readonly [number, number, number, number] = [1, 1, 1, 1]
	private reshape?: (times: number) => void
	private stopped = false
	private disposed = false
	private lit = false
	private dim = 1
	/** The emitters that ride its particles, each a run of its own on one system for all of them */
	private readonly riders: ParticleRun[] = []

	constructor(
		readonly def: ParticleDef,
		params: FxParams,
		private readonly host: ParticleHost,
		private readonly play: ParticlePlay,
		/** Where it is emitted from, in the world, moved by whoever plays it */
		readonly at: { x: number; y: number; z: number },
		/** An emitter riding another's particles: as many times the room, and let go only from where they are */
		private readonly rides = 0
	) {
		refuse(def)
		this.params = params
		this.amountNow = host.amount()
		this.shape = shapeOf(read(def.shape, params))
		this.flat = read(def.billboard, params) === 'flat'
		const capacity = pooledCapacity(capacityOf(def, params, this.amountNow))
		// one with emitters of its own on it, or riding another, is not put away
		this.pooled = !def.sub?.length && !rides
		if (this.pooled) this.system = host.take(capacity)
		else {
			this.system = new ParticleSystem(Math.min(MOST, rides ? capacity * rides : capacity))
			host.own(this.system)
		}
		this.system.ex = this.at.x
		this.system.ey = this.at.y
		this.system.ez = this.at.z
		this.apply(true)
		if (rides) this.system.stopped = true
		else {
			const prewarm = read(def.prewarm, params) ?? 0
			// (Babylon's: steps of five sixtieths of a second)
			if (prewarm > 0) this.system.prewarm(Math.ceil((prewarm * 60) / 5), 5 / 60, host.noiseTime())
		}
	}

	private get amount(): number {
		return this.amountNow * this.detailNow
	}

	/** The knobs changed: what reads them follows */
	set(params: FxParams): void {
		this.params = params
		this.apply(false)
		for (const rider of this.riders) rider.set(params)
	}

	/** Everything the def says, put on the system: at its making, and again as the knobs change */
	private apply(made: boolean): void {
		const { system, def, params, play, host } = this
		const scale = play.scale
		if (made) {
			system.random = play.random
			system.local = !!read(def.local, params)
		}
		this.over = play.life === undefined ? undefined : overKeys(def, params)
		this.rateTimes = 1
		this.emitRate()
		if (made) {
			this.bursts = [...(read(def.bursts, params) ?? [])].sort((a, b) => a.at - b.at)
			this.nextBurst = 0
		}
		const [lifeMin, lifeMax] = range(read(def.lifetime, params), 1)
		system.minLife = lifeMin
		system.maxLife = lifeMax
		const [speedMin, speedMax] = range(read(def.speed, params), 1)
		this.speedSaid = [speedMin * scale, speedMax * scale]
		system.minPower = this.speedSaid[0]
		system.maxPower = this.speedSaid[1]
		this.gravityNow = (read(def.gravity, params) ?? 0) * scale
		this.windNow = read(def.wind, params) ?? 0
		system.soft = read(def.soft, params) ?? 0
		this.gravity(host.wind())

		if (made) this.emitFrom()

		// sizes over their life
		const size = keys(read(def.size, params) ?? 0.3)
		if (size.length === 1) {
			system.sizeKeys = undefined
			system.minSize = size[0][1] * scale
			system.maxSize = size[0][2] * scale
		} else {
			system.minSize = system.maxSize = 1
			system.sizeKeys = packed(size.map(([t, min, max]) => [t, min * scale, max * scale]))
		}
		const [stretchMin, stretchMax] = range(read(def.stretch, params), 1)
		const billboard = read(def.billboard, params) ?? 'camera'
		this.scaleSaid = billboard === 'stretched' ? [1, 1, stretchMin, stretchMax] : [stretchMin, stretchMax, 1, 1]
		;[system.minScaleX, system.maxScaleX, system.minScaleY, system.maxScaleY] = this.scaleSaid
		system.facing = FACING[billboard]

		// turned, and turning over their life
		const [angleMin, angleMax] = range(read(def.angle, params), 0)
		system.minAngle = angleMin
		system.maxAngle = angleMax
		const rotation = read(def.rotation, params)
		const spin = rotation === undefined ? [] : keys(rotation)
		if (spin.length === 1) {
			system.minSpin = spin[0][1]
			system.maxSpin = spin[0][2]
		}
		system.spinKeys = spin.length > 1 ? packed(spin) : undefined
		const velocity = read(def.velocity, params)
		system.velocityKeys = velocity === undefined ? undefined : packed(keys(velocity))
		const drag = read(def.drag, params)
		system.dragKeys = drag === undefined ? undefined : packed(keys(typeof drag === 'number' ? [0, drag] : drag))

		// the noise: one of Babylon's noise textures a size of swirls, read at each particle's own three points of it
		const noise = read(def.noise, params)
		const strength = typeof noise === 'number' ? noise : (noise?.strength ?? 0)
		if (strength > 0) {
			const swirl = Math.round((typeof noise === 'object' ? (noise.scale ?? 1) : 1) * 4) / 4
			system.nx = system.ny = system.nz = strength * scale
			system.noiseOctaves = Math.max(1, Math.round(4 / Math.max(swirl, 0.25)))
			system.noisePersistence = 2
			system.noiseBrightness = 0.5
		} else system.nx = system.ny = system.nz = 0

		// what they are drawn with, and how they are laid over the scene
		const texture = read(def.texture, params) ?? 'dot'
		if (typeof texture !== 'string')
			throw new Error(`Particles: \`ParticleDef.texture\` is a picture's name (\`ParticleTexture\`), not a texture made in code`)
		const flipbook = read(def.flipbook, params)
		const layers = host.layers(texture, flipbook, def.fallback)
		system.layer = layers.first
		system.erode = !!read(def.erode, params)
		system.front = (read(def.front, params) ?? 0) * scale
		system.blend = BLEND[read(def.blend, params) ?? 'add']
		system.over = Math.min(3, Math.max(0, Math.round(read(def.order, params) ?? 0))) > 0
		if (flipbook) {
			// once over its life, as many frames a second as it says; 0 holds the frame it starts at
			system.frames = layers.frames
			system.cellSpeed = flipbook.fps === undefined ? 1 : (flipbook.fps * ((lifeMin + lifeMax) / 2)) / Math.max(1, flipbook.columns * flipbook.rows)
			system.cellRandom = !!flipbook.random
			system.cellLoop = !!flipbook.loop
		} else system.frames = 0
		if (made) this.subEmitters()
		system.tint.fill(1)
		this.sampleOver()
		this.lit = !!read(def.lit, params)
		this.colors()
	}

	/** Where they start: Babylon's own shapes where the client used them, the client's own (laid flat, on the ground) where it did not */
	private emitFrom(): void {
		const { shape, play, system } = this
		const scale = play.scale
		const spread = read(this.def.spread, this.params) ?? 0
		const direction = read(this.def.direction, this.params)
		const [d1, d2] = direction === undefined ? [UP, UP] : Array.isArray(direction[0]) ? (direction as [any, any]) : [direction, direction]
		const turn = (v: readonly [number, number, number]): [number, number, number] => {
			const c = Math.cos(play.rotation)
			const s = Math.sin(play.rotation)
			return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]
		}
		const dir1 = turn(d1)
		const dir2 = turn(d2)
		system.way1.set(dir1)
		system.way2.set(dir2)
		if (this.flat || shape.type === 'ground' || shape.type === 'custom') {
			system.emitter = this.customEmitter(dir1, dir2, spread)
			return
		}
		switch (shape.type) {
			case 'point':
				system.emitter = { type: 'point' }
				break
			case 'sphere':
			case 'hemisphere': {
				const radius = (shape.radius ?? 0.5) * scale
				const emitter = (system.emitter = { type: shape.type, radius, range: shape.rim ? 0 : 1, spread })
				this.reshape = (times) => void (emitter.radius = radius * times)
				break
			}
			case 'box': {
				const [x, y, z] = shape.size ?? [1, 1, 1]
				const half: [number, number, number] = [(x / 2) * scale, (y / 2) * scale, (z / 2) * scale]
				const emitter = (system.emitter = {
					type: 'box' as const,
					min: [-half[0], -half[1], -half[2]] as [number, number, number],
					max: [...half] as [number, number, number]
				})
				this.reshape = (times) => {
					for (let k = 0; k < 3; k++) {
						emitter.min[k] = -half[k] * times
						emitter.max[k] = half[k] * times
					}
				}
				break
			}
			case 'cone': {
				const radius = (shape.radius ?? 0.2) * scale
				const emitter = (system.emitter = { type: 'cone' as const, radius, angle: shape.angle ?? Math.PI / 4, spread })
				this.reshape = (times) => void (emitter.radius = radius * times)
				break
			}
			case 'cylinder': {
				const radius = (shape.radius ?? 0.5) * scale
				const height = (shape.height ?? 1) * scale
				const emitter = (system.emitter = {
					type: 'cylinder' as const,
					radius,
					height,
					range: shape.rim ? 0 : 1,
					spread,
					directed: direction !== undefined
				})
				this.reshape = (times) => {
					emitter.radius = radius * times
					emitter.height = height * times
				}
				break
			}
			case 'ring': {
				const radius = (shape.radius ?? 1) * scale
				const emitter = (system.emitter = { type: 'cylinder' as const, radius, height: 0, range: 0, spread, directed: false })
				this.reshape = (times) => void (emitter.radius = radius * times)
				break
			}
			case 'mesh': {
				// TODO(units): the triangles of the entity's model, from the units' view (`ParticleHost.surface`); a point until then
				const surface = this.host.surface?.()
				system.emitter = surface ? { type: 'mesh', ...surface, normals: direction === undefined ? surface.normals : undefined } : { type: 'point' }
				break
			}
		}
	}

	/** The client's own way of starting them: on the ground under a radius, or lying flat (facing up, as they go up or down only) */
	private customEmitter(dir1: [number, number, number], dir2: [number, number, number], spread: number): Emitter {
		const { shape, play, host, at: where } = this
		const random = play.random
		const point = { x: 0, y: 0, z: 0 }
		const position = (out: Float64Array) => {
			const scale = play.scale * this.shapeTimes
			if (shape.type === 'custom') {
				shape.position(point)
				// from where the effect is, unless it says it is in the world
				out[0] = shape.world ? point.x - where.x : point.x
				out[1] = shape.world ? point.y - where.y : point.y
				out[2] = shape.world ? point.z - where.z : point.z
				return
			}
			let x = 0
			let y = 0
			let z = 0
			const angle = random() * Math.PI * 2
			switch (shape.type) {
				case 'ground':
				case 'cylinder': {
					const radius = ((shape as { radius?: number }).radius ?? 1) * scale * Math.sqrt(random())
					x = Math.cos(angle) * radius
					z = Math.sin(angle) * radius
					if (shape.type === 'ground') y = host.groundAt(where.x + x, where.z + z) - where.y + 0.05
					break
				}
				case 'ring': {
					const radius = (shape.radius ?? 1) * scale
					x = Math.cos(angle) * radius
					z = Math.sin(angle) * radius
					break
				}
				case 'sphere':
				case 'hemisphere': {
					const radius = (shape.radius ?? 0.5) * scale * (shape.rim ? 1 : Math.cbrt(random()))
					const up = shape.type === 'hemisphere' ? random() : random() * 2 - 1
					const flat = Math.sqrt(1 - up * up)
					x = Math.cos(angle) * flat * radius
					y = up * radius
					z = Math.sin(angle) * flat * radius
					break
				}
				case 'box': {
					const [w, h, d] = shape.size ?? [1, 1, 1]
					x = (random() - 0.5) * w * scale
					y = (random() - 0.5) * h * scale
					z = (random() - 0.5) * d * scale
					break
				}
				default:
					break
			}
			out[0] = x
			out[1] = y
			out[2] = z
		}
		const outward = shape.type === 'ring' || shape.type === 'sphere' || shape.type === 'hemisphere'
		const direction = (start: Float64Array, out: Float64Array) => {
			if (shape.type === 'custom') {
				if (shape.direction) {
					shape.direction(point)
					out[0] = point.x
					out[1] = point.y
					out[2] = point.z
				} else {
					out[0] = 0
					out[1] = 1
					out[2] = 0
				}
				return
			}
			// lying flat, a particle faces the way it goes (Babylon's): straight up or down, then
			if (this.flat) {
				out[0] = 0
				out[1] = dir1[1] < 0 ? -1 : 1
				out[2] = 0
				return
			}
			let dx: number
			let dy: number
			let dz: number
			if (outward) {
				const length = Math.hypot(start[0], start[1], start[2]) || 1
				dx = start[0] / length
				dy = start[1] / length
				dz = start[2] / length
			} else {
				const f = random()
				dx = dir1[0] + (dir2[0] - dir1[0]) * f
				dy = dir1[1] + (dir2[1] - dir1[1]) * f
				dz = dir1[2] + (dir2[2] - dir1[2]) * f
			}
			if (spread > 0) {
				dx += (random() * 2 - 1) * spread
				dy += (random() * 2 - 1) * spread
				dz += (random() * 2 - 1) * spread
			}
			out[0] = dx
			out[1] = dy
			out[2] = dz
		}
		return { type: 'custom', position, direction }
	}

	/** Emitters on each particle: let go where it ends (its bursts), or from it all its life (its rate) */
	private subEmitters(): void {
		const sub = this.def.sub
		if (!sub?.length) return
		const { system } = this
		system.subs = []
		for (const each of sub) {
			const rider = new ParticleRun(each.particles, this.params, this.host, { ...this.play, life: undefined }, { x: 0, y: 0, z: 0 }, system.capacity)
			this.riders.push(rider)
			system.subs.push({ system: rider.system, on: each.on === 'birth' ? 'birth' : 'death', count: 0 })
		}
		this.riderCounts()
	}

	/** How many each emitter on its particles lets go: its bursts at a particle's end, its rate along a particle's life */
	private riderCounts(): void {
		this.system.subs?.forEach((sub, k) => {
			const def = this.riders[k].def
			if (sub.on === 'birth') sub.count = (read(def.rate, this.params) ?? 0) * this.amount
			else
				sub.count = (read(def.bursts, this.params) ?? []).reduce(
					(sum, burst) => sum + Math.max(burst.count > 0 ? 1 : 0, Math.round(burst.count * this.amount)),
					0
				)
		})
	}

	/** The colours over a particle's life, the alpha's curve in them, at every key of either */
	private colors(): void {
		const { system } = this
		const color = colorKeys(read(this.def.color, this.params) ?? [1, 1, 1, 1])
		// the second of each key, where some have one: the first where not
		const other = color.some((key) => key[2]) ? color.map(([t, first, second]): ColorKey => [t, second ?? first]) : undefined
		const alpha = keys(read(this.def.alpha, this.params) ?? [1, 0])
		const times = [...new Set([...color.map(([t]) => t), ...alpha.map(([t]) => t), 0, 1])].sort((a, b) => a - b)
		const rows = (from: ColorKey[]) => {
			const out = new Float32Array(times.length * 4)
			times.forEach((t, k) => {
				const [r, g, b, a] = colorAt(from, t)
				out.set([r, g, b, a * at(alpha, t)], k * 4)
			})
			return out
		}
		system.colourTimes = Float64Array.from(times)
		system.colours = rows(color)
		system.colours2 = other && rows(other)
	}

	/** The pull on them: down, and the wind's */
	private gravity(wind: WindNow): void {
		const { system } = this
		const push = this.windNow * wind.strength * 2.5 * this.play.scale
		// what lies flat goes only up or down: it would turn to face the wind's way
		system.gx = this.flat ? 0 : wind.x * push
		system.gy = -this.gravityNow
		system.gz = this.flat ? 0 : wind.z * push
	}

	/** Its def's `over` as it is at this moment of its part: what is let go of from now on takes it */
	private sampleOver(): void {
		const { over, play, system } = this
		if (!over) return
		const life = play.life ?? Infinity
		const t = Number.isFinite(life) && life > 0 ? Math.min(1, this.age / life) : 0
		if (over.rate) {
			this.rateTimes = Math.max(0, at(over.rate, t))
			this.emitRate()
		}
		if (over.speed) {
			system.minPower = this.speedSaid[0] * at(over.speed[0], t)
			system.maxPower = this.speedSaid[1] * at(over.speed[1], t)
		}
		if (over.size) {
			const least = Math.max(0, at(over.size[0], t))
			const most = Math.max(0, at(over.size[1], t))
			const said = this.scaleSaid
			system.minScaleX = said[0] * least
			system.maxScaleX = said[1] * most
			system.minScaleY = said[2] * least
			system.maxScaleY = said[3] * most
		}
		if (over.shape) {
			this.shapeTimes = Math.max(0, at(over.shape, t))
			this.reshape?.(this.shapeTimes)
		}
		if (over.color) system.tint.set(colorAt(over.color, t))
	}

	/**
	 * A frame: its bursts on time, the wind and the light as they are, then the system's own step (unless it is not
	 * stepped: off the screen, too far, held). `dt` is the seconds since the last
	 */
	frame(dt: number): void {
		if (this.disposed) return
		const { system, host } = this
		this.age += dt
		system.ex = this.at.x
		system.ey = this.at.y
		system.ez = this.at.z
		if (!this.stopped) {
			// a burst emits once, then the rate goes on
			if (system.manual === 0) system.manual = -1
			let count = 0
			while (this.nextBurst < this.bursts.length && this.bursts[this.nextBurst].at <= this.age) {
				const burst = this.bursts[this.nextBurst++]
				count += Math.max(burst.count > 0 ? 1 : 0, Math.round(burst.count * this.amount))
			}
			// a burst while it is not stepped is not kept for later: it went off where nobody looked
			if (count > 0 && !this.paused) system.manual = count
		}
		if (this.paused) return
		if (!this.stopped) this.sampleOver()
		if (this.windNow) this.gravity(host.wind())
		system.level = this.lit ? 0.55 + 0.45 * host.light() : 1
		system.dim = this.dim
		if (system.soft > 0) system.ground = host.groundAt(this.at.x, this.at.z)
		const noiseTime = host.noiseTime()
		system.step(dt * system.timeScale, noiseTime)
		// what rides its particles was let go in that step, and is moved on after it
		for (const rider of this.riders) rider.ride(dt, system, noiseTime)
	}

	/** A frame of an emitter that rides another's particles: lit, dimmed and seen as it is, then its own step */
	private ride(dt: number, of: ParticleSystem, noiseTime: number): void {
		const { system, host } = this
		if (this.windNow) this.gravity(host.wind())
		system.level = this.lit ? 0.55 + 0.45 * host.light() : 1
		system.dim = of.dim
		system.visible = of.visible
		system.step(dt * system.timeScale, noiseTime)
	}

	/** Faded out, 1 not at all to 0 gone: those alive dim with it (a stop with a fade) */
	fade(level: number): void {
		this.dim = Math.min(1, Math.max(0, level))
		this.system.dim = this.dim
	}

	/** The quality's `effects` changed: as many as it allows, from now on */
	setAmount(amount: number): void {
		if (amount === this.amountNow) return
		this.amountNow = amount
		this.emitRate()
	}

	/** How many of them by its distance, 0 to 1: fewer far away */
	setDetail(detail: number): void {
		if (Math.abs(detail - this.detailNow) < 0.02) return
		this.detailNow = detail
		this.emitRate()
	}

	private emitRate(): void {
		this.rate = (read(this.def.rate, this.params) ?? 0) * this.rateTimes * this.amount
		if (!this.stopped && !this.rides) this.system.rate = this.rate
		this.riderCounts()
	}

	/** How many a second, in place of what the def says, until its knobs change: for code that drives it every frame */
	setRate(perSecond: number): void {
		this.rate = perSecond * this.amount
		if (!this.stopped) this.system.rate = this.rate
	}

	/** Not stepped while it is off the screen or too far: what is alive waits where it is */
	pause(paused: boolean): void {
		this.paused = paused
	}

	/** How many are alive now, with what rides them */
	get count(): number {
		let count = this.system.count
		for (const rider of this.riders) count += rider.system.count
		return count
	}

	/** Whether nothing more comes of it: stopped or out of bursts with no rate, and none alive */
	get finished(): boolean {
		if (this.disposed) return true
		const more = !this.stopped && (this.endless || this.nextBurst < this.bursts.length)
		return !more && this.count === 0 && this.age > 0.05
	}

	/** Whether it emits for as long as it is let */
	get endless(): boolean {
		return hasRate(this.def)
	}

	/** Seconds until what it lets go of is over, once it stops making more: its bursts, and the longest life */
	get length(): number {
		const bursts = read(this.def.bursts, this.params) ?? []
		const last = bursts.reduce((most, burst) => Math.max(most, burst.at), 0)
		return last + range(read(this.def.lifetime, this.params), 1)[1]
	}

	/** Hidden or shown again, as what it is at goes out of sight and back: moved on all the same */
	setVisible(visible: boolean): void {
		this.system.visible = visible
		for (const rider of this.riders) rider.system.visible = visible
	}

	/** No more come: those alive end */
	stop(): void {
		this.stopped = true
		this.system.stopped = true
	}

	dispose(): void {
		if (this.disposed) return
		this.disposed = true
		for (const rider of this.riders) rider.dispose()
		if (this.pooled) this.host.give(this.system)
		else this.host.disown(this.system)
	}
}
