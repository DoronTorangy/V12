/**
 * The world on the renderer (`lite/world`), where it is pure: the fog of war's field for a run of sight, the day's
 * light over a table of hours, maps' lights and games' lighting (each pinned, snapshots, where it was checked equal
 * to the old client's `FogRenderer` and `Daylight`; the hours' sky and mist and the beyond of the bounds the client's
 * own functions still), the frame's phases in the client's order, and the scenery written into the pick index
 */
import { type DayCycle, type FogState, type MapDoodad, Rng, type Snapshot } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { daylightAt as clientDaylightAt, mistAtHour as clientMist, skyAtHour as clientSky } from '#client/client/Daylight'
import { beyondOf as clientBeyondOf } from '#client/client/FogRenderer'
import { CLIENT_PHASES } from '#client/client/game/frame'
import type { StateChanges } from '#client/client/GameState'
import type { MapLight } from '#client/client/maps/looks'
import { PickIndex } from '#client/lite/picking/index'
import type { DrawnModel } from '#client/lite/scenery/models'
import {
	beyondOf,
	beyondShapeOf,
	BuildingPicks,
	daylightAt,
	FogField,
	LiteDaylight,
	litePhases,
	mistAtHour,
	nightOf,
	runFrame,
	SceneryPicks,
	skyAtHour,
	sunDirection,
	WorldLamps
} from '#client/lite/world/index'

const W = 100
const D = 68

/** A texture that keeps what it was written, as the renderer's fog of war does */
function texture() {
	const pixels = new Uint8Array(W * D)
	const writes: { x: number; z: number; w: number; h: number }[] = []
	return {
		pixels,
		writes,
		write(data: Uint8Array, region: { x?: number; y?: number; width?: number; height?: number } = {}) {
			const { x = 0, y = 0, width = W, height = D } = region
			writes.push({ x, z: y, w: width, h: height })
			for (let row = 0; row < height; row++) pixels.set(data.subarray(row * width, (row + 1) * width), (y + row) * W + x)
		}
	}
}

function see(fog: FogState, cx: number, cz: number, radius: number): void {
	for (let z = Math.max(cz - radius, 0); z < Math.min(cz + radius, D); z++)
		for (let x = Math.max(cx - radius, 0); x < Math.min(cx + radius, W); x++) {
			fog.visible[z * W + x] = 1
			fog.explored[z * W + x] = 1
		}
}

const blankFog = (): FogState => ({ width: W, depth: D, version: 0, revealed: false, visible: new Uint8Array(W * D), explored: new Uint8Array(W * D) })

describe('the fog of war as a field', () => {
	it('eases to the sight, cell for cell (pinned where it was the client’s), and its texture holds what is shown', () => {
		const fog = blankFog()
		const target = texture()
		const field = new FogField(() => fog, target)
		const rng = new Rng(7)
		const bounds = { x: 8, z: 6, width: 80, depth: 50 }
		const digests: number[][] = []
		for (let frame = 0; frame < 150; frame++) {
			if (frame % 3 === 0) {
				fog.visible.fill(0)
				for (let unit = 0; unit < 4; unit++) see(fog, Math.floor(rng.next() * W), Math.floor(rng.next() * D), 1 + Math.floor(rng.next() * 6))
				fog.version++
			}
			// half way: another brightness, and bounds of play
			if (frame === 60) {
				field.setBrightness({ explored: 0.3, unexplored: 0.1 })
				field.setBeyond(beyondOf({ width: W, depth: D, bounds }, { beyond: { brightness: 0.25 } }))
			}
			const dt = 1 / 60 + (frame % 5) / 200
			field.update(dt)
			// (what was written a rectangle at a time is the whole field)
			expect(target.pixels).toEqual(field.bytes)
			if (frame % 10 === 9) digests.push(digestOf(field.bytes))
		}
		expect(digests).toMatchSnapshot()
		expect([field.brightnessAt(40.5, 30.5), field.at(3, 3, 'visible')]).toMatchSnapshot()
	})

	it('writes the squares sight changed alone, and nothing once it has settled', () => {
		const fog = blankFog()
		const target = texture()
		const field = new FogField(() => fog, target)
		field.update(1 / 60)
		expect(field.wroteWhole).toBe(true)
		target.writes.length = 0
		see(fog, 70, 40, 3)
		fog.version++
		field.update(1 / 60)
		// the cells 67..72 × 37..42 and their softened edge fall in one square of 32
		expect(target.writes).toEqual([{ x: 64, z: 32, w: 32, h: 32 }])
		for (let frame = 0; frame < 120; frame++) field.update(1 / 60)
		target.writes.length = 0
		field.update(1 / 60)
		expect(target.writes).toEqual([])
		expect(field.written).toBe(0)
	})

	it("hands the renderer what is beyond the bounds as the client's shader took it", () => {
		const said = { width: W, depth: D, bounds: { x: 8, z: 6, width: 80, depth: 50 } }
		const look = { beyond: { color: [0.2, 0.3, 0.4] as [number, number, number], fade: 5 } }
		expect(beyondOf(said, look)).toEqual(clientBeyondOf(said, look))
		const shape = beyondShapeOf(beyondOf(said, look))!
		expect({ bounds: [...shape.bounds], colour: [...shape.colour], margins: [...shape.margins], fade: shape.fade }).toMatchSnapshot()
		expect(beyondShapeOf(beyondOf({ width: W, depth: D }, {}))).toBeUndefined()
		// a colour of `false`: as dim as it says past the bounds, and no fade to the map's edge
		const open = beyondOf(said, { beyond: { color: false, brightness: 0.6 } })
		expect(open).toEqual(clientBeyondOf(said, { beyond: { color: false, brightness: 0.6 } }))
		expect(open).toMatchObject({ brightness: 0.6 })
		expect(beyondShapeOf(open)).toBeUndefined()
	})
})

const DAY: DayCycle = { length: 600, start: 8, dawn: 6, dusk: 20 }
const HOURS = [0, 3, 5.4, 5.6, 5.9, 6, 6.1, 6.4, 6.6, 9, 12, 16, 19.4, 19.6, 19.9, 20, 20.2, 20.5, 20.7, 23.5]

/** A sum of a field's bytes and a weighed one: what pins it, frame by frame */
function digestOf(bytes: Uint8Array): number[] {
	let sum = 0
	let weighed = 0
	for (let i = 0; i < bytes.length; i++) {
		sum += bytes[i]
		weighed = (weighed * 31 + bytes[i]) % 1000000007
	}
	return [sum, weighed]
}

/** Our daylight, and what pins it: the light as the renderer takes it */
function lights(day: DayCycle | null) {
	const ours = new LiteDaylight(day)
	const seen: number[][] = []
	const r = (value: number) => Math.round(value * 1e5) / 1e5
	const look = () => {
		const to = { sun: { colour: [0, 0, 0] as number[] }, sky: { colour: [0, 0, 0] as number[], ground: [0, 0, 0] as number[] } }
		ours.writeTo(to.sun, to.sky)
		seen.push([...to.sun.colour, ...to.sky.colour, ...to.sky.ground, ours.sun.intensity, ours.ambient.intensity].map(r))
	}
	return { ours, look, seen }
}

describe('the light of the day', () => {
	it("is the client's sun and sky at every hour of a table", () => {
		const both = lights(DAY)
		const levels: number[] = []
		for (const hour of HOURS) {
			both.ours.update(hour)
			levels.push(both.ours.level)
			expect(daylightAt(DAY, hour)).toBe(clientDaylightAt(DAY, hour))
			both.look()
			expect(skyAtHour(hour, DAY)).toEqual(clientSky(hour, DAY))
			expect(mistAtHour(hour, DAY)).toEqual(clientMist(hour, DAY))
		}
		expect({ levels, light: both.seen }).toMatchSnapshot()
	})

	it("is the client's under a map's light, a game's lighting and a zone's lean", () => {
		const map: MapLight = {
			sun: 0.95,
			sunColor: [1, 0.84, 0.68],
			ambient: 0.55,
			ambientColor: [0.7, 0.76, 0.92],
			glow: [0.9, 0.5, 0.6],
			night: { sun: 0.3, ambientColor: [0.3, 0.3, 0.6], ground: [0.1, 0.1, 0.2] }
		}
		const both = lights(DAY)
		both.ours.setMapLight(map)
		for (const hour of HOURS) {
			both.ours.update(hour)
			both.look()
		}
		both.ours.setTint([0.9, 1, 1.1])
		for (const hour of [12, 20, 2]) {
			both.ours.update(hour)
			both.look()
		}
		// the game's own light, in code from the hour and what it reports
		const lighting = (hour: number | undefined, report: Record<string, unknown>) =>
			report.storm ? { sun: 0.2, sunColor: [0.5, 0.5, 0.7] as [number, number, number], ambient: 0.3 } : hour! > 21 ? { ground: [0, 0, 0.1] as [number, number, number] } : undefined
		both.ours.lighting = lighting
		for (const [hour, report] of [[12, {}], [12, { storm: true }], [22, {}], [12, {}]] as const) {
			both.ours.update(hour, report)
			both.look()
		}
		expect(both.seen).toMatchSnapshot()
	})

	it('is the day at any hour where the game has no day, and writes again only when the light changed', () => {
		const both = lights(null)
		both.ours.update(undefined)
		both.look()
		expect(both.seen).toMatchSnapshot()
		const before = both.ours.version
		both.ours.update(undefined)
		expect(both.ours.version).toBe(before)
		const day = new LiteDaylight(DAY)
		day.update(12)
		const noon = day.version
		day.update(12.01)
		expect(day.version).toBe(noon)
		day.update(20)
		expect(day.version).toBe(noon + 1)
	})

	it("puts the sun where the client's map put it", () => {
		const put: number[][] = []
		for (const light of [undefined, { sunUp: 20, sunAround: 235 }, { sunUp: 89 }, { sunAround: 0 }]) {
			const ours = sunDirection(light)
			expect(Math.hypot(ours[0], ours[1], ours[2])).toBeCloseTo(1, 6)
			// down from the sky
			expect(ours[1]).toBeLessThan(0)
			put.push(Array.from(ours, (value) => Math.round(value * 1e6) / 1e6))
		}
		expect(put).toMatchSnapshot()
	})
})

describe('the lamps of a world', () => {
	it('come up as the sun goes down, are put out, and leave the renderer when taken away', () => {
		const made: { on: boolean; intensity: number; removed: boolean; position: number[]; colour: number[]; range: number; specular: number; angle: number; focus: number; direction?: number[]; remove(): void }[] = []
		const lamps = new WorldLamps({
			add: () => {
				const lamp = { on: true, intensity: 1, removed: false, position: [0, 0, 0], colour: [0, 0, 0], range: 0, specular: 0, angle: 0, focus: 0, direction: undefined, remove: () => (lamp.removed = true) }
				made.push(lamp)
				return lamp as never
			}
		} as never)
		const night = lamps.add({ x: 1, y: 2, z: 3, intensity: 2 })
		const always = lamps.add({ x: 4, y: 5, z: 6, when: 'always', kind: 'spot', color: [0.2, 0.4, 0.6] })
		lamps.frame(0.016, 1, 12)
		expect(made[0].on).toBe(false)
		expect(made[1].on).toBe(true)
		expect(made[1].direction).toEqual([0, -1, 0])
		expect(made[1].colour).toEqual([0.2, 0.4, 0.6])
		lamps.frame(0.016, 0, 23)
		expect(made[0].on).toBe(true)
		expect(made[0].intensity).toBeCloseTo(2, 6)
		expect(made[0].position).toEqual([1, 2, 3])
		lamps.frame(0.016, 0.5, 20)
		expect(made[0].intensity).toBeCloseTo(2 * nightOf(0.5), 6)
		night.set({ on: false })
		expect(made[0].on).toBe(false)
		always.dispose()
		expect(made[1].removed).toBe(true)
		expect(lamps.count).toBe(1)
	})
})

describe("the frame's phases", () => {
	it("are the client's, in its order: the simulation, what it changed, the light, the camera, the world", () => {
		const heard: string[] = []
		const snapshot = { tick: 1 } as unknown as Snapshot
		const changes = { added: [], removed: [], changed: [], landed: [], events: [] } as StateChanges
		const host = {
			session: {
				tickRate: 20,
				alpha: 0.25,
				failure: null as { message: string } | null,
				update: (dt: number) => (heard.push(`update ${dt.toFixed(3)}`), [snapshot])
			},
			state: { hour: 16 as number | undefined, report: {}, apply: () => (heard.push('state'), changes) },
			world: {
				daylight: { update: (hour: number | undefined) => void heard.push(`hour ${hour}`) },
				sync: () => void heard.push('sync'),
				frameLight: () => void heard.push('light'),
				frame: (dt: number, alpha: number) => void heard.push(`world ${dt.toFixed(3)} ${alpha}`)
			},
			camera: { update: () => void heard.push('camera') },
			measure: () => void heard.push('measure'),
			applied: () => void heard.push('applied'),
			settle: () => void heard.push('settle'),
			follow: () => void heard.push('follow'),
			cinematic: () => void heard.push('cinematic'),
			marks: () => void heard.push('marks'),
			overlay: () => void heard.push('overlay'),
			hud: () => void heard.push('hud'),
			failed: () => void heard.push('failed'),
			frozen: () => false
		}
		const phases = litePhases(host, () => 8)
		expect(phases.map((phase) => phase.name)).toEqual([...CLIENT_PHASES])
		const frame = { dt: 0, alpha: 1 }
		for (const phase of phases) phase.run(frame)
		// (the first frame lets a tick pass: a twentieth of a second, not its 8 ms)
		expect(heard).toEqual(['measure', 'update 0.050', 'state', 'sync', 'applied', 'settle', 'hour 16', 'light', 'follow', 'cinematic', 'camera', 'world 0.050 0.25', 'marks', 'overlay', 'hud'])
		heard.length = 0
		for (const phase of phases) phase.run(frame)
		expect(heard[1]).toBe('update 0.008')
		// a game that failed ends the frame at `apply`
		host.session.failure = { message: 'the rules threw' }
		heard.length = 0
		const ended = phases.findIndex((phase) => phase.run(frame) === false)
		expect(phases[ended].name).toBe('apply')
		expect(heard.at(-1)).toBe('failed')
	})

	it("runs inside the renderer's frame, and stops the renderer where a phase threw", () => {
		const callbacks: ((deltaMs: number) => void)[] = []
		const hearers: ((error: unknown) => void)[] = []
		let stopped = 0
		const renderer = {
			onFrame: (callback: (deltaMs: number) => void) => (callbacks.push(callback), () => void callbacks.splice(callbacks.indexOf(callback), 1)),
			onError: (callback: (error: unknown) => void) => (hearers.push(callback), () => void hearers.splice(hearers.indexOf(callback), 1)),
			stop: () => void stopped++
		}
		let frames = 0
		let fail = false
		const halted: unknown[] = []
		const running = runFrame(
			renderer,
			{
				session: { tickRate: 20, alpha: 1, update: () => [] },
				state: { hour: undefined, report: {}, apply: () => ({}) as StateChanges },
				world: {
					daylight: { update() {} },
					sync() {},
					frameLight() {},
					frame() {
						frames++
						if (fail) throw new Error('a view threw')
					}
				},
				camera: { update() {} }
			},
			{ halted: (error) => halted.push(error) }
		)
		callbacks[0](16)
		expect(frames).toBe(1)
		expect(running.frame.names).toEqual([...CLIENT_PHASES])
		// (the renderer hands what a callback threw to who hears: as its `frame` does)
		fail = true
		try {
			callbacks[0](16)
		} catch (error) {
			for (const hear of hearers) hear(error)
		}
		expect(stopped).toBe(1)
		expect((halted[0] as Error).message).toBe('a view threw')
		running.dispose()
		expect(callbacks).toEqual([])
		expect(hearers).toEqual([])
	})
})

describe('what the views write into the pick index', () => {
	const model: DrawnModel = {
		src: 'rock.glb',
		// a box a cell across, two high, standing on the ground
		pieces: [
			{
				positions: new Float32Array([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 2, -0.5, 0.5, 2, -0.5, 0.5, 2, 0.5, -0.5, 2, 0.5]),
				indices: new Uint32Array([4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7])
			} as never
		],
		min: [-0.5, 0, -0.5],
		max: [0.5, 2, 0.5],
		size: [1, 2, 1],
		triangles: 10,
		byName: new Map(),
		sways: new Map()
	}
	const doodad = (id: number, x: number, z: number, src = 'rock.glb'): MapDoodad => ({ id, model: src, x, z, yaw: 0, scale: [1, 1, 1] }) as MapDoodad
	const down = (x: number, z: number) => ({ origin: { x, y: 50, z }, direction: { x: 0, y: -1, z: 0 } })

	it('the scenery by its models where it stands, as it comes, goes, waits for a model and the ground moves', () => {
		const index = new PickIndex()
		let version = 1
		let all = [doodad(1, 10, 10), doodad(2, 20, 10), doodad(3, 30, 10, 'late.glb')]
		const loaded = new Map<string, DrawnModel | null>([['rock.glb', model]])
		let ground = 3
		const picks = new SceneryPicks(
			index,
			{
				get version() {
					return version
				},
				get all() {
					return all
				},
				modelOf: (src: string) => loaded.get(src)
			},
			{ heightAt: () => ground }
		)
		picks.sync()
		expect(picks.stats).toEqual({ placed: 2, waiting: 1 })
		// from above: its top, two cells over the ground
		const hit = index.rayHit(down(10.2, 10.1))
		expect(hit).toMatchObject({ kind: 'doodad', id: 1 })
		expect(hit!.point.y).toBeCloseTo(5, 5)
		expect(index.rayHit(down(15, 10))).toBeUndefined()
		expect(index.rayHit(down(30, 10))).toBeUndefined()
		// its model came
		loaded.set('late.glb', model)
		picks.sync()
		expect(index.rayHit(down(30, 10))).toMatchObject({ id: 3 })
		// one went, one moved (another object of the same id)
		all = [doodad(1, 12, 10), all[2]]
		version++
		picks.sync()
		expect(index.rayHit(down(20, 10))).toBeUndefined()
		expect(index.rayHit(down(10, 10))).toBeUndefined()
		expect(index.rayHit(down(12.2, 10))).toMatchObject({ id: 1 })
		// the ground rose
		ground = 7
		picks.groundChanged()
		expect(index.rayHit(down(12.2, 10))!.point.y).toBeCloseTo(9, 5)
		picks.dispose()
		expect(index.count('doodad')).toBe(0)
	})

	it('a building by the box it is drawn in, again while it goes up', () => {
		const index = new PickIndex()
		const boxes = new Map<number, { min: [number, number, number]; max: [number, number, number] }>()
		const picks = new BuildingPicks(index, (id) => boxes.get(id))
		const hall = { id: 7, isBuilding: true, construction: 0.5 as number | undefined }
		const unit = { id: 8, isBuilding: false, construction: undefined }
		picks.sync({ added: [hall, unit] as never, removed: [] })
		expect(picks.count).toBe(1)
		// (not drawn yet: nothing to pick)
		picks.frame()
		expect(index.count('entity')).toBe(0)
		boxes.set(7, { min: [4, 0, 4], max: [8, 1, 8] })
		picks.frame()
		expect(index.rayHit(down(6, 6))!.point.y).toBeCloseTo(1, 5)
		boxes.set(7, { min: [4, 0, 4], max: [8, 3, 8] })
		hall.construction = undefined
		picks.frame()
		expect(index.rayHit(down(6, 6))).toMatchObject({ kind: 'entity', id: 7 })
		expect(index.rayHit(down(6, 6))!.point.y).toBeCloseTo(3, 5)
		// (settled: its box is not asked for again)
		boxes.set(7, { min: [4, 0, 4], max: [8, 9, 8] })
		picks.frame()
		expect(index.rayHit(down(6, 6))!.point.y).toBeCloseTo(3, 5)
		picks.sync({ added: [], removed: [hall] as never })
		expect(index.rayHit(down(6, 6))).toBeUndefined()
	})

	it('a tree or a mine by its box, taken once it is drawn and again when the ground changes, and gone with it', () => {
		const index = new PickIndex()
		const boxes = new Map<number, { min: [number, number, number]; max: [number, number, number] }>()
		let asked = 0
		const picks = new BuildingPicks(index, (id) => (asked++, boxes.get(id)))
		const tree = { id: 9, isBuilding: false, isResource: true }
		const frames = () => {
			for (let i = 0; i < 16; i++) picks.frame()
		}
		picks.sync({ added: [tree] as never, removed: [] })
		frames()
		expect(index.count('resource')).toBe(0)
		// (asked for once in so many frames, not every frame: a map has thousands)
		expect(asked).toBe(1)
		boxes.set(9, { min: [4, 0, 4], max: [6, 5, 6] })
		frames()
		const past: [number, number][] = []
		index.through(down(5, 5), 'resource', 0, undefined, (id, distance) => past.push([id, distance]))
		expect(past).toEqual([[9, expect.any(Number)]])
		expect(past[0][1]).toBeGreaterThan(0)
		// beside it: only within the slack, and then not as a hit
		past.length = 0
		index.through(down(6.1, 5), 'resource', 0, undefined, (id, distance) => past.push([id, distance]))
		expect(past).toEqual([])
		index.through(down(6.1, 5), 'resource', 0.1, undefined, (id, distance) => past.push([id, distance]))
		expect(past).toEqual([[9, -1]])
		frames()
		expect(asked).toBe(2)
		picks.groundChanged()
		frames()
		expect(asked).toBe(3)
		picks.sync({ added: [], removed: [tree] as never })
		expect(index.count('resource')).toBe(0)
	})
})
