/** II.6 The Hill Moot, tested with no page: four chiefs sworn and Brannoc faced, the duel lost and still sworn, Vesk */
import type { World } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import { CLANS, mootCarry, mootMission, MOOT_NAMES, swornCount } from '../src/game/missions/b2/moot'
import { mootState } from '../src/game/systems/duel'
import { treated } from '../src/game/units/heroes'
import { CINE, OBJ } from '../src/ids'
import { mapNamed } from '../src/maps'
import { chose, ended, mission, play, problemsOf, status } from './mission'

const MAP = 'b2-06-moot'
let world: World
afterEach(() => world?.dispose())

const middleOf = (name: string) => {
	const shape = world.map.regions.find((each) => each.name === name)!.shape as { x: number; z: number }
	return { x: shape.x, z: shape.z }
}
const edrinTo = (name: string) => {
	world.place(world.named('edrin')!, middleOf(name))
	play(world, 1)
}

/** Moss's sick, every one dressed by Edrin */
function mossSworn() {
	edrinTo('campMoss')
	play(world, 10)
	const edrin = world.named('edrin')!
	for (const patient of world.state(mootState).sick) world.events.emit(treated, { healer: edrin.id, patient, hostile: false })
	play(world, 6)
}

/** Tomas in the ring, and the duel to its end: Rook beaten, or Tomas */
function theDuel(tomasWins: boolean) {
	world.place(world.named('tomas')!, middleOf('ring'))
	play(world, 1)
	ended(world, CINE['b2.moot.duel'])
	play(world, 0.5)
	const [tomas, rook] = [world.named('tomas')!, world.named('rook')!]
	const [winner, loser] = tomasWins ? [tomas, rook] : [rook, tomas]
	world.damage(loser, loser.maxHealth, winner, { damageType: 'true' })
	play(world, 12)
}

/** Vesk's price: promised, or not */
function vesk(promise: boolean) {
	edrinTo('campVesk')
	play(world, 6)
	chose(world, CINE['b2.moot.vesk'], 'vesk', promise ? 'promise' : 'refuse')
	ended(world, CINE['b2.moot.vesk'])
	play(world, 4)
}

describe('II.6 The Hill Moot', () => {
	it('is a map with every name the mission reads, and no problem', () => {
		const map = mapNamed(MAP)
		const names = new Set([
			...map.objects.flatMap((each) => (each.name ? [each.name] : [])),
			...map.points.map((each) => each.name),
			...map.regions.map((each) => each.name),
			...map.paths.map((each) => each.name)
		])
		for (const name of MOOT_NAMES) expect(names.has(name), name).toBe(true)
		expect(problemsOf(MAP)).toEqual([])
	})

	it('is won with four chiefs sworn and Brannoc faced; who swore, the words, the duel and Vesk’s promise carried', async () => {
		world = await mission(MAP)
		ended(world, CINE['b2.moot.intro'])
		play(world, 8)
		expect(swornCount(world)).toBe(1)
		mossSworn()
		theDuel(true)
		vesk(true)
		expect(swornCount(world)).toBe(4)
		edrinTo('tor')
		play(world, 2)
		chose(world, CINE['b2.moot.brannoc'], 'words', 'dead')
		ended(world, CINE['b2.moot.brannoc'])
		play(world, 14)
		ended(world, CINE['b2.moot.outro'])
		play(world, 1)
		for (const id of [OBJ['warden.b2.moot.chiefs'], OBJ['warden.b2.moot.redhand']]) expect(status(world, id), id).toBe('done')
		expect(mootCarry(world)).toEqual({
			moot: CLANS.harrow | CLANS.moss | CLANS.tallow | CLANS.vesk,
			mootWords: 'dead',
			duel: 'won',
			veskPromise: true
		})
	}, 120_000)

	it('swears Tallow all the same when the duel is lost, by Edrin’s speech', async () => {
		world = await mission(MAP)
		ended(world, CINE['b2.moot.intro'])
		play(world, 8)
		theDuel(false)
		expect(world.state(mootMission).duel).toBe('lost')
		expect(world.state(mootMission).sworn & CLANS.tallow).toBe(CLANS.tallow)
	}, 60_000)

	it('leaves Vesk waiting when the iron is not promised', async () => {
		world = await mission(MAP)
		ended(world, CINE['b2.moot.intro'])
		play(world, 8)
		vesk(false)
		expect(world.state(mootMission).sworn & CLANS.vesk).toBe(0)
		expect(mootCarry(world).veskPromise).toBe(false)
	}, 60_000)
})
