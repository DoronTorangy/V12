/**
 * Micro (AI plan C2): a squad in a fight hits one rival at a time, the one worth most (casters, then heroes, then the
 * weakest; a game's rules; a picker of the game's); archers closed on by brutes step back within their squad, no
 * more often than the bar says, and never scatter; a unit about to die flees to its hall and comes back healed, a hero
 * at its own threshold, none when told not to; a catapult turns to a tower when nothing threatens it, and is kept
 * behind its squad; a hero casts where the kit, the ability or the brain says; potions are drunk, items picked up and
 * bought at a shop in reach; heroes learn in the order given and are made in the order given; the memory through a
 * save; the report; and two melee computers playing the same game twice and on from a save. On the fixture game, with
 * what it has none of made here: a healer that casts, a brute (slow, hard hitting), a catapult, a second hero, a hero
 * with an ultimate, a shop, boots and a dagger
 */
import { type AiOptions, Micro } from '@v12-engine/engine/ai'
import { describe, expect, it } from 'vitest'
import {
	applyBuff,
	type ComputerSystem,
	createItem,
	createWorld,
	dist,
	dropOnGround,
	giveItem,
	loadWorld,
	messageSent,
	type PlayerCommand,
	saveWorld,
	setHeroLevel,
	type Entity,
	type Rules,
	type UnitTypeDef,
	type Vec2,
	type World,
	slotsOf,
	productionOf
} from '@v12-engine/engine'
import { type Brain, type BrainDef, defineBrain, meleeBrain, micro, type MicroOptions, squads } from '@v12-engine/engine/ai'
import { brainOf, checkDeterminism, fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

const fixture = fixtureGame()
const unitOf = (id: string): UnitTypeDef => fixture.units.find((def) => def.id === id)!

/** The fixture game, with what these cases need that it has none of */
const game: Rules = {
	...fixture,
	units: [
		...fixture.units.filter((def) => def.id !== 'hero' && def.id !== 'altar'),
		// a hero that heals over time, and learns four skills, the last of them an ultimate at level 6
		{
			...unitOf('hero'),
			stats: { ...unitOf('hero').stats, healthRegen: 1 },
			hero: { ...unitOf('hero').hero!, learns: ['heal', 'guard', 'shout', 'rally'] }
		},
		{ ...unitOf('hero'), id: 'mage', name: 'Mage' },
		{ ...unitOf('altar'), trains: ['hero', 'mage'] },
		// a caster that heals: fights with mana and abilities
		{
			id: 'healer',
			name: 'Healer',
			kind: 'unit',
			radius: 0.4,
			stats: { health: 100, mana: 100, manaRegen: 1, attackDamage: 5, attackSpeed: 1, attackRange: 5, moveSpeed: 4 },
			sight: 10,
			attacks: [{ damagePoint: 0.3, acquisitionRange: 7, projectileSpeed: 20 }],
			abilities: ['heal']
		},
		// slower than an archer, and hits hard
		{
			id: 'brute',
			name: 'Brute',
			kind: 'unit',
			radius: 0.6,
			stats: { health: 1000, attackDamage: 40, attackSpeed: 1, attackRange: 0.5, moveSpeed: 3 },
			sight: 9,
			attacks: [{ damagePoint: 0.3, acquisitionRange: 6 }]
		},
		// siege: its attacks splash, and are aimed at the ground
		{
			id: 'catapult',
			name: 'Catapult',
			kind: 'unit',
			radius: 0.7,
			stats: { health: 300, attackDamage: 40, attackSpeed: 0.5, attackRange: 12, moveSpeed: 3 },
			sight: 10,
			attacks: [{ damagePoint: 0.5, acquisitionRange: 11, projectileSpeed: 10, splash: 2, ground: true }]
		},
		{
			id: 'shop',
			name: 'Shop',
			kind: 'building',
			radius: 1.5,
			footprint: { w: 3, d: 3 },
			stats: { health: 1000, armor: 10 },
			sight: 9,
			sells: ['potion', 'sword', 'boots', 'dagger']
		},
		// a mercenary camp: two soldiers for hire, the dearer the stronger for its price, and a hero
		{
			id: 'camp',
			name: 'Camp',
			kind: 'building',
			radius: 1.5,
			footprint: { w: 3, d: 3 },
			stats: { health: 1000, armor: 10 },
			sight: 9,
			hires: ['ogre', 'kobold', 'mage']
		},
		{ ...unitOf('soldier'), id: 'ogre', name: 'Ogre', cost: { gold: 200 }, stats: { ...unitOf('soldier').stats, health: 900, attackDamage: 30 } },
		{ ...unitOf('soldier'), id: 'kobold', name: 'Kobold', cost: { gold: 100 }, stats: { ...unitOf('soldier').stats, health: 120, attackDamage: 6 } }
	],
	abilities: [
		...fixture.abilities!,
		{
			id: 'shout',
			name: 'Shout',
			description: 'Guarded for a while',
			target: 'none',
			cooldown: 10,
			effects: [{ type: 'buff', buff: 'guarded', on: 'caster' }]
		},
		{
			id: 'rally',
			name: 'Rally',
			description: 'The ultimate: guarded for a while',
			target: 'none',
			cooldown: 60,
			maxLevel: 1,
			requiresLevel: 6,
			effects: [{ type: 'buff', buff: 'guarded', on: 'caster' }]
		},
		// a flask of two uses, one back a while after it is drunk (GP5)
		{ id: 'sip', name: 'Sip', target: 'none', charges: { count: 2, refill: 3 }, effects: [{ type: 'heal', amount: 100, on: 'caster' }] }
	],
	items: [
		...fixture.items!,
		{ id: 'flask', name: 'Flask', description: 'Heals 100, twice', tier: 'permanent', cost: { gold: 500 }, ability: 'sip' },
		{ id: 'boots', name: 'Boots', description: 'Faster', tier: 'basic', cost: { gold: 100 }, bonus: { stats: { moveSpeed: 0.5 } } },
		{ id: 'dagger', name: 'Dagger', description: 'Attacks faster', tier: 'basic', cost: { gold: 100 }, bonus: { percent: { attackSpeed: 0.1 } } }
	]
}

const players = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0] as [number, number, number], neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number] },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] as [number, number, number] }
]

/** A brain of squads and their fights, nothing else: the test makes the squads and tells them what to do */
const fighting = (options: MicroOptions = {}): BrainDef => defineBrain({ id: 'test.micro', modules: [squads(), micro(options)] })

/** A world of the game, the computer's hall at (70, 70): home */
async function worldOf(brains: BrainDef[], size = 96): Promise<World> {
	const world = await createWorld({ terrain: flatTerrain(size), rules: { ...game, brains }, seed: 5, players })
	world.spawn('hall', ENEMY, { x: 70, z: 70 })
	return world
}

/** The computer at the enemy's seat, thinking twice a second, thought once */
function seat(world: World, brain: BrainDef, options: AiOptions = {}): Brain {
	const system = world.computers.seat(ENEMY, { every: 0.5, ...options, brain }) as ComputerSystem<Brain>
	run(world, 1)
	return system.computer
}

/** So many of a type for a player in rows of four from a point */
function row(world: World, owner: number, count: number, from: { x: number; z: number }, type = 'soldier'): number[] {
	const ids: number[] = []
	for (let i = 0; i < count; i++) ids.push(world.spawn(type, owner, { x: from.x + (i % 4) * 1.5, z: from.z + Math.floor(i / 4) * 1.5 }).id)
	return ids
}

/** Holds a player's units where they stand: they fight what comes within reach, and chase nothing */
const hold = (world: World, owner: number, ids: number[]) => world.issue({ type: 'order', player: owner, entities: ids, order: { type: 'hold' } })

/** What a unit is on: the target of its current order */
const targetOf = (world: World, id: number) => world.get(id)?.orders[0]?.init.target

const lines = (ai: Brain) => ai.decisions.list().map((decision) => decision.line)

/** Every command a brain sends from now on, as sent */
function sentBy(ai: Brain): PlayerCommand[] {
	const sent: PlayerCommand[] = []
	const send = ai.send.bind(ai)
	ai.send = (command) => {
		sent.push(command)
		return send(command)
	}
	return sent
}

describe('focus fire', () => {
	/** Four soldiers of the computer's sent at the player's healer and two soldiers, held, eight away */
	async function focusOf(options: MicroOptions = {}, extra: (world: World) => void = () => undefined, healerToo = true) {
		const brain = fighting(options)
		const world = await worldOf([brain])
		const soldiers = row(world, ENEMY, 4, { x: 40, z: 40 })
		const healer = world.spawn('healer', healerToo ? PLAYER : ENEMY, healerToo ? { x: 33, z: 34 } : { x: 70, z: 60 })
		const guards = row(world, PLAYER, 2, { x: 33, z: 32 })
		extra(world)
		hold(world, PLAYER, [healer.id, ...guards])
		const ai = seat(world, brain)
		const squad = ai.squads.make('wave', soldiers).attack({ x: 33, z: 33 })
		run(world, 1)
		return { world, ai, squad, soldiers, healer, guards }
	}

	it('all of the squad hits the caster first, then the weakest; the report says whom', async () => {
		const { world, ai, soldiers, healer } = await focusOf()
		const fight = ai.report().micro!.fights.find((each) => each.squad === 'wave')
		expect(fight).toMatchObject({ foes: 3, target: { id: healer.id, type: 'healer' } })
		expect(fight!.odds).toBeGreaterThan(0.5)
		expect(soldiers.filter((id) => targetOf(world, id) === healer.id).length).toBeGreaterThanOrEqual(3)
		run(world, 20, () => !healer.alive)
		expect(healer.alive).toBe(false)
		// no caster about: the weakest first, the one that falls soonest
		const plain = await focusOf({}, (world) => void (world.get(world.spawn('soldier', PLAYER, { x: 36, z: 32 }).id)!.health = 150), false)
		const weakest = plain.ai.view.enemies
			.units()
			.alive()
			.items.slice()
			.sort((a, b) => a.health - b.health)[0]
		expect(weakest.health).toBe(150)
		expect(plain.ai.report().micro!.fights[0]?.target).toMatchObject({ id: weakest.id, type: 'soldier' })
	})

	it('told how far to go for the one the squad hits, those further off fight whom they meet', async () => {
		const { world, ai, soldiers, healer, guards } = await focusOf({ focusReach: 2 })
		expect(ai.report().micro!.fights[0]?.target?.id).toBe(healer.id)
		expect(soldiers.filter((id) => targetOf(world, id) === healer.id)).toEqual([])
		run(world, 6)
		expect(guards.map((id) => world.get(id)).some((guard) => !guard || guard.health < guard.maxHealth)).toBe(true)
	})

	it('a rule of the game’s puts the workers first; a picker of the game’s decides outright; a type’s declared priority weighs', async () => {
		let worker = 0
		const byRule = await focusOf({ targets: [{ match: 'worker', weight: 5 }] }, (world) => {
			worker = world.spawn('worker', PLAYER, { x: 36, z: 34 }).id
		})
		expect(byRule.ai.report().micro!.fights[0]?.target?.id).toBe(worker)
		expect(byRule.soldiers.filter((id) => targetOf(byRule.world, id) === worker).length).toBeGreaterThanOrEqual(3)
		// a condition on the rule: not before its time (a list of the game's is in place of the kit's, casters and all)
		const later = await focusOf(
			{
				targets: [
					{ match: 'caster', weight: 2 },
					{ match: 'worker', weight: 5, when: { time: { after: 1000 } } }
				]
			},
			(world) => {
				worker = world.spawn('worker', PLAYER, { x: 36, z: 34 }).id
			}
		)
		expect(later.ai.report().micro!.fights[0]?.target?.type).toBe('healer')
		// the picker's word is final
		const picked = await focusOf({ targets: (_ai, _squad, foes) => foes.find((foe) => foe.type === 'soldier') })
		expect(picked.ai.report().micro!.fights[0]?.target?.type).toBe('soldier')
		// heroes are not hunted when told so
		// a healer casts and heals: one and two and two
		expect(picked.ai.area(Micro).priority(picked.ai.view.byId(picked.healer.id)!)).toBe(5)
		const quiet = fighting({ targetHeroes: false })
		const world = await worldOf([quiet])
		const ai = seat(world, quiet)
		// in sight of its hall
		const hero = world.spawn('hero', PLAYER, { x: 64, z: 70 })
		const soldier = world.spawn('soldier', PLAYER, { x: 65, z: 70 })
		run(world, 1)
		expect(ai.area(Micro).priority(ai.view.byId(hero.id)!)).toBe(1)
		expect(ai.area(Micro).priority(ai.view.byId(soldier.id)!)).toBe(1)
	})

	it('a squad told to be left alone, and one on an errand that is no fight, is left to its units', async () => {
		const brain = fighting()
		const world = await worldOf([brain])
		const soldiers = row(world, ENEMY, 4, { x: 40, z: 40 })
		const healer = world.spawn('healer', PLAYER, { x: 33, z: 34 })
		hold(world, PLAYER, [healer.id, ...row(world, PLAYER, 2, { x: 33, z: 32 })])
		const ai = seat(world, brain)
		ai.squads.make('alone', soldiers, { micro: false }).attack({ x: 33, z: 33 })
		run(world, 1)
		expect(ai.report().micro!.fights).toEqual([])
		ai.squads.make('walk', soldiers).move({ x: 33, z: 33 })
		run(world, 1)
		expect(ai.report().micro!.fights).toEqual([])
	})
})

describe('kiting', () => {
	/** Six archers of the computer's sent at two brutes of the player's that come at them: slower than a archer, and hard hitters */
	async function archersOf(options: MicroOptions = {}) {
		const brain = fighting(options)
		const world = await worldOf([brain])
		const archers = row(world, ENEMY, 6, { x: 44, z: 40 }, 'archer')
		const soldiers = row(world, PLAYER, 2, { x: 30, z: 40 }, 'brute')
		// worn down already: what matters is that they are slow and hit hard, not that they take a minute to fell
		for (const id of soldiers) world.get(id)!.health = 400
		const ai = seat(world, brain)
		const sent = sentBy(ai)
		const squad = ai.squads.make('archers', archers, { retreatAt: false }).attack({ x: 30, z: 40 })
		world.issue({ type: 'order', player: PLAYER, entities: soldiers, order: { type: 'attack', point: { x: 44, z: 40 } } })
		return { world, ai, squad, archers, soldiers, sent }
	}

	it('archers step back from the brutes within the squad’s spread, no more than the bar a minute, and win', async () => {
		// (none flees: that is a step away too, and not to kite)
		const { world, ai, squad, archers, soldiers, sent } = await archersOf({ unitsFlee: false })
		let strayed = 0
		let looked = 0
		const seconds = run(world, 60, () => {
			// every step back told: to no further from the squad's middle than its spread and a step (where an archer is
			// besides is the fight's doing: brutes that are shot at come after it)
			const middle = squad.centre()
			for (const command of sent.slice(looked) as { type: string; order?: { type: string; point: Vec2 } }[])
				if (middle && command.order?.type === 'move' && dist(command.order.point, middle) > squad.spread() + 2) strayed++
			looked = sent.length
			return soldiers.every((id) => !world.get(id)?.alive)
		})
		expect(soldiers.every((id) => !world.get(id)?.alive)).toBe(true)
		expect(strayed).toBe(0)
		run(world, 1)
		// steps back were taken, and few: under twenty a unit a minute (the bar), each followed by going on with the fight
		const moves = sent.filter((command) => command.type === 'order' && (command as { order: { type: string } }).order.type === 'move')
		expect(moves.length).toBeGreaterThan(0)
		for (const id of archers) {
			const own = moves.filter((command) => (command as { entities: number[] }).entities.includes(id)).length
			expect(own).toBeLessThanOrEqual(Math.ceil((20 * Math.max(seconds, 1)) / 60) + 1)
		}
		expect(ai.report().micro!.fights.length).toBe(0)
		expect(archers.filter((id) => world.get(id)?.alive).length).toBeGreaterThanOrEqual(3)
	}, 30_000)

	it('kite: false stands and shoots; so does a archer against soldiers, which it cannot outrun', async () => {
		// (and none flees: an archer the brutes have hurt would step away for that, not to kite)
		const { world, sent } = await archersOf({ kite: false, unitsFlee: false })
		run(world, 10)
		const moves = (commands: PlayerCommand[]) =>
			commands.filter((command) => command.type === 'order' && (command as { order: { type: string } }).order.type === 'move')
		expect(moves(sent)).toEqual([])
		// as fast as a archer: stepping back from a soldier only trades shots for a walk
		const brain = fighting({ unitsFlee: false })
		const other = await worldOf([brain])
		const archers = row(other, ENEMY, 6, { x: 44, z: 40 }, 'archer')
		const soldiers = row(other, PLAYER, 4, { x: 30, z: 40 })
		const ai = seat(other, brain)
		const told = sentBy(ai)
		ai.squads.make('archers', archers, { retreatAt: false }).attack({ x: 30, z: 40 })
		other.issue({ type: 'order', player: PLAYER, entities: soldiers, order: { type: 'attack', point: { x: 44, z: 40 } } })
		run(other, 10)
		expect(moves(told)).toEqual([])
	})
})

describe('fleeing', () => {
	/** Three soldiers of the computer's at the player's three, held; one of the computer's already badly hurt */
	async function fightOf(options: MicroOptions = {}, hurt = 0.2) {
		const brain = fighting(options)
		const world = await worldOf([brain])
		const soldiers = row(world, ENEMY, 3, { x: 48, z: 48 })
		const weak = world.get(soldiers[0])!
		weak.health = Math.round(weak.maxHealth * hurt)
		const guards = row(world, PLAYER, 3, { x: 41, z: 41 })
		hold(world, PLAYER, guards)
		const ai = seat(world, brain)
		const squad = ai.squads.make('wave', soldiers, { retreatAt: false }).attack({ x: 41, z: 41 })
		return { world, ai, squad, soldiers, weak, guards }
	}

	it('a unit about to die leaves its squad for home, and is back once safe; the task goes on without it', async () => {
		const { world, ai, squad, soldiers, weak } = await fightOf()
		run(world, 6, () => !!ai.squads.named('fleeing'))
		const fleeing = ai.squads.named('fleeing')!
		expect(fleeing.owner).toBe('micro')
		expect(fleeing.data.units).toEqual([weak.id])
		expect(fleeing.current).toMatchObject({ kind: 'flee', phase: 'fleeing' })
		expect(squad.data.units).toEqual(soldiers.slice(1))
		expect(squad.current?.kind).toBe('attack')
		expect(lines(ai).some((line) => /^soldier \d+ flees at \d+% to \(70, 70\)$/.test(line))).toBe(true)
		expect(ai.report().micro!.fleeing).toEqual([expect.objectContaining({ unit: weak.id, type: 'soldier', to: [70, 70], why: 'hurt' })])
		// on its way home
		run(world, 3)
		expect(weak.alive).toBe(true)
		expect(dist(weak.pos, { x: 70, z: 70 })).toBeLessThan(dist({ x: 48, z: 48 }, { x: 70, z: 70 }))
		// nothing heals a soldier: back once it has stood safe a while, with its squad while that goes on, else free
		run(world, 20, () => !ai.squads.named('fleeing'))
		expect(ai.squads.named('fleeing')).toBeUndefined()
		expect(ai.squads.squadOf(weak.id)?.name ?? 'pool').toMatch(/^(wave|pool)$/)
		expect(lines(ai).some((line) => /^soldier \d+ back/.test(line))).toBe(true)
	}, 30_000)

	it('back as hurt as it left, it fights on: not out and in again', async () => {
		const { world, ai, weak } = await fightOf()
		run(world, 6, () => !!ai.squads.named('fleeing'))
		run(world, 20, () => !ai.squads.named('fleeing'))
		// into the next fight, with its health as it was
		for (const guard of row(world, PLAYER, 2, { x: weak.pos.x - 4, z: weak.pos.z - 4 })) hold(world, PLAYER, [guard])
		ai.squads.make('stand', [weak.id], { retreatAt: false }).attack({ x: weak.pos.x - 4, z: weak.pos.z - 4 })
		run(world, 3)
		expect(ai.squads.named('fleeing')).toBeUndefined()
		expect(lines(ai).filter((line) => / flees at /.test(line))).toHaveLength(1)
	}, 30_000)

	it('healed, it is back at once; a hero flees at its own threshold; told not to, no one flees', async () => {
		const healed = await fightOf({ returnAt: 0.8 })
		run(healed.world, 6, () => !!healed.ai.squads.named('fleeing'))
		expect(healed.ai.squads.named('fleeing')?.data.units).toEqual([healed.weak.id])
		healed.weak.health = healed.weak.maxHealth
		run(healed.world, 1.5)
		expect(healed.ai.squads.named('fleeing')).toBeUndefined()
		// a hero at 30%: under its 0.35, over a unit's 0.25
		const brain = fighting()
		const world = await worldOf([brain])
		const hero = world.spawn('hero', ENEMY, { x: 48, z: 48 })
		hero.health = Math.round(hero.maxHealth * 0.3)
		const soldier = world.spawn('soldier', ENEMY, { x: 50, z: 48 })
		soldier.health = Math.round(soldier.maxHealth * 0.3)
		hold(world, PLAYER, row(world, PLAYER, 3, { x: 41, z: 41 }))
		const ai = seat(world, brain)
		ai.squads.make('party', [hero.id, soldier.id], { retreatAt: false }).attack({ x: 41, z: 41 })
		run(world, 4, () => !!ai.squads.named('fleeing'))
		expect(ai.squads.named('fleeing')?.data.units).toEqual([hero.id])
		// no one, when told not to
		const brave = await fightOf({ unitsFlee: false })
		run(brave.world, 8)
		expect(brave.ai.squads.named('fleeing')).toBeUndefined()
	}, 30_000)

	it('removeInjuries sends a hurt hero home between fights; ignoreInjured keeps a fled unit out until healed', async () => {
		const brain = fighting({ removeInjuries: true })
		const world = await worldOf([brain])
		const hero = world.spawn('hero', ENEMY, { x: 50, z: 50 })
		hero.health = Math.round(hero.maxHealth * 0.5)
		const ai = seat(world, brain)
		ai.squads.make('party', [hero.id]).defend({ x: 50, z: 50 }, 10)
		run(world, 2)
		expect(ai.squads.named('fleeing')?.data.units).toEqual([hero.id])
		expect(ai.report().micro!.fleeing[0]).toMatchObject({ unit: hero.id, why: 'injured' })
		// a soldier that fled stays out for good with ignoreInjured: nothing heals it
		const stubborn = await fightOf({ ignoreInjured: true })
		run(stubborn.world, 6, () => !!stubborn.ai.squads.named('fleeing'))
		run(stubborn.world, 20)
		expect(stubborn.ai.squads.named('fleeing')?.data.units).toEqual([stubborn.weak.id])
	}, 30_000)
})

describe('siege', () => {
	it('a catapult turns to the tower when nothing threatens it, while the soldiers fight the soldiers', async () => {
		const brain = fighting()
		const world = await worldOf([brain])
		const tower = world.spawn('tower', PLAYER, { x: 30, z: 30 })
		const guards = row(world, PLAYER, 2, { x: 40, z: 30 })
		hold(world, PLAYER, guards)
		const soldiers = row(world, ENEMY, 3, { x: 46, z: 34 })
		// in sight of the tower and out of its reach, seven from the player's soldiers: not threatened
		const catapult = world.spawn('catapult', ENEMY, { x: 37, z: 37 })
		const ai = seat(world, brain)
		ai.squads.make('wave', [...soldiers, catapult.id], { retreatAt: false }).attack({ x: 40, z: 30 })
		run(world, 1)
		expect(targetOf(world, catapult.id)).toBe(tower.id)
		expect(soldiers.some((id) => targetOf(world, id) === tower.id)).toBe(false)
		expect(ai.report().micro!.fights[0]).toMatchObject({ squad: 'wave', siege: [catapult.id] })
		expect(lines(ai).some((line) => /^catapult \d+ turns to the tower at \(30, 30\)$/.test(line))).toBe(true)
	})

	it('a catapult ahead of its squad is sent behind the middle; smartArtillery: false leaves it be', async () => {
		async function aheadOf(options: MicroOptions) {
			const brain = fighting(options)
			const world = await worldOf([brain])
			hold(world, PLAYER, row(world, PLAYER, 3, { x: 33, z: 40 }))
			const soldiers = row(world, ENEMY, 3, { x: 50, z: 40 })
			// seven from the player's soldiers, six ahead of its squad's middle
			const catapult = world.spawn('catapult', ENEMY, { x: 43, z: 40 })
			const ai = seat(world, brain)
			const sent = sentBy(ai)
			ai.squads.make('wave', [...soldiers, catapult.id], { retreatAt: false }).attack({ x: 30, z: 40 })
			run(world, 1)
			return sent.filter(
				(command) =>
					command.type === 'order' &&
					(command as { order: { type: string } }).order.type === 'move' &&
					(command as { entities: number[] }).entities.includes(catapult.id)
			)
		}
		const moves = await aheadOf({})
		expect(moves.length).toBe(1)
		const to = (moves[0] as { order: { point: { x: number } } }).order.point
		expect(to.x).toBeGreaterThan(46)
		expect(await aheadOf({ smartArtillery: false })).toEqual([])
	})
})

describe('spells', () => {
	/** A hero of the computer's with a badly hurt soldier beside it, and the player's soldier held ten away */
	async function heroAndFriendOf(options: MicroOptions = {}) {
		const brain = fighting(options)
		const world = await worldOf([brain])
		const hero = world.spawn('hero', ENEMY, { x: 50, z: 50 })
		const hurt = world.spawn('soldier', ENEMY, { x: 51, z: 50 })
		hurt.health = 100
		hold(world, PLAYER, [world.spawn('soldier', PLAYER, { x: 60, z: 50 }).id])
		const ai = seat(world, brain)
		return { world, ai, hero, hurt }
	}

	it('a hero heals the hurt friend with the spell it learned, as the kit reads the effects', async () => {
		const { world, ai, hero, hurt } = await heroAndFriendOf()
		// its point went into a skill at the first think: Holy Light, the first of them all at 0
		expect(hero.abilities.find((ability) => ability.id === 'heal')?.level).toBe(1)
		run(world, 3, () => hurt.health > 100)
		expect(hurt.health).toBeGreaterThan(100)
		expect(ai.report().micro!.cast + 1).toBeGreaterThan(0)
	})

	it('a hero that pays with health (BuffDef.paysWithHealth) casts with no mana, while it has the health for it', async () => {
		const brain = fighting()
		const world = await createWorld({
			terrain: flatTerrain(96),
			rules: { ...game, brains: [brain], buffs: [...(game.buffs ?? []), { id: 'tithe', name: 'Blood Tithe', paysWithHealth: 1 }] },
			seed: 5,
			players
		})
		world.spawn('hall', ENEMY, { x: 70, z: 70 })
		const hero = world.spawn('hero', ENEMY, { x: 50, z: 50 })
		const hurt = world.spawn('soldier', ENEMY, { x: 51, z: 50 })
		hurt.health = 100
		hold(world, PLAYER, [world.spawn('soldier', PLAYER, { x: 60, z: 50 }).id])
		applyBuff(world, hero, 'tithe')
		// mana coming back a point a second: never the 10 the heal costs in time
		hero.mana = 0
		seat(world, brain)
		run(world, 3, () => hurt.health > 100)
		expect(hurt.health).toBeGreaterThan(100)
		expect(hero.health).toBeLessThan(hero.maxHealth)
	})

	it('the brain’s say goes first: null holds the spell, an aim of its own is used; spells: false casts nothing', async () => {
		const held = await heroAndFriendOf({ spells: { heal: () => null } })
		run(held.world, 3)
		expect(held.hurt.health).toBe(100)
		// healed: another friend, not the one the kit would pick
		let other: Entity | undefined
		const aimed = await heroAndFriendOf({ spells: { heal: () => (other ? { point: other.pos, target: other.id } : null) } })
		other = aimed.world.spawn('soldier', ENEMY, { x: 49, z: 50 })
		other.health = 120
		run(aimed.world, 3, () => other!.health > 120)
		expect(other.health).toBeGreaterThan(120)
		expect(aimed.hurt.health).toBe(100)
		const silent = await heroAndFriendOf({ spells: false })
		run(silent.world, 3)
		expect(silent.hurt.health).toBe(100)
	})
})

describe('items', () => {
	it('a hero drinks its potion when hurt, and picks up what lies about', async () => {
		const brain = fighting()
		const world = await worldOf([brain])
		const hero = world.spawn('hero', ENEMY, { x: 50, z: 50 })
		giveItem(world, hero, createItem(world, 'potion'))
		hero.health = 50
		const ai = seat(world, brain)
		run(world, 2, () => hero.health > 140)
		expect(hero.health).toBeGreaterThan(140)
		expect(slotsOf(hero)!.some((slot) => slot?.item === 'potion')).toBe(false)
		// a thing on the ground six away: picked up by the idle hero
		dropOnGround(world, createItem(world, 'boots'), { x: 56, z: 50 })
		run(world, 8, () => slotsOf(hero)!.some((slot) => slot?.item === 'boots'))
		expect(slotsOf(hero)!.some((slot) => slot?.item === 'boots')).toBe(true)
		void ai
	})

	it('drinks nothing whose uses are spent, until one comes back (GP5)', async () => {
		const brain = fighting()
		const world = await worldOf([brain])
		const hero = world.spawn('hero', ENEMY, { x: 50, z: 50 })
		const flask = createItem(world, 'flask')
		flask.state!.charges = 0
		flask.state!.refill = 3
		giveItem(world, hero, flask)
		hero.health = 50
		const refused: string[] = []
		world.events.on(messageSent, (said) => said.player === ENEMY && refused.push(said.message.key))
		seat(world, brain)
		run(world, 1)
		expect(hero.health).toBeLessThan(100)
		expect(refused).not.toContain('notReady')
		run(world, 4, () => hero.health > 140)
		expect(hero.health).toBeGreaterThan(140)
	})

	it('a hero with nothing to do walks to a shop in reach and buys what its list says, paying through the purse', async () => {
		async function shopOf(options: MicroOptions = {}, gold = 1000) {
			const brain = fighting(options)
			const world = await worldOf([brain])
			world.spawn('shop', ENEMY, { x: 58, z: 70 })
			world.player(ENEMY).resources.gold = gold
			const hero = world.spawn('hero', ENEMY, { x: 72, z: 76 })
			const ai = seat(world, brain)
			return { world, ai, hero }
		}
		// the kit's list: the cheapest thing that heals, one of it
		const { world, ai, hero } = await shopOf()
		run(world, 20, () => slotsOf(hero)!.some((slot) => slot?.item === 'potion'))
		expect(slotsOf(hero)!.some((slot) => slot?.item === 'potion')).toBe(true)
		expect(world.player(ENEMY).resources.gold).toBe(950)
		expect(lines(ai).some((line) => /^hero \d+ goes to the shop at \(\d+, \d+\) for a Potion$/.test(line))).toBe(true)
		expect(lines(ai).some((line) => /^hero \d+ buys a Potion at the shop$/.test(line))).toBe(true)
		// and no second one: it carries one already
		run(world, 5)
		expect(slotsOf(hero)!.filter((slot) => slot?.item === 'potion').length).toBe(1)
		// a list of the game's: boots first, then a dagger, two of them
		const listed = await shopOf({ shopping: [{ item: 'boots' }, { item: 'dagger', count: 2 }] })
		run(listed.world, 30, () => slotsOf(listed.hero)!.filter((slot) => slot?.item === 'dagger').length === 2)
		expect(
			slotsOf(listed.hero)!
				.map((slot) => slot?.item)
				.filter(Boolean)
				.sort()
		).toEqual(['boots', 'dagger', 'dagger'])
		// not without the money, nor when told not to buy
		const poor = await shopOf({}, 40)
		run(poor.world, 10)
		expect(slotsOf(poor.hero)!.every((slot) => slot === null)).toBe(true)
		const frugal = await shopOf({ buyItems: false })
		run(frugal.world, 10)
		expect(slotsOf(frugal.hero)!.every((slot) => slot === null)).toBe(true)
		expect(frugal.ai.report().micro!.shopping).toEqual([])
	}, 60_000)
})

describe('mercenaries', () => {
	it('a hero with nothing to do walks to a camp in reach and hires the strongest for its price, with money to spare (RV92)', async () => {
		async function campOf(options: MicroOptions = {}, gold = 1000) {
			const brain = fighting(options)
			const world = await worldOf([brain])
			world.spawn('camp', NEUTRAL, { x: 58, z: 70 })
			for (const z of [80, 84]) world.spawn('supply', ENEMY, { x: 80, z })
			world.player(ENEMY).resources.gold = gold
			const hero = world.spawn('hero', ENEMY, { x: 72, z: 76 })
			const ai = seat(world, brain)
			return { world, ai, hero }
		}
		const of = (world: World, type: string) =>
			[...world.entities.values()].filter((each) => each.alive && each.owner === ENEMY && each.def.id === type).length
		// the kit's: an ogre (more for its price than a kobold), never the camp's hero, four at the most
		const { world, ai } = await campOf({}, 2000)
		run(world, 20, () => of(world, 'ogre') > 0)
		expect(of(world, 'ogre')).toBe(1)
		expect(world.player(ENEMY).resources.gold).toBe(1800)
		expect(lines(ai).some((line) => /^hero \d+ goes to the camp at \(\d+, \d+\) to hire an Ogre$/.test(line))).toBe(true)
		expect(lines(ai).some((line) => line === 'hires an Ogre at the camp')).toBe(true)
		run(world, 120)
		// four at the most, so long as the supply has room
		expect(world.player(ENEMY).supplyCap).toBeGreaterThan(world.player(ENEMY).supplyUsed)
		expect(of(world, 'ogre')).toBe(4)
		expect(of(world, 'kobold') + of(world, 'mage')).toBe(0)
		// a list of the game's: two kobolds, then the hero
		const listed = await campOf({ hiring: [{ unit: 'kobold', count: 2 }, { unit: 'mage' }] })
		run(listed.world, 60, () => of(listed.world, 'mage') > 0)
		expect([of(listed.world, 'kobold'), of(listed.world, 'mage'), of(listed.world, 'ogre')]).toEqual([2, 1, 0])
		// not without money to spare, nor told not to hire; the report says who is on the way
		const poor = await campOf({}, 300)
		run(poor.world, 20)
		expect(of(poor.world, 'ogre')).toBe(0)
		const told = await campOf({ hireUnits: false }, 2000)
		run(told.world, 20)
		expect(of(told.world, 'ogre')).toBe(0)
		expect(told.ai.report().micro!.hiring).toEqual([])
	}, 60_000)
})

describe('heroes', () => {
	it('a hero learns its skills in the order given, as its levels allow; the kit’s order is the ultimate first', async () => {
		const brain = fighting({ heroes: [{ type: 'hero', skills: ['guard', 'heal', 'guard', 'shout'] }] })
		const world = await worldOf([brain])
		const hero = world.spawn('hero', ENEMY, { x: 50, z: 50 })
		const ai = seat(world, brain)
		const level = (id: string) => hero.abilities.find((ability) => ability.id === id)?.level
		expect(level('guard')).toBe(1)
		expect(ai.report().micro!.heroes).toEqual([{ id: hero.id, type: 'hero', level: 1, next: 'heal' }])
		setHeroLevel(world, hero, 3)
		run(world, 2)
		expect(level('heal')).toBe(1)
		expect(level('guard')).toBe(2)
		// past the list: the kit's order. At level 6 the ultimate can be had
		setHeroLevel(world, hero, 6)
		run(world, 2)
		expect(level('shout')).toBe(1)
		expect(level('rally')).toBe(1)
		// a function of the game's
		const own = fighting({
			heroes: [{ type: 'hero', skills: (_ai, _hero, learnable) => learnable.find((skill) => skill.id === 'shout')?.id }]
		})
		const other = await worldOf([own])
		const aura = other.spawn('hero', ENEMY, { x: 50, z: 50 })
		seat(other, own)
		expect(aura.abilities.find((ability) => ability.id === 'shout')?.level).toBe(1)
	})

	it('the melee player makes the heroes its brain lists, in order, and rolls a chance once', async () => {
		async function altarOf(options: MicroOptions) {
			const brain = meleeBrain.with({ id: 'test.heroes', settings: { micro: options } })
			const world = await worldOf([brain])
			const altar = world.spawn('altar', ENEMY, { x: 60, z: 70 })
			world.player(ENEMY).resources.gold = 2000
			world.player(ENEMY).resources.lumber = 500
			const system = world.computers.seat(ENEMY, {
				enemyBases: [{ x: 20, z: 20 }],
				settings: { army: { firstAttack: 10_000 } },
				brain
			}) as ComputerSystem<Brain>
			run(world, 3, () => (productionOf(altar)?.queue.length ?? 0) > 0)
			return { world, altar, ai: system.computer }
		}
		const listed = await altarOf({ heroes: [{ type: 'mage' }, { type: 'hero' }] })
		expect(productionOf(listed.altar)?.queue[0]).toMatchObject({ kind: 'unit', id: 'mage' })
		// a chance of nothing: the first is passed over, once and for all
		const rolled = await altarOf({ heroes: [{ type: 'mage', chance: 0 }, { type: 'hero' }] })
		expect(productionOf(rolled.altar)?.queue[0]).toMatchObject({ kind: 'unit', id: 'hero' })
		expect(rolled.ai.save().areas!.micro?.rolled).toEqual({ '0': false })
		// the kit's: the first the altar trains
		const plain = await altarOf({})
		expect(productionOf(plain.altar)?.queue[0]).toMatchObject({ kind: 'unit', id: 'hero' })
	}, 30_000)
})

describe('the memory and the game', () => {
	it('keeps whom each squad hits and who fled through a save', async () => {
		const brain = fighting()
		const world = await worldOf([brain])
		const soldiers = row(world, ENEMY, 3, { x: 48, z: 48 })
		const weak = world.get(soldiers[0])!
		weak.health = 40
		const healer = world.spawn('healer', PLAYER, { x: 41, z: 42 })
		hold(world, PLAYER, [healer.id, ...row(world, PLAYER, 2, { x: 41, z: 40 })])
		const ai = seat(world, brain)
		ai.squads.make('wave', soldiers, { retreatAt: false }).attack({ x: 41, z: 41 })
		run(world, 6, () => !!ai.squads.named('fleeing'))
		const memory = ai.save().areas!.micro!
		expect(memory.focus.wave).toMatchObject({ target: healer.id })
		expect(memory.fled[weak.id]).toMatchObject({ squad: 'wave', to: { x: 70, z: 70 }, why: 'hurt' })
		const loaded = await loadWorld(saveWorld(world), { rules: { ...game, brains: [brain] } })
		const again = brainOf(loaded, ENEMY)!
		expect(again.save().areas!.micro).toEqual(memory)
		expect(again.squads.named('fleeing')?.data.units).toEqual([weak.id])
	}, 30_000)

	it('plays the same game twice, and on from a save, two melee computers fighting it out', async () => {
		const both = { ...game, brains: [meleeBrain] }
		const make = async () => {
			const world = await createWorld({ terrain: flatTerrain(64), rules: both, seed: 9, players })
			for (const [player, at] of [
				[PLAYER, { x: 14, z: 14 }],
				[ENEMY, { x: 50, z: 50 }]
			] as const) {
				world.spawn('hall', player, at)
				world.spawn('mine', NEUTRAL, { x: at.x + 12, z: at.z })
				for (let i = 0; i < 4; i++) world.spawn('worker', player, { x: at.x + 2 + i * 1.3, z: at.z + 5 })
				row(world, player, 3, { x: at.x - 6, z: at.z + 8 })
				row(world, player, 2, { x: at.x - 6, z: at.z + 11 }, 'archer')
				world.spawn('hero', player, { x: at.x - 3, z: at.z + 8 })
				world.player(player).resources.gold = 500
			}
			world.computers.seat(PLAYER, { enemyBases: [{ x: 50, z: 50 }], settings: { army: { firstAttack: 5, waveSize: 3 } }, brain: meleeBrain })
			world.computers.seat(ENEMY, { enemyBases: [{ x: 14, z: 14 }], settings: { army: { firstAttack: 5, waveSize: 3 } }, brain: meleeBrain })
			return world
		}
		expect(await checkDeterminism(make, { ticks: 900, from: 300, rules: both })).toEqual({ twice: null, fromSave: null })
	}, 120_000)
})
