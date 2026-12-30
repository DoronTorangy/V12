import { checkMap, type GameMap } from '@v12-engine/engine'
import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { registry } from '../scripts/maps/lib'
import menuCampaign, { CAMPAIGN } from '../scripts/maps/menu-campaign'
import menuCredits, { CREDITS } from '../scripts/maps/menu-credits'
import menuFilms, { FILMS_WALL } from '../scripts/maps/menu-films'
import menuSettings, { SETTINGS } from '../scripts/maps/menu-settings'
import menuTitle, { TITLE } from '../scripts/maps/menu-title'
import { TROPHY, trophyLand } from '../scripts/maps/menu-trophy'
import { cinematics } from '../src/cinematics'
import { FILMS } from '../src/cinematics/films'
import { chapterOf, CHAPTERS, PARTS, PEOPLES } from '../src/menu/chapters'
import { emblem, over, roadTo, sentences } from '../src/menu/loading'
import { fallen, landAt, PLACES } from '../src/menu/places/campaign'
import { Cloth } from '../src/menu/stage/cloth'
import { Mesh } from '../src/menu/stage/mesh'
import { Spring } from '../src/menu/stage/motion'

const places: [string, () => GameMap, Record<string, unknown>][] = [
	['title', menuTitle, TITLE],
	['campaign', menuCampaign, CAMPAIGN],
	['settings', menuSettings, SETTINGS],
	['cinematics', menuFilms, FILMS_WALL],
	['credits', menuCredits, CREDITS],
	...(['brinehold', 'coldforge', 'windhollow', 'mothveil', 'dreadmourn'] as const).map((people): [string, () => GameMap, Record<string, unknown>] => [
		`trophies of the ${people}`,
		() => trophyLand(people),
		TROPHY
	])
]

describe.each(places)('the map behind the %s menu', (_name, make, spots) => {
	const map = make()

	it('is a map the engine finds nothing wrong with', () => {
		expect(checkMap(map, registry()).filter((problem) => problem.error)).toEqual([])
	})

	it('has every spot its stage stands things on', () => {
		const named = new Set((map.points ?? []).map((each) => each.name))
		for (const spot of Object.keys(spots)) expect(named).toContain(spot)
	})

	it('starts nobody: no hall, no worker stands in a menu', () => {
		expect(map.players.filter((player) => player.start)).toEqual([])
		expect(map.objects.filter((each) => each.owner !== undefined && each.type !== 'tree')).toEqual([])
	})
})

describe('a shape of the menus', () => {
	it('bends a sheet into as many points and triangles as its cells ask', () => {
		const shape = new Mesh()
			.grid(
				4,
				3,
				(u, v) => [u, 0, v],
				() => [0, 1, 0]
			)
			.done()
		expect(shape.positions.length / 3).toBe(5 * 4)
		expect(shape.indices.length / 3).toBe(4 * 3 * 2)
	})
})

describe('a cloth', () => {
	const hung = () => new Cloth({ width: 2, long: 3, columns: 12, rows: 16, rings: 5, drawn: 0.92 })
	const still = () => ({ x: 0, z: 0 })
	const point = (cloth: Cloth, column: number, row: number) => [...cloth.positions.slice((row * 13 + column) * 3, (row * 13 + column) * 3 + 3)]

	it('hangs straight down where no wind is, as long as it was woven', () => {
		const cloth = hung()
		cloth.settle(6, still)
		const [, y, z] = point(cloth, 6, 16)
		expect(y).toBeGreaterThan(-3.2)
		expect(y).toBeLessThan(-2.7)
		expect(Math.abs(z)).toBeLessThan(0.2)
	})

	it('is lifted by a wind on its face, held by its rings, and falls back once that dies down', () => {
		const cloth = hung()
		cloth.settle(3, still)
		const [low, ring] = [point(cloth, 6, 16), point(cloth, 0, 0)]
		cloth.settle(3, () => ({ x: 0, z: -14 }))
		const blown = point(cloth, 6, 16)
		expect(blown[2]).toBeLessThan(-0.8)
		expect(blown[1]).toBeGreaterThan(low[1] + 0.1)
		expect(point(cloth, 0, 0)).toEqual(ring)
		cloth.settle(14, still)
		expect(Math.abs(point(cloth, 6, 16)[2])).toBeLessThan(0.25)
	})

	it('moves the same however its frames are cut, and never goes through its pole', () => {
		const wind = (x: number, _y: number, time: number) => ({ x: 2, z: 12 * Math.sin(time * 2 + x) })
		const pole = { behind: 0.09, radius: 0.08 }
		const [a, b] = [0, 1].map(() => new Cloth({ width: 2, long: 3, columns: 12, rows: 16, rings: 5, drawn: 0.92, pole }))
		for (let i = 0; i < 60; i++) a.run(1 / 60, wind)
		for (let i = 0; i < 30; i++) b.run(1 / 30, wind)
		const apart = Math.max(...a.positions.map((part, i) => Math.abs(part - b.positions[i])))
		expect(apart).toBeLessThan(0.08)
		for (let i = 0; i < a.positions.length; i += 3) if (Math.abs(a.positions[i]) < 0.02) expect(a.positions[i + 2]).toBeLessThan(0.09)
	})
})

describe('the wall of films', () => {
	const missing = (id: string) => !existsSync(new URL(`../public/images/films/${id}.jpg`, import.meta.url))
	const films = FILMS.flatMap((column) => column.films)

	it('has every film of the chapters that are built, each once and with its picture', () => {
		const told = Object.keys(cinematics).filter((id) => /^(causeway|wood|stones|gallowmere)\./.test(id))
		expect(films.map(({ id }) => id).sort()).toEqual([...told.map((id) => id.replace('.', '-')), 'duel', 'opening'].sort())
		expect(films.filter(({ id }) => missing(id))).toEqual([])
	})
})

describe('a spring', () => {
	it('comes to rest where it is sent, and swings past on the way', () => {
		const spring = new Spring(0, 60, 5)
		let most = 0
		for (let step = 0; step < 600; step++) most = Math.max(most, spring.to(1, 1 / 60))
		expect(spring.value).toBeCloseTo(1, 3)
		expect(most).toBeGreaterThan(1)
	})
})

/** The twelve, in the order they are played, a part to a line */
const ORDER = [
	['causeway', 'wood', 'stones'],
	['gallowmere', 'harborfall', 'mountain'],
	['ring', 'kinfall', 'firsttest', 'fortress'],
	['tithe', 'lastfire']
]

describe('the chapters the menus know', () => {
	it('are the twelve in their order, in four parts', () => {
		expect(CHAPTERS.map((each) => each.id)).toEqual(ORDER.flat())
		expect(CHAPTERS.map((each) => each.number)).toEqual(ORDER.flat().map((_, index) => index + 1))
		expect(PARTS).toHaveLength(4)
		for (const [part, ids] of ORDER.entries()) for (const id of ids) expect(chapterOf(id)?.part).toBe(part)
	})

	it('have each a name, a people and something to read while they load', () => {
		for (const chapter of CHAPTERS) {
			expect(chapter.name.length).toBeGreaterThan(3)
			expect(PEOPLES[chapter.people]).toBeDefined()
			expect(sentences(chapter.loading).length).toBeGreaterThan(1)
			expect(sentences(chapter.loading).join(' ')).toBe(chapter.loading)
		}
	})

	it('do not know the missions from before them', () => {
		for (const id of ['drowned', 'harbor', 'windsteads', 'mothwood', 'coldmountain']) expect(chapterOf(id)).toBeUndefined()
	})

	it('say over a name which part and which chapter it is', () => {
		expect(over(chapterOf('harborfall')!)).toBe('Part two: The deal · Chapter V')
	})

	it('have an emblem for each people, drawn in its colour', () => {
		for (const [people, { colour }] of Object.entries(PEOPLES)) expect(emblem(people as keyof typeof PEOPLES, colour)).toContain(colour)
	})
})

describe('the land on the war table', () => {
	/** How much of the dry land is black when these chapters are won, 0 to 1 */
	const black = (won: string[]): number => {
		const fell = fallen((id) => won.includes(id))
		let [land, gone] = [0, 0]
		for (let v = 0.02; v < 1; v += 0.04)
			for (let u = 0.02; u < 1; u += 0.04) {
				if (landAt(u, v).sea > 0.5) continue
				land++
				gone += fell(u, v).withered
			}
		return gone / land
	}

	it('has a place of its own for every chapter, well within its edges', () => {
		for (const chapter of CHAPTERS) {
			const place = PLACES[chapter.id]
			expect(place, chapter.id).toBeDefined()
			for (const share of [place.u, place.v]) expect(share > 0.08 && share < 0.92, chapter.id).toBe(true)
			for (const other of CHAPTERS)
				if (other !== chapter)
					expect(
						Math.hypot((place.u - PLACES[other.id].u) * 2.72, (place.v - PLACES[other.id].v) * 1.72),
						`${chapter.id} and ${other.id}`
					).toBeGreaterThan(0.2)
		}
	})

	it('is whole before the first chapter and all black after the last', () => {
		expect(black([])).toBe(0)
		expect(black(ORDER.flat())).toBeGreaterThan(0.97)
	})

	it('goes blacker with each chapter won and never greener', () => {
		const all = ORDER.flat()
		let before = 0
		for (let count = 1; count <= all.length; count++) {
			const now = black(all.slice(0, count))
			expect(now, all[count - 1]).toBeGreaterThanOrEqual(before - 1e-9)
			before = now
		}
		// the first two chapters are only war: the Withering comes with the third
		expect(black(all.slice(0, 2))).toBe(0)
		expect(black(all.slice(0, 3))).toBeGreaterThan(0)
	})

	it('keeps the valley of the Door green until the end', () => {
		const fell = fallen((id) => id !== 'tithe' && id !== 'lastfire')
		expect(fell(0.47, 0.78).withered).toBeLessThan(0.2)
	})
})

describe('the road a mission’s loading runs along', () => {
	it('leads every chapter from where the one before was fought to its own place, on the painted map', () => {
		let last: [number, number] | undefined
		for (const chapter of CHAPTERS) {
			const road = roadTo(chapter)
			expect(road.path).toMatch(/^M[\d.]+ [\d.]+ C/)
			// (in the map's own box: 1080 across, 684 down)
			for (const [x, y] of [road.from, road.to]) {
				expect(x).toBeGreaterThan(0)
				expect(x).toBeLessThan(1080)
				expect(y).toBeGreaterThan(0)
				expect(y).toBeLessThan(684)
			}
			if (last) expect(road.from).toEqual(last)
			expect(Math.hypot(road.to[0] - road.from[0], road.to[1] - road.from[1])).toBeGreaterThan(20)
			last = road.to
		}
	})

	it('is the same road every time for the same chapter', () => {
		expect(roadTo(CHAPTERS[2]).path).toBe(roadTo(CHAPTERS[2]).path)
		expect(roadTo(CHAPTERS[2]).path).not.toBe(roadTo(CHAPTERS[3]).path)
	})
})
