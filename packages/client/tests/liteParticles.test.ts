/**
 * The particles (`lite/fx`): every particle part of every preset effect played from a seed, how many there are and
 * where, how big, turned how, of what colour, which frame, pinned where it was checked particle for particle against
 * the old client's systems; then the curves' sampling, the noise's wave against the noise it stands for, worked out
 * point by point, the emitters on particles, the pool.
 */
import { describe, expect, it } from 'vitest'
import { PRESET_FX } from '#client/client/fx/presets'
import type { FxDef, FxParams, ParticleDef } from '#client/client/fx/types'
import { read, seeded } from '#client/client/fx/values'
import { noiseWave, ParticleSystem } from '#client/lite/fx/particles'
import { ParticleRun, type ParticleHost } from '#client/lite/fx/run'
import { ParticleStore } from '#client/lite/fx/store'

const WIND = { x: 0.6, z: 0.8, strength: 0.7, blowing: true }
const ground = (x: number, z: number) => 0.4 + 0.1 * Math.sin(x) + 0.05 * z

function hostOf(store: ParticleStore): ParticleHost {
	return {
		groundAt: ground,
		wind: () => WIND,
		light: () => 1,
		amount: () => 1,
		layers: (_name, flipbook) => ({ first: 0, frames: flipbook ? flipbook.columns * flipbook.rows : 1 }),
		noiseTime: () => 0,
		take: (capacity) => store.take(capacity),
		give: (system) => store.give(system),
		own: (system) => store.own(system),
		disown: (system) => store.disown(system)
	}
}

/** Every particle part of the presets but those with emitters on particles and of a mesh */
function parts(): { name: string; def: ParticleDef; params: FxParams; noisy: boolean }[] {
	const out: { name: string; def: ParticleDef; params: FxParams; noisy: boolean }[] = []
	for (const [name, fx] of Object.entries(PRESET_FX as Record<string, FxDef>)) {
		const params = fx.params ?? {}
		;(fx.parts ?? []).forEach((part, at) => {
			if (!('particles' in part)) return
			const def = part.particles
			const noise = read(def.noise, params)
			const shape = read(def.shape, params)
			if (def.sub || shape === 'mesh' || (typeof shape === 'object' && shape.type === 'mesh')) return
			const noisy = !!(typeof noise === 'number' ? noise : noise?.strength)
			out.push({ name: `${name} part ${at}`, def: noisy ? { ...def, prewarm: undefined } : def, params, noisy })
		})
	}
	return out
}

describe('the presets’ particles', () => {
	const all = parts()
	it('has the presets to play', () => {
		expect(all.length).toBeGreaterThan(50)
	})

	it('plays every preset’s particles from its seed, the same each time', () => {
		const store = new ParticleStore()
		const host = hostOf(store)
		const dt = 1 / 60
		const r = (value: number) => Math.round(value * 1e3) / 1e3
		const played = () =>
			all.map(({ name, def, params }, index) => {
				const ours = new ParticleRun(def, params, host, { scale: 1.3, rotation: 0.4, life: 2, random: seeded(1000 + index) }, { x: 3 + index * 0.1, y: 1.25, z: -2 })
				const seen: (string | number)[][] = []
				for (let step = 0; step < 150; step++) {
					// stopped two seconds in, as its part would be: what is alive ends
					if (step === 120) ours.stop()
					ours.frame(dt)
					if (step % 30 !== 29) continue
					const system = ours.system
					const first = system.count
						? [r(system.age[0]), r(system.px[0]), r(system.py[0]), r(system.pz[0]), r(system.size[0] * system.sx[0]), r(system.angle[0]), ...[0, 1, 2, 3].map((c) => r(system.colour[c]))]
						: []
					seen.push([system.count, ...first])
				}
				ours.dispose()
				return [name, seen] as const
			})
		const once = played()
		expect(played()).toEqual(once)
		expect(once.some(([, seen]) => seen.some((step) => (step[0] as number) > 10))).toBe(true)
		expect(once).toMatchSnapshot()
	})
})

describe('a system of particles', () => {
	const still = (capacity = 64) => {
		const system = new ParticleSystem(capacity)
		system.random = seeded(5)
		system.minPower = system.maxPower = 2
		return system
	}

	it('lets go by its rate, whole particles, the rest kept for the next step', () => {
		const system = still(1024)
		system.rate = 90
		system.minLife = system.maxLife = 100
		for (let step = 0; step < 60; step++) system.step(1 / 60)
		expect(system.count).toBe(90 - 1)
		system.stopped = true
		system.step(1 / 60)
		expect(system.count).toBe(89)
	})

	it('moves a particle by its way, the pull after the move, and ends it at its life', () => {
		const system = still()
		system.gy = -10
		system.minLife = system.maxLife = 0.5
		system.manual = 1
		system.step(0.1)
		expect(system.count).toBe(1)
		// let go at the step's end, not yet moved
		expect(system.py[0]).toBe(0)
		system.manual = -1
		system.step(0.1)
		expect(system.py[0]).toBeCloseTo(0.2, 6)
		expect(system.vy[0]).toBeCloseTo(1, 6)
		system.step(0.1)
		expect(system.py[0]).toBeCloseTo(0.3, 6)
		for (let k = 0; k < 3; k++) system.step(0.1)
		expect(system.count).toBe(0)
	})

	it('goes along a curve from key to key, each key a number between its least and most drawn as it is reached', () => {
		const system = still()
		system.minLife = system.maxLife = 1
		system.sizeKeys = new Float64Array([0, 1, 1, 0.5, 3, 3, 1, 2, 4])
		system.manual = 1
		system.step(0)
		system.manual = -1
		system.step(0.25)
		expect(system.size[0]).toBeCloseTo(2, 6)
		system.step(0.25)
		expect(system.size[0]).toBeCloseTo(3, 6)
		system.step(0.25)
		const last = (system.size[0] - 3) * 2 + 3
		expect(last).toBeGreaterThanOrEqual(2)
		expect(last).toBeLessThanOrEqual(4)
		system.step(0.2)
		expect(system.size[0]).toBeCloseTo(3 + (last - 3) * 0.9, 5)
	})

	it('slows by the drag and the velocity curve without changing its way', () => {
		const system = still()
		system.minLife = system.maxLife = 1
		system.velocityKeys = new Float64Array([0, 1, 1, 1, 0, 0])
		system.dragKeys = new Float64Array([0, 0.5, 0.5])
		system.manual = 1
		system.step(0)
		system.manual = -1
		system.step(0.5)
		// 2 a second, half of it by the curve at half its life, half of that by the drag
		expect(system.py[0]).toBeCloseTo(2 * 0.5 * 0.5 * 0.5, 6)
		expect(system.vy[0]).toBe(2)
	})

	it('keeps the way a particle let go at no speed would have gone, for one lying flat', () => {
		const system = still()
		system.minPower = system.maxPower = 0
		system.facing = 3
		system.manual = 1
		system.step(0)
		const floats = new Float32Array(14)
		expect(system.write(floats, new Uint32Array(floats.buffer), 0, 1)).toBe(1)
		expect([...floats.subarray(10, 13)]).toEqual([Math.fround(0.001), 1, 0])
	})

	it('lets go from where a particle ends, and from it all its life', () => {
		const child = new ParticleSystem(256)
		child.random = seeded(3)
		child.minLife = child.maxLife = 10
		child.stopped = true
		const trail = new ParticleSystem(256)
		trail.random = seeded(4)
		trail.minLife = trail.maxLife = 10
		trail.stopped = true
		const system = still()
		system.minLife = system.maxLife = 0.5
		system.subs = [
			{ system: child, on: 'death', count: 4 },
			{ system: trail, on: 'birth', count: 20 }
		]
		system.ex = 5
		system.manual = 2
		system.step(0)
		system.manual = -1
		for (let k = 0; k < 6; k++) system.step(0.1)
		expect(system.count).toBe(0)
		expect(child.count).toBe(8)
		// at the height each ended at: half a second at 2 a second
		expect(child.py[0]).toBeCloseTo(1, 5)
		expect(child.px[0]).toBe(5)
		expect(trail.count).toBe(2 * 20 * 0.5)
	})

	it('has the noise of a Perlin texture at a point as one wave over its time', () => {
		// the noise texture's shader (Perlin's, of four octaves), worked out at a point and a time
		const fract = (v: number) => v - Math.floor(v)
		const hash = (x: number, y: number, time: number) => {
			const px = -1 + 2 * fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453123)
			const py = -1 + 2 * fract(Math.sin(x * 269.5 + y * 183.3) * 43758.5453123)
			return [Math.sin(px * 6.283 + time), Math.sin(py * 6.283 + time)]
		}
		const interpolation = (x: number, y: number, time: number) => {
			const ix = Math.floor(x)
			const iy = Math.floor(y)
			const fx = x - ix
			const fy = y - iy
			const wx = fx * fx * (3 - 2 * fx)
			const wy = fy * fy * (3 - 2 * fy)
			const at = (cx: number, cy: number) => {
				const [hx, hy] = hash(ix + cx, iy + cy, time)
				return hx * (fx - cx) + hy * (fy - cy)
			}
			const low = at(0, 0) + (at(1, 0) - at(0, 0)) * wx
			const high = at(0, 1) + (at(1, 1) - at(0, 1)) * wx
			return low + (high - low) * wy
		}
		const perlin = (x: number, y: number, time: number, octaves: number, persistence: number) => {
			let sum = 0
			for (let i = 0; i < octaves; i++) sum += interpolation(x * 2 ** i, y * 2 ** i, time) * persistence ** i
			return sum
		}
		const random = seeded(9)
		for (let k = 0; k < 40; k++) {
			const u = random()
			const v = random()
			const [s, c] = noiseWave(u, v, 4, 2)
			for (const time of [0, 0.7, 2.9, 11.3])
				expect(s * Math.sin(time) + c * Math.cos(time)).toBeCloseTo(perlin(u * 0.5 + 0.5, v * 0.5 + 0.5, time, 4, 2), 9)
		}
	})
})

describe('the particles’ store', () => {
	it('puts a system away emptied and gives it again for its size', () => {
		const store = new ParticleStore()
		const first = store.take(64)
		first.rate = 50
		first.gy = -3
		first.step(1)
		expect(first.count).toBe(50)
		expect(store.live).toEqual([first])
		store.give(first)
		expect(store.live).toEqual([])
		expect(store.take(128)).not.toBe(first)
		const again = store.take(64)
		expect(again).toBe(first)
		expect(again.count).toBe(0)
		expect(again.rate).toBe(0)
		expect(again.gy).toBe(0)
		expect(store.made).toBe(2)
		expect(store.reused).toBe(1)
	})

	it('keeps 64 of a size at most, and draws in the order taken', () => {
		const store = new ParticleStore()
		const taken = Array.from({ length: 70 }, () => store.take(16))
		expect(store.live).toEqual(taken)
		store.give(taken[3])
		expect(store.live[3]).toBe(taken[4])
		for (const system of taken) store.give(system)
		expect(store.size).toBe(64)
		expect(store.live.length).toBe(0)
	})
})
