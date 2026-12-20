/**
 * Attacking one's own side when told to (features-plan E1): never by itself, and only what the game's rule allows, as
 * a deny of one's own minion below half health
 */
import { entityDied } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	createWorld,
	decodeSave,
	denying,
	encodeSave,
	type Rules,
	lastHitsOf,
	loadWorld,
	mayDeny,
	saveWorld,
	lastHitsPack,
	type World,
	heroOf
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, order, run } from '@v12-engine/engine/testing'

async function world(game: Rules = { ...fixtureGame(), hooks: [...(fixtureGame().hooks ?? []), ...denying()] }): Promise<World> {
	return createWorld({
		terrain: flatTerrain(48),
		rules: game,
		seed: 5,
		players: [
			{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: 1, name: 'Blue', team: 1, color: [0, 0, 1] },
			{ id: 2, name: 'Blue too', team: 1, color: [0, 0.5, 1] },
			{ id: 3, name: 'Red', team: 2, color: [1, 0, 0] }
		]
	})
}

describe('attacking one’s own side (E1)', () => {
	it('is refused while the one attacked is healthy: told to, the units attack-move there instead', async () => {
		const w = await world()
		const hero = w.spawn('hero', 1, { x: 20, z: 20 })
		const minion = w.spawn('soldier', 1, { x: 22, z: 20 })
		w.issue({ type: 'attack', player: 1, entities: [hero.id], point: minion.pos, target: minion.id })
		w.step()
		expect(hero.orders[0]?.type).toBe('attackMove')
		run(w, 2)
		expect(minion.health).toBe(minion.maxHealth)
	})

	it('is a deny of one’s own, or an ally’s, below half health, when told to', async () => {
		const w = await world()
		const hero = w.spawn('hero', 1, { x: 20, z: 20 })
		const own = w.spawn('soldier', 1, { x: 22, z: 20 })
		const allys = w.spawn('soldier', 2, { x: 20, z: 22 })
		own.health = own.maxHealth * 0.15
		allys.health = allys.maxHealth * 0.15
		expect(mayDeny(w, hero, own)).toBe(true)
		w.issue({ type: 'attack', player: 1, entities: [hero.id], point: own.pos, target: own.id })
		w.step()
		expect(hero.orders[0]).toMatchObject({ type: 'attack', init: { target: own.id } })
		run(w, 6, () => !own.alive)
		expect(own.alive).toBe(false)
		w.issue({ type: 'attack', player: 1, entities: [hero.id], point: allys.pos, target: allys.id })
		run(w, 6, () => !allys.alive)
		expect(allys.alive).toBe(false)
	})

	it('is never done by a unit by itself: not picked, not fought back at', async () => {
		const w = await world()
		const hurt = w.spawn('soldier', 1, { x: 20, z: 20 })
		hurt.health = hurt.maxHealth * 0.2
		const others = [0, 1, 2].map((i) => w.spawn('soldier', 1, { x: 21 + i, z: 21 }))
		order(w, others, { type: 'hold' })
		run(w, 3)
		expect(hurt.health).toBe(hurt.maxHealth * 0.2)
		// struck by one of its own side, told to: it does not strike back
		w.issue({ type: 'attack', player: 1, entities: [others[0].id], point: hurt.pos, target: hurt.id })
		const before = others[0].health
		run(w, 1.5)
		expect(others[0].health).toBe(before)
	})

	it('is the game’s to say: what may be denied, and from how low', async () => {
		const w = await world({
			...fixtureGame(),
			hooks: [...denying({ below: 0.9, denies: (_world, _attacker, target) => target.def.id === 'supply' })]
		})
		const hero = w.spawn('hero', 1, { x: 20, z: 20 })
		const supply = w.spawn('supply', 1, { x: 24, z: 20 })
		const minion = w.spawn('soldier', 1, { x: 20, z: 23 })
		supply.health = supply.maxHealth * 0.8
		minion.health = minion.maxHealth * 0.3
		expect(mayDeny(w, hero, supply, { below: 0.9, denies: (_world, _attacker, target) => target.def.id === 'supply' })).toBe(true)
		w.issue({ type: 'attack', player: 1, entities: [hero.id], point: minion.pos, target: minion.id })
		w.step()
		expect(hero.orders[0]?.type).toBe('attackMove')
		w.issue({ type: 'attack', player: 1, entities: [hero.id], point: supply.pos, target: supply.id })
		w.step()
		expect(hero.orders[0]).toMatchObject({ type: 'attack', init: { target: supply.id } })
		// a game with no deny rule: nothing of one's own side, whatever its health
		const plain = await world(fixtureGame())
		const p = plain.spawn('hero', 1, { x: 20, z: 20 })
		const m = plain.spawn('soldier', 1, { x: 22, z: 20 })
		m.health = 1
		plain.issue({ type: 'attack', player: 1, entities: [p.id], point: m.pos, target: m.id })
		plain.step()
		expect(p.orders[0]?.type).toBe('attackMove')
	})
})

describe('last hits and denies (E2)', () => {
	const fixture = fixtureGame()
	const game = { ...fixture, packs: [...fixture.packs!, lastHitsPack()] }
	/** A hero of each side by a minion of blue's, and the bounty and experience each side has to begin with */
	async function scene() {
		const w = await world(game)
		const blue = w.spawn('hero', 1, { x: 20, z: 20 })
		const red = w.spawn('hero', 3, { x: 22, z: 23 })
		const minion = w.spawn('soldier', 1, { x: 22, z: 20 })
		order(w, [blue, red, minion], { type: 'hold' })
		// a look around first: what each side sees
		run(w, 0.2)
		return { w, blue, red, minion }
	}

	it('a deny counts for whoever denied, gives no bounty, and only half the experience to the enemy heroes near', async () => {
		const { w, blue, red, minion } = await scene()
		const deaths: (string | undefined)[] = []
		w.events.on(entityDied, ({ how }) => deaths.push(how))
		const gold = w.player(1).resources.gold ?? 0
		const redGold = w.player(3).resources.gold ?? 0
		const xp = heroOf(red)!.xp
		minion.health = 5
		w.issue({ type: 'attack', player: 1, entities: [blue.id], point: minion.pos, target: minion.id })
		run(w, 4, () => !minion.alive)
		expect(minion.alive).toBe(false)
		expect(lastHitsOf(w, 1)).toEqual({ lastHits: 0, denies: 1 })
		expect(deaths).toContain('denied')
		expect(w.player(1).resources.gold ?? 0).toBe(gold)
		expect(w.player(3).resources.gold ?? 0).toBe(redGold)
		const worth = w.registry.unit('soldier').xp ?? w.settings.heroes.killXp(w, minion)
		expect(heroOf(red)!.xp - xp).toBeCloseTo(worth / 2, 3)
	})

	it('a last hit on the enemy’s counts, and gives its bounty and all its experience as ever', async () => {
		const { w, red, blue, minion } = await scene()
		const xp = heroOf(red)!.xp
		minion.health = 5
		w.issue({ type: 'attack', player: 3, entities: [red.id], point: minion.pos, target: minion.id })
		let killer: number | undefined
		w.events.on(entityDied, (death) => {
			if (death.entity === minion) killer = death.killer?.id
		})
		run(w, 4, () => !minion.alive)
		expect([minion.alive, killer, red.id, blue.id]).toEqual([false, red.id, red.id, blue.id])
		expect(lastHitsOf(w, 3)).toEqual({ lastHits: 1, denies: 0 })
		const worth = w.registry.unit('soldier').xp ?? w.settings.heroes.killXp(w, minion)
		expect(heroOf(red)!.xp - xp).toBeCloseTo(worth, 3)
		// and through a save
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(w))), { rules: game })
		expect(lastHitsOf(loaded, 3)).toEqual({ lastHits: 1, denies: 0 })
		loaded.dispose()
	})

	it('is a game’s to say: what counts, how much experience a deny leaves, or no denying at all', async () => {
		const only = { ...fixture, packs: [...fixture.packs!, lastHitsPack({ deny: false, experience: 0 })] }
		const w = await world(only)
		const blue = w.spawn('hero', 1, { x: 20, z: 20 })
		const minion = w.spawn('soldier', 1, { x: 22, z: 20 })
		minion.health = 5
		w.issue({ type: 'attack', player: 1, entities: [blue.id], point: minion.pos, target: minion.id })
		w.step()
		expect(blue.orders[0]?.type).toBe('attackMove')
		// a death the rules count, by whatever killed it
		w.kill(minion, blue)
		expect(lastHitsOf(w, 1)).toEqual({ lastHits: 0, denies: 1 })
	})
})
