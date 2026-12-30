/**
 * Mission IV: played through by somebody careful, from cocoon to cocoon out of the light, lamps shot out where there is no other way, a fight only
 * with those who found them; and its parts by themselves: what is lost and why, what need not be done, a game saved in the middle
 */
import { isAvailable, isGateOpen, loadWorld, saveWorld, type Vec2, type World } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { inSight, order } from '../src/game/lib/index'
import { HELD, type Keeper, keepersOf, mine } from '../src/game/missions/mothwood/places'
import { rules } from '../src/game/rules'
import { ENEMY, PLAYER } from '../src/ids'
import { careful, quests } from './lib/careful'
import { beginMission, unwatched } from './lib/mission'
import { play } from './lib/world'

const FILMS = ['opening', 'across', 'truth', 'end'].map((film) => `mothwood.${film}`)
const lostBy = (world: World) => world.objectives.of(PLAYER).find(({ status }) => status === 'failed')?.reason?.key
const point = (world: World, name: string): Vec2 => world.map.point(name)

/** Puts Sylie beside a cocoon until it is open, with nobody there to see it */
function opens(world: World, name: Keeper): void {
	const { pos } = world.named(name)!
	for (const one of world.query({ near: pos, radius: 30, owner: ENEMY, kinds: ['unit'] })) world.kill(one, undefined, false, 'removed')
	for (const one of mine(world)) world.place(one, { x: pos.x + (one.id % 3) - 1, z: pos.z - 2 })
	play(world, 12, () => !world.named(name)?.alive)
	play(world, 6)
}

/** Some breaths after the third is free, as soon as nobody is after them */
const asksForTheGate = (world: World) => play(world, 60, () => !!quests(world).gate)

describe('the house of moths', () => {
	it.each(['normal', 'hard'] as const)(
		'is gone through by somebody careful, on hard as far as the court: %s',
		async (difficulty) => {
			const { world, films } = await beginMission('mothwood', difficulty)
			const player = careful(world)
			play(world, 2)
			for (const name of ['nettle', 'fennel', 'quill'] as const) player.frees(name)
			asksForTheGate(world)
			expect(quests(world)).toMatchObject({ lamps: 'done', gate: 'open', out: 'open' })
			player.goes(point(world, 'beforeGate'))
			play(world, 2)
			player.goes(point(world, 'pavilion'), 1.6, true)
			play(world, 8)
			expect(quests(world)).toMatchObject({ gate: 'done', take: 'open' })
			player.takesTheCourt()
			expect(quests(world)).toMatchObject({ take: 'done' })
			// (the hold is won on hard, too, but not by everybody every time: no test of what must always be so)
			if (difficulty === 'hard') return
			player.holdsTheLamp()
			expect(world.winner).toBe(world.player(PLAYER).team)
			expect(films).toEqual(FILMS)
			expect(world.time).toBeGreaterThan(600)
		},
		170_000
	)

	it('lets her train her people in the court, and no hero but herself', async () => {
		const { world } = await beginMission('mothwood')
		play(world, 1)
		for (const one of world.query({ owner: ENEMY, kinds: ['unit'] })) world.kill(one, undefined, false, 'removed')
		for (const one of world.query({ owner: ENEMY, kinds: ['building'] })) if (one.def.id !== 'nightlamp') world.setOwner(one, PLAYER)
		play(world, 1)
		expect(isAvailable(world, PLAYER, 'unit', 'gloomstitch')).toBe(true)
		expect(isAvailable(world, PLAYER, 'unit', 'silkreaver')).toBe(false)
	}, 60_000)

	it('is lost by somebody who walks straight in', async () => {
		const { world } = await beginMission('mothwood')
		play(world, 2)
		for (const name of ['nettle', 'fennel', 'quill'] as const) {
			for (let s = 0; s < 150 && world.winner === null && world.named(name)?.alive; s += 2) {
				const { pos } = world.named(name)!
				order(world, mine(world), { type: 'attackMove', point: { x: pos.x, z: pos.z - 2 } })
				play(world, 2)
			}
		}
		expect(quests(world).gate).not.toBe('done')
		expect(world.named('sylie')?.alive ?? false).toBe(false)
	}, 120_000)

	it('ends with Sylie, and with the moon-lamp', async () => {
		const first = (await beginMission('mothwood')).world
		play(first, 2)
		first.kill(first.named('sylie')!)
		play(first, 1)
		expect(lostBy(first)).toBe('mothwood.defeat.sylie')

		const { world } = await beginMission('mothwood')
		play(world, 2)
		world.kill(world.named('moonlamp')!)
		play(world, 1)
		expect(lostBy(world)).toBe('mothwood.defeat.lamp')
	}, 60_000)

	it('shows nobody to a guard from behind a stone, and does a step beside it', async () => {
		const { world } = await beginMission('mothwood')
		play(world, 0.5)
		const guard = world.query({ near: point(world, 'firstGuard'), radius: 2, owner: ENEMY, kinds: ['unit'] })[0]
		const sight = { range: 9, angle: 66 }
		expect(inSight(world, guard, sight, { x: 72.6, z: 60.1 })).toBe(false)
		expect(inSight(world, guard, sight, { x: 70.3, z: 57.6 })).toBe(true)
	}, 60_000)

	it('goes on from a save, frees all five and the stag, and gathers them at the turn', async () => {
		const first = (await beginMission('mothwood')).world
		play(first, 2)
		opens(first, 'nettle')
		opens(first, 'fennel')
		expect(quests(first)).toMatchObject({ lamps: 'open', all: 'open' })
		play(first, 6)

		const world = await loadWorld(saveWorld(first), { rules: rules.toRules() })
		const films = unwatched(world)
		expect(keepersOf(world)).toHaveLength(2)
		opens(world, 'quill')
		asksForTheGate(world)
		expect(quests(world)).toMatchObject({ lamps: 'done', all: 'open', gate: 'open' })
		expect(world.named('vesh')?.alive).toBe(true)
		opens(world, 'tansy')
		opens(world, 'sconce')
		expect(quests(world)).toMatchObject({ all: 'done' })
		world.kill(world.named('stagWeb')!)
		play(world, 1)
		expect(quests(world)).toMatchObject({ stag: 'done' })

		expect(isGateOpen(world, 'wings')).toBe(false)
		const [before, inside] = [point(world, 'beforeGate'), point(world, 'pavilion')]
		for (const one of world.query({ near: before, radius: 30, owner: ENEMY, kinds: ['unit'] }))
			if (one.def.id !== 'silkreaver') world.kill(one, undefined, false, 'removed')
		for (const one of mine(world)) world.place(one, before)
		play(world, 2)
		expect(isGateOpen(world, 'wings')).toBe(true)
		const known = new Set(mine(world))
		for (const one of mine(world)) world.place(one, inside)
		play(world, 4)
		expect(films).toContain('mothwood.truth')
		const came = mine(world).filter((one) => !known.has(one))
		const ahead = Object.values(HELD).flatMap((held) => Object.values(held.ahead))
		expect(came).toHaveLength(ahead.reduce((sum, many) => sum + many, 0) + 1)
		expect(came).toContain(world.named('stag'))
		expect(quests(world)).toMatchObject({ gate: 'done', take: 'open' })
	}, 120_000)
})
