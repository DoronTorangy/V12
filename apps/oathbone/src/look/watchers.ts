/**
 * What those who keep watch see (`game/lib/watchers.ts`), as light on the ground: a lamp's all round it, a guard's in a cone before them. It
 * goes as far as the look does and stops where the look does, by the rules' own reckoning (`reachOf`), with a rim where it ends. Faint until
 * one of the player's is near; and over whoever is being noticed, an eye that opens.
 *
 * Each light is one sheet over the ground, a net of rays and of arcs across them, every knot of it at the ground's own height: nothing of it
 * lies twice, its rim is as wide everywhere, and its edge goes on evenly from one ray to the next
 */
import type { EntityView, KitCopy, KitPicture, KitRgb, KitShape, KitShapeSet, LiteRendererFactory } from '@v12-engine/client'
import { reachOf, type Sight, suspected, type Wall, wallsOn, watching } from '../game/lib/index'

type Watch = { sight: Sight; shows?: boolean; roused?: boolean }

const LAMP: KitRgb = [1, 0.46, 0.62]
const GUARD: KitRgb = [1, 0.84, 0.58]
const ROUSED: KitRgb = [1, 0.2, 0.16]
/** How much of a light shows: with nobody of the player's near, and at its edge */
const FAINT = 0.3
const PLAIN = 0.85
/** From how far outside a light one is near it, in cells */
const NEAR = 7
/** Further from the camera's middle than this nothing is laid */
const SEEN = 46
/** The net: how far apart its rays are, how many arcs there are over its middle, and how wide the rim is, in cells */
const APART = (2 / 180) * Math.PI
const ARCS = 10
const RIM = 0.42
/** Where the rim begins on the picture, from the watcher (0) to the edge (1), and across a cone from its side (0) */
const RIM_AT = 0.75
/** Two rays that end so much further apart than this have something between them: the edge goes along it, and is not evened out */
const BREAK = 1.1
/** Ground so high over the watcher's own is the top of a bank, where nobody walks: a light ends at its foot */
const BANK = 1.3
const PACE = 0.15
const OVER_GROUND = 0.14
const SHEET_LOOK = { unlit: true, seenThrough: true, bothSides: true, capacity: 1 } as const

/** A light as a picture: up it from the watcher to where it ends, across it from the side of a cone inwards. Stronger near, soft, with a rim */
function lightPicture(): ImageData {
	const [wide, high] = [32, 256]
	const picture = new ImageData(wide, high)
	/** The rim, by how far outside its inner edge (0) one is, to its end (1) */
	const rim = (at: number) => (at <= 0 ? 0 : 0.75 * Math.min(1, at * 3) * Math.min(1, (1 - at) * 4))
	for (let row = 0; row < high; row++)
		for (let column = 0; column < wide; column++) {
			const far = 1 - (row + 0.5) / high
			const side = 1 - (column + 0.5) / wide
			const light = (0.16 + 0.2 * (1 - far) ** 2) * Math.min(1, 0.35 + far * 8) * Math.min(1, (1 - far) * 12) * Math.min(1, (1 - side) * 3)
			// (the sides' rim comes up out of the watcher, not through them)
			const edge = Math.max(rim((far - RIM_AT) / (1 - RIM_AT)), rim(side) * Math.min(1, far * 4) * Math.min(1, (1 - far) * 12))
			picture.data.set([255, 255, 255, Math.round(255 * Math.max(light, edge))], (row * wide + column) * 4)
		}
	return picture
}

/** An eye, as open as said (0 to 1), on a dark ground so that it is seen over anything */
function eyePicture(open: number): OffscreenCanvas {
	const canvas = new OffscreenCanvas(128, 128)
	const draw = canvas.getContext('2d')!
	const high = 6 + open * 34
	const lids = () => {
		draw.beginPath()
		draw.moveTo(12, 64)
		draw.quadraticCurveTo(64, 64 - high * 1.5, 116, 64)
		draw.quadraticCurveTo(64, 64 + high * 1.5, 12, 64)
		draw.closePath()
	}
	draw.shadowColor = 'rgba(10,6,24,0.9)'
	draw.shadowBlur = 12
	lids()
	draw.fillStyle = 'rgba(18,12,36,0.85)'
	draw.fill()
	draw.shadowBlur = 0
	draw.save()
	draw.clip()
	draw.fillStyle = 'white'
	draw.beginPath()
	draw.arc(64, 64, 19, 0, Math.PI * 2)
	draw.fill()
	draw.fillStyle = 'rgb(18,12,36)'
	draw.beginPath()
	draw.ellipse(64, 64, 6, 15, 0, 0, Math.PI * 2)
	draw.fill()
	draw.restore()
	lids()
	draw.lineWidth = 7
	draw.lineJoin = 'round'
	draw.strokeStyle = 'white'
	draw.stroke()
	return canvas
}

/** Stands on its edge, facing back along z, one cell a side */
const card = (): KitShape => ({
	positions: new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]),
	normals: new Float32Array([0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1]),
	indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
	uvs: new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]),
	flat: true
})

/** One ray of a light: which way and how far */
interface Ray {
	yaw: number
	reach: number
}

/** The ends of the rays evened out, but where something stands between two; round and round for a lamp's */
function evened(reaches: number[], round: boolean): number[] {
	const at = (i: number) => (round ? reaches[(i + reaches.length) % reaches.length] : (reaches[i] ?? undefined))
	return reaches.map((own, i) => {
		let [sum, weight] = [own * 3, 3]
		for (const side of [-1, 1])
			for (let step = 1; step <= 3; step++) {
				const other = at(i + side * step)
				if (other === undefined || Math.abs(other - own) > BREAK) break
				sum += other * (3 - step * 0.75)
				weight += 3 - step * 0.75
			}
		return sum / weight
	})
}

const watchOf = (entity: EntityView) => entity.state.components?.[watching.id] as Watch | undefined
const suspicionOf = (entity: EntityView) => (entity.state.components?.[suspected.id] as number | undefined) ?? 0

/** A watcher's light as it lies, and what it was laid by, so that one that stands still is laid once */
interface Laid {
	sheet?: { set: KitShapeSet; copy: KitCopy }
	key: string
	shown: number
}

const EYES = 5

/** Whose screen shows a film: no light is laid in it (`unseenPhase` keeps it) */
export const inFilm = new WeakSet<object>()

export const watchers: LiteRendererFactory = (kit) => {
	const laid = new Map<number, Laid>()
	const eyes = new Map<number, { copy: KitCopy; step: number }>()
	let pictures: { light: KitPicture; eyes: KitPicture[] } | undefined
	let gone = false
	void Promise.all([kit.draw.picture(lightPicture()), ...Array.from({ length: EYES }, (_, i) => kit.draw.picture(eyePicture(i / (EYES - 1))))]).then(
		([light, ...rest]) => {
			if (!gone) pictures = { light, eyes: rest }
		}
	)

	let walls: { count: number; list: (Wall & { id: number })[] } = { count: -1, list: [] }
	/** The buildings that may stand in a look: gone over again as one comes or goes */
	const buildings = () => {
		const list = [...kit.state.entities.values()].filter((entity) => !entity.isUnit)
		const count = list.reduce((sum, { id }) => sum + id, 0)
		if (count !== walls.count)
			walls = {
				count,
				list: list.map(({ id, pos, def }) => ({
					id,
					x: pos.x,
					z: pos.z,
					halfWidth: (def.footprint?.w ?? 1) / 2,
					halfDepth: (def.footprint?.d ?? 1) / 2
				}))
			}
		return walls
	}

	const clear = (id: number) => {
		laid.get(id)?.sheet?.set.dispose()
		laid.delete(id)
	}
	const close = (id: number) => {
		eyes.get(id)?.copy.remove()
		eyes.delete(id)
	}

	const floorAt = (x: number, z: number) =>
		Math.max(kit.terrain.heightAt(x, z), kit.terrain.waterAt(x, z) ? kit.terrain.waterHeightAt(x, z) : -Infinity)
	/** How far a ray is laid: to the last of the low ground it comes to */
	const toTheBank = (from: { x: number; z: number }, along: { x: number; z: number }, reach: number) => {
		const top = floorAt(from.x, from.z) + BANK
		let far = reach
		while (far > PACE && floorAt(from.x + along.x * far, from.z + along.z * far) > top) far -= PACE
		return far
	}

	/** The rays of a light, each to where the look along it ends */
	const raysOf = (entity: EntityView, { range, angle }: Sight, from: { x: number; z: number }, facing: number): Ray[] => {
		const near = buildings().list.filter((wall) => wall.id !== entity.id && Math.hypot(wall.x - from.x, wall.z - from.z) < range + 4)
		const blocked = wallsOn(kit.terrain, near)
		const round = angle === undefined
		const wide = round ? Math.PI * 2 : (angle / 180) * Math.PI
		const count = Math.round(wide / APART)
		const yaws = Array.from({ length: round ? count : count + 1 }, (_, i) => facing - wide / 2 + (i / count) * wide)
		const reaches = evened(
			yaws.map((yaw) => {
				const along = { x: Math.sin(yaw), z: Math.cos(yaw) }
				return toTheBank(from, along, reachOf(kit.terrain, blocked, from, along, range))
			}),
			round
		)
		const rays: Ray[] = []
		for (const [i, yaw] of yaws.entries()) {
			const before = reaches[i - 1]
			// (beside whatever stands there the light ends along it, not aslant)
			if (before !== undefined && Math.abs(before - reaches[i]) > BREAK)
				rays.push({ yaw: yaw - APART / 2, reach: before }, { yaw: yaw - APART / 2, reach: reaches[i] })
			rays.push({ yaw, reach: reaches[i] })
		}
		if (round) return [...rays, { ...rays[0], yaw: rays[0].yaw + Math.PI * 2 }]
		const [first, last] = [rays[0], rays[rays.length - 1]]
		return [first, { ...first }, ...rays.slice(1, -1), { ...last }, last]
	}

	/** Lays the sheet of a light anew, its knots counted from the watcher's feet */
	const lay = (light: Laid, rays: readonly Ray[], cone: boolean, from: { x: number; z: number }) => {
		const rows = ARCS + 3
		const knots = rays.length * rows
		const shape: KitShape = {
			positions: new Float32Array(knots * 3),
			normals: new Float32Array(knots * 3),
			uvs: new Float32Array(knots * 2),
			indices: new Uint32Array((rays.length - 1) * (rows - 1) * 6),
			flat: true
		}
		const floor = floorAt(from.x, from.z)
		const [first, last] = [rays[0].yaw, rays[rays.length - 1].yaw]
		let index = 0
		for (const [r, { yaw, reach }] of rays.entries()) {
			const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)]
			const inner = Math.max(0, reach - RIM)
			const side = cone && (r === 0 || r === rays.length - 1)
			for (let row = 0; row < rows; row++) {
				const share = Math.min(1, row / ARCS)
				const far = row <= ARCS ? inner * share : inner + (reach - inner) * ((row - ARCS) / 2)
				// (all but a cone's own sides keep a rim's width away from them; near the watcher there is no room for all of it)
				const rim = cone && !side ? RIM * Math.min(1, far / 2) : 0
				const fromSide = Math.min(yaw - first, last - yaw)
				const across = Math.max(0, rim - far * Math.sin(Math.min(fromSide, Math.PI / 2))) * (yaw - first < last - yaw ? 1 : -1)
				const [x, z] = [sin * far + cos * across, cos * far - sin * across]
				const knot = r * rows + row
				shape.positions.set([x, floorAt(from.x + x, from.z + z) - floor + OVER_GROUND, z], knot * 3)
				shape.normals.set([0, 1, 0], knot * 3)
				shape.uvs!.set([side ? 0 : 1, 1 - (row <= ARCS ? RIM_AT * share : RIM_AT + (1 - RIM_AT) * ((row - ARCS) / 2))], knot * 2)
				if (!r || !row) continue
				shape.indices.set([knot - rows - 1, knot - 1, knot, knot - rows - 1, knot, knot - rows], index)
				index += 6
			}
		}
		const set = kit.draw.once(shape, { ...SHEET_LOOK, picture: pictures!.light })
		light.sheet?.set.dispose()
		light.sheet = { set, copy: set.add({ x: from.x, y: floor, z: from.z }) }
	}

	return {
		sync(changes) {
			for (const { id } of changes.removed) {
				clear(id)
				close(id)
			}
		},
		frame(alpha, dt) {
			if (!pictures) return
			const { forward } = kit.view.axes()
			const middle = kit.view.eye
			const film = inFilm.has(kit.state)
			const own: { x: number; z: number }[] = []
			const mine = kit.state.playerId
			for (const entity of kit.state.entities.values()) if (entity.owner === mine && entity.isUnit) own.push(entity.pos)
			for (const entity of kit.state.entities.values()) {
				const watch = watchOf(entity)
				const place = watch && kit.drawn(entity.id)
				if (film || !watch || !place || (entity.isUnit && !place.visible) || Math.hypot(place.x - middle.x, place.z - middle.z) > SEEN) {
					if (laid.has(entity.id)) clear(entity.id)
				} else {
					let light = laid.get(entity.id)
					if (!light) laid.set(entity.id, (light = { key: '', shown: 0 }))
					const turn = Math.atan2(Math.sin(entity.facing - entity.prevFacing), Math.cos(entity.facing - entity.prevFacing))
					const facing = watch.sight.angle === undefined ? 0 : entity.prevFacing + turn * alpha
					const key = `${place.x.toFixed(2)} ${place.z.toFixed(2)} ${facing.toFixed(3)} ${buildings().count}`
					if (key !== light.key) lay(light, raysOf(entity, watch.sight, place, facing), watch.sight.angle !== undefined, place)
					light.key = key
					const closest = own.reduce((least, pos) => Math.min(least, Math.hypot(pos.x - place.x, pos.z - place.z)), Infinity)
					const wanted = watch.roused ? 1 : FAINT + (PLAIN - FAINT) * Math.min(1, Math.max(0, 1 - (closest - watch.sight.range) / NEAR))
					light.shown += (wanted - light.shown) * Math.min(1, dt * 4)
					const colour = watch.roused ? ROUSED : watch.shows ? LAMP : GUARD
					light.sheet?.copy.paint({ colour, alpha: light.shown })
				}

				const much = film ? 0 : suspicionOf(entity)
				if (much <= 0) {
					if (eyes.has(entity.id)) close(entity.id)
					continue
				}
				const over = kit.drawn(entity.id)
				if (!over) continue
				const step = Math.min(EYES - 1, Math.floor(much * EYES))
				let eye = eyes.get(entity.id)
				if (eye?.step !== step) {
					close(entity.id)
					eye = {
						step,
						copy: kit.draw
							.shape('watch-eye', card, { unlit: true, seenThrough: true, bothSides: true, overAll: true, picture: pictures.eyes[step] })
							.add()
					}
					eyes.set(entity.id, eye)
				}
				const size = 1.1 + much * 0.5
				eye!.copy.set({
					x: over.x,
					y: over.y + (kit.visualOf(entity)?.height ?? 2) + 1.1,
					z: over.z,
					yaw: Math.atan2(forward.x, forward.z),
					pitch: Math.asin(-forward.y),
					scale: size
				})
				eye!.copy.paint({ colour: [1, 0.95 - much * 0.65, 0.75 - much * 0.55], alpha: 1 })
			}
		},
		dispose() {
			gone = true
			for (const id of [...laid.keys()]) clear(id)
			for (const id of [...eyes.keys()]) close(id)
		}
	}
}
