/**
 * The Lowmarch as one sheet (`design/lowmarch.md`, `book-two.md` §4): its features by name in sheet cells, and every
 * map of the campaign a window on it at a year. Read from the atlas's own tables, so the page is the one place the land
 * is drawn: change a number there and every map whose window it crosses moves with it (`npm run maps -w my-game`).
 *
 * Sheet cells are the maps' cells (a metre each, x east, z north); a window's `(x, z)` is the sheet cell of its map's
 * `(0, 0)`, the south-west corner of the play area (its bounds' corner once the map is framed)
 */
import { readFileSync } from 'node:fs'

/** A place on the sheet or on a map, in cells */
export interface At {
	x: number
	z: number
}

/** What a feature is drawn as: a point, a circle of a radius, a line of a width, or an area */
export type FeatureKind = 'point' | 'circle' | 'line' | 'area'

/** A feature of the land, by name */
export interface Feature {
	name: string
	kind: FeatureKind
	/** Its point (a point, a circle's middle), its line's points in order, or its area's corners */
	points: At[]
	/** A circle's radius; a line's width across */
	width: number
	/** The year it is there from (a dyke built, a camp pitched); always when left out */
	from?: number
}

/** A feature a window's map has where the sheet has it, and how close is close enough */
export interface Agreement {
	/** The sheet's feature, or `shore`: the year's coast against the map's low water in `shore.md` */
	feature: string
	/** The map's own named thing it lands on (none for `shore`) */
	thing?: string
	/** How many cells apart they may be */
	cells: number
}

/** A map's window on the sheet */
export interface SheetWindow {
	map: string
	year: number
	x: number
	z: number
	width: number
	depth: number
	/** Whether the map's x runs west for the sheet's east (I.7, `book-two.md` D13) */
	mirrored: boolean
	agrees: Agreement[]
}

/** The rows of the table under a heading of a markdown page: each a list of its cells, the heading row and rule left out */
function tableUnder(page: string, heading: string): string[][] {
	const from = page.indexOf(`## ${heading}`)
	if (from < 0) throw new Error(`design/lowmarch.md has no "## ${heading}"`)
	const rows: string[][] = []
	for (const line of page.slice(from).split('\n').slice(1)) {
		if (line.startsWith('## ')) break
		if (!line.startsWith('|')) {
			if (rows.length) break
			continue
		}
		rows.push(
			line
				.split('|')
				.slice(1, -1)
				.map((cell) => cell.trim())
		)
	}
	return rows.slice(2)
}

/** A cell's points: `(820, 520) (786, 480)` */
const pointsIn = (cell: string): At[] => [...cell.matchAll(/\((-?[\d.]+),\s*(-?[\d.]+)\)/g)].map(([, x, z]) => ({ x: Number(x), z: Number(z) }))
/** A cell's name without its backticks */
const bare = (cell: string) => cell.replace(/`/g, '')

/** Reads the atlas */
function readSheet(): { features: Feature[]; windows: SheetWindow[] } {
	const page = readFileSync(new URL('../../design/lowmarch.md', import.meta.url), 'utf8')
	const features = tableUnder(page, 'The features').map(([name, kind, where, width, from]): Feature => {
		const feature: Feature = { name: bare(name), kind: kind as FeatureKind, points: pointsIn(where), width: Number(width) || 0 }
		if (from !== '—' && from !== '') feature.from = Number(from)
		return feature
	})
	const windows = tableUnder(page, 'The windows').map(([map, year, x, z, width, depth, mirrored, agrees]): SheetWindow => ({
		map: bare(map),
		year: Number(year),
		x: Number(x),
		z: Number(z),
		width: Number(width),
		depth: Number(depth),
		mirrored: mirrored === 'yes',
		agrees: agrees
			.split(',')
			.map((each) => each.trim())
			.filter(Boolean)
			.map((each) => {
				const [feature, thing, cells] = each.split(':')
				if (feature === 'shore') return { feature, cells: Number(thing ?? 3) }
				return { feature, thing, cells: Number(cells) }
			})
	}))
	return { features, windows }
}

/** The sheet: its features and its windows, as the atlas has them */
export const SHEET = readSheet()

/** A feature by name */
export function feature(name: string): Feature {
	const found = SHEET.features.find((each) => each.name === name)
	if (!found) throw new Error(`The sheet has no feature "${name}": ${SHEET.features.map((each) => each.name).join(', ')}`)
	return found
}

/** A map's window, by the map's name */
export function windowOf(map: string): SheetWindow {
	const found = SHEET.windows.find((each) => each.map === map)
	if (!found) throw new Error(`The sheet has no window for ${map}: design/lowmarch.md, "The windows"`)
	return found
}

/** A sheet cell as the map of a window has it: `(0, 0)` the window's south-west corner */
export function toMap(window: SheetWindow, at: At): At {
	return { x: window.mirrored ? window.x + window.width - at.x : at.x - window.x, z: at.z - window.z }
}

/** A map's cell as the sheet has it */
export function toSheet(window: SheetWindow, at: At): At {
	return { x: window.mirrored ? window.x + window.width - at.x : window.x + at.x, z: window.z + at.z }
}

/** Whether a sheet cell is in a window, with a margin round it */
export function inWindow(window: SheetWindow, at: At, margin = 0): boolean {
	return (
		at.x >= window.x - margin && at.x <= window.x + window.width + margin && at.z >= window.z - margin && at.z <= window.z + window.depth + margin
	)
}

/** Whether a feature is there in a year */
export const standsIn = (each: Feature, year: number) => each.from === undefined || year >= each.from

/**
 * How far the sea has gone out from the old shore by a year (`design/shore.md`, "The Reach's coast, year by year"), in
 * cells, a year between two rows of the table worked out on the line between them
 */
export function goneOut(year: number): number {
	const page = readFileSync(new URL('../../design/shore.md', import.meta.url), 'utf8')
	const rows = tableUnder(page, "The Reach's coast, year by year")
		.map(([at, gone]) => ({ year: Number(at), gone: Number(gone) }))
		.filter((row) => Number.isFinite(row.year) && Number.isFinite(row.gone))
		.sort((a, b) => a.year - b.year)
	if (year <= rows[0].year) return rows[0].gone
	for (let i = 1; i < rows.length; i++)
		if (year <= rows[i].year) {
			const [a, b] = [rows[i - 1], rows[i]]
			return a.gone + ((b.gone - a.gone) * (year - a.year)) / (b.year - a.year)
		}
	return rows[rows.length - 1].gone
}

/** The row of the sheet the sea stands to at low water in a year, at the Reach: Year 0's is I.2's sea, row 452 */
export const shoreRow = (year: number) => Math.round(452 - (goneOut(year) - goneOut(0)))

/** The nearest point of a line of points to a place, and how far it is */
export function nearestOnLine(points: At[], at: At): { at: At; distance: number } {
	let best = { at: points[0], distance: Infinity }
	for (let i = 0; i + 1 < points.length; i++) {
		const [a, b] = [points[i], points[i + 1]]
		const dx = b.x - a.x
		const dz = b.z - a.z
		const t = Math.max(0, Math.min(1, ((at.x - a.x) * dx + (at.z - a.z) * dz) / (dx * dx + dz * dz || 1)))
		const near = { x: a.x + dx * t, z: a.z + dz * t }
		const distance = Math.hypot(at.x - near.x, at.z - near.z)
		if (distance < best.distance) best = { at: near, distance }
	}
	if (points.length === 1) best = { at: points[0], distance: Math.hypot(at.x - points[0].x, at.z - points[0].z) }
	return best
}

/** Whether a place is inside a polygon of points */
export function insideArea(points: At[], at: At): boolean {
	let yes = false
	for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
		const [a, b] = [points[i], points[j]]
		if (a.z > at.z !== b.z > at.z && at.x < ((b.x - a.x) * (at.z - a.z)) / (b.z - a.z) + a.x) yes = !yes
	}
	return yes
}

/** How far a place is from a feature: 0 inside a circle or an area, else from its edge or line */
export function distanceTo(each: Feature, at: At): number {
	if (each.kind === 'area') return insideArea(each.points, at) ? 0 : nearestOnLine([...each.points, each.points[0]], at).distance
	if (each.kind === 'circle') return Math.max(0, Math.hypot(at.x - each.points[0].x, at.z - each.points[0].z) - each.width)
	if (each.kind === 'line') return Math.max(0, nearestOnLine(each.points, at).distance - each.width / 2)
	return Math.hypot(at.x - each.points[0].x, at.z - each.points[0].z)
}
