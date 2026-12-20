/**
 * Shots (cinematic plan B1): a key of the camera lane is a pose with the lens, the roll, the height and a point looked
 * at; keys are joined straight, by a smooth curve that does not corner, or by a bezier with handles; a key holds; a
 * rail runs a path of the map; eases are a registry a game adds to; the cut's `shot`, `dolly`, `zoom`, `orbit`,
 * `pan` and `tilt` make shots in code
 */
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it } from 'vitest'
import {
	alongPath,
	between,
	type CameraShot,
	cameraKeysFromPath,
	cameraPoseAt,
	type CinematicPose,
	Cut,
	EaseRegistry,
	type LaneItem,
	readCinematic,
	sampleCamera
} from '@v12-engine/client'
import type { Stage } from '#client/client/cinematic'

const shot = (x: number, z: number, more: Partial<CameraShot> = {}): CameraShot => ({ x, z, distance: 20, yaw: 0, pitch: 0.8, ...more })
const key = (at: number, value: unknown, more: Record<string, unknown> = {}): LaneItem => ({ at, value, ...more }) as LaneItem
const noView = () => undefined

/** A winding road, as the tower defense's: four bends over the map */
const ROAD = [
	{ x: 0, z: 0 },
	{ x: 30, z: 0 },
	{ x: 30, z: 40 },
	{ x: 70, z: 40 },
	{ x: 70, z: 80 }
]

/** The ground points of a lane sampled every `step` seconds, and the turn (radians) between each pair of steps */
function turns(items: LaneItem[], seconds: number, step: number) {
	const points: { x: number; z: number }[] = []
	for (let t = 0; t <= seconds + 1e-9; t += step) {
		const pose = cameraPoseAt(items, t, noView)!
		points.push({ x: pose.x, z: pose.z })
	}
	const out: number[] = []
	for (let i = 2; i < points.length; i++) {
		const a = { x: points[i - 1].x - points[i - 2].x, z: points[i - 1].z - points[i - 2].z }
		const b = { x: points[i].x - points[i - 1].x, z: points[i].z - points[i - 1].z }
		const la = Math.hypot(a.x, a.z)
		const lb = Math.hypot(b.x, b.z)
		if (la < 1e-9 || lb < 1e-9) continue
		out.push(Math.acos(Math.min(Math.max((a.x * b.x + a.z * b.z) / (la * lb), -1), 1)))
	}
	return out
}

describe('shots of the camera lane', () => {
	it('key the lens, the roll, the height and a point looked at, and ease them between keys', () => {
		const items = [key(0, shot(0, 0)), key(2, shot(10, 0, { fov: 50, roll: 0.2, height: 2, lookAt: { x: 20, z: 5, y: 1 } }))]
		expect(cameraPoseAt(items, 0, noView)).toEqual(shot(0, 0))
		const mid = cameraPoseAt(items, 1, noView)!
		expect(mid.x).toBeCloseTo(5)
		expect(mid.fov).toBeCloseTo(42)
		expect(mid.roll).toBeCloseTo(0.1)
		expect(mid.height).toBeCloseTo(1)
		// the look goes from the ground the first key stands by to the point the second looks at
		expect(mid.lookAt).toEqual({ x: 10, z: 2.5, y: 0.5 })
		expect(cameraPoseAt(items, 2, noView)).toEqual(items[1].value)
		expect(sampleCamera).toBe(cameraPoseAt)
	})

	it('are read with their fields checked, and written back', () => {
		const def = readCinematic({
			id: 'shots',
			lanes: [
				{
					id: 'camera',
					kind: 'camera',
					items: [
						{
							at: 0,
							value: { x: 1, z: 2, distance: 20, yaw: 0, pitch: 0.8, fov: 50, roll: 0.1, height: 2, lookAt: { unit: 'hero' } },
							path: 'smooth',
							hold: true
						},
						{ at: 2, value: { rail: 'road', from: 0.2, to: 0.8, distance: 15, pitch: 0.7, yaw: 'along' } },
						{ at: 4, value: { x: 1, z: 2, distance: 20, yaw: 0, pitch: 0.8 }, path: 'bezier', handles: { in: { x: 3, z: 0 } } }
					]
				}
			]
		})
		expect(def.lanes[0].items[0]).toMatchObject({ path: 'smooth', hold: true, value: { fov: 50, lookAt: { unit: 'hero' } } })
		expect(def.lanes[0].items[1]).toMatchObject({ value: { rail: 'road', from: 0.2, to: 0.8, yaw: 'along' } })
		expect(def.lanes[0].items[2]).toMatchObject({ path: 'bezier', handles: { in: { x: 3, z: 0 } } })
		const bad =
			(value: unknown, more: Record<string, unknown> = {}) =>
			() =>
				readCinematic({ id: 'bad', lanes: [{ id: 'c', kind: 'camera', items: [{ at: 0, value, ...more }] }] })
		expect(bad({ x: 1, z: 2, distance: 20, yaw: 0, pitch: 0.8, fov: 200 })).toThrow(/fov is degrees/)
		expect(bad({ x: 1, z: 2, distance: 20, yaw: 0, pitch: 0.8 }, { path: 'spline' })).toThrow(/path is one of/)
		expect(bad({ x: 1, z: 2, distance: 20, yaw: 0, pitch: 0.8, lookAt: 3 })).toThrow(/lookAt is a point/)
		expect(bad({ rail: 'road', pitch: 0.8 })).toThrow(/distance is a number/)
	})

	it('a smooth path through four keys has no corner, where a straight one does', () => {
		const corners = [shot(0, 0), shot(20, 0), shot(20, 20), shot(40, 20)]
		const straight = corners.map((pose, i) => key(i * 2, pose))
		const smooth = corners.map((pose, i) => key(i * 2, pose, { path: 'smooth' }))
		// the turn between two steps of a 50th of a second: a corner turns 90° in one step
		const sharpest = (items: LaneItem[]) => Math.max(...turns(items, 6, 0.02))
		expect(sharpest(straight)).toBeGreaterThan(Math.PI / 2 - 0.01)
		expect(sharpest(smooth)).toBeLessThan(0.08)
		// and it still passes through every key
		for (const [i, pose] of corners.entries()) expect(cameraPoseAt(smooth, i * 2, noView)).toEqual(pose)
	})

	it('a bezier key bends toward its handles', () => {
		const items = [
			key(0, shot(0, 0), { handles: { out: { x: 0, z: 20 } } }),
			key(2, shot(20, 0), { path: 'bezier', handles: { in: { x: 0, z: 20 } } })
		]
		const mid = cameraPoseAt(items, 1, noView)!
		expect(mid.x).toBeCloseTo(10)
		// pulled toward the handles' side, three quarters of their reach at the middle
		expect(mid.z).toBeCloseTo(15)
	})

	it('a held key stays until the next, and a view key is found by its name', () => {
		const view = (name: string) => (name === 'gate' ? shot(50, 50) : undefined)
		const items = [key(0, shot(0, 0), { hold: true }), key(2, { view: 'gate' }), key(4, { view: 'nowhere' })]
		expect(cameraPoseAt(items, 1.9, view)).toEqual(shot(0, 0))
		expect(cameraPoseAt(items, 2, view)).toEqual(shot(50, 50))
		// a view the map has not is passed over: the camera stays at the gate
		expect(cameraPoseAt(items, 3, view)).toEqual(shot(50, 50))
	})

	it('a rail follows the road from `from` to `to`, looking along it', () => {
		const path = (name: string) => (name === 'road' ? ROAD : undefined)
		const items = [key(0, { rail: 'road', from: 0, to: 1, distance: 15, pitch: 0.7, yaw: 'along' }), key(4, shot(0, 0))]
		const onRoad = (x: number, z: number) => {
			// on one of its legs
			const legs = ROAD.slice(1).map((b, i) => ({ a: ROAD[i], b }))
			return legs.some(({ a, b }) => {
				const along = a.x === b.x ? (z - a.z) / (b.z - a.z) : (x - a.x) / (b.x - a.x)
				const off = a.x === b.x ? Math.abs(x - a.x) : Math.abs(z - a.z)
				return along >= -1e-6 && along <= 1 + 1e-6 && off < 1e-6
			})
		}
		const start = cameraPoseAt(items, 0, noView, { path })!
		expect([start.x, start.z]).toEqual([0, 0])
		expect(start.distance).toBe(15)
		for (let t = 0; t < 4; t += 0.1) {
			const pose = cameraPoseAt(items, t, noView, { path })!
			expect(onRoad(pose.x, pose.z), `at ${t.toFixed(1)}: ${pose.x}, ${pose.z}`).toBe(true)
		}
		// half way along its length (150 units, 75 along) it is 5 into the third leg, looking the way it goes (+x)
		const half = cameraPoseAt(items, 2, noView, { path })!
		expect([half.x, half.z]).toEqual([35, 40])
		expect(half.yaw).toBeCloseTo(Math.PI / 2)
		// at the end of the rail the next key is cut to
		expect(cameraPoseAt(items, 4, noView, { path })).toEqual(shot(0, 0))
		// a rail of a path the map has not is passed over
		expect(cameraPoseAt(items, 1, noView)).toEqual(shot(0, 0))
	})

	it('a smooth rail rounds the road’s bends: inside each, with no turn at once at one, at a steady speed', () => {
		const path = (name: string) => (name === 'road' ? ROAD : undefined)
		const rail = (smooth: boolean) => [key(0, { rail: 'road', distance: 15, pitch: 0.7, yaw: 'along', smooth }), key(4, shot(0, 0))]
		/** The poses of the run, every 1/100th of it */
		const run = (smooth: boolean) => Array.from({ length: 400 }, (_, i) => cameraPoseAt(rail(smooth), i / 100, noView, { path })!)
		const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)))
		const biggest = (poses: CameraShot[]) => Math.max(...poses.slice(1).map((pose, i) => turn(poses[i].yaw, pose.yaw)))
		// straight, it turns a quarter of a circle at once at a bend; smooth, a little each step
		expect(biggest(run(false))).toBeCloseTo(Math.PI / 2)
		expect(biggest(run(true))).toBeLessThan(0.1)
		// it starts at the road's start, facing the way it goes; it never leaves the box the road's bends make (it keeps
		// inside each), and it cuts each bend's point by a quarter of the way to the middles of its legs
		const poses = run(true)
		expect(poses[0].x).toBeCloseTo(0)
		expect(poses[0].z).toBeCloseTo(0)
		expect(poses[0].yaw).toBeCloseTo(Math.PI / 2)
		for (const pose of poses) {
			expect(pose.x).toBeGreaterThanOrEqual(-1e-9)
			expect(pose.z).toBeGreaterThanOrEqual(-1e-9)
		}
		const nearest = (point: { x: number; z: number }, of: CameraShot[]) =>
			Math.min(...of.map((pose) => Math.hypot(pose.x - point.x, pose.z - point.z)))
		// the first bend, between legs of 30 and 40: from 15 before it to 15 after, its middle (15/4)√2 from the point
		expect(nearest(ROAD[1], poses)).toBeCloseTo((15 / 4) * Math.SQRT2, 0)
		// within 2 units of each point, it turns tighter and cuts less
		const tight = Array.from({ length: 400 }, (_, i) =>
			cameraPoseAt([key(0, { rail: 'road', distance: 15, pitch: 0.7, yaw: 'along', smooth: 2 }), key(4, shot(0, 0))], i / 100, noView, { path })!
		)
		expect(nearest(ROAD[1], tight)).toBeLessThan(0.75)
		expect(biggest(tight)).toBeGreaterThan(biggest(poses))
		// as far each step on the bends as on the straights
		const steps = poses.slice(1).map((pose, i) => Math.hypot(pose.x - poses[i].x, pose.z - poses[i].z))
		expect(Math.max(...steps) / Math.min(...steps)).toBeLessThan(1.05)
		// it ends at the road's end, the next key cut to after it
		const end = cameraPoseAt(rail(true), 4 - 1e-9, noView, { path })!
		expect(end.x).toBeCloseTo(70)
		expect(end.z).toBeCloseTo(80)
		expect(cameraPoseAt(rail(true), 4, noView, { path })).toEqual(shot(0, 0))
		// read from the file, and only a yes or a no
		const def = readCinematic({
			id: 'r',
			lanes: [{ id: 'c', kind: 'camera', items: [{ at: 0, value: { rail: 'road', distance: 15, pitch: 0.7, smooth: true } }] }]
		})
		expect(def.lanes[0].items[0]).toMatchObject({ value: { rail: 'road', smooth: true } })
		const read = (smooth: unknown) => () =>
			readCinematic({ id: 'r', lanes: [{ id: 'c', kind: 'camera', items: [{ at: 0, value: { rail: 'road', distance: 15, pitch: 0.7, smooth } }] }] })
		expect(read(4)().lanes[0].items[0]).toMatchObject({ value: { smooth: 4 } })
		expect(read('yes')).toThrow(/smooth/)
		expect(read(0)).toThrow(/smooth/)
	})

	it('keys from a path go where its smooth rail does, a key at each end of each straight and bend', () => {
		const path = (name: string) => (name === 'road' ? ROAD : undefined)
		const rail = [key(0, { rail: 'road', distance: 15, pitch: 0.7, yaw: 'along', smooth: true }), key(4, shot(0, 0))]
		const keys = cameraKeysFromPath(ROAD, { seconds: 4, distance: 15, pitch: 0.7 })
		// a straight in, a bend, a short straight, two bends that meet, a straight out: six stretches, seven keys
		expect(keys.map((each) => [each.value as CameraShot].map((v) => [v.x, v.z])[0])).toEqual([
			[0, 0],
			[15, 0],
			[30, 15],
			[30, 20],
			[50, 40],
			[70, 60],
			[70, 80]
		])
		expect(keys.map((each) => each.path)).toEqual([undefined, undefined, 'bezier', undefined, 'bezier', 'bezier', undefined])
		// a bend's handles two thirds of the way to its corner
		expect(keys[1].handles).toEqual({ out: { x: 10, z: 0 } })
		expect(keys[2].handles).toEqual({ in: { x: 0, z: -10 } })
		// timed by the distance: from 0 to 4, the straight of 15 at the start taking its share
		expect(keys[0].at).toBe(0)
		expect(keys.at(-1)!.at).toBe(4)
		// played, they stay on the rail's line, and near where the rail is at the same moment
		const along = Array.from({ length: 2000 }, (_, i) => cameraPoseAt(rail, (i / 2000) * 4, noView, { path })!)
		const off = (pose: CameraShot) => Math.min(...along.map((each) => Math.hypot(each.x - pose.x, each.z - pose.z)))
		for (let t = 0; t < 4; t += 0.05) {
			const pose = cameraPoseAt(keys, t, noView)!
			expect(off(pose), `at ${t.toFixed(2)}`).toBeLessThan(0.3)
			const there = cameraPoseAt(rail, t, noView, { path })!
			expect(Math.hypot(there.x - pose.x, there.z - pose.z), `at ${t.toFixed(2)}`).toBeLessThan(1.5)
		}
		// facing along, with no turn at once
		const poses = Array.from({ length: 400 }, (_, i) => cameraPoseAt(keys, i / 100, noView)!)
		const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)))
		expect(Math.max(...poses.slice(1).map((pose, i) => turn(poses[i].yaw, pose.yaw)))).toBeLessThan(0.1)
		// what the file reads, as it is
		expect(() => readCinematic({ id: 'k', lanes: [{ id: 'c', kind: 'camera', items: keys }] })).not.toThrow()
	})

	it('keys from a path: eased, a part of it, backwards, or a key at each of its points', () => {
		const steady = cameraKeysFromPath(ROAD, { seconds: 4, distance: 15, pitch: 0.7 })
		const eased = cameraKeysFromPath(ROAD, { seconds: 4, distance: 15, pitch: 0.7, ease: (t) => t * t })
		// slower at the start: the first straight takes longer, the end the same
		expect(eased[1].at).toBeGreaterThan(steady[1].at)
		expect(eased.at(-1)!.at).toBe(4)
		// from half way to the end, at 2 for 2 seconds
		const half = cameraKeysFromPath(ROAD, { at: 2, seconds: 2, from: 0.5, distance: 15, pitch: 0.7 })
		expect(half[0].at).toBe(2)
		expect(half.at(-1)!.at).toBe(4)
		expect(half.at(-1)!.value).toMatchObject({ x: 70, z: 80 })
		// backwards: from the end to the start, facing the way it goes (-z first)
		const back = cameraKeysFromPath(ROAD, { from: 1, to: 0, distance: 15, pitch: 0.7, fov: 50 })
		expect(back[0].value).toMatchObject({ x: 70, z: 80, fov: 50 })
		expect(Math.abs((back[0].value as CameraShot).yaw)).toBeCloseTo(Math.PI, 2)
		expect(back.at(-1)!.value).toMatchObject({ x: 0, z: 0 })
		// straight: a key at each point, facing between its legs there; a yaw of its own when given one
		const points = cameraKeysFromPath(ROAD, { smooth: false, distance: 15, pitch: 0.7 })
		expect(points.map((each) => [(each.value as CameraShot).x, (each.value as CameraShot).z])).toEqual(ROAD.map((p) => [p.x, p.z]))
		expect((points[1].value as CameraShot).yaw).toBeCloseTo(Math.PI / 4, 2)
		expect(points.every((each) => each.path === undefined)).toBe(true)
		const fixed = cameraKeysFromPath(ROAD, { smooth: false, distance: 15, pitch: 0.7, yaw: 1 })
		expect(fixed.every((each) => (each.value as CameraShot).yaw === 1)).toBe(true)
		expect(cameraKeysFromPath([], { distance: 15, pitch: 0.7 })).toEqual([])
	})

	it('eases are named from a registry a game adds to', () => {
		const eases = new EaseRegistry()
		eases.add('snap', (t) => (t < 0.5 ? 0 : 1))
		const items = [key(0, shot(0, 0)), key(2, shot(10, 0), { ease: 'snap' })]
		expect(cameraPoseAt(items, 0.9, noView, { eases })!.x).toBe(0)
		expect(cameraPoseAt(items, 1.1, noView, { eases })!.x).toBe(10)
		// without the registry the name is not known: straight
		expect(cameraPoseAt(items, 1, noView)!.x).toBe(5)
		expect(eases.names().slice(0, 6)).toEqual(['linear', 'inQuad', 'outQuad', 'inOutQuad', 'inOutCubic', 'outBack'])
		expect(eases.names()).toContain('outBounce')
		expect(eases.names().at(-1)).toBe('snap')
		expect(eases.of('nothing')(0.3)).toBe(0.3)
		expect(eases.of((t) => t * 2)(0.3)).toBe(0.6)
	})

	it('alongPath shares the time out by distance and turns the short way', () => {
		const line = [shot(0, 0, { yaw: 0.2 }), shot(10, 0, { yaw: -0.2 }), shot(40, 0, { yaw: 6 })]
		// a quarter of the way is at 10: the end of the short first leg
		expect(alongPath(line, 0.25, 'linear')).toMatchObject({ x: 10, z: 0 })
		expect(alongPath(line, 0.25, 'linear').yaw).toBeCloseTo(-0.2)
		// from -0.2 to 6 (which is -0.28 the other way) is a short turn, not a spin
		expect(Math.abs(alongPath(line, 0.6, 'linear').yaw + 0.24)).toBeLessThan(0.1)
		const smooth = alongPath(line, 0.5)
		expect(smooth.x).toBeGreaterThan(10)
		expect(smooth.x).toBeLessThan(40)
		expect(between(shot(0, 0), shot(10, 0, { fov: 54 }), 0.5)).toEqual({ ...shot(5, 0), fov: 44 })
	})
})

/** A stage of plain data: the camera's poses as they were set */
function staged(where: Record<number, { x: number; z: number }> = {}) {
	let at: CinematicPose = { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }
	const poses: CinematicPose[] = []
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => at, setPose: (next: CinematicPose) => poses.push((at = next)), shake: () => {} },
		view: (name: string) => (name === 'gate' ? { x: 50, z: 50, distance: 20, yaw: 0, pitch: 0.8 } : undefined),
		path: (name: string) => (name === 'road' ? ROAD : undefined),
		named: (name: string) => ({ hero: 7 })[name],
		where: (id: number) => where[id],
		playClip: () => true,
		say: () => () => {}
	} as Stage
	const cut = new Cut(stage)
	const run = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			cut.frame(1 / 60)
			await Promise.resolve()
		}
		await Promise.resolve()
	}
	return { cut, run, poses, at: () => at }
}

describe('shots in code', () => {
	it('cut.shot moves to a pose with the lens and roll, says `shot`, and leaves what a key does not say', async () => {
		const { cut, run, at } = staged()
		let shots = 0
		cut.on('shot', () => void shots++)
		const done = cut.shot({ at: { x: 10, z: 0 }, fov: 50, roll: 0.1 }, { seconds: 1, ease: 'linear' })
		await run(0.5)
		expect(at().x).toBeCloseTo(5)
		expect(at().fov).toBeCloseTo(42)
		expect(at().distance).toBe(20)
		await run(0.6)
		await done
		expect(at()).toMatchObject({ x: 10, fov: 50, roll: 0.1, distance: 20, pitch: 0.8 })
		expect(shots).toBe(1)
		// a view by name, at once; the lens kept from the pose before
		await cut.shot('gate')
		expect(at()).toMatchObject({ x: 50, z: 50 })
		expect(shots).toBe(2)
	})

	it('cut.shot through several poses runs a smooth path, and looks at an entity where it is each frame', async () => {
		const where: Record<number, { x: number; z: number }> = { 7: { x: 30, z: 30 } }
		const { cut, run, at, poses } = staged(where)
		const done = cut.shot([{ at: { x: 20, z: 0 } }, { at: { x: 20, z: 20 } }, { at: { x: 40, z: 20 }, lookAt: { entity: 7 } }], {
			seconds: 2,
			ease: 'linear'
		})
		await run(1)
		// on its way, bent off the straight legs by the curve
		expect(at().x).toBeGreaterThan(0)
		expect(at().lookAt).toEqual({ x: 30, z: 30, y: 0 })
		where[7] = { x: 31, z: 30 }
		await run(0.5)
		expect(at().lookAt).toEqual({ x: 31, z: 30, y: 0 })
		await run(0.6)
		await done
		expect(at()).toMatchObject({ x: 40, z: 20 })
		expect(poses.length).toBeGreaterThan(100)
	})

	it('dolly, zoom, orbit, pan and tilt make shots of their own', async () => {
		const { cut, run, at } = staged()
		const steps: Promise<void>[] = []
		steps.push(cut.dolly(-5, 1, 'linear'))
		await run(1.1)
		expect(at().distance).toBeCloseTo(15)
		steps.push(cut.zoom({ fov: 20 }, 1, 'linear'))
		await run(1.1)
		expect(at().fov).toBeCloseTo(20)
		expect(at().distance).toBeCloseTo(15)
		steps.push(cut.orbit({ x: 10, z: 10 }, { radians: Math.PI * 2, seconds: 2, ease: 'linear' }))
		await run(1)
		// half a turn round, the long way as asked, around the spot
		expect(at().yaw).toBeCloseTo(Math.PI)
		expect([at().x, at().z]).toEqual([10, 10])
		await run(1.1)
		expect(at().yaw).toBeCloseTo(Math.PI * 2)
		steps.push(cut.pan({ x: 5, z: 0 }, 1, 'linear'))
		await run(1.1)
		expect(at().x).toBeCloseTo(15)
		steps.push(cut.tilt(0.1, 1, 'linear'))
		await run(1.1)
		expect(at().pitch).toBeCloseTo(0.9)
		await Promise.all(steps)
	})

	it('cut.rail runs a path of the map, round its bends when smooth, and warns of one the map has not', async () => {
		const { cut, run, at, poses } = staged()
		let shots = 0
		cut.on('shot', () => void shots++)
		const done = cut.rail('road', { seconds: 2, distance: 15, pitch: 0.7, smooth: true })
		// on the tracks at once: at the road's start, facing along it, at the distance asked; the lens as it was
		expect(at()).toMatchObject({ distance: 15, pitch: 0.7 })
		expect(at().x).toBeCloseTo(0)
		expect(at().yaw).toBeCloseTo(Math.PI / 2)
		await run(1)
		// half way along the curve: off the corner of the straight road's middle
		expect(Math.hypot(at().x - 35, at().z - 40)).toBeGreaterThan(0.1)
		await run(1.1)
		await done
		expect(at().x).toBeCloseTo(70)
		expect(at().z).toBeCloseTo(80)
		expect(shots).toBe(1)
		const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)))
		expect(Math.max(...poses.slice(1).map((pose, i) => turn(poses[i].yaw, pose.yaw)))).toBeLessThan(0.15)
		// straight, a part of it with a yaw of its own
		const straight = cut.rail('road', { seconds: 1, from: 0.5, to: 1, yaw: 0, ease: 'linear' })
		expect([at().x, at().z, at().yaw]).toEqual([35, 40, 0])
		await run(1.1)
		await straight
		expect([at().x, at().z]).toEqual([70, 80])
		// a path the map has not: nothing moves
		const before = poses.length
		await cut.rail('nowhere', { seconds: 1 })
		expect(poses.length).toBe(before)
	})

	it('a def with a rail and a unit looked at plays on the stage', async () => {
		const { cut, run, at } = staged({ 7: { x: 5, z: 5 } })
		const def = readCinematic({
			id: 'rail',
			lanes: [
				{
					id: 'camera',
					kind: 'camera',
					items: [
						{ at: 0, value: { rail: 'road', distance: 15, pitch: 0.7, yaw: 0, lookAt: { unit: 'hero' } } },
						{ at: 2, value: { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 } }
					]
				}
			]
		})
		const done = cut.play(def)
		await run(1)
		expect(at().lookAt).toEqual({ x: 5, z: 5 })
		expect(at().distance).toBe(15)
		expect(at().x + at().z).toBeGreaterThan(0)
		await run(1.1)
		await done
		expect(at()).toMatchObject({ x: 0, z: 0, distance: 20 })
	})
})
