/** The prologue's timetable and its long shot: what the film counts on without anybody looking at it */
import { describe, expect, it } from 'vitest'
import { HILL, ROUND, STONE, STONE_LIES } from '../src/cinematics/prologue/places'
import {
	BEGINS_AT,
	BLACK,
	DUEL_BEGINS,
	ENDS,
	FIRST_FIGHT,
	LONG_SHOT,
	PACE,
	ROUND_TAKES,
	SNOW_BEGINS,
	TURNS,
	UNDER_BEGINS,
	WIPES
} from '../src/cinematics/prologue/times'
import { YEARS } from '../src/cinematics/prologue/years'
import { en } from '../src/words/en'
import { prologue as words } from '../src/words/prologue'

describe('the prologue', () => {
	it('has its parts in order, and is about three and a half minutes long', () => {
		const parts = [0, FIRST_FIGHT, LONG_SHOT, ...WIPES, DUEL_BEGINS, SNOW_BEGINS, UNDER_BEGINS, BLACK, ENDS]
		expect(parts).toEqual([...parts].sort((a, b) => a - b))
		expect(ENDS).toBeGreaterThan(195)
		expect(ENDS).toBeLessThan(230)
	})

	it('changes the year only while the old stone is before the lens', () => {
		for (const wipe of WIPES) {
			// where on its round the camera is then, as a compass has it from the hill
			const lies = (BEGINS_AT + (wipe - LONG_SHOT) * TURNS) % 360
			expect(lies).toBeCloseTo(STONE_LIES, 6)
		}
		expect(WIPES[1] - WIPES[0]).toBeCloseTo(ROUND_TAKES, 6)
		// the stone stands inside the camera's way round the hill, and near it
		const far = Math.hypot(STONE.x - HILL.x, STONE.z - HILL.z)
		expect(ROUND - far).toBeGreaterThan(1)
		expect(ROUND - far).toBeLessThan(4)
	})

	it('has a year for each time round, and never more people in one than a picture can carry', () => {
		expect(YEARS).toHaveLength(WIPES.length)
		for (const { many, falls, beasts = [] } of YEARS) {
			const people = many * 2 + falls * 2 + beasts.reduce((sum, [, count]) => sum + count, 0)
			expect(people).toBeLessThanOrEqual(120)
		}
		// nobody holds the hill two years running
		YEARS.slice(1).forEach((year, i) => expect(year.holds).not.toBe(YEARS[i].holds))
	})

	it('slows the world only inside itself, one span after the other', () => {
		PACE.forEach(([from, until, rate], i) => {
			expect(until).toBeGreaterThan(from)
			expect(rate).toBeGreaterThan(0)
			expect(from).toBeGreaterThanOrEqual(PACE[i - 1]?.[1] ?? 0)
		})
		expect(PACE.at(-1)![1]).toBeLessThan(SNOW_BEGINS)
	})

	it('says every line of the narrator as the script has it', () => {
		const said = Object.values(words).join(' ')
		expect(said).toBe(
			[
				'Harrowfell had room for everyone. That was never the problem.',
				'Brinehold wanted the coast. Coldforge wanted the mountains. Windhollow wanted the grass between them.',
				'Then each of us wanted the rest.',
				'Each people had found a holy bone. We swore on it that the land was ours. All of it.',
				"We fought for four hundred years. I can't tell you who started it. Nobody could.",
				'We buried our dead where they fell, and the next spring we fought on top of them.',
				'My mother is under that hill. So is her mother. So is almost everyone I ever learned to like.',
				'We thought nobody was counting.'
			].join(' ')
		)
		for (const key of Object.keys(words)) expect(en).toHaveProperty([key])
	})
})
