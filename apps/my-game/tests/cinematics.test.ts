/**
 * The game's cinematics, tested with no page (`book-two.md` §7, §8 "Cinematic files"): every file of `src/cinematics`
 * reads clean as the client reads it, and names nothing the game has not got (a speaker, a part of the `ui` lane, an
 * effect, a unit of its map); slow motion is never longer than two seconds (D15); and the vocabulary the script writes
 * them with puts each beat's spectacle on its lane
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readCinematic } from '@v12-engine/client'
import { describe, expect, it } from 'vitest'
// @ts-expect-error: the script's own module, plain JavaScript
import { cinematic, line, shot } from '../scripts/cinematics/vocabulary.mjs'
import { speakers } from '../src/cast'
import { CINE } from '../src/ids'
import { effects } from '../src/look/effects'
import { maps } from '../src/maps'

const folder = join(import.meta.dirname, '../src/cinematics')
const files = readdirSync(folder).filter((file) => file.endsWith('.json'))
type Item = Record<string, unknown> & { at: number; for?: number }
type Lane = { kind: string; items: Item[] }

/** A cinematic's map, by the mission in its id (`b1.saltground.intro` is Salt Ground's) */
const MAP_OF: Record<string, string> = {
	firstship: 'b1-01-firstship',
	saltground: 'b1-02-saltground',
	herd: 'b1-03-kraal',
	fever: 'b1-04-spirehalls',
	fire: 'b1-05-firstfire',
	gift: 'b1-06-queensgift',
	flood: 'b1-07-caulflood',
	compact: 'b1-08-compact',
	fences: 'b2-01-fences',
	well: 'b2-02-well',
	thirdship: 'b2-03-thirdship',
	dykecut: 'b2-04-dykecut',
	spire: 'b2-05-spire',
	moot: 'b2-06-moot',
	harvest: 'b2-07-harvest',
	after: 'b2-08-after',
	watch: 'b2-09-watch'
}

describe('the cinematics', () => {
	it('are a file for every cinematic the rules play that has one made, and none the rules do not know', () => {
		for (const file of files) expect(Object.values(CINE), file).toContain(file.slice(0, -'.json'.length))
	})

	it.each(files)('%s reads clean and names only what the game has', (file) => {
		const json = JSON.parse(readFileSync(join(folder, file), 'utf8'))
		const def = readCinematic(json)
		expect(def.id).toBe(file.slice(0, -'.json'.length))
		const lanes = json.lanes as Lane[]
		const map = maps[MAP_OF[def.id.split('.')[1]]]
		const names = new Set(map?.objects.flatMap((each) => (each.name ? [each.name] : [])) ?? [])
		for (const lane of lanes)
			for (const item of lane.items) {
				if (lane.kind === 'dialog' && item.speaker) expect(speakers[item.speaker as keyof typeof speakers], `${file}: ${item.speaker}`).toBeDefined()
				if (lane.kind === 'ui') expect(['ledgerPage', 'titleCard'], `${file}: ${item.ui}`).toContain(item.ui)
				if (lane.kind === 'fx') {
					expect(effects[item.fx as string], `${file}: the effect ${item.fx}`).toBeDefined()
					if (typeof item.where === 'string' && map) expect(names.has(item.where), `${file}: a unit called ${item.where}`).toBe(true)
				}
				if (lane.kind === 'units' && map) expect(names.has(item.unit as string), `${file}: a unit called ${item.unit}`).toBe(true)
				if (lane.kind === 'time' && !item.run) expect(item.for, `${file}: slow motion of ${item.for} s`).toBeLessThanOrEqual(2)
			}
	})
})

describe('the vocabulary of the cinematics script', () => {
	const made = (beat: object) =>
		cinematic('b1.saltground.test', {
			name: 'test',
			beats: [{ shot: shot(10, 10, 12, 0, 0.6), lines: [line('edrin', 'b1.saltground.intro.4')], ...beat }]
		}) as {
			lanes: Lane[]
			length: number
		}
	const lane = (def: { lanes: Lane[] }, kind: string) => def.lanes.find((each) => each.kind === kind)?.items ?? []

	it('puts a beat’s effects on the fx lane, at a point of the map or on a unit, for the beat or as long as said', () => {
		const def = made({
			fx: [
				{ fx: 'fire', at: 'hearth' },
				{ fx: 'embers', on: 'edrin', for: 2, delay: 1 }
			]
		})
		const [fire, embers] = lane(def, 'fx')
		const hearth = maps['b1-02-saltground'].points.find((each) => each.name === 'hearth')!
		expect(fire).toMatchObject({ fx: 'fire', where: { x: hearth.x, z: hearth.z } })
		expect(embers).toMatchObject({ fx: 'embers', where: 'edrin', for: 2, at: fire.at + 1 })
	})

	it('shakes and hand-holds the camera, flashes the screen, slows time two seconds at the most and lets the world run', () => {
		const def = made({ shake: 0.8, handheld: 0.3, flash: '#fff', slow: 0.25, run: 30, hold: 6 })
		expect(lane(def, 'camera').some((item) => item.shake === 0.8)).toBe(true)
		expect(lane(def, 'camera').some((item) => item.handheld === 0.3)).toBe(true)
		expect(lane(def, 'screen').some((item) => item.flash === '#fff')).toBe(true)
		const [slow, run] = lane(def, 'time')
		expect(slow).toMatchObject({ rate: 0.25, for: 2 })
		expect(run).toMatchObject({ rate: 1, run: true })
	})

	it('eases the hour across a beat, and brings the weather and the wind in', () => {
		const def = made({ hour: [4, 7], weather: { kind: 'rain', amount: 0.6 } })
		const [from, to] = lane(def, 'env')
		expect(from.value).toMatchObject({ hour: 4, weather: { kind: 'rain' } })
		expect(to.value).toMatchObject({ hour: 7 })
		expect(to.at).toBeGreaterThan(from.at)
	})

	it('kills, hides, shows, tints and plays clips on units by name, and cuts to a beat with its transition', () => {
		const def = made({
			kill: [{ unit: 'halvan', how: 'burnt' }],
			hide: ['sera'],
			show: ['anneth'],
			tint: [{ unit: 'edrin', color: [0.6, 0.7, 1] }],
			clip: [{ unit: 'edrin', clip: 'cast' }]
		})
		const units = lane(def, 'units')
		expect(units).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ unit: 'halvan', kill: true }),
				expect.objectContaining({ unit: 'sera', hidden: true }),
				expect.objectContaining({ unit: 'anneth', hidden: false }),
				expect.objectContaining({ unit: 'edrin', tint: [0.6, 0.7, 1] }),
				expect.objectContaining({ unit: 'edrin', clip: 'cast' })
			])
		)
		const two = cinematic('b1.saltground.test2', {
			name: 'test',
			beats: [
				{ shot: shot(10, 10, 12, 0, 0.6), lines: [] },
				{ shot: shot(20, 10, 12, 0, 0.6), lines: [], transition: { kind: 'wipe', angle: 1.5, seconds: 0.8 } }
			]
		}) as { lanes: Lane[] }
		expect(lane(two, 'camera').find((item) => item.transition && typeof item.transition === 'object')?.transition).toEqual({
			id: 'wipe',
			seconds: 0.8,
			angle: 1.5
		})
	})

	it('puts a title card up over black before the beat’s lines, and a long page scrolling', () => {
		const def = made({ title: 'b2.title.redHarvest', lines: [{ page: true, key: 'b2.after.outro.names', scroll: 40 }] })
		const [title, names] = lane(def, 'ui')
		expect(title).toMatchObject({ ui: 'titleCard', props: { key: 'b2.title.redHarvest' } })
		expect(names).toMatchObject({ ui: 'ledgerPage', for: 40, props: { scroll: 40 } })
		expect(names.at).toBeGreaterThan(title.at + (title.for ?? 0))
	})
})
