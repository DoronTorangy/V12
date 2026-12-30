/** The trophy room (`src/menu/places/trophies.ts`): its roll is the roster's own, every one of it has a face on the wall and a place to stand */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FOLK, type Folk, person, RACES, unitsOf } from 'folk'
import { trophies } from '../scripts/trophies'
import type { TrophyLand } from '../scripts/maps/menu-trophy'
import { Hull } from '../src/menu/places/trophyHull'
import { faceAt, hangs, peopleAt, roomFor, SHAPES, STATE_WORDS, TROPHIES, TROPHY_PEOPLES } from '../src/menu/places/trophies'

describe('the roll of the trophy room', () => {
	it('is what the roster says now (`npm run trophies -w oathbone` writes it)', () => {
		expect(TROPHIES).toEqual(trophies())
	})

	it('has every unit and hero of the five peoples, none twice', () => {
		const all = (Object.keys(RACES) as (keyof typeof RACES)[]).flatMap(unitsOf)
		expect(TROPHIES.map((each) => each.id)).toEqual(all)
		expect(new Set(all).size).toBe(all.length)
		for (const id of all) expect(FOLK).toContain(id)
		expect(Object.keys(RACES)).toEqual([...TROPHY_PEOPLES])
	})

	it('says of each who it is in a sentence or more, what it is good for, and how it strikes', () => {
		for (const trophy of TROPHIES) {
			expect(trophy.name.length).toBeGreaterThan(2)
			expect(trophy.about.length).toBeGreaterThan(20)
			expect(trophy.strengths.length).toBeGreaterThanOrEqual(3)
			expect(trophy.strikes.length).toBeGreaterThan(0)
			expect(trophy.height).toBeGreaterThan(0.5)
		}
	})

	it('has a picture of every face, and a word for every state', () => {
		for (const trophy of TROPHIES) {
			expect(existsSync(join(import.meta.dirname, '../../../packages/folk/public', trophy.portrait)), trophy.portrait).toBe(true)
			for (const state of trophy.states) expect(STATE_WORDS[state], state).toBeDefined()
		}
	})
})

describe('the wall of faces', () => {
	it('hangs each on its people’s wall, none over another, and finds it again where it hangs', () => {
		for (const trophy of TROPHIES) {
			const at = hangs(trophy)
			for (const [x, y] of [
				[at.x + 3, at.y + 3],
				[at.x + at.size / 2, at.y + at.size / 2],
				[at.x + at.size - 3, at.y + at.size - 3]
			])
				expect(faceAt(trophy.people as TrophyLand, x, y)).toBe(trophy)
		}
	})

	it('hangs the heroes larger than the others', () => {
		for (const people of TROPHY_PEOPLES) {
			const own = TROPHIES.filter((each) => each.people === people)
			const others = Math.max(...own.filter((each) => !each.hero).map((each) => hangs(each).size))
			for (const hero of own.filter((each) => each.hero)) expect(hangs(hero).size).toBeGreaterThan(others * 1.3)
		}
	})

	it('has the five peoples’ names over them, and nobody’s face there or between two frames', () => {
		const first = hangs(TROPHIES[0])
		const found = new Set(Array.from({ length: 200 }, (_, index) => peopleAt(50 + index * 7, 80)).filter(Boolean))
		expect([...found]).toEqual([...TROPHY_PEOPLES])
		expect(peopleAt(first.x + 5, first.y + 5)).toBeUndefined()
		expect(faceAt('brinehold', first.x + 5, 80)).toBeUndefined()
		expect(faceAt('brinehold', first.x - 12, first.y + 40)).toBeUndefined()
	})
})

describe('the room each of them takes', () => {
	it('is measured of every one', () => {
		expect(Object.keys(SHAPES).sort()).toEqual(TROPHIES.map((each) => each.id).sort())
		for (const { id, height } of TROPHIES) {
			expect(SHAPES[id].top, id).toBeGreaterThan(height * 0.6)
			expect(Math.abs(SHAPES[id].drop), id).toBeLessThan(height * 0.4)
		}
	})

	it('is kept out of by the camera, from every side and at every height, however it is pushed in', () => {
		for (const { id } of TROPHIES) {
			const [shape, hull] = [SHAPES[id], new Hull(SHAPES[id])]
			for (let turn = 0; turn < Math.PI * 2; turn += 0.37)
				for (let height = -0.2; height < shape.top + 0.4; height += 0.23)
					for (const near of [0, 0.3, 0.9, 1.8]) {
						const back = { x: Math.sin(turn), z: Math.cos(turn) }
						const more = hull.backOff({ x: back.x * near, z: back.z * near, height }, back, 0, 0.3)
						const [x, z] = [back.x * near + back.x * more, back.z * near + back.z * more]
						const off = Math.hypot(x, z)
						expect(more).toBeLessThan(14)
						expect(off, `${id} at ${turn}, ${height}`).toBeGreaterThanOrEqual(hull.least(Math.atan2(x, z), height, off, 0.3) - 1e-6)
					}
		}
	})
})

describe('how each of them stands to be looked at', () => {
	it('is held at a moment of a clip it has, and strikes with one it has', () => {
		for (const trophy of TROPHIES) {
			const clips = person(trophy.id as Folk).clips
			expect(clips[trophy.pose.clip], `${trophy.id}: ${trophy.pose.clip}`).toBeDefined()
			expect(trophy.pose.at).toBeGreaterThan(0)
			expect(trophy.pose.at).toBeLessThan(clips[trophy.pose.clip].seconds)
			for (const strike of trophy.strikes) expect(clips[strike], `${trophy.id}: ${strike}`).toBeDefined()
		}
	})

	it('has its sheet beyond the reach of what it holds, and all of the sheet and itself in the picture', () => {
		for (const trophy of TROPHIES) {
			const { reach, top, fore } = SHAPES[trophy.id]
			const room = roomFor(trophy.height, reach, top, fore)
			// (nothing of it cut off at the top: all of it, with what it holds up, is inside the picture's height)
			expect(room.fills, `${trophy.id} with its top at ${top}`).toBeLessThanOrEqual(0.95 + 1e-6)
			expect(room.gap, `${trophy.id} reaches ${reach}`).toBeGreaterThanOrEqual(reach - 1e-6)
			expect(room.sheetAt + room.sheetWide / 2).toBeLessThan(room.edge)
			// (its own half width, a third of its height, is inside the picture's right edge)
			const half = room.edge - room.middle
			expect(half - room.middle).toBeGreaterThan(trophy.height * 0.3)
		}
	})

	it('calls the heroes by their own names where they have one', () => {
		const called = Object.fromEntries(TROPHIES.filter((each) => each.called).map((each) => [each.id, each.called]))
		expect(called).toMatchObject({ tidesworn: 'Orsen', krakenbride: 'Vaela', stormshepherd: 'Torrun', palewing: 'Sylie' })
		for (const trophy of TROPHIES) if (!trophy.hero) expect(trophy.called, trophy.id).toBeUndefined()
	})
})
