/** The Dreadmarrow, and the dead who get up for them: who does, who does not, for how long, and what their heroes make of it */
import { applyBuff, corpses, defineHook, type Entity, type EntityId, hasBuff, loadWorld, saveWorld, type World } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { bodiesLie, DEAD, DREAD, gripOf, isUnburied, onDeadGround, raise, raiseField, setGrip, unburiedRose, withers } from '../src/index'
import { game } from '../src/trial'

let world: World
afterEach(() => world?.dispose())
const start = async () => (world = await testWorld(game, { size: 64 }))
const put = (id: string, owner: 1 | 2, x: number, z = 32) => world.spawn(id, { at: { x, z }, owner })
const still = (...units: Entity[]) => order(world, units, { type: 'hold' })
const risen = () => [...world.units.values()].filter((unit) => unit.alive && isUnburied(unit))
const lie = () => world.state(corpses)
/** Somebody dead at a place */
function fallen(id: string, x: number, z = 32, owner: 1 | 2 = 2): Entity {
	const one = put(id, owner, x, z)
	run(world, 0.1)
	world.kill(one)
	return one
}
function cast(hero: Entity, ability: string, at: { target?: number; point?: { x: number; z: number } } = {}): void {
	for (const state of hero.abilities) state.autocast = false
	run(world, 0.1)
	hero.mana = hero.maxMana
	order(world, [hero], { type: 'cast', ability, ...at })
}

describe('who falls near the Dreadmarrow', () => {
	it('lies a while, gets up as what they were, weaker, with nothing left of what they could do', async () => {
		await start()
		const hook = put('fleshhook', 1, 30)
		still(hook)
		const rose: { entity: EntityId; body: EntityId }[] = []
		world.events.on(unburiedRose, (event) => void rose.push(event))
		const priest = fallen('pearlseer', 33)
		run(world, DEAD.stirs.after - 0.6)
		expect(risen()).toHaveLength(0)
		run(world, 1.4)
		const [one] = risen()
		expect(one.def.id).toBe('pearlseer')
		expect(one.owner).toBe(1)
		expect(rose).toEqual([expect.objectContaining({ entity: one.id, body: priest.id })])
		expect(lie()).toHaveLength(0)
		// on the ground still, and nobody can touch it
		expect(hasBuff(one, 'unearthing')).toBe(true)
		run(world, DEAD.rises + 0.1)
		expect(hasBuff(one, 'unearthing')).toBe(false)
		expect(one.maxHealth).toBeLessThan(priest.maxHealth * 0.7)
		expect(one.abilities).toHaveLength(0)
		// the shell of the coast went with who it was, and nobody has to feed it
		expect(hasBuff(one, 'shelled')).toBe(false)
		expect(gripOf(world, 1).held).toBe(2)
		expect(world.player(1).supplyUsed).toBe(2)
	})

	it('stays down where nobody of theirs is, under who stands over them, burnt, or a hero; and the dead do not leave dead', async () => {
		await start()
		still(put('fleshhook', 1, 20))
		// (who is taken out of the world did not die in it)
		world.kill(put('shoalguard', 2, 22), undefined, false, 'removed')
		expect(lie()).toHaveLength(0)
		// far from them
		fallen('shoalguard', 50)
		// guarded
		fallen('shoalguard', 22, 34)
		const over = put('shoalguard', 2, 22, 35)
		world.kill(put('bonewright', 1, 20, 30))
		over.health = over.maxHealth = 1e6
		fallen('skyquiver', 18)
		const burnt = put('shoalguard', 2, 20, 36)
		run(world, 0.05)
		still(over)
		applyBuff(world, burnt, 'burning')
		world.kill(burnt)
		expect(lie().some((body) => body.id === burnt.id)).toBe(false)
		run(world, 6)
		expect(risen()).toHaveLength(0)
	})

	it('is held up only as far as the grip goes, and rots: slower for a kill, not at all on dead ground', async () => {
		await start()
		still(put('fleshhook', 1, 30))
		for (let i = 0; i < 12; i++) fallen('shoalguard', 26 + (i % 6) * 1.5, 30 + Math.floor(i / 6) * 4)
		run(world, 8)
		expect(risen()).toHaveLength(DEAD.grip.most / 2)
		const [one] = risen()
		const whole = one.health
		run(world, DEAD.rot.fed + 6)
		expect(one.health).toBeLessThan(whole * 0.9)
		run(world, 1 / DEAD.rot.part + 8)
		expect(risen()).toHaveLength(0)
		// (nothing is left of who rose once)
		expect(lie()).toHaveLength(0)
		// a kill feeds it
		const fed = raise(world, put('gustcleaver', 2, 40), 1)
		run(world, DEAD.rot.fed + 8)
		const before = fed.health
		world.kill(put('netmender', 2, 42), fed)
		expect(fed.health).toBeGreaterThan(before)
		// a Grave Furnace has the ground dead round it
		put('gravefurnace', 1, 40, 38)
		run(world, 0.1)
		const kept = fed.health
		run(world, 12)
		expect(fed.health).toBeGreaterThanOrEqual(kept)
	})

	it('does not rot where the game says that the ground is dead', async () => {
		const rules = game.toRules()
		const west = defineHook({ hook: withers, id: 'test.withers', run: (_world, event) => void (event.much = event.x < 20 ? 1 : 0) })
		world = await testWorld({ ...rules, hooks: [...rules.hooks!, west] }, { size: 64 })
		expect([onDeadGround(world, { x: 10, z: 10 }), onDeadGround(world, { x: 30, z: 10 })]).toEqual([true, false])
		const [kept, lost] = [raise(world, put('shoalguard', 2, 10), 1), raise(world, put('shoalguard', 2, 40), 1)]
		run(world, 16)
		expect(kept.health).toBe(kept.maxHealth)
		expect(lost.health).toBeLessThan(lost.maxHealth)
	})
})

describe('a mission', () => {
	it('raises whom it names, heroes too, who keep their name and do not rot', async () => {
		await start()
		const brother = world.spawn('herdfather', { at: { x: 30, z: 32 }, owner: 2, name: 'kell', facing: 1 })
		run(world, 0.1)
		const back = raise(world, brother, 1, { lasts: true })
		expect(brother.alive).toBe(false)
		expect(world.named('kell')).toBe(back)
		expect(back.facing).toBeCloseTo(1)
		run(world, 30)
		expect(back.health).toBe(back.maxHealth)
	})

	it('has a whole field get up from the middle outwards, long after it fell', async () => {
		await start()
		bodiesLie(world, 300)
		for (let i = 0; i < 30; i++) fallen(i % 2 ? 'shoalguard' : 'gustcleaver', 12 + (i % 10) * 4, 24 + Math.floor(i / 10) * 6)
		run(world, 60)
		expect(lie()).toHaveLength(30)
		expect(raiseField(world, 1, { x: 30, z: 30, radius: 40 }, { over: 4, lasts: true })).toBe(30)
		run(world, 1)
		const first = risen()
		expect(first.length).toBeGreaterThan(3)
		expect(first.length).toBeLessThan(20)
		for (const one of first) expect(Math.abs(one.pos.x - 30)).toBeLessThan(14)
		run(world, 6)
		expect(risen()).toHaveLength(30)
	})

	it('says how many may stand at once', async () => {
		await start()
		setGrip(world, 1, 100)
		still(put('fleshhook', 1, 30))
		for (let i = 0; i < 12; i++) fallen('shoalguard', 26 + (i % 6) * 1.5, 30 + Math.floor(i / 6) * 4)
		run(world, 6)
		expect(risen()).toHaveLength(12)
	})

	it('is saved with who stands and who lies', async () => {
		await start()
		still(put('fleshhook', 1, 30))
		raise(world, put('shoalguard', 2, 32), 1, { lasts: true })
		fallen('gustcleaver', 28)
		run(world, 1)
		const loaded = await loadWorld(saveWorld(world), { rules: game.toRules() })
		run(world, 6)
		const after = risen().map(({ id }) => id)
		expect(after).toHaveLength(2)
		world.dispose()
		world = loaded
		run(world, 6)
		expect(risen().map(({ id }) => id)).toEqual(after)
	})
})

describe('their units', () => {
	it('Bonewright raises who is guarded, at once', async () => {
		await start()
		const wright = put('bonewright', 1, 28)
		const guard = put('harborshell', 2, 33)
		still(wright, guard)
		fallen('shoalguard', 33)
		fallen('gustcleaver', 32, 33)
		run(world, 0.1)
		cast(wright, 'rouse')
		run(world, 1.5)
		expect(risen()).toHaveLength(2)
	})

	it('Liarmouth has one walk to it, Dreadhulk eats who might have got up, a Promisebound pays', async () => {
		await start()
		const mouth = put('liarmouth', 1, 20)
		const one = put('hawkflint', 2, 27)
		still(mouth, one)
		cast(mouth, 'whisper', { target: one.id })
		run(world, 2.5)
		expect(one.pos.x).toBeLessThan(24)
		const hulk = put('dreadhulk', 1, 44)
		still(hulk)
		fallen('shoalguard', 46)
		hulk.health = 400
		cast(hulk, 'gorge')
		run(world, 1.5)
		expect(hulk.health).toBeGreaterThan(700)
		expect(risen()).toHaveLength(0)
		expect(lie()).toHaveLength(0)
		const bound = put('promisebound', 1, 50, 50)
		cast(bound, 'duesday')
		run(world, 1)
		expect(hasBuff(bound, 'due')).toBe(true)
		run(world, 9)
		expect(bound.health).toBeCloseTo(bound.maxHealth * 0.7, -1)
	})
})

describe('their heroes', () => {
	it('Skarneth’s bargain is fair, his gate is open, and nobody is left behind', async () => {
		await start()
		const hero = put('skarneth', 1, 20)
		const [mark, victim] = [put('clawtide', 2, 26), put('dreadhulk', 1, 28)]
		still(hero)
		cast(hero, 'fairbargain', { target: mark.id })
		run(world, 0.8)
		expect(hasBuff(mark, 'bargained')).toBe(true)
		const [had, shell] = [mark.health, mark.buffs.find((buff) => buff.id === 'shelled')]
		if (shell) shell.shield = 0
		world.damage(victim, 200, mark, { damageType: 'true' })
		expect(had - mark.health).toBeCloseTo(200 * DREAD.bargain, -1)
		world.kill(mark)
		world.kill(victim)
		const friends = [put('fleshhook', 1, 21), put('fleshhook', 1, 19), put('fleshhook', 1, 20, 34)]
		still(...friends)
		cast(hero, 'opengate', { point: { x: 31, z: 32 } })
		run(world, 1.4)
		for (const one of friends) expect(Math.abs(one.pos.x - 31), one.def.id).toBeLessThan(4)
		setGrip(world, 1, 0)
		for (let i = 0; i < 5; i++) fallen('shoalguard', 18 + i * 1.5, 36)
		cast(hero, 'nobodyleft')
		run(world, 1.6)
		// (the one with the bargain too)
		expect(risen().length).toBeGreaterThanOrEqual(5)
	})

	it('Mother Rend’s children find their way out, and she has a litter', async () => {
		await start()
		const hero = put('motherrend', 1, 20)
		const mark = put('clawtide', 2, 26)
		still(hero, mark)
		cast(hero, 'withchild', { target: mark.id })
		run(world, 6.4)
		const small = () => world.find({ type: 'rendling' })
		expect(small()).toHaveLength(2)
		cast(hero, 'heartscream', { point: { x: 24, z: 32 } })
		run(world, 1)
		expect(hasBuff(mark, 'rent')).toBe(true)
		cast(hero, 'thelitter')
		run(world, 1.6)
		expect(small().length).toBeGreaterThanOrEqual(9)
		run(world, 24)
		expect(small()).toHaveLength(0)
	})

	it('Aldrec drowns one, who is his; his word has the dead march, and the living kneel', async () => {
		await start()
		const hero = put('aldrec', 1, 20)
		const mark = put('shoalguard', 2, 25)
		still(hero, mark)
		mark.health = 40
		cast(hero, 'drownedlung', { target: mark.id })
		run(world, 6.5)
		expect(risen().map((one) => one.def.id)).toEqual(['shoalguard'])
		const [dead] = risen()
		fallen('gustcleaver', 22)
		cast(hero, 'kingsword')
		run(world, 1)
		expect(hasBuff(dead, 'ordered')).toBe(true)
		expect(risen()).toHaveLength(2)
		const foes = [put('kilnback', 2, 23), put('hawkflint', 2, 24, 34)]
		cast(hero, 'knee')
		run(world, 1.3)
		for (const foe of foes) expect(hasBuff(foe, 'kneeling')).toBe(true)
	})
})
