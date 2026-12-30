/** Mission I played from the camp to the gate by somebody simple: they go along the road with everyone, fight what they meet and wait for Patience */
import { castRange, cinematicPlayed, type Entity, hasBuff, loadWorld, saveWorld, type Vec2, type World } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { away, followersFound, order, tideAt } from '../src/game/lib/index'
import { carries } from '../src/game/missions'
import { savedFamilies } from '../src/game/missions/drowned'
import { fusewickOf, orsenOf, patienceOf } from '../src/game/missions/drowned/places'
import { rules } from '../src/game/rules'
import { ALLY, PLAYER, RIVAL } from '../src/ids'
import { beginMission, unwatched } from './lib/mission'
import { play } from './lib/world'

const quests = (world: World) => Object.fromEntries(world.objectives.of(PLAYER).map(({ id, status }) => [id.split('.').at(-1), status]))
const lostBy = (world: World) => world.objectives.of(PLAYER).find(({ id }) => id.endsWith('.road'))?.reason?.key
const mine = (world: World) => world.find({ owner: PLAYER }).filter((one) => one.alive)
const foesNear = (world: World, near: Vec2, radius: number) =>
	world.query({ near, radius, is: 'enemy', of: PLAYER, kinds: ['unit'] }).filter((one) => !one.def.ignored)

/** Casts what is ready where there is somebody to cast it at */
function casts(world: World): void {
	for (const hero of mine(world).filter((one) => one.def.hero)) {
		const ready = hero.abilities.filter(({ level, cooldown }) => level > 0 && cooldown <= 0)
		for (const { id: ability, level } of ready) {
			const def = world.registry.ability(ability)
			const foes = foesNear(world, hero.pos, def.target === 'none' ? 3 : castRange(world, hero, def, level))
			if (foes.length < (def.target === 'unit' ? 1 : 2)) continue
			const { id: target, pos } = foes[foes.length - 1]
			world.issue({ type: 'order', player: PLAYER, entities: [hero.id], order: { type: 'cast', ability, target, point: { x: pos.x, z: pos.z } } })
			break
		}
	}
}

/** Goes there with everyone, fighting, until nobody is left there and Patience is not far behind */
function goes(world: World, name: string, { waits = 32, seconds = 90, near = 5.5 } = {}): void {
	const goal = world.map.point(name)
	const along = (one?: Entity) => (one ? world.map.path('road').nearest(one.pos).along : 0)
	const there = () => {
		const orsen = orsenOf(world)
		return !orsen?.alive || (away(orsen.pos, goal) < near && !foesNear(world, goal, 9).length && along(orsen) - along(patienceOf(world)) < waits)
	}
	for (let second = 0; second < seconds && world.winner === null && !there(); second++) {
		if (second % 3 === 0) order(world, mine(world), { type: 'attackMove', point: { x: goal.x, z: goal.z } })
		else casts(world)
		play(world, 1)
	}
}
const TO_THE_VILLAGE = ['boats', 'weir', 'stop-weir', 'corner', 'village']
const TO_THE_PANS = ['loft', 'stop-loft', 'kings', 'stop-wreck', 'wreck', 'raid-engine', 'pans', 'hut']

/** From Low Haven on, until it is over */
function toTheGate(world: World): void {
	for (const place of TO_THE_PANS) goes(world, place)
	for (const place of ['pans', 'raid-east']) goes(world, place, { waits: 60 })
	goes(world, 'stop-yard')
	for (let i = 0; i < 40 && world.winner === null; i++) {
		goes(world, i % 2 ? 'gate' : 'boss', { seconds: 30 })
		play(world, 3, () => world.winner !== null)
	}
}

describe('the drowned road', () => {
	it('is won on normal, also from a save in the middle, and hands on whom it saved', async () => {
		const begun = await beginMission('drowned')
		for (const place of TO_THE_VILLAGE) goes(begun.world, place)
		expect(quests(begun.world)).toMatchObject({ road: 'open', families: 'open' })
		expect(tideAt(begun.world)).toBeGreaterThan(60)
		// (room for all who come along: the bar at the top never says there are too many)
		const { supplyUsed, supplyCap } = begun.world.player(PLAYER)
		expect(supplyUsed).toBeLessThan(supplyCap)

		const world = await loadWorld(saveWorld(begun.world), { rules: rules.toRules() })
		const films = unwatched(world)
		toTheGate(world)

		expect(world.winner).toBe(world.player(PLAYER).team)
		expect([...begun.films, ...films]).toEqual(['dawn', 'kings', 'harrow', 'fusewick', 'gate', 'lamp'].map((film) => `drowned.${film}`))
		expect(quests(world)).toMatchObject({ road: 'done', fusewick: 'done', families: 'done' })
		expect(savedFamilies(world)).toContain('weir')
		expect(carries.drowned!(world)).toEqual({ savedFamilies: savedFamilies(world) })
	}, 180_000)

	it('has the sea stand still for whoever rings the bell, and one of its own come up; and is won without the salters', async () => {
		const { world, films } = await beginMission('drowned')
		for (const place of TO_THE_VILLAGE) goes(world, place)
		goes(world, 'bell', { waits: 90, near: 2.5 })
		play(world, 3)
		expect(films).toContain('drowned.bell')
		expect(quests(world).bell).toBe('done')
		expect(mine(world).some(({ def }) => def.id === 'clawtide')).toBe(true)
		// (for as long as Orsen is out there, however long: the way back is kept open, for the crab as well)
		const sea = tideAt(world)!
		play(world, 80)
		expect(tideAt(world)! - sea).toBeLessThan(1)
		goes(world, 'village')
		play(world, 8)
		const claw = mine(world).find(({ def }) => def.id === 'clawtide')!
		expect(away(claw.pos, world.map.point('village'))).toBeLessThan(12)

		// (those of the kiln never get to Patience: nobody speaks for the harbour at the gate, and more of the band come)
		world.events.on(followersFound, ({ group }) => {
			if (group === 'kiln') for (const one of world.find({ owner: ALLY })) if (one.def.id.startsWith('kiln_')) world.kill(one)
		})
		// (and Fusewick, thrown over the wall as the fight begins, comes back to his powder)
		world.events.on(cinematicPlayed, ({ id }) => {
			if (id === 'drowned.fusewick') world.place(fusewickOf(world)!, { x: 208, z: 62 })
		})
		toTheGate(world)
		expect(savedFamilies(world)).not.toContain('kiln')
		expect(world.winner).toBe(world.player(PLAYER).team)
	}, 180_000)

	it('has powder hurt who stands by it, and burn the coat off Fusewick', async () => {
		const { world } = await beginMission('drowned')
		const him = fusewickOf(world)!
		const stack = world.find({ owner: RIVAL }).find(({ def }) => def.id === 'powderstack')!
		world.place(him, { x: stack.pos.x + 1.4, z: stack.pos.z })
		const { health } = him
		world.kill(stack)
		play(world, 2)
		expect(him.health).toBeLessThan(health - 100)
		expect(hasBuff(him, 'singed')).toBe(true)
	}, 180_000)

	it('is lost with Orsen and with Patience, and when the sea has either', async () => {
		const falls: [string, (world: World) => void][] = [
			['drowned.defeat.orsen', (world) => world.kill(orsenOf(world)!)],
			['drowned.defeat.patience', (world) => world.kill(patienceOf(world)!)]
		]
		for (const [reason, fall] of falls) {
			const { world } = await beginMission('drowned')
			play(world, 3)
			fall(world)
			play(world, 2)
			expect(lostBy(world)).toBe(reason)
			expect(world.player(PLAYER).defeated).toBe(true)
		}
		// nobody moves, on hard: the sea does not wait
		const { world } = await beginMission('drowned', 'hard')
		play(world, 240, () => world.player(PLAYER).defeated)
		expect(lostBy(world)).toMatch(/^drowned\.defeat\.(patience\.)?sea$/)
	}, 180_000)
})
