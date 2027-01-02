/** What is called out in a match of The Red Centuries: what the rules keep of a death, the words made of it, and one after the other */
import { run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import type { News } from '../src/centuries/deaths'
import { hourOf, objectivesOf } from '../src/centuries/look/hours'
import { advance, emptyQueue, enqueue, type Title, titlesOf } from '../src/centuries/look/titles'
import { SIDES } from '../src/centuries/numbers'
import { type MatchTold, report } from '../src/centuries/report'
import { match, meet, THEM, US } from './centuriesMatch'

const ALLY = SIDES.sworn.seats[1]
const told = (news: News[] = [], more: Partial<MatchTold> = {}) =>
	({
		time: 100,
		kills: { sworn: 0, forsworn: 0 },
		towers: { sworn: 0, forsworn: 0 },
		heroes: [
			{ player: US, side: 'sworn' },
			{ player: ALLY, side: 'sworn' },
			{ player: THEM, side: 'forsworn' }
		],
		next: { what: 'night', in: 10 },
		bones: { sworn: [], forsworn: [] },
		news,
		...more
	}) as unknown as MatchTold
const us = { type: 'tidesworn', player: US }
const ally = { type: 'aldrec', player: ALLY }
const them = { type: 'skyquiver', player: THEM }
const said = (news: Partial<News>) =>
	titlesOf(told(), told([{ id: 1, at: 99, victim: them, killer: us, ...news }]), US, ({ type }) => type).map(({ text, under, tone }) => [
		text,
		under,
		tone
	])

describe('what is called out', () => {
	it('says who fell, from where the player stands', () => {
		expect(said({})).toEqual([['You have slain an enemy', undefined, 'ours']])
		expect(said({ killer: ally })).toEqual([['An enemy has been slain', undefined, 'ours']])
		expect(said({ killer: them, victim: ally })).toEqual([['An ally has been slain', undefined, 'theirs']])
		expect(said({ killer: them, victim: us })).toEqual([['You have been slain', undefined, 'theirs']])
	})
	it('has a name for what was special about it, the rest under it', () => {
		expect(said({ first: true })[0][0]).toBe('First blood')
		expect([2, 3, 4, 5].map((row) => said({ row })[0][0])).toEqual(['Double kill', 'Triple kill', 'Quadra kill', 'Penta kill'])
		expect(said({ revenge: true })[0][0]).toBe('Revenge')
		expect(said({ ended: 4, gold: 300 })).toEqual([['Shut down', '+300 gold', 'ours']])
		expect(said({ row: 2, ended: 4, gold: 300, revenge: true })).toEqual([['Double kill', 'Revenge · Shut down +300 gold', 'ours']])
		expect(said({ streak: 3 })[0][1]).toBe('You are on a killing spree')
		expect(said({ killer: ally, streak: 7 })[0][1]).toBe('aldrec is godlike')
		expect(said({ ace: true }).map(([text]) => text)).toEqual(['You have slain an enemy', 'Ace'])
	})
	it('says what came down and whose the objectives are', () => {
		const keeper = { type: 'x', player: SIDES.forsworn.keeper }
		expect(said({ victim: keeper, what: 'tower' })[0]).toEqual(['Enemy tower destroyed', undefined, 'ours'])
		expect(said({ victim: { type: 'x', player: SIDES.sworn.keeper }, killer: them, what: 'gatehouse' })[0][0]).toBe('Your gatehouse is destroyed')
		const taken = titlesOf(told(), told([], { bones: { sworn: [], forsworn: ['salt'] } }), US, String)
		expect(taken.map(({ text, tone }) => [text, tone])).toEqual([['They have the Salt Bone', 'theirs']])
		expect(titlesOf(told(), told(), US, String)).toEqual([])
	})
	it('shows one after the other, shorter while others wait, and lets go of the least when there are too many', () => {
		const title = (id: string, weight: Title['weight'] = 2): Title => ({ id, text: id, tone: 'plain', weight })
		let queue = advance(enqueue(emptyQueue(), [title('a'), title('b')]), 10)
		expect(queue.shown?.id).toBe('a')
		expect(advance(queue, 11)).toBe(queue)
		queue = advance(queue, 11.6)
		expect(queue.shown?.id).toBe('b')
		expect(advance(queue, 13.5)).toBe(queue)
		expect(advance(queue, 14.5).shown).toBeUndefined()
		const many = enqueue(emptyQueue(), [title('1'), title('2', 1), title('3', 3), title('4'), title('5')])
		expect(many.waiting.map(({ id }) => id)).toEqual(['1', '3', '4', '5'])
	})
})

describe('what the rules keep of a death', () => {
	it('knows the first blood, two in a row, a revenge and the whole side down', async () => {
		const { world, us, them } = await match()
		meet(world, us, them, 3)
		world.kill(us, them)
		const news = () => report(world, US).match.news.at(-1)!
		expect(news()).toMatchObject({ first: true, killer: { player: THEM } })
		expect(news().row).toBeUndefined()
		run(world, 90, () => us.alive)
		world.kill(them, us)
		expect(news()).toMatchObject({ revenge: true, victim: { player: THEM } })
		expect(news().first).toBeUndefined()
		world.dispose()
	})
	it('says no number of the other side’s that they would not be told', async () => {
		const { world } = await match()
		const { heroes } = report(world, US).match
		expect(heroes.find(({ player }) => player === US)).toHaveProperty('gold')
		expect(heroes.find(({ player }) => player === THEM)).not.toHaveProperty('gold')
		world.dispose()
	})
})

describe('what comes next', () => {
	it('counts down to every objective, the soonest first', () => {
		const at = (time: number) => objectivesOf(told([], { time }), 'sworn', 88).map(({ id, in: left }) => [id, left])
		expect(at(0)).toEqual([
			['march', 240],
			['bone', 360],
			['gaol', 620],
			['door', 1560]
		])
		expect(at(350)[0]).toEqual(['bone', 10])
	})
	it('knows day from night', () => {
		expect(hourOf(10)).toMatchObject({ night: false, in: 230 })
		expect(hourOf(300)).toMatchObject({ night: true, in: 60 })
		expect(hourOf(2000).in).toBeUndefined()
	})
})
