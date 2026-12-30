import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { GameView } from '@v12-engine/client'
import { folkRules, RACES } from 'folk'
import { looks } from 'folk/view'
import { describe, expect, it } from 'vitest'
import breaking from '../src/look/breaking.json'
import { Crowding } from '../src/look/crowding'
import { HEARD } from '../src/look/ends'
import { withSounds } from '../src/look/sounds'
import { LANDS, type Field, Score } from '../src/look/score'
import { AT_WORK } from '../src/look/soundscape'

const folder = join(import.meta.dirname, '../public/sounds')
const takes = JSON.parse(readFileSync(join(folder, 'sounds.json'), 'utf8')) as Record<string, number>
const files = new Set(readdirSync(folder))
const music = new Set(readdirSync(join(folder, 'music')))

const view = withSounds({ units: { looks } } as GameView)
const sounds = view.sounds!

describe('the sounds of the game', () => {
	it('has a file for every sound it lists', () => {
		for (const [name, count] of Object.entries(takes))
			for (let take = 1; take <= count; take++) expect(files, name).toContain(count === 1 ? `${name}.mp3` : `${name}_${take}.mp3`)
	})

	it('lists every sound the view names', () => {
		const named = [
			...Object.values(sounds.types!).flatMap((of) => Object.values(of) as string[]),
			...Object.values(sounds.abilities!),
			...Object.values(sounds.strikes!),
			...Object.keys(sounds.defs!),
			...Object.values(view.hud!.sounds!),
			...[sounds.chop, sounds.work, sounds.crit, sounds.levelUp, sounds.click, sounds.error, sounds.ping, sounds.alert],
			...Object.values(HEARD),
			...Object.values(LANDS).map(({ air }) => air),
			...Object.values(AT_WORK)
		]
		expect(named.filter((name) => !name || !(name in takes))).toEqual([])
	})

	it('has a sound for whatever befalls somebody, and few of them for many at once', () => {
		const crowd = new Crowding()
		const at = { x: 10, z: 10 }
		const loud = (now: number, where = at) => crowd.small('stunned', where, 1, now)?.volume
		expect([loud(0), loud(0.1), loud(0.2), loud(0.3)]).toEqual([1, 0.7, 0.5, undefined])
		// (elsewhere on the map they are others, and a while later all is quiet again)
		expect([loud(0.3, { x: 60, z: 10 }), loud(2)]).toEqual([1, 1])
		// (and of all of them together no more than there is room for)
		const many = Array.from({ length: 60 }, (_, i) => crowd.small(`sound-${i}`, at, 1, 5)).filter((one) => one)
		expect(many.length).toBeLessThan(30)
		crowd.great(at, 1, 10)
		expect(loud(12)).toBeLessThan(0.5)
		expect(loud(20)).toBe(1)

		const entity = { isUnit: true, pos: at, def: { id: 'shoalguard', race: 'brinehold' }, state: { buffs: [] } }
		const heard = (event: object) => {
			const said = withSounds({ units: { looks } } as GameView).sounds!.soundFor!(event as never, { entity, state: {}, cinematic: false } as never)
			return typeof said === 'object' && said ? said.sound : said
		}
		const buffs = folkRules.buffs!.map((buff) => buff.id)
		const names = [
			...buffs.flatMap((buff) => [heard({ type: 'buff', id: 1, buff, on: true }), heard({ type: 'buff', id: 1, buff, on: false })]),
			...Object.keys(RACES).map((race) => `mends-${race}`),
			...['fairbargain', 'redthread'].map((ability) => heard({ type: 'damage', id: 1, amount: 9, ability, attack: false })),
			...['redthread', 'pearlmend', 'eclipse'].flatMap((ability) => [heard({ type: 'windup', ability, duration: 1, ...at })]),
			heard({ type: 'heal', id: 1, amount: 60 }),
			heard({ type: 'revived', id: 1 }),
			heard({ type: 'fx', id: 1, fx: 'gate-shuts' })
		].filter((name) => name !== undefined)
		expect(names.length).toBeGreaterThan(30)
		expect(names.filter((name) => !(name! in takes))).toEqual([])
	})

	it('has every piece of music that a land, a map or a film names', () => {
		const sources = readdirSync(join(import.meta.dirname, '../src'), { recursive: true, encoding: 'utf8' }).filter((path) =>
			/\.(ts|vgmap\.json)$/.test(path)
		)
		const named = sources.flatMap((path) => {
			const text = readFileSync(join(import.meta.dirname, '../src', path), 'utf8')
			return [...text.matchAll(/"?\bmusic"?(?:\?\.)?(?:: ?\[|\()['"]([\w-]+)['"]/g)].map((found) => found[1]!)
		})
		expect(named.length).toBeGreaterThan(30)
		const lands = Object.entries(LANDS).flatMap(([calm, { danger, battle, dead }]) => [calm, danger, battle, dead].filter((one) => one !== undefined))
		expect([...new Set([...named, ...lands])].filter((name) => !music.has(`${name}.mp3`))).toEqual([])
	})

	it('goes from the calm into danger, a fight and dead land, and back', () => {
		const score = new Score()
		const field: Field = { heat: 0, watched: false, dead: 0, playing: true }
		const after = (change: Partial<Field>, seconds = 0.5) => score.next('causeway-calm', { ...field, ...change }, seconds).track
		expect(after({})).toBe('causeway-calm')
		expect(after({ watched: true })).toBe('danger')
		expect(after({ watched: true, heat: 900 })).toBe('battle-brinehold')
		// (a pause in a fight is not its end)
		expect(after({ heat: 100 })).toBe('battle-brinehold')
		expect(after({ heat: 20 })).toBe('danger')
		expect(after({}, 20)).toBe('causeway-calm')
		expect(after({ dead: 0.7 })).toBe('rotten-brinehold')
		expect(after({ dead: 0.5 })).toBe('rotten-brinehold')
		expect(after({ dead: 0.2 })).toBe('causeway-calm')
		// (who has won hears no battle)
		expect(after({ heat: 900, playing: false })).toBe('causeway-calm')
		// a land that has nothing of its own for it stays calm
		expect(score.next('title', { ...field, watched: true, heat: 900, dead: 1 }, 1).track).toBe('title')
	})

	it('has the parts of the opening in their order', () => {
		expect(music).toContain('breaking.mp3')
		let at = 0
		for (const part of Object.values(breaking.parts)) {
			expect(music).toContain(`${part.music}.mp3`)
			expect(part.at).toBe(at)
			at += part.lasts
		}
		expect(at).toBe(breaking.seconds)
	})

	it('marks the steps of the giants, and keeps the marks there were', () => {
		const clips = (id: string) => (view.units!.looks![id]!.model as { clips: Record<string, { marks?: { name: string }[] }> }).clips
		expect(clips('clawtide').Running_A!.marks!.map((mark) => mark.name)).toEqual(['foot', 'foot'])
		expect(clips('clawtide').Melee_1H_Attack_Chop!.marks!.map((mark) => mark.name)).toContain('hit')
	})
})
