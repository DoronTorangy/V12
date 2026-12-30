/**
 * The campaign's place: the sea wall of Lantern Harbor in a fog off the water (`scripts/maps/menu-campaign.ts`). King Orsen
 * stands over a war table with Harrowfell on it in relief: the western sea and his own coast, the grass in the middle, the
 * Cold Mountain in the east, the wood no map shows under it, Kinfall's cliffs in the north, and in the south a small green
 * valley with an old arch in it. A numbered stone stands at the place of each of the twelve chapters, a band of the colour
 * of who is played there round its head.
 *
 * The table shows how the war goes. With each chapter won the land changes: the low fields drown, the wood burns, and from
 * the third on the Withering takes it, black and veined with a pale light, country after country, until only the valley is
 * green, and then not that either (`fallen`). The harbor's lamp goes out and something of bone stands in its place; the
 * mountain's mouth burns pale, then not at all.
 *
 * The sheet at the table's edge says what the chapter chosen is (or the one the pointer is on); three stones are how hard
 * it is to be; the ship's wheel beside the table is turned to set out. A chapter that is not built yet has its stone, and
 * cannot be chosen
 */
import type { KitCopy } from '@v12-engine/client'
import type { CampaignMenuProps } from '@v12-engine/client/app'

type CampaignController = CampaignMenuProps['campaign']
import { type Chapter, chapterOf, CHAPTERS, LOOK_AHEAD, OFFERED, PARTS, PEOPLES, roman } from '../chapters'
import type { Shot } from '../stage/camera'
import { figure, type Habit } from '../stage/figure'
import { Mesh } from '../stage/mesh'
import { dice, type Point, Spring } from '../stage/motion'
import { CARVED, DRIFTWOOD, fontsReady, patchOf, sheet, SLATE, stone, wood } from '../stage/paint'
import { plate } from '../stage/plate'
import { prop } from '../stage/prop'
import type { Parts, Place, Pressable, Stage, Thing } from '../stage/stage'
import { fingerBoard, signPost } from '../stage/sign'
import { Touch } from '../stage/touch'
import { zone } from '../stage/zone'

/** What the page gives the place: the campaign, and which mission is chosen on the table */
export interface CampaignModel {
	campaign: CampaignController
	chosen(): string
}

/** The table's top, over the ground it stands on */
const TOP = 0.99
/** How far the land is propped up at its far edge, towards who reads it, in radians */
const TILT = 0.24

/** The land on the table: how wide and deep it lies, and how high its mountains stand, in metres */
const LAND = { width: 2.72, depth: 1.72, high: 0.3, mouth: 0.46 }
/** Where the Cold Mountain stands on it, and how wide its foot and its mouth are, in metres */
const KILN = { u: 0.86, v: 0.33, foot: 0.33, mouth: 0.07 }
/** The valley of the Last Door, and how far from the Door its ring of hills stands, in metres */
const DOOR = { u: 0.47, v: 0.78, ring: 0.27 }
/** The wood that is on no map */
const WOOD = { u: 0.8, v: 0.72 }

/** Where on the land each chapter is played: its share across (0 west, 1 east) and from the far edge (0 north, 1 south) */
export const PLACES: Record<string, { u: number; v: number }> = {
	causeway: { u: 0.225, v: 0.62 },
	wood: { u: 0.795, v: 0.74 },
	stones: { u: 0.44, v: 0.56 },
	gallowmere: { u: 0.37, v: 0.28 },
	harborfall: { u: 0.145, v: 0.33 },
	mountain: { u: 0.83, v: 0.5 },
	ring: { u: 0.605, v: 0.43 },
	kinfall: { u: 0.6, v: 0.19 },
	// (apart from each other and from what stands on the land: no stone's number behind another stone, the arch or a standing stone)
	firsttest: { u: 0.54, v: 0.66 },
	fortress: { u: 0.31, v: 0.45 },
	tithe: { u: 0.63, v: 0.82 },
	lastfire: { u: 0.33, v: 0.82 }
}

/**
 * The small things that stand on the land: a model made small, where, and while what holds of the chapters won (always,
 * when left out). The harbor's lamp stands until the harbor falls; what the Dreadmarrow build of it stands from then on
 */
interface Piece {
	model: string
	u: number
	v: number
	scale: number
	facing?: number
	while?: (won: (id: string) => boolean) => boolean
}
const PIECES: readonly Piece[] = [
	{ model: 'harrowfell/lighthouse', u: 0.14, v: 0.27, scale: 0.02, while: (won) => !won('harborfall') },
	{ model: 'harrowfell/whale_ribs', u: 0.15, v: 0.28, scale: 0.05, facing: 0.6, while: (won) => won('harborfall') },
	{ model: 'harrowfell/harbor_gate', u: 0.37, v: 0.22, scale: 0.026, facing: 0.2 },
	{ model: 'harrowfell/standing_stone_1', u: 0.44, v: 0.5, scale: 0.05 },
	{ model: 'harrowfell/ring_stone_1', u: 0.605, v: 0.37, scale: 0.034, facing: 0.4 },
	{ model: 'harrowfell/cairn_1', u: 0.6, v: 0.13, scale: 0.09 },
	{ model: 'harrowfell/ruin_arch', u: DOOR.u, v: DOOR.v + 0.045, scale: 0.034 }
]

const wave = (x: number, z: number, seed: number) =>
	Math.sin(x * 7.3 + seed) * Math.cos(z * 9.1 + seed * 1.7) * 0.5 + Math.sin(x * 17 + z * 13 + seed * 3) * 0.25
const share = (value: number) => Math.min(1, Math.max(0, value))
/** How far two places of the land are apart, in metres on the table */
const apart = (u: number, v: number, to: { u: number; v: number }) => Math.hypot((u - to.u) * LAND.width, (v - to.v) * LAND.depth)

/**
 * Harrowfell as the table has it, at a share across (0 west, 1 east) and a share from its far edge to its near one: how
 * high the land stands (0 is the sea), and what it is there. The sea in the west and along the north, Brinehold's coast
 * with its bay, the grass rolling in the middle, the Cold Mountain and its range in the east, the wood under them,
 * Kinfall's cliffs over the northern sea, and the valley of the Door in its ring of hills
 */
export function landAt(u: number, v: number): { high: number; sea: number; surf: number; wood: number; rock: number; mouth: number; valley: number } {
	// (the bay of Lantern Harbor: the sea a little further in)
	const bay = share(1 - Math.abs(v - 0.3) / 0.08) * 0.035
	const west = 0.2 + wave(v * 2, 1, 2) * 0.06 + (v - 0.5) * 0.05 + bay
	const north = 0.085 + wave(u * 2.2, 2, 6) * 0.03
	const out = Math.max((west - u) / 0.05, (north - v) / 0.06)
	const sea = share(out)
	const inland = Math.min(share((u - west) / 0.07), share((v - north) / 0.07))
	const range = share((u - 0.71 - wave(v * 1.5, 3, 5) * 0.05) / 0.19) * share((0.64 - v) / 0.16)
	const peaks = 0.55 + 0.45 * Math.abs(wave(u * 2.2, v * 1.9, 9)) * 2
	const hills = 0.045 + wave(u * 1.3, v * 1.2, 4) * 0.034 + Math.abs(wave(u * 3.1, v * 2.7, 11)) * 0.03
	// Kinfall: the land climbs to the northern sea and ends
	const cliffs = share(1 - Math.hypot((u - 0.6) / 0.15, (v - 0.14) / 0.1)) ** 0.8 * 0.15
	// the valley: a bowl, hills round it
	const door = apart(u, v, DOOR)
	const ring = share(1 - Math.abs(door - DOOR.ring) / 0.11) ** 1.4 * 0.085
	const valley = share(1 - door / (DOOR.ring - 0.03))
	// the edges fall to nothing, as a land cut out of its place does
	const rim = Math.max(0, Math.min(1, u / 0.03, (1 - u) / 0.03, v / 0.04, (1 - v) / 0.04))
	// the Cold Mountain: a cone over the range, a mouth in its top
	const from = apart(u, v, KILN)
	const cone = share(1 - from / KILN.foot) ** 1.25 * LAND.mouth
	const mouth = share(1 - from / KILN.mouth)
	const low = inland * (hills * (1 - valley * 0.7) + cliffs + ring)
	const high = (Math.max(low + range * range * peaks * LAND.high, cone) - mouth * 0.11) * rim
	const wooded = share(1 - Math.hypot((u - WOOD.u) / 0.16, (v - WOOD.v) / 0.2)) * inland
	// two lines of foam along the shore, broken
	const surf = sea > 0 ? share(1 - Math.abs(out - 0.3) / 0.14) + share(1 - Math.abs(out - 1.1) / 0.1) * 0.6 : 0
	return {
		high,
		sea,
		surf: surf * (0.55 + 0.45 * Math.sin(v * 90 + u * 31)),
		wood: wooded,
		rock: Math.max(range, share(cone / 0.08), share(cliffs / 0.1) * share((0.2 - v) / 0.06)),
		mouth,
		valley
	}
}

/** What has become of a place of the land: how much of it is drowned, burnt, and withered, each 0 to 1 */
interface Fallen {
	drowned: number
	burnt: number
	withered: number
}

/**
 * What the chapters won have done to the land, place by place. The first two leave only what a war leaves: the low fields
 * under the sea gate drowned, the wood burnt. From the third on the Withering comes: patches where the dead stood up, the
 * plains, Brinehold's coast, the mountain, the north, and at last everything but the valley; then the valley's edges; then all
 */
export function fallen(won: (id: string) => boolean): (u: number, v: number) => Fallen {
	const has = Object.fromEntries(CHAPTERS.map((each) => [each.id, won(each.id)]))
	const none = !CHAPTERS.some((each) => has[each.id])
	const blot = (u: number, v: number, at: { u: number; v: number }, radius: number) => 1 - apart(u, v, at) / radius
	return (u, v) => {
		if (none) return { drowned: 0, burnt: 0, withered: 0 }
		// (its edge wanders: never a ruled line)
		const ragged = wave(u * 5.1, v * 4.3, 13) * 0.16 + wave(u * 13, v * 11, 21) * 0.07
		const edge = (far: number) => share((far + ragged) / 0.12)
		const drowned = has.causeway ? edge(blot(u, v, { u: 0.27, v: 0.63 }, 0.24)) : 0
		const burnt = has.wood ? edge(blot(u, v, WOOD, 0.5)) : 0
		let most = -1
		const takes = (far: number) => void (most = Math.max(most, far))
		if (has.stones) {
			takes(blot(u, v, PLACES.stones, 0.2))
			takes(blot(u, v, { u: 0.52, v: 0.47 }, 0.09))
			takes(blot(u, v, { u: 0.36, v: 0.63 }, 0.07))
		}
		if (has.gallowmere) {
			takes(blot(u, v, PLACES.gallowmere, 0.24))
			takes(blot(u, v, { u: 0.41, v: 0.42 }, 0.2))
			// (at Coldforge's own doorstep)
			takes(blot(u, v, { u: 0.74, v: 0.43 }, 0.15))
		}
		if (has.harborfall) takes((0.37 - u) * 2.2)
		if (has.mountain) takes(Math.min((u - 0.68) * 2.2, (0.62 - v) * 2))
		if (has.ring) takes(blot(u, v, { u: 0.56, v: 0.46 }, 0.52))
		if (has.kinfall) takes((0.33 - v) * 2)
		if (has.firsttest) takes(blot(u, v, { u: 0.84, v: 0.78 }, 0.6))
		if (has.fortress) takes(1)
		// the valley is the last: whole until the tenth chapter is won, its middle until the last
		const door = apart(u, v, DOOR)
		const kept = has.lastfire ? -1 : has.tithe ? 0.13 : has.fortress ? DOOR.ring - 0.02 : DOOR.ring + 0.1
		const spared = (kept - door) / 0.3
		return { drowned, burnt, withered: edge(Math.min(most, -spared)) }
	}
}

const mix = (a: number[], b: number[], t: number) => a.map((value, i) => value + (b[i] - value) * share(t))

/** The land painted: each point of the picture as `landAt` says it is and `fell` says it has become, lit from the west as the table's lamp would */
async function landPicture(fell: (u: number, v: number) => Fallen): Promise<HTMLCanvasElement> {
	const { canvas, g } = sheet(600, 380)
	const image = g.createImageData(canvas.width, canvas.height)
	// (the land once for every point: its slope is read from its neighbours)
	const lands = Array.from({ length: canvas.width * canvas.height }, (_, index) =>
		landAt((index % canvas.width) / canvas.width, Math.floor(index / canvas.width) / canvas.height)
	)
	for (let y = 0; y < canvas.height; y++) {
		// (a few rows, then the page has its turn: the place may be put up behind a menu that is being looked at)
		if (y % 20 === 19) await new Promise((next) => setTimeout(next, 0))
		for (let x = 0; x < canvas.width; x++) {
			const [u, v] = [x / canvas.width, y / canvas.height]
			const { high, sea, surf, wood: wooded, rock, mouth, valley } = lands[y * canvas.width + x]
			const { drowned, burnt, withered } = fell(u, v)
			const grain = wave(u * 9, v * 11, 7) * 0.5 + 0.5
			const fine = wave(u * 41, v * 37, 3) * 0.5 + 0.5
			// a land four hundred years at war: its grass thin and tired, its coast mud
			let colour = mix([88, 84, 62], [68, 74, 56], grain)
			colour = mix(colour, [124, 116, 98], 1 - share(high / 0.022))
			// (the valley alone is green as a land should be)
			colour = mix(colour, mix([84, 118, 62], [62, 100, 56], fine), valley * 1.3)
			colour = mix(colour, mix([52, 48, 82], [38, 58, 74], fine), wooded * (0.8 + grain * 0.4))
			colour = mix(colour, mix([92, 86, 94], [56, 50, 60], fine), rock * 1.5)
			colour = mix(colour, [186, 192, 204], (high - LAND.high * 0.62) / (LAND.high * 0.2) - mouth * 4 - share((high - LAND.high * 1.25) / 0.05) * 2)
			// what the war did: ash where the wood stood, water and silt where the fields were
			colour = mix(colour, mix([122, 116, 118], [70, 64, 68], fine), burnt * wooded * 1.6)
			colour = mix(colour, mix([82, 112, 112], [104, 98, 80], grain), drowned * (1 - sea) * 0.9)
			// what the Withering did: black, cracked, a pale light in the cracks and along its edge
			if (withered > 0) {
				const cracks = share(1 - Math.abs(wave(u * 23, v * 19, 5) + wave(u * 47, v * 53, 8) * 0.4) / 0.045)
				// (veins under it, the colour of the demons' eyes: wide apart, thin, brightest where the land is longest dead)
				const veins = share(1 - Math.abs(wave(u * 7.3, v * 6.1, 31) + wave(u * 19, v * 17, 37) * 0.35) / 0.028)
				const scorch = wave(u * 15, v * 13, 43) * 0.5 + 0.5
				let dead = mix(mix([24, 22, 26], [44, 40, 42], fine), [14, 12, 15], scorch * 0.7)
				dead = mix(dead, [126, 150, 156], cracks * 0.45)
				dead = mix(dead, [255, 150, 44], veins * share((withered - 0.75) / 0.25) * 0.9)
				colour = mix(colour, dead, withered * 1.15)
				colour = mix(colour, [176, 206, 212], share(1 - Math.abs(withered - 0.45) / 0.3) * 0.45)
			}
			// the mouth: the furnace's red, the stranger's pale fire once he has lit it, nothing once he has shut the mountain
			colour = mix(colour, withered > 0.5 ? [60, 52, 60] : [255, 122, 36], mouth * 1.6)
			// its western slopes lit, its eastern in shade
			const slope = (lands[y * canvas.width + Math.max(0, x - 3)].high - lands[y * canvas.width + Math.min(canvas.width - 1, x + 3)].high) / 0.027
			const lit = 1 + Math.max(-0.42, Math.min(0.35, -slope * 0.5)) * (1 - mouth)
			colour = colour.map((value) => value * lit)
			if (sea > 0) {
				const water = mix(mix([50, 92, 96], [22, 46, 60], sea), [14, 16, 26], withered * 0.85)
				colour = mix(colour, mix(water, [30, 58, 74], fine * 0.5 * sea * (1 - withered)), 0.3 + sea * 0.7)
				colour = mix(colour, [176, 190, 188], surf * 0.8 * (1 - withered * 0.7))
			}
			image.data.set([Math.min(255, colour[0]), Math.min(255, colour[1]), Math.min(255, colour[2]), 255], (y * canvas.width + x) * 4)
		}
	}
	g.putImageData(image, 0, 0)
	return canvas
}

/** A place of the land in the table's own frame: aside, up, and to the far edge, in metres from its middle */
const landPoint = (u: number, v: number, over = 0): [number, number, number] => [
	(u - 0.5) * LAND.width,
	landAt(u, v).high + over,
	(0.5 - v) * LAND.depth
]

/** The small things of the table's land that are not its ground: its trees, in leaf or bare, and the harbor's quay */
function landThings(fell: (u: number, v: number) => Fallen): { canvas: HTMLCanvasElement; trees: Mesh; eyes: Mesh } {
	const { canvas, g } = sheet(320, 64)
	// leaves of the wood no map shows, the quay's timber, wood that fire or worse has been over
	for (let i = 0; i < 64; i++) {
		g.fillStyle = ['#544a94', '#3a5c7c', '#6254a8', '#2f506c'][i % 4]
		g.fillRect((i % 8) * 8, Math.floor(i / 8) * 8, 8, 8)
	}
	wood(g, 64, 0, 64, 64, { ...DRIFTWOOD, planks: 4, seed: 9 })
	wood(g, 128, 0, 64, 64, { light: '#8a8488', dark: '#4a4448', planks: 4, seed: 5 })
	// the tired green of every other tree, and the amber of what sits in the dead land at night
	for (let i = 0; i < 64; i++) {
		g.fillStyle = ['#4a5a36', '#3c4c30', '#56603a', '#34442c'][i % 4]
		g.fillRect(192 + (i % 8) * 8, Math.floor(i / 8) * 8, 8, 8)
	}
	g.fillStyle = '#ffb040'
	g.fillRect(256, 0, 64, 64)
	const [leaves, timber, charred, green, amber] = [0, 64, 128, 192, 256].map((x) => patchOf(canvas, x + 2, 2, 60, 60))
	const random = dice(77)
	const trees = new Mesh()
	const tree = (u: number, v: number, tall: number, leaf = leaves) => {
		const [x, y, z] = landPoint(u, v)
		const { burnt, withered } = fell(u, v)
		const dead = Math.max(burnt, withered) > 0.5
		trees.rod([x, y, z], [x, y + tall * (dead ? 0.8 : 0.3), z], 0.012, dead ? charred : timber, 4, dead ? 0.25 : 1)
		if (dead) {
			// (a bare one: two boughs)
			trees.rod([x, y + tall * 0.4, z], [x + tall * 0.2, y + tall * 0.66, z + tall * 0.06], 0.007, charred, 3, 0.3)
			trees.rod([x, y + tall * 0.52, z], [x - tall * 0.16, y + tall * 0.74, z - tall * 0.05], 0.006, charred, 3, 0.3)
		} else trees.rod([x, y + tall * 0.22, z], [x, y + tall, z], tall * 0.62, leaf, 6, 0.08)
	}
	for (let tries = 0, stood = 0; tries < 900 && stood < 64; tries++) {
		const [u, v] = [0.6 + random() * 0.4, 0.5 + random() * 0.46]
		if (landAt(u, v).wood < 0.3 + random() * 0.3) continue
		// (not on the wood's own stone)
		if (Math.hypot(u - PLACES.wood.u, (v - PLACES.wood.v - 0.03) * 0.7) < 0.04) continue
		tree(u, v, 0.07 + random() * 0.07)
		stood++
	}
	// copses on the grass, and three old trees in the valley
	for (const [u, v] of [
		[0.33, 0.5],
		[0.345, 0.515],
		[0.52, 0.31],
		[0.535, 0.3],
		[0.68, 0.56],
		[0.3, 0.74],
		[0.315, 0.75],
		[DOOR.u - 0.045, DOOR.v + 0.02],
		[DOOR.u + 0.05, DOOR.v - 0.01],
		[DOOR.u + 0.03, DOOR.v + 0.05]
	])
		tree(u, v, 0.06 + random() * 0.04)
	// trees here and there over the whole land: in leaf until the Withering has been over them, bare after; and in the land
	// longest dead, pairs of small lights low on the ground
	const eyes = new Mesh()
	const clear = (u: number, v: number, least: number) =>
		Object.values(PLACES).every((place) => Math.hypot((u - place.u) * LAND.width, (v - place.v) * LAND.depth) > least)
	for (let tries = 0, stood = 0; tries < 1400 && stood < 70; tries++) {
		const [u, v] = [0.04 + random() * 0.92, 0.05 + random() * 0.9]
		const land = landAt(u, v)
		if (land.sea > 0.05 || land.rock > 0.3 || land.wood > 0.2 || !clear(u, v, 0.14)) continue
		tree(u, v, 0.05 + random() * 0.05, green)
		stood++
	}
	for (let tries = 0, sat = 0; tries < 900 && sat < 26; tries++) {
		const [u, v] = [0.04 + random() * 0.92, 0.05 + random() * 0.9]
		if (landAt(u, v).sea > 0.05 || fell(u, v).withered < 0.97 || !clear(u, v, 0.12)) continue
		const [x, y, z] = landPoint(u, v, 0.022)
		const turn = random() * Math.PI
		const [ax, az] = [Math.cos(turn) * 0.011, Math.sin(turn) * 0.011]
		eyes.block([x - ax, y, z - az], [0.009, 0.007, 0.009], amber)
		eyes.block([x + ax, y, z + az], [0.009, 0.007, 0.009], amber)
		sat++
	}
	// the quay: timber out into the bay before the harbor
	const [qx, qy, qz] = landPoint(0.125, 0.31)
	trees.block([qx, Math.max(qy, 0) + 0.014, qz], [0.2, 0.022, 0.06], timber)
	for (const along of [-0.08, -0.02, 0.04, 0.09]) trees.rod([qx + along, -0.01, qz - 0.025], [qx + along, 0.03, qz - 0.025], 0.014, timber, 4)
	return { canvas, trees, eyes }
}

/** The land on the table, in relief, as the chapters won have left it */
async function relief(stage: Stage, { kit }: Parts, at: Point, facing: number, fell: (u: number, v: number) => Fallen): Promise<Thing> {
	const turned = { ...at, yaw: facing + Math.PI, pitch: -TILT }
	const undo: (() => void)[] = []
	const drawn = async (canvas: HTMLCanvasElement, shape: Mesh, options: { unlit?: boolean; casts?: boolean; bothSides?: boolean } = {}) => {
		const picture = await kit.draw.picture(canvas)
		const set = kit.draw.once(shape.done(), { picture, casts: true, ...options })
		undo.push(
			() => set.dispose(),
			() => picture.dispose()
		)
		return set.add(turned)
	}
	const normal = (u: number, v: number): [number, number, number] => {
		const step = 0.008
		const [east, west, near, far] = [landAt(u + step, v).high, landAt(u - step, v).high, landAt(u, v + step).high, landAt(u, v - step).high]
		return [(west - east) / (2 * step * LAND.width), 1, (near - far) / (2 * step * LAND.depth)]
	}
	await drawn(
		await landPicture(fell),
		new Mesh().grid(102, 64, (u, v) => landPoint(u, v), normal)
	)
	const things = landThings(fell)
	await drawn(things.canvas, things.trees)
	// (their own light: seen in the dark of the dead land, whatever the lamps do)
	await drawn(things.canvas, things.eyes, { unlit: true, casts: false })
	const land: Thing = { dispose: () => undo.forEach((each) => each()) }
	stage.add(land)
	return land
}

/** A chapter's stone on the land: its number cut in it and gilded, a band of its people's colour round its head */
async function chapterStone(
	stage: Stage,
	{ kit }: Parts,
	def: { chapter: Chapter; at: Point; facing: number; chosen(): boolean; won(): boolean }
): Promise<Pressable> {
	await fontsReady()
	const [wide, tall, thick] = [0.19, 0.21, 0.045]
	const { canvas, g } = sheet(170, 248)
	stone(g, 0, 0, 170, 248, { ...SLATE, seed: def.chapter.number * 5 })
	// the band: cloth tied round it, its knot to one side
	g.fillStyle = PEOPLES[def.chapter.people].colour
	g.fillRect(0, 14, 170, 34)
	g.fillRect(0, 214, 170, 34)
	g.fillStyle = 'rgba(0,0,0,0.28)'
	g.fillRect(0, 42, 170, 6)
	// (its own shading, from the lamp's side: it is drawn unlit)
	const shade = g.createLinearGradient(0, 0, 170, 200)
	shade.addColorStop(0, 'rgba(255,240,210,0.1)')
	shade.addColorStop(1, 'rgba(0,0,0,0.22)')
	g.fillStyle = shade
	g.fillRect(0, 0, 170, 248)
	// (pale paint, thick: read from across the table)
	g.font = CARVED.replace('%s', '112')
	g.textAlign = 'center'
	g.textBaseline = 'middle'
	g.lineJoin = 'round'
	g.lineWidth = 10
	g.strokeStyle = 'rgba(12,10,12,0.9)'
	g.strokeText(roman(def.chapter.number), 85, 128, 150)
	g.fillStyle = '#fff6dc'
	g.fillText(roman(def.chapter.number), 85, 128, 150)
	const picture = await kit.draw.picture(canvas)
	const mesh = new Mesh()
	// (it stands on its foot: its own middle is where it meets the land)
	mesh.block([0, tall / 2, 0], [wide, tall, thick], patchOf(canvas, 0, 0, 170, 200), patchOf(canvas, 0, 204, 170, 44))
	// (not lit by the table's lamps: a stone that stands in another's shade or in a dark part of the land is read as well as one under the lamp)
	const set = kit.draw.once(mesh.done(), { picture, casts: true, unlit: true })
	const yaw = def.facing + Math.PI
	const place = (lift: number, nod: number) => ({ x: def.at.x, y: def.at.y + lift, z: def.at.z, yaw, pitch: -0.3 - TILT + nod })
	const copy: KitCopy = set.add(place(0, 0))
	const id = `mission-${def.chapter.id}`
	const touch = new Touch(stage, id, { stuff: 'stone', delay: 0 })
	touch.listen(copy)
	const lift = new Spring(0, 140, 14)
	const [red, green, blue] = PEOPLES[def.chapter.people].light
	const thing: Pressable = {
		id,
		focus: (on) => touch.focus(on),
		press: () => touch.press(),
		middle: () => ({ ...def.at, y: def.at.y + tall / 2 }),
		frame(dt) {
			touch.frame(dt)
			const lit = Math.max(touch.glow, def.chosen() ? 0.85 : 0)
			if (stage.still) lift.snap(lit)
			else lift.to(lit, dt)
			copy.set(place(lift.value * 0.04 - touch.sink * 0.015, lift.value * 0.08))
			// one not built yet stands duller, its number still read; one won a little worn down
			const dim = touch.can ? (def.won() ? 0.82 : 1) : 0.6
			copy.paint({
				colour: [dim * (1 + lit * 0.25), dim * (1 + lit * 0.22), dim * (1 + lit * 0.16)],
				glow: [red * 0.16 * lit, green * 0.16 * lit, blue * 0.16 * lit]
			})
			// (one not built yet cannot be pressed, but the sheet still says what it is going to be)
			if (touch.lit || touch.over) stage.noticed = thing
		},
		dispose() {
			set.dispose()
			picture.dispose()
		}
	}
	stage.add(thing)
	return thing
}

export const DIFFICULTY_WORDS: Record<string, string> = { easy: 'Easy', normal: 'Fair', hard: 'Hard' }

/** What a king does over a map of what he has left: none of it is hopeful */
const HABITS: Habit[] = [
	{
		name: 'leans over the table',
		turns: [
			{ bone: 'chest', about: 'side', angle: 0.2 },
			{ bone: 'neck', about: 'side', angle: 0.12 },
			{ bone: 'upperarm.l', about: 'side', angle: -0.3 }
		],
		into: 1.3,
		held: 4,
		out: 1.6
	},
	{
		name: 'looks out to sea',
		turns: [
			{ bone: 'chest', about: 'up', angle: -0.3 },
			{ bone: 'neck', about: 'up', angle: -0.4 },
			{ bone: 'head', about: 'side', angle: -0.12 }
		],
		into: 1.5,
		held: 3.5,
		out: 1.5,
		weight: 1.4
	},
	{
		name: 'rolls his neck',
		turns: [
			{ bone: 'neck', about: 'front', angle: 0.22 },
			{ bone: 'shoulder.r', about: 'front', angle: -0.12 }
		],
		into: 0.8,
		held: 0.6,
		out: 0.9,
		sway: { rate: 0.6, share: 1 }
	}
]

let rest: Shot | undefined
/** Has the land on the table drawn as it is now, where that has changed */
let redraws: (() => Promise<void>) | undefined

/** The time a mission was won in, as a clock says it */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
const NUMBERS = ['one', 'two', 'three', 'four']

export const campaignPlace: Place = {
	id: 'campaign',
	async build(stage, parts) {
		const [table, hero, wheel, eye] = ['table', 'hero', 'wheel', 'camera'].map((name) => stage.spot(name))
		// (over the table and near it: twelve small stones are read from here; Orsen's face is in the picture's corner)
		rest = { eye: { x: eye.x - 0.1, z: eye.z + 1.35, h: 2.8 }, look: { x: table.x + 0.2, z: table.z + 0.9, h: 1.22 }, lens: 40 }
		stage.camera.cut(rest)
		const model = () => stage.model<CampaignModel>()
		const facing = Math.atan2(eye.x - table.x, eye.z - table.z)
		const desk = await prop(stage, parts, { model: 'harrowfell/war_table', at: table, facing })
		if (!desk) throw new Error('The war table could not be placed')
		// a place on the table as it is seen from the camera: aside to the right, up, towards the camera
		const on = (aside: number, up: number, near: number) => desk.point(-aside, up, near)
		const won = (id: string) => !!model()?.campaign.won(id)
		/** A place of the land in the world, a little over it */
		const [sin, cos] = [Math.sin(TILT), Math.cos(TILT)]
		const PROP = TOP + 0.012 + (LAND.depth / 2) * sin
		const onLand = (u: number, v: number, over = 0) => {
			// (the land turns about its middle: what is far is higher)
			const [high, near] = [landAt(u, v).high + over, (v - 0.5) * LAND.depth]
			return on((u - 0.5) * LAND.width, PROP + high * cos - near * sin, near * cos + high * sin)
		}

		// (what stands on and round the table is made side by side: each waits for a model or a picture of its own)
		const later: Promise<unknown>[] = []
		const beside = (work: Promise<unknown>) => {
			// (what fails is told where all of them are waited for; a table taken away before that has nobody to tell)
			work.catch(() => {})
			later.push(work)
		}
		// The land is made as the chapters won have left it, and made again where one was won since: the table still stands from before the mission
		let land: { thing: Thing; left: string } | undefined
		let making = Promise.resolve()
		redraws = () =>
			(making = making.then(async () => {
				const left = CHAPTERS.filter((each) => won(each.id))
					.map((each) => each.id)
					.join()
				if (!stage.parts || land?.left === left) return
				const thing = await relief(stage, parts, on(0, PROP, 0), facing, fallen(won))
				if (land) stage.remove(land.thing)
				land = { thing, left }
			}))
		beside(redraws())
		beside(
			(async () => {
				await Promise.all(
					PIECES.filter((piece) => !piece.while || piece.while(won)).map((piece) => {
						const at = onLand(piece.u, piece.v)
						return prop(stage, parts, {
							model: piece.model,
							at,
							facing: facing + (piece.facing ?? 0),
							scale: piece.scale,
							raise: at.y - stage.ground(at.x, at.z)
						})
					})
				)
				// (one after another: each is painted in a frame of its own, and nothing on the screen waits for them all)
				for (const chapter of CHAPTERS) {
					const { u, v } = PLACES[chapter.id]
					await chapterStone(stage, parts, {
						chapter,
						at: onLand(u, v, -0.004),
						facing,
						chosen: () => model()?.chosen() === chapter.id,
						won: () => won(chapter.id)
					})
				}
			})()
		)
		// the lamp over the table, the colour of the sea under ice: the land is read by it
		const lamp = parts.kit.lamps.add({
			...on(0.1, TOP + 1.1, 0.2),
			color: [1, 0.86, 0.62],
			intensity: 1.5,
			range: 2.9,
			when: 'always',
			flicker: 0.06
		})
		// (a little of it on the stones at the table's front, which are read, and on the board over the wheel)
		const front = parts.kit.lamps.add({ ...on(1, TOP + 0.45, 1.45), color: [1, 0.8, 0.55], intensity: 1, range: 1.5, when: 'always' })
		// (and on the sheet pinned to the table's front, which hangs under its edge out of the lamp's reach)
		const sheetLight = parts.kit.lamps.add({ ...on(-0.5, TOP - 0.12, 1.75), color: [1, 0.86, 0.66], intensity: 1.3, range: 1.4, when: 'always' })
		const board = parts.kit.lamps.add({
			x: wheel.x + 0.2,
			y: stage.ground(wheel.x, wheel.z) + 2.5,
			z: wheel.z - 1.1,
			color: [1, 0.8, 0.55],
			intensity: 1.1,
			range: 2.4,
			when: 'always'
		})
		// candles at the table's far corners and by the king's hand: with the lamp over it, the map is what is lit in this night
		const candles = [on(-1.38, TOP, -0.82), on(1.38, TOP, -0.82), on(1.42, TOP, 0.3)]
		beside(
			(async () => {
				await Promise.all(
					candles.map((at, index) =>
						prop(stage, parts, { model: 'harrowfell/candles', at, facing: facing + index * 1.9, scale: 0.55, raise: at.y - stage.ground(at.x, at.z) })
					)
				)
			})()
		)
		const flames = candles.map((at, index) =>
			parts.kit.lamps.add({
				x: at.x,
				y: at.y + 0.3,
				z: at.z,
				color: [1, 0.66, 0.3],
				intensity: 1.1,
				range: 1.5,
				when: 'always',
				flicker: 0.25 + index * 0.05
			})
		)
		// the light on the chapter chosen, in the colour of who is played there
		const chosenLight = parts.kit.lamps.add({ ...on(0, TOP + 0.3, 0), color: [1, 1, 1], intensity: 0, range: 0.9, when: 'always' })
		// the mountain's mouth, and the Door
		const mouth = parts.kit.lamps.add({ ...onLand(KILN.u, KILN.v, 0.12), color: [1, 0.36, 0.1], intensity: 0, range: 0.9, when: 'always' })
		const door = parts.kit.lamps.add({ ...onLand(DOOR.u, DOOR.v, 0.1), color: [1, 0.95, 0.8], intensity: 0, range: 0.7, when: 'always' })
		stage.add({
			frame() {
				const breath = stage.still ? 1 : 0.8 + Math.sin(stage.time * 1.7) * 0.2
				// the furnaces burn; the stranger lights them with his hand (pale); then the mountain is shut
				const pale = won('gallowmere')
				mouth.set({ color: pale ? [0.7, 0.95, 1] : [1, 0.36, 0.1], intensity: won('mountain') ? 0 : (pale ? 2 : 1.5) * breath })
				// the Door hums once three bones are in it, stands open once the Tithe is paid, and is a line of light after
				door.set({ intensity: won('lastfire') ? 0.5 : won('tithe') ? 2.6 * breath : won('kinfall') ? 0.7 * breath : 0 })
				const place = PLACES[model()?.chosen() ?? '']
				const chapter = chapterOf(model()?.chosen() ?? '')
				if (place && chapter) chosenLight.set({ ...onLand(place.u, place.v + 0.03, 0.2), color: PEOPLES[chapter.people].light, intensity: 1.5 })
				else chosenLight.set({ intensity: 0 })
			},
			dispose() {
				for (const each of [lamp, front, sheetLight, board, chosenLight, mouth, door, ...flames]) each.dispose()
			}
		})

		beside(
			(async () => {
				// the sheet that says what the chapter is: the one the pointer is on, else the one chosen
				await plate(stage, parts, {
					stuff: 'parchment',
					says: () => {
						const { campaign, chosen } = model() ?? {}
						const over = stage.interest?.id.startsWith('mission-') ? stage.interest.id.slice('mission-'.length) : undefined
						const id = over ?? chosen?.()
						const chapter = chapterOf(id ?? '')
						const mission = campaign?.missions.find((each) => each.id === id)
						if (!campaign || (!chapter && !mission)) return [{ words: '', size: 0.2 }]
						const done = campaign.won(id!)
						const state =
							!mission || !(OFFERED.includes(id!) || LOOK_AHEAD.includes(id!))
								? 'Not yet reached'
								: LOOK_AHEAD.includes(id!) && !done
									? 'Unfinished: a look ahead'
									: done
										? `Won in ${clock(done.seconds)}`
										: campaign.reached(id!)
											? 'Not yet won'
											: 'Not yet reached'
						if (!chapter)
							return [
								{ words: mission!.name, size: 0.25 },
								{ words: mission!.description ?? '', size: 0.12 },
								{ words: state, size: 0.1 }
							]
						return [
							{ words: `Part ${NUMBERS[chapter.part]}: ${PARTS[chapter.part].toLowerCase()}`, size: 0.11 },
							{ words: `${roman(chapter.number)} · ${chapter.name}`, size: 0.25 },
							{ words: `${PEOPLES[chapter.people].name} · ${state}`, size: 0.11 }
						]
					},
					// (pinned to the table's front)
					at: on(-0.5, TOP - 0.24, 1.13),
					facing,
					lean: 0.04,
					width: 1.7,
					height: 0.5
				})

				// how hard: three stones in a row, the one chosen lit
				const hard = model()?.campaign.difficulties ?? []
				for (const [index, difficulty] of hard.entries())
					await plate(stage, parts, {
						id: `difficulty-${difficulty}`,
						stuff: 'stone',
						stone: SLATE,
						says: [{ words: DIFFICULTY_WORDS[difficulty] ?? difficulty, size: 0.5 }],
						at: on(0.62 + index * 0.4, TOP + 0.1, 0.99),
						facing,
						lean: 0.65,
						width: 0.38,
						height: 0.22,
						thick: 0.05,
						painted: true,
						chosen: () => model()?.campaign.difficulty() === difficulty,
						touch: { delay: 0 }
					})
				// the missions of the game as it was, while they are still there: a board under the stones
				if (stage.control('earlier'))
					await plate(stage, parts, {
						id: 'earlier',
						says: [{ words: 'Earlier missions', size: 0.5 }],
						at: on(0.98, TOP - 0.2, 1.13),
						facing,
						lean: 0.05,
						width: 0.95,
						height: 0.22,
						wood: DRIFTWOOD,
						painted: true,
						touch: { delay: 0.2 }
					})
			})()
		)
		// the wheel that sets out
		beside(
			(async () => {
				const wheelFacing = Math.atan2(eye.x - wheel.x, eye.z - wheel.z)
				const helm = await prop(stage, parts, { model: 'harrowfell/ship_wheel', at: wheel, facing: wheelFacing, scale: 0.9 })
				if (helm) {
					let turned = 0
					let spins = 0
					const { touch } = await zone(stage, parts, {
						id: 'go',
						at: helm.point(0, 1.42, 0.3),
						facing: wheelFacing,
						width: 1.4,
						height: 1.4,
						touch: { stuff: 'wood', delay: 0.9, pressed: () => (spins += 1.5) }
					})
					await plate(stage, parts, {
						says: [{ words: 'Set out', size: 0.56 }],
						// (over the wheel: at its foot the table's corner hides it)
						at: helm.point(0, 2.5, 0),
						facing: wheelFacing,
						lean: 0.05,
						width: 1.1,
						height: 0.34,
						painted: true,
						chosen: () => touch.lit
					})
					stage.add({
						frame(dt) {
							// it rocks a little as the pointer takes it, and goes round as it is pressed
							const want = spins + (touch.lit ? 0.04 : 0)
							turned += (want - turned) * Math.min(1, dt * 3.2)
							helm.at('turn', ((turned % 1) + 1) % 1)
						}
					})
				}
			})()
		)
		// the saved games in their chest, and the way back
		// (near the camera at Orsen's feet: the wheel has the table's other side)
		beside(
			(async () => {
				const chestAt = { x: table.x + 2.35, z: table.z - 0.55 }
				const chest = await prop(stage, parts, { model: 'harrowfell/chest', at: chestAt, facing: facing - 0.3 })
				if (chest) {
					let open = 0
					const { touch } = await zone(stage, parts, {
						id: 'saves',
						at: chest.point(0, 0.4, 0.1),
						facing: facing - 0.3,
						width: 1.3,
						height: 0.9,
						deep: 0.9,
						touch: { stuff: 'wood', delay: 0.3 }
					})
					await plate(stage, parts, {
						says: [{ words: 'Saved games', size: 0.52 }],
						// (leant on its lid's back edge)
						at: chest.point(0, 0.98, -0.28),
						facing: facing - 0.3,
						lean: 0.15,
						width: 0.95,
						height: 0.27,
						painted: true,
						chosen: () => touch.lit
					})
					stage.add({
						frame(dt) {
							open += ((touch.lit ? 0.45 : 0) - open) * Math.min(1, dt * 5)
							chest.at('open', open)
						}
					})
				}
			})()
		)
		// the way back: a low post at the table's near corner, its board short (a long one would reach out of the picture)
		beside(
			(async () => {
				const post = { x: table.x - 2.15, z: table.z + 0.95 }
				const [towardX, towardZ] = [eye.x - post.x, eye.z - post.z]
				const far = Math.hypot(towardX, towardZ)
				await signPost(stage, parts, { at: post, height: 1.55, wood: DRIFTWOOD })
				await fingerBoard(stage, parts, {
					id: 'back',
					words: 'Back',
					pin: { x: post.x + (towardX / far) * 0.2, y: stage.ground(post.x, post.z) + 1.2, z: post.z + (towardZ / far) * 0.2 },
					yaw: Math.atan2(-towardX / far, -towardZ / far),
					points: -1,
					width: 1,
					height: 0.36,
					wood: DRIFTWOOD
				})
			})()
		)
		const made = Promise.all(later)
		// (should the world be taken away meanwhile, each of them fails: said once, by who waits for all of them)
		made.catch(() => {})
		const { looks } = await import('folk/view')
		await figure(stage, parts, {
			model: looks.tidesworn.model as never,
			at: hero,
			facing: Math.atan2(table.x - 0.6 - hero.x, table.z - 0.9 - hero.z),
			owner: 1,
			// bent over the table, his eyes on the chosen place
			watches: () => {
				const place = PLACES[model()?.chosen() ?? ''] ?? PLACES.stones
				return onLand(place.u, place.v, 0.1)
			},
			poise: [{ bone: 'chest', about: 'side', angle: 0.15 }],
			habits: HABITS,
			every: [5, 10],
			seed: 8
		})
		await made
	},
	arrive(stage) {
		redraws?.().catch(() => {})
		if (!rest) return
		stage.camera.cut({ ...rest, eye: { x: rest.eye.x + 1.4, z: rest.eye.z - 1.4, h: rest.eye.h + 0.5 } })
		void stage.camera.to(rest, 2.4)
	}
}

/** Where the camera goes as the wheel is turned: out over the table to the sea */
export function settingOut(): Shot | undefined {
	return (
		rest && {
			eye: { x: rest.eye.x, z: rest.eye.z + 3, h: rest.eye.h + 0.6 },
			look: { x: rest.look.x - 4, z: rest.look.z + 24, h: 3 },
			lens: rest.lens
		}
	)
}
