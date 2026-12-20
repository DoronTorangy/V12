/**
 * The trial hero (`src/game/units/trial.ts`): League's abilities on the engine's ability API, tested with no page.
 * Chainfist: the fist stops at the first enemy, drags it in, hurts it as it arrives, holds it meanwhile, and comes back.
 * Gloom Swarm: four gloomlings for 8 s that follow the golem, go for whoever hits it, and go with their time or the golem.
 * Aspect of the Lynx: the golem a lynx and back, its level, items, buffs and share of health kept, Q at Q’s level.
 * Crownfall: a leap of 7 cells at most and a blow where it lands, harder on the wounded.
 * Soulclaim: an enemy hero fallen near leaves a soul for 8 s; taken, the golem is that hero for 10 s or a kill
 */
import {
	type AbilityDef,
	applyBuff,
	canAttack,
	createItem,
	damaged,
	dashing,
	dist,
	type Entity,
	fallenHeroes,
	fighting,
	formOf,
	type Rules,
	giveItem,
	hasBuff,
	heroOf,
	learn,
	learnsOf,
	missileHit,
	morphedBack,
	setHeroLevel,
	slotsOf,
	summoned,
	summonsOf,
	type UnitTypeDef,
	validTarget,
	type World
} from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { ENEMY, PLAYER, rules, UNIT } from '../src/rules'

/** A blink, for what the fist drags: it must not get away mid-drag */
const flash: AbilityDef = { id: 'trialFlash', name: 'Flash', target: 'direction', range: 4, effects: [{ type: 'blink', distance: 4 }] }
/** What the fist is tried on: sturdy, standing still, and with a blink */
const dummy: UnitTypeDef = {
	id: 'trialDummy',
	name: 'Dummy',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 500, moveSpeed: 3 },
	sight: 8,
	abilities: [flash.id]
}
const trial: Rules = { ...rules, units: [...rules.units, dummy], abilities: [...(rules.abilities ?? []), flash] }

let world: World
afterEach(() => world?.dispose())

/** The golem at (20, 30) with Chainfist at level 1, mana full, and dummies of the enemy's east of it at `at` */
async function golemAnd(...at: number[]): Promise<{ golem: Entity; dummies: Entity[] }> {
	world = await testWorld(trial, { size: 64 })
	const golem = world.spawn(UNIT.trialSteam, PLAYER, { x: 20, z: 30 })
	setHeroLevel(world, golem, 1)
	expect(learn(world, golem, 'chainfist')).toBe(true)
	golem.mana = 1000
	const dummies = at.map((x) => world.spawn(dummy.id, ENEMY, { x: 20 + x, z: 30 }))
	world.step()
	return { golem, dummies }
}

const grab = (golem: Entity) =>
	world.issue({ type: 'cast', player: PLAYER, entities: [golem.id], ability: 'chainfist', point: { x: golem.pos.x + 9, z: golem.pos.z } })

/** Whom the fist hit, as it goes */
function hitsOf(): number[] {
	const hits: number[] = []
	world.events.on(missileHit, ({ target }) => void hits.push(target.id))
	return hits
}

describe('Chainfist', () => {
	it('stops at the first enemy: the one behind it is not touched', async () => {
		const { golem, dummies } = await golemAnd(5, 7)
		const [first, behind] = dummies
		const hits = hitsOf()
		grab(golem)
		run(world, 3)
		expect(hits).toEqual([first.id])
		expect(behind.health).toBe(behind.maxHealth)
	})

	it('drags the one it hit to the golem in 0.6 s, the damage on its arrival, not on the hit', async () => {
		const { golem, dummies } = await golemAnd(6)
		const [target] = dummies
		const hits = hitsOf()
		grab(golem)
		run(world, 2, () => hits.length > 0)
		expect(target.health).toBe(target.maxHealth)
		const took = run(world, 2, () => !target.get(dashing))
		// 0.6 s, or less: the golem steps in to fight what it drags
		expect(took).toBeGreaterThan(0.3)
		expect(took).toBeLessThan(0.7)
		expect(target.health).toBeLessThan(target.maxHealth)
		expect(target.maxHealth - target.health).toBeGreaterThan(60)
		expect(dist(target.pos, golem.pos)).toBeLessThan(golem.def.radius + target.def.radius + 0.1)
	})

	it('the fist comes back to the golem', async () => {
		const { golem } = await golemAnd()
		grab(golem)
		let farthest = 0
		let last = { ...golem.pos }
		run(world, 3, () => {
			const fist = world.missiles[0]
			if (fist) {
				farthest = Math.max(farthest, dist(fist, golem.pos))
				last = { x: fist.x, z: fist.z }
			}
			return farthest > 0 && !fist
		})
		expect(farthest).toBeGreaterThan(8)
		expect(dist(last, golem.pos)).toBeLessThan(1.5)
		expect(world.missiles).toHaveLength(0)
	})

	it('a unit dragged cannot blink away mid-drag: its blink goes off once it is let go', async () => {
		const { golem, dummies } = await golemAnd(6)
		const [target] = dummies
		const hits = hitsOf()
		grab(golem)
		run(world, 2, () => hits.length > 0)
		world.issue({ type: 'cast', player: ENEMY, entities: [target.id], ability: flash.id, point: { x: 40, z: 30 } })
		let last = { ...target.pos }
		while (target.get(dashing)?.pulled) {
			const before = { ...target.pos }
			const to = { ...golem.pos }
			world.step()
			// never more than the drag's step, and always along the line to the golem: the golem walks in to meet it and
			// steps round it as any unit does (B15), so that line is the golem's, not the line the fist flew
			expect(dist(target.pos, before)).toBeLessThan(0.5)
			const across = ((target.pos.x - before.x) * (to.z - before.z) - (target.pos.z - before.z) * (to.x - before.x)) / dist(to, before)
			expect(Math.abs(across)).toBeLessThan(0.001)
			last = { ...target.pos }
		}
		expect(dist(last, golem.pos)).toBeLessThan(golem.def.radius + target.def.radius + 0.1)
		// let go, the blink it was told goes off
		run(world, 1)
		expect(dist(target.pos, last)).toBeGreaterThan(3)
	})

	it('what the grabbed one was told waits for it to be let go, and goes on after', async () => {
		const { golem, dummies } = await golemAnd(6)
		const [target] = dummies
		order(world, [target], { type: 'move', point: { x: 40, z: 30 } })
		const hits = hitsOf()
		grab(golem)
		run(world, 2, () => hits.length > 0)
		// held: stunned, dragged west, its move east waiting
		run(world, 0.3)
		expect(hasBuff(target, 'grabbed')).toBe(true)
		expect(target.orders[0]?.type).toBe('move')
		run(world, 2, () => !target.get(dashing))
		expect(dist(target.pos, golem.pos)).toBeLessThan(golem.def.radius + target.def.radius + 0.1)
		run(world, 8)
		expect(dist(target.pos, { x: 40, z: 30 })).toBeLessThan(1.5)
	})
})

describe('Gloom Swarm', () => {
	/** The golem at (20, 30) with Gloom Swarm at level 1, a creep 5 cells east that stands there, and an archer 10 cells west */
	async function swarmed() {
		world = await testWorld({ ...rules, units: [...rules.units, archer] }, { size: 64 })
		const golem = world.spawn(UNIT.trialSteam, PLAYER, { x: 20, z: 30 })
		setHeroLevel(world, golem, 1)
		expect(learn(world, golem, 'gloomSwarm')).toBe(true)
		golem.mana = 1000
		const creep = world.spawn(UNIT.eel, ENEMY, { x: 25, z: 30 })
		const bow = world.spawn(archer.id, ENEMY, { x: 10, z: 30 })
		// they stand and wait: it is the gloomlings that are tried
		for (const standing of [creep, bow]) standing.get(fighting)!.passive = true
		world.step()
		world.issue({ type: 'cast', player: PLAYER, entities: [golem.id], ability: 'gloomSwarm', point: golem.pos })
		run(world, 0.6)
		return { golem, creep, bow, swarm: summonsOf(world, golem) }
	}
	const archer: UnitTypeDef = {
		id: 'trialArcher',
		name: 'Archer',
		kind: 'unit',
		radius: 0.4,
		stats: { health: 30, attackDamage: 8, attackSpeed: 1, attackRange: 7, moveSpeed: 3 },
		sight: 12,
		attacks: [{ damagePoint: 0.3, acquisitionRange: 9 }]
	}

	it('calls four gloomlings of the golem around it, for 8 s', async () => {
		const { golem, swarm } = await swarmed()
		expect(swarm).toHaveLength(4)
		for (const gloomling of swarm) {
			expect(gloomling.def.id).toBe(UNIT.trialGloomling)
			expect(gloomling.owner).toBe(PLAYER)
			expect(gloomling.get(summoned)).toMatchObject({ by: golem.id, follow: true, aggro: 'mastersAttacker' })
		}
		run(world, 6.5)
		expect(summonsOf(world, golem)).toHaveLength(4)
		run(world, 1.5)
		expect(summonsOf(world, golem)).toHaveLength(0)
	})

	it('go for the archer that hit the golem, over the creep that stands nearer', async () => {
		const { golem, creep, bow, swarm } = await swarmed()
		run(world, 0.5)
		for (const gloomling of swarm) expect(gloomling.get(fighting)!.autoTarget).toBe(creep.id)
		world.damage(golem, 10, bow)
		world.step()
		world.step()
		for (const gloomling of swarm) expect(gloomling.get(fighting)!.autoTarget).toBe(bow.id)
		run(world, 6, () => !bow.alive)
		expect(bow.alive).toBe(false)
	})

	it('follow the golem when they have nothing to fight', async () => {
		const { golem, creep, swarm } = await swarmed()
		world.kill(creep)
		order(world, [golem], { type: 'move', point: { x: 20, z: 50 } })
		run(world, 6.5)
		expect(golem.pos.z).toBeGreaterThan(45)
		for (const gloomling of swarm) expect(dist(gloomling.pos, golem.pos)).toBeLessThan(4)
	})

	it('die with the golem', async () => {
		const { golem, swarm } = await swarmed()
		world.kill(golem)
		run(world, 0.2)
		for (const gloomling of swarm) expect(gloomling.alive).toBe(false)
	})
})

describe('Aspect of the Lynx', () => {
	/** The golem at (20, 30), level 6, Chainfist at 3 and the aspect learned, an enemy dummy 1.5 cells east */
	async function golemAt6() {
		world = await testWorld(trial, { size: 64 })
		const golem = world.spawn(UNIT.trialSteam, PLAYER, { x: 20, z: 30 })
		setHeroLevel(world, golem, 6)
		for (let i = 0; i < 3; i++) expect(learn(world, golem, 'chainfist')).toBe(true)
		expect(learn(world, golem, 'aspectOfTheLynx')).toBe(true)
		golem.mana = golem.maxMana
		const foe = world.spawn(dummy.id, ENEMY, { x: 21.5, z: 30 })
		world.step()
		return { golem, foe }
	}
	const aspect = (golem: Entity) => world.issue({ type: 'cast', player: PLAYER, entities: [golem.id], ability: 'aspectOfTheLynx' })
	const levels = (golem: Entity) => Object.fromEntries(golem.abilities.map((state) => [state.id, state.level]))

	it('turns the golem into the lynx and back, Q at Q’s level, what the card shows the lynx’s', async () => {
		const { golem } = await golemAt6()
		const { id } = golem
		aspect(golem)
		world.step()
		expect(world.get(id)).toBe(golem)
		expect(golem.def.id).toBe(UNIT.trialLynx)
		// the card and the hero panel read the hero as it is: the lynx's name, its four, at the golem's levels slot by slot
		expect(golem.def.name).toBe('Lynx')
		// what it learns as a lynx first (learn key 3, E, is Swipe), then what it keeps of its own in the golem's order: the
		// aspect that made the form and Crownfall; the passive kept too
		expect(learnsOf(golem)).toEqual(['rend', 'pounce', 'swipe', 'aspectOfTheLynx', 'crownfall'])
		expect(levels(golem)).toEqual({ rend: 3, pounce: 0, aspectOfTheLynx: 1, crownfall: 0, swipe: 0, possess: 1 })
		run(world, 3.1)
		aspect(golem)
		world.step()
		expect(golem.def.id).toBe(UNIT.trialSteam)
		expect(learnsOf(golem)).toEqual(['chainfist', 'gloomSwarm', 'aspectOfTheLynx', 'crownfall'])
		expect(levels(golem)).toEqual({ chainfist: 3, gloomSwarm: 0, aspectOfTheLynx: 1, crownfall: 0, possess: 1 })
	})

	it('keeps its level, its items, its buffs and its share of health, there and back', async () => {
		const { golem } = await golemAt6()
		const { level, xp } = heroOf(golem)!
		const pot = createItem(world, 'hearthPot')
		expect(giveItem(world, golem, pot)).toBe(true)
		applyBuff(world, golem, 'shieldwall')
		golem.health = golem.maxHealth * 0.4
		const golemMax = golem.maxHealth
		aspect(golem)
		world.step()
		expect(golem.maxHealth).not.toBe(golemMax)
		expect(golem.health / golem.maxHealth).toBeCloseTo(0.4, 2)
		expect(heroOf(golem)).toMatchObject({ level, xp })
		expect(slotsOf(golem)).toContain(pot)
		expect(hasBuff(golem, 'shieldwall')).toBe(true)
		run(world, 3.1)
		aspect(golem)
		world.step()
		expect(golem.maxHealth).toBe(golemMax)
		expect(golem.health / golem.maxHealth).toBeCloseTo(0.4, 2)
		expect(slotsOf(golem)).toContain(pot)
		expect(hasBuff(golem, 'shieldwall')).toBe(true)
	})

	it('walks on where it was told, as a lynx', async () => {
		const { golem } = await golemAt6()
		order(world, [golem], { type: 'move', point: { x: 20, z: 50 } })
		run(world, 0.5)
		aspect(golem)
		world.step()
		expect(golem.def.id).toBe(UNIT.trialLynx)
		run(world, 6)
		expect(dist(golem.pos, { x: 20, z: 50 })).toBeLessThan(1.5)
	})

	it('dies a lynx as the golem: dying in the form is dying', async () => {
		const { golem } = await golemAt6()
		aspect(golem)
		world.step()
		world.kill(golem)
		expect(golem.alive).toBe(false)
		expect(golem.def.id).toBe(UNIT.trialSteam)
	})

	it('bites harder the less is left of what it bites (Rend), and pounces 4 cells', async () => {
		const { golem, foe } = await golemAt6()
		aspect(golem)
		world.step()
		foe.health = 300
		const bites: number[] = []
		world.events.on(damaged, ({ amount, ability }) => void (ability === 'rend' && bites.push(amount)))
		world.issue({ type: 'cast', player: PLAYER, entities: [golem.id], ability: 'rend', target: foe.id })
		run(world, 0.5)
		// 100 at level 3 and a fifth of the 200 it lacks: it has no armour
		expect(bites).toHaveLength(1)
		expect(bites[0]).toBeCloseTo(140, 0)
		// a point into Pounce, as a lynx: it is the golem's W too
		expect(learn(world, golem, 'pounce')).toBe(true)
		const from = { ...golem.pos }
		world.issue({ type: 'cast', player: PLAYER, entities: [golem.id], ability: 'pounce', point: { x: from.x, z: from.z + 10 } })
		world.step()
		expect(golem.get(dashing)).toBeDefined()
		run(world, 1, () => !golem.get(dashing))
		expect(dist(golem.pos, from)).toBeGreaterThan(3.5)
		expect(dist(golem.pos, from)).toBeLessThan(4.5)
		run(world, 3)
		aspect(golem)
		world.step()
		expect(levels(golem)).toMatchObject({ gloomSwarm: 1 })
	})
})

describe('Crownfall', () => {
	/** The golem at (20, 30), level 6, Crownfall learned and mana full; a dummy whole and a dummy 200 short around (26, 30) */
	async function golemAndTwo() {
		world = await testWorld(trial, { size: 64 })
		const golem = world.spawn(UNIT.trialSteam, PLAYER, { x: 20, z: 30 })
		setHeroLevel(world, golem, 6)
		expect(learn(world, golem, 'crownfall')).toBe(true)
		golem.mana = golem.maxMana
		const whole = world.spawn(dummy.id, ENEMY, { x: 26, z: 31.2 })
		const wounded = world.spawn(dummy.id, ENEMY, { x: 26, z: 28.8 })
		wounded.health = wounded.maxHealth - 200
		world.step()
		return { golem, whole, wounded }
	}
	const heartbreak = (golem: Entity, point: { x: number; z: number }) =>
		world.issue({ type: 'cast', player: PLAYER, entities: [golem.id], ability: 'crownfall', point })
	/** From where to where the golem leapt */
	function leap(golem: Entity): { from: { x: number; z: number }; to: { x: number; z: number } } {
		run(world, 6, () => !!golem.get(dashing))
		expect(golem.get(dashing)).toBeDefined()
		const from = { ...golem.pos }
		run(world, 2, () => !golem.get(dashing))
		return { from, to: { ...golem.pos } }
	}

	it('leaps to the point and strikes around it: a fifth of what each has lost on top', async () => {
		const { golem, whole, wounded } = await golemAndTwo()
		const blows = new Map<number, number>()
		world.events.on(damaged, ({ target, amount, ability }) => void (ability === 'crownfall' && blows.set(target.id, amount)))
		heartbreak(golem, { x: 26, z: 30 })
		const { from, to } = leap(golem)
		expect(dist(from, to)).toBeLessThanOrEqual(7)
		expect(dist(to, { x: 26, z: 30 })).toBeLessThan(0.5)
		// 120 at level 1 to the whole one (it has no armour), and a fifth of the 200 the other lacks on top
		expect(blows.get(whole.id)).toBeCloseTo(120, 0)
		expect(blows.get(wounded.id)! - blows.get(whole.id)!).toBeCloseTo(40, 0)
	})

	it('aimed farther than 7 cells, it walks up and leaps no more than 7', async () => {
		const { golem } = await golemAndTwo()
		heartbreak(golem, { x: 20, z: 45 })
		const { from, to } = leap(golem)
		expect(dist(from, to)).toBeLessThanOrEqual(7.01)
		expect(dist(to, { x: 20, z: 45 })).toBeLessThan(0.5)
	})
})

describe('Soulclaim', () => {
	/**
	 * The golem at (20, 30), level 6, Chainfist and Crownfall learned; Tomas of the enemy's `at` cells east of it,
	 * level 6, Rally at 2, Shieldward at 1 and Boarding Charge (his ultimate) at 1. They stand: it is the soul that is tried
	 */
	async function golemAndTomas(at = 5) {
		world = await testWorld(trial, { size: 64 })
		const golem = world.spawn(UNIT.trialSteam, PLAYER, { x: 20, z: 30 })
		setHeroLevel(world, golem, 6)
		for (const id of ['chainfist', 'crownfall']) expect(learn(world, golem, id)).toBe(true)
		const tomas = world.spawn(UNIT.tomas, ENEMY, { x: 20 + at, z: 30 })
		setHeroLevel(world, tomas, 6)
		for (const id of ['rally', 'rally', 'shieldwall', 'boardingCharge']) expect(learn(world, tomas, id)).toBe(true)
		for (const standing of [golem, tomas]) standing.get(fighting)!.passive = true
		world.step()
		return { golem, tomas }
	}
	const souls = () => [...world.entities.values()].filter((entity) => entity.alive && entity.def.id === UNIT.trialSoul)
	const levels = (hero: Entity) => Object.fromEntries(hero.abilities.map((state) => [state.id, state.level]))
	/** Tomas killed, and the golem told to take his soul: it walks up and has it */
	async function possessed() {
		const { golem, tomas } = await golemAndTomas()
		world.kill(tomas, golem)
		world.step()
		const [soul] = souls()
		world.issue({ type: 'cast', player: PLAYER, entities: [golem.id], ability: 'possess', target: soul.id })
		run(world, 3, () => golem.def.id === UNIT.tomas)
		expect(golem.def.id).toBe(UNIT.tomas)
		return { golem, soul }
	}

	it('an enemy hero fallen within 8 cells leaves a soul for 8 s, that nothing can attack or hurt', async () => {
		const { golem, tomas } = await golemAndTomas()
		world.kill(tomas, golem)
		world.step()
		expect(souls()).toHaveLength(1)
		const [soul] = souls()
		expect(dist(soul.pos, { x: 25, z: 30 })).toBeLessThan(0.5)
		expect(world.player(soul.owner).neutral).toBe(true)
		expect(canAttack(world, golem, soul, true)).toBe(false)
		world.damage(soul, 100, golem)
		expect(soul.alive).toBe(true)
		// a spell of the golem's other than the passive's does not take it either
		expect(validTarget(world, golem, world.registry.ability('possess'), soul)).toBe(true)
		expect(validTarget(world, golem, world.registry.ability('rend'), soul)).toBe(false)
		run(world, 7.7)
		expect(soul.alive).toBe(true)
		run(world, 0.5)
		expect(soul.alive).toBe(false)
	})

	it('one fallen 12 cells away leaves none, though it is remembered', async () => {
		const { golem, tomas } = await golemAndTomas(12)
		world.kill(tomas, golem)
		world.step()
		expect(fallenHeroes(world).map((fallen) => fallen.type)).toEqual([UNIT.tomas])
		expect(souls()).toHaveLength(0)
	})

	it('possessed: the golem is Tomas, Q his Rally at his level, R its own Crownfall, the passive kept, the soul gone', async () => {
		const { golem, soul } = await possessed()
		expect(soul.alive).toBe(false)
		expect(formOf(golem)).toMatchObject({ from: UNIT.trialSteam, by: 'possess' })
		expect(learnsOf(golem)).toEqual(['rally', 'shieldwall', 'holdTheLine', 'crownfall'])
		expect(levels(golem)).toEqual({ rally: 2, shieldwall: 1, holdTheLine: 0, crownfall: 1, possess: 1 })
	})

	it('back as the golem at 10 s, its own as they were', async () => {
		const { golem } = await possessed()
		const since = world.time
		run(world, 11, () => golem.def.id === UNIT.trialSteam)
		expect(world.time - since).toBeGreaterThan(9.8)
		expect(world.time - since).toBeLessThan(10.2)
		expect(learnsOf(golem)).toEqual(['chainfist', 'gloomSwarm', 'aspectOfTheLynx', 'crownfall'])
		expect(levels(golem)).toEqual({ chainfist: 1, gloomSwarm: 0, aspectOfTheLynx: 0, crownfall: 1, possess: 1 })
	})

	it('back at once on a kill', async () => {
		const { golem } = await possessed()
		const foe = world.spawn(dummy.id, ENEMY, { x: 30, z: 40 })
		const backs: (string | undefined)[] = []
		world.events.on(morphedBack, ({ why }) => void backs.push(why))
		world.step()
		world.kill(foe, golem)
		world.step()
		expect(golem.def.id).toBe(UNIT.trialSteam)
		expect(backs).toEqual(['kill'])
	})
})
