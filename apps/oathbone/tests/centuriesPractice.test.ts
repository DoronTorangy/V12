/** The practice field: what its player asks for they get, and nobody gets it in a match */
import {
	createWorldFromMap,
	fighting,
	hasBuff,
	heroOf,
	heroState,
	inventorySlots,
	LocalSession,
	type PlayerCommand,
	type World
} from '@v12-engine/engine'
import { cheatCommand, giveCommand } from '@v12-engine/engine/debug'
import { order, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { HERO_IDS } from '../src/centuries/heroes/index'
import { tithefield } from '../src/centuries/maps/tithefield'
import { begin, heroOfPlayer } from '../src/centuries/match'
import { CLOCK, LAST_LEVEL, SIDES } from '../src/centuries/numbers'
import {
	asCommand,
	beginPractice,
	clearCommand,
	DUMMY,
	dummyCommand,
	goCommand,
	guestCommand,
	practiceTold,
	wavesCommand,
	wholeCommand
} from '../src/centuries/practice'
import { game } from './centuriesMatch'

const ME = SIDES.sworn.seats[2]
async function field(practice = true) {
	const world = await createWorldFromMap({ map: tithefield(), rules: game, seed: 5, creeps: true })
	if (practice) beginPractice(world, ME, { hero: 'duskregent', vow: 'rc.mend' })
	else begin(world)
	const session = new LocalSession(world, ME)
	const ask = (command: PlayerCommand) => {
		session.send(command)
		run(world, 0.2)
	}
	run(world, 0.1)
	return { world, ask, me: () => heroOfPlayer(world, ME)!, told: () => practiceTold(world, ME)! }
}
const heroes = (world: World) => [...world.index.with(heroState)].filter((one) => one.def.hero)
const dummies = (world: World) => [...world.units.values()].filter((one) => one.alive && one.def.id === DUMMY)
const levels = (world: World) =>
	heroOfPlayer(world, ME)!.def.hero!.learns!.map((id) => heroOfPlayer(world, ME)!.abilities.find((one) => one.id === id)?.level ?? 0)

describe('the practice field', () => {
	it('has nobody on it but its player, with everything to be tried, and no minions', async () => {
		const { world, me } = await field()
		expect(heroes(world)).toHaveLength(1)
		expect(me().def.id).toBe('duskregent')
		expect(Math.min(...levels(world))).toBeGreaterThan(0)
		run(world, CLOCK.firstWave + 3)
		expect([...world.units.values()].some((one) => one.def.tags?.includes('minion'))).toBe(false)
	})

	it('makes of the player every hero there is, where they stand, as far along and with what they carry', async () => {
		const { world, ask, me } = await field()
		ask(goCommand.make({ to: 'home' }))
		ask(giveCommand.make({ amount: 9000 }))
		ask(asCommand.make({ level: LAST_LEVEL }))
		ask(goCommand.make({ to: 'middle' }))
		const at = { ...me().pos }
		for (const hero of HERO_IDS) {
			ask(asCommand.make({ hero }))
			expect(heroes(world).map(({ def }) => def.id)).toEqual([hero])
			expect(heroOf(me())!.level).toBe(LAST_LEVEL)
			expect(heroOf(me())!.points).toBe(0)
			expect(me().abilities.some(({ id }) => id === 'rc.mend')).toBe(true)
			expect(Math.hypot(me().pos.x - at.x, me().pos.z - at.z)).toBeLessThan(2)
		}
		// (it is nobody's death)
		expect(world.player(ME).resources.gold).toBeGreaterThan(9000)
		ask(asCommand.make({ level: 1, vow: 'rc.slip' }))
		expect(heroOf(me())).toMatchObject({ level: 1, points: 1 })
		expect(me().abilities.some(({ id }) => id === 'rc.slip')).toBe(true)
	})

	it('keeps what was bought from one hero to the next', async () => {
		const { world, ask, me } = await field()
		const session = new LocalSession(world, ME)
		ask(giveCommand.make({ amount: 9000 }))
		const shop = [...world.entities.values()].find((one) => one.def.id === 'rc.shop' && one.owner === SIDES.sworn.keeper)!
		session.send({ type: 'buy', shop: shop.id, hero: me().id, item: 'rc.rustblade' } as PlayerCommand)
		run(world, 0.5)
		const carried = () =>
			me()
				.get(inventorySlots)!
				.flatMap((slot) => (slot ? [slot.item] : []))
		expect(carried()).toEqual(['rc.rustblade'])
		ask(asCommand.make({ hero: 'motherrend' }))
		expect(carried()).toEqual(['rc.rustblade'])
	})

	it('costs nothing once it is told to, and heals and readies', async () => {
		const { world, ask, me, told } = await field()
		const cast = () => {
			order(world, [me()], { type: 'cast', ability: 'mirrorcourt' })
			run(world, 1)
		}
		const mana = me().mana
		cast()
		const state = () => me().abilities.find(({ id }) => id === 'mirrorcourt')!
		expect(me().mana).toBeLessThan(mana)
		me().health = 10
		for (const one of me().abilities) one.cooldown = 9
		ask(wholeCommand.make({}))
		expect(me().health).toBe(me().maxHealth)
		expect(state().cooldown).toBe(0)
		for (const cheat of ['noCooldowns', 'noManaCosts', 'invulnerable'] as const) ask(cheatCommand.make({ cheat, on: true }))
		expect(told()).toMatchObject({ noCooldowns: true, noManaCosts: true, invulnerable: true })
		world.damage(me(), 200)
		expect(me().health).toBe(me().maxHealth)
	})

	it('puts up dummies that cannot be beaten, heal and go back to their place, and says what was done to them', async () => {
		const { world, ask, me, told } = await field()
		ask(goCommand.make({ to: 'middle' }))
		for (let i = 0; i < 3; i++) ask(dummyCommand.make({}))
		const [one, ...others] = dummies(world)
		expect(others).toHaveLength(2)
		const at = { ...one.pos }
		me().get(fighting)!.passive = true
		world.damage(one, 1e6, me(), { damageType: 'true' })
		run(world, 0.2)
		expect(one.alive).toBe(true)
		expect(one.health).toBe(1)
		expect(told().dealt.total).toBe(one.maxHealth - 1)
		world.place(one, { x: at.x + 2, z: at.z })
		run(world, 4)
		expect(one.health).toBe(one.maxHealth)
		expect(Math.hypot(one.pos.x - at.x, one.pos.z - at.z)).toBeLessThan(0.6)
		ask(clearCommand.make({}))
		expect(dummies(world)).toHaveLength(0)
	})

	it('calls heroes of either side, who stand there or fight, come back to their place, and go', async () => {
		const { world, ask, me } = await field()
		ask(goCommand.make({ to: 'middle' }))
		ask(guestCommand.make({ hero: 'tidesworn', side: 'foe', fights: false }))
		ask(guestCommand.make({ hero: 'stormshepherd', side: 'friend', fights: false }))
		const [friend, foe] = heroes(world)
			.filter((one) => one !== me())
			.sort((a, b) => a.owner - b.owner)
		expect([world.areEnemies(ME, foe.owner), world.areEnemies(ME, friend.owner)]).toEqual([true, false])
		const at = { ...foe.pos }
		// (the player’s own, left to themself, goes for whoever is near)
		me().get(fighting)!.passive = true
		world.damage(foe, 50, me())
		run(world, 5)
		// (nobody who stands there strikes back)
		expect(me().health).toBe(me().maxHealth)
		expect(foe.health).toBe(foe.maxHealth)
		world.kill(foe, me())
		run(world, 4)
		expect(foe.alive).toBe(true)
		expect(Math.hypot(foe.pos.x - at.x, foe.pos.z - at.z)).toBeLessThan(2)
		ask(guestCommand.make({ hero: 'skyquiver', side: 'foe', fights: true }))
		expect(heroes(world)).toHaveLength(4)
		run(world, 5)
		ask(clearCommand.make({}))
		expect(heroes(world)).toEqual([me()])
		run(world, 10)
		expect(heroes(world)).toEqual([me()])
		expect(hasBuff(me(), 'rc.straw')).toBe(false)
	})

	it('lets minions walk, and takes them off again', async () => {
		const { world, ask } = await field()
		const minions = () => [...world.units.values()].filter((one) => one.alive && one.def.tags?.includes('minion')).length
		ask(wavesCommand.make({ on: true }))
		run(world, CLOCK.firstWave + 3)
		expect(minions()).toBeGreaterThan(5)
		ask(wavesCommand.make({ on: false }))
		expect(minions()).toBe(0)
	})

	it('is refused in a match, whoever asks', async () => {
		const { world, ask, me } = await field(false)
		const [hero, gold] = [me().def.id, world.player(ME).resources.gold]
		for (const command of [
			asCommand.make({ hero: 'motherrend', level: 15 }),
			dummyCommand.make({}),
			wholeCommand.make({}),
			giveCommand.make({ amount: 500 }),
			guestCommand.make({ hero: 'tidesworn', side: 'foe', fights: false })
		])
			ask(command)
		// (nor from who may use the debug tools, as on a page being worked on)
		world.debugPlayers.add(ME)
		ask(asCommand.make({ hero: 'motherrend', level: 15 }))
		expect(me().def.id).toBe(hero)
		expect(heroOf(me())!.level).toBe(1)
		expect(world.player(ME).resources.gold).toBeLessThan(gold! + 20)
		expect(dummies(world)).toHaveLength(0)
		expect(heroes(world)).toHaveLength(10)
		expect(practiceTold(world, ME)).toBeUndefined()
	})
})
