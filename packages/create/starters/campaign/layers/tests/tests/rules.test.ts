/** The rules, tested with no page: a world steps here as it does in a page (`@v12-engine/engine/testing`) */
import {
	carryIn,
	carryOut,
	checkMap,
	checkRules,
	createRegistry,
	createWorldFromMap,
	type HeroRecord,
	isGateOpen,
	learn,
	MAP_NEUTRAL,
	missionWon,
	newCampaignProgress,
	readCampaignProgress,
	type World,
	heroOf,
	heroCallings
} from '@v12-engine/engine'
import { checkDeterminism, order, run, simulate, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { homecomingCarry, type RoadData, siegeCarriedIn, warlordCarry } from '../src/campaign/carry'
import { kills } from '../src/campaign/kills'
import { builtWaves, FIRST_WAIT, readWaves, siegeWaves, wavesOf } from '../src/campaign/waves'
import { warlord } from '../src/campaign/missions/warlord'
import { mapNamed, maps } from '../src/maps'
import { ENEMY, game, PLAYER, UNIT } from '../src/game'
import wavesFile from '../src/campaign/waves.json'

const rules = game.toRules()
const registry = createRegistry(rules)
/** What the game does as a world of it starts: the mission of its map (`game.onStart`), at once */
const onStart = game.toStart()!

/** A mission's world, started as the page starts it (`game.onStart`: the mission of its map) */
async function mission(name: string): Promise<World> {
	const map = mapNamed(name)
	const world = await createWorldFromMap({ map, rules, seed: 1 })
	await onStart(world, { map })
	return world
}

/** Steps `seconds` of the game */
function play(world: World, seconds: number): void {
	for (let i = 0; i < seconds * world.tickRate; i++) world.step()
}

const standing = (world: World, owner: number, type: string) =>
	[...world.index.ownedBy(owner)].filter((entity) => entity.alive && entity.def.id === type)

describe('the maps', () => {
	it.each(Object.keys(maps))('%s has nothing wrong with it', (name) => {
		const problems = checkMap(mapNamed(name), registry).filter((problem) => problem.error)
		expect(problems).toEqual([])
	})
})

describe('mission one, Homecoming', () => {
	it('gives the objectives, puts up the outpost from its prefab, and seats the Red Hand', async () => {
		const world = await mission('homestead')
		expect(world.objectives.get(PLAYER, 'campaign.raze').progress?.max).toBeGreaterThan(2)
		expect(world.objectives.get(PLAYER, 'campaign.caravan').status).toBe('open')
		// the outpost: a tower and two walls where the map's point is, besides what the map places
		const outpost = world.map.point('outpost')
		const towers = standing(world, PLAYER, UNIT.tower).filter((tower) => Math.hypot(tower.pos.x - outpost.x, tower.pos.z - outpost.z) < 2)
		expect(towers).toHaveLength(1)
		expect(world.computers.get(ENEMY)).toBeDefined()
		world.dispose()
	})

	it('is won by burning every building of the camp, and lost when the hall falls', async () => {
		const won = await mission('homestead')
		play(won, 1)
		for (const entity of [...won.index.ownedBy(ENEMY)]) if (entity.def.kind === 'building') won.kill(entity)
		play(won, 1)
		expect(won.objectives.get(PLAYER, 'campaign.raze').status).toBe('done')
		expect(won.winner).toBe(won.player(PLAYER).team)
		won.dispose()

		const lost = await mission('homestead')
		for (const hall of standing(lost, PLAYER, UNIT.hall)) lost.kill(hall)
		play(lost, 1)
		expect(lost.objectives.get(PLAYER, 'campaign.hall').status).toBe('failed')
		expect(lost.winner).not.toBe(lost.player(PLAYER).team)
		lost.dispose()
	})

	it('pays for the caravan when one of the player’s walks into its region', async () => {
		const world = await mission('homestead')
		const caravan = world.map.regions.find((region) => region.name === 'caravan')!.shape
		const gold = world.player(PLAYER).resources.gold ?? 0
		world.spawn(UNIT.footman, PLAYER, { x: caravan.x, z: caravan.z })
		play(world, 1)
		expect(world.objectives.get(PLAYER, 'campaign.caravan').status).toBe('done')
		expect(world.player(PLAYER).resources.gold).toBe(gold + 200)
		world.dispose()
	})

	it('plays, the Red Hand’s computer thinking, with no error for a minute (simulate)', async () => {
		const map = mapNamed('homestead')
		// the mission seats the Red Hand's computer itself (`start`): simulate is told of none
		const [game] = await simulate({ rules: rules, map, computers: [], seconds: 60, onStart: (world) => void onStart(world, { map }) }, { seeds: [1] })
		expect(game.failed).toBeUndefined()
		expect(game.ticks).toBeGreaterThan(0)
	})
})

describe('mission two, The Siege', () => {
	it('plays the waves of waves.json, what the editor’s Waves panel writes', () => {
		expect(builtWaves()).toEqual(readWaves(wavesFile))
		expect(builtWaves().length).toBeGreaterThanOrEqual(3)
		expect(readWaves([{ units: [{ type: 'raider', count: 0 }] }, { units: [{ type: 'brute', count: 2 }], interval: -1 }, 'nothing'])).toEqual([
			{ units: [{ type: 'brute', count: 2 }], interval: 1, bonus: 0 }
		])
	})

	it('names its waves’ unit types to the editor, where Used by and Find references list them (ED2)', () => {
		const registry = createRegistry(rules)
		const asked = builtWaves()[0].units[0].type
		const uses = rules.editor!.references!({ type: asked }, Object.values(maps)[0], registry)
		expect(uses.length).toBeGreaterThan(0)
		expect(uses.every((use) => use.where === 'waves.json' && /^wave \d+$/.test(use.what))).toBe(true)
		expect(rules.editor!.references!({ type: 'nobody sends this' }, Object.values(maps)[0], registry)).toEqual([])
	})

	it('sends the first wave out of the war camp after a while, and shuts the gate as it comes', async () => {
		const world = await mission('fort')
		expect(isGateOpen(world, 'gate')).toBe(true)
		expect(wavesOf(world).phase).toBe('waiting')
		play(world, FIRST_WAIT + 2)
		expect(wavesOf(world).phase).not.toBe('waiting')
		expect(standing(world, ENEMY, UNIT.raider).length).toBeGreaterThan(0)
		expect(isGateOpen(world, 'gate')).toBe(false)
		world.dispose()
	})

	it('counts what each tower kills, for the view to pin over it (kills, sent to everyone)', async () => {
		const world = await mission('fort')
		play(world, FIRST_WAIT + 4)
		const [tower] = standing(world, PLAYER, UNIT.tower)
		const [first, second] = standing(world, ENEMY, UNIT.raider)
		world.kill(first, tower)
		expect(tower.get(kills)).toBe(1)
		// one that falls to something else is not the tower's
		world.kill(second)
		expect(tower.get(kills)).toBe(1)
		world.dispose()
	})

	it('is won once every wave is beaten', async () => {
		const world = await mission('fort')
		play(world, FIRST_WAIT + 2)
		for (let wave = 0; wave < siegeWaves(world).length; wave++) {
			// every raider of the wave down
			play(world, 20)
			for (const raider of [...world.index.ownedBy(ENEMY)]) if (raider.def.kind === 'unit') world.kill(raider)
			play(world, 1)
			if (wave < siegeWaves(world).length - 1) {
				expect(isGateOpen(world, 'gate')).toBe(true)
				play(world, 30)
			}
		}
		expect(world.objectives.get(PLAYER, 'campaign.hold').status).toBe('done')
		expect(world.winner).toBe(world.player(PLAYER).team)
		world.dispose()
	})
})

describe('what goes on to the next mission', () => {
	it('takes the footmen who came through Homecoming, three at most, and the caravan, into the Siege', async () => {
		const home = await mission('homestead')
		// four footmen at the end, one of them hurt: the three healthiest go on
		const footmen = standing(home, PLAYER, UNIT.footman)
		const more = [home.spawn(UNIT.footman, PLAYER, { x: 20, z: 20 }), home.spawn(UNIT.footman, PLAYER, { x: 22, z: 20 })]
		const hurt = more[0]
		hurt.health = 10
		home.objectives.complete(PLAYER, 'campaign.caravan')
		const carried = homecomingCarry(home)
		expect(footmen.length + more.length).toBe(4)
		expect(carried.footmen).toHaveLength(3)
		expect(carried.footmen.every((record) => record.type === UNIT.footman && record.health === 1)).toBe(true)
		expect(carried.caravan).toBe(true)
		// kept as the campaign keeps it, and read back
		const won = missionWon(newCampaignProgress<RoadData>('campaign', 'homecoming'), 'homecoming', 600, carryOut(home, PLAYER), 'siege', carried)
		const kept = readCampaignProgress(JSON.parse(JSON.stringify(won)))
		home.dispose()

		const map = mapNamed('fort')
		const fort = await createWorldFromMap({ map, rules, seed: 1 })
		onStart(fort, { map })
		const before = { footmen: standing(fort, PLAYER, UNIT.footman).length, gold: fort.player(PLAYER).resources.gold ?? 0 }
		siegeCarriedIn(fort, map, kept.data as Partial<RoadData>)
		expect(standing(fort, PLAYER, UNIT.footman)).toHaveLength(before.footmen + 3)
		expect(fort.player(PLAYER).resources.gold).toBe(before.gold + 100)
		fort.dispose()
	})
})

describe('mission three, The Warlord', () => {
	/** Aldric as he might come out of the siege: level 3, Holy Light learned twice, a sword in his bag */
	const seasoned: HeroRecord = {
		type: UNIT.knight,
		name: 'hero',
		level: 3,
		xp: 0,
		points: 0,
		abilities: { holyLight: 2 },
		items: [{ item: 'steelSword', charges: 0 }, null, null, null, null, null]
	}

	it('brings the carried hero in where the map has one, with what he earned', async () => {
		const map = mapNamed('pass')
		const world = await createWorldFromMap({ map, rules, seed: 1 })
		const [hero] = carryIn(world, [seasoned], PLAYER, map.players[0].start!)
		onStart(world, { map })
		expect(heroOf(hero)?.level).toBe(3)
		expect(hero.abilities.find((ability) => ability.id === 'holyLight')?.level).toBe(2)
		expect(standing(world, PLAYER, UNIT.knight)).toHaveLength(1)
		world.dispose()
	})

	it('is harder on hard and easier on easy, its computer seated on the campaign’s difficulty', async () => {
		const on = async (difficulty: string) => {
			const map = mapNamed('pass')
			const world = await createWorldFromMap({ map, rules, seed: 1 })
			// what the campaign's scene does before a mission seats its computers
			world.computers.defaults = { difficulty }
			warlord(world, true, difficulty)
			return world
		}
		const hard = await on('hard')
		expect(standing(hard, ENEMY, UNIT.brute).some((brute) => hard.nameOf(brute) === 'guard4')).toBe(true)
		expect((hard.computers.get(ENEMY)?.computer as { profile?: { difficulty?: string } }).profile?.difficulty).toBe('hard')
		const easy = await on('easy')
		const varga = easy.named('warlord')!
		expect(varga.health).toBe(Math.round(varga.maxHealth * 0.75))
		expect(easy.named('guard4')).toBeUndefined()
		hard.dispose()
		easy.dispose()
	})

	it('lets the player choose a duel: the guards stand down, Varga is rallied, and the campaign keeps the answer', async () => {
		const world = await mission('pass')
		play(world, 0.5)
		expect(warlordCarry(world)).toEqual({})
		world.issue({ type: 'cinematicChoice', player: PLAYER, cinematic: 'campaign.parley', question: 'How does this end?', choice: 'duel' })
		play(world, 0.5)
		for (const name of ['guard1', 'guard2', 'guard3']) expect(world.named(name)?.owner).toBe(MAP_NEUTRAL)
		expect(world.named('warlord')?.buffs.some((buff) => buff.id === 'rallied')).toBe(true)
		expect(warlordCarry(world)).toEqual({ parley: 'duel' })
		world.dispose()
	})

	it('frees the prisoners when the hero reaches the cells, and is won when Varga falls, lost when Aldric does', async () => {
		const freed = await mission('pass')
		const cells = freed.map.regions.find((region) => region.name === 'cells')!.shape
		freed.spawn(UNIT.footman, PLAYER, { x: cells.x, z: cells.z })
		play(freed, 1)
		expect(freed.objectives.get(PLAYER, 'campaign.prisoners').status).toBe('done')
		expect(standing(freed, PLAYER, UNIT.prisoner).length).toBeGreaterThan(0)
		freed.kill(freed.named('warlord')!)
		// the outro plays for the player first; nobody watches here, so it ends at once
		play(freed, 3)
		expect(freed.objectives.get(PLAYER, 'campaign.warlord').status).toBe('done')
		expect(freed.winner).toBe(freed.player(PLAYER).team)
		freed.dispose()

		const lost = await mission('pass')
		lost.kill(lost.named('hero')!)
		play(lost, 1)
		expect(lost.objectives.get(PLAYER, 'campaign.hero').status).toBe('failed')
		expect(lost.winner).not.toBe(lost.player(PLAYER).team)
		lost.dispose()
	})
})

describe('the hero', () => {
	it('is a Vanguard and a Keeper, of the engine’s callings', () => {
		expect(heroCallings(registry, registry.unit(UNIT.knight)).map(({ calling, strength }) => [calling.name, strength])).toEqual([
			['Vanguard', 3],
			['Keeper', 2]
		])
	})

	it('brings two of the engine’s hero spells, Barrier and Purify, and the shop names his items’ tags', () => {
		expect(registry.unit(UNIT.knight).hero!.spells).toEqual(['barrier', 'purify'])
		expect(['barrier', 'purify'].map((id) => registry.ability(id).name)).toEqual(['Barrier', 'Purify'])
		// of the set, only what he brings
		expect(rules.abilities!.some((ability) => ability.id === 'flash')).toBe(false)
		expect(rules.tags!.map((tag) => tag.id).sort()).toEqual(['attack', 'consumable', 'health', 'movement'])
	})

	it('heals a friend with Holy Light once he has learned it', async () => {
		const world = await testWorld(rules)
		const hero = world.spawn(UNIT.knight, PLAYER, { x: 20, z: 20 })
		const footman = world.spawn(UNIT.footman, PLAYER, { x: 22, z: 20 })
		learn(world, hero, 'holyLight')
		footman.health = 100
		order(world, [hero], { type: 'cast', ability: 'holyLight', target: footman.id })
		run(world, 3, () => footman.health > 200)
		expect(footman.health).toBeGreaterThan(200)
		world.dispose()
	})

	it('strikes with Judgement, an effect of the game’s own, and heals for what it took', async () => {
		const world = await testWorld(rules)
		const hero = world.spawn(UNIT.knight, PLAYER, { x: 20, z: 20 })
		// something of the enemy's that does not hit back: what the strike took is then the strike's alone
		const captive = world.spawn(UNIT.prisoner, ENEMY, { x: 23, z: 20 })
		learn(world, hero, 'judgement')
		hero.health = 300
		// a tick first: an enemy is a target once it is seen, and the fog is worked out as the game steps
		run(world, 0.1)
		order(world, [hero], { type: 'cast', ability: 'judgement', target: captive.id })
		run(world, 3, () => captive.health <= captive.maxHealth - 120)
		expect(captive.maxHealth - captive.health).toBeGreaterThanOrEqual(120)
		expect(hero.health).toBeGreaterThanOrEqual(300 + 120 - 1)
		world.dispose()
	})
})

describe('the rules', () => {
	it('fit together: every id they name is theirs, every effect has a handler (checkRules)', () => {
		expect(checkRules(rules).filter((problem) => problem.level === 'error')).toEqual([])
	})
})

describe('each mission', () => {
	// the same game every time it is played from its start, and from a save of it: what a replay, a save that goes on
	// and a game over the wire stand on. A rule that reads Math.random or the clock is found here, with its tick
	it.each(Object.keys(maps))(
		'%s comes out the same, played twice and on from a save',
		async (name) => {
			const report = await checkDeterminism(() => mission(name), { ticks: 600, from: 150, rules })
			expect(report).toEqual({ twice: null, fromSave: null })
		},
		120_000
	)
})
