/**
 * One schema for what a brain plays by (design review B2): every layer (the brain's, the game's defaults, the
 * difficulty, the personality, the map's, the seat's) speaks `AiSettings`, keyed by area under the area's own names, and
 * each area reads its own from `ai.settings`, the highest layer that says a value winning. The classic flags are taken
 * into the area they name in the layer that says them; what a module was made with is under every layer
 */
import { describe, expect, it } from 'vitest'
import { type ComputerSystem, createMap, createWorldFromMap, type Rules } from '@v12-engine/engine'
import { type AiSettings, type Brain, Defence, Economy, meleeArmyOf, meleeBrain, Micro, resolveSettings, Scouting, Team, Waves } from '@v12-engine/engine/ai'
import { fixtureGame } from '@v12-engine/engine/testing'

const ENEMY = 2
const LAYERS = ['brain', 'game', 'difficulty', 'personality', 'map', 'seat'] as const

/** What layer `i` says of every area: a value of its own for each */
const said = (i: number): AiSettings => ({
	economy: { workers: 1 + i },
	defence: { radius: 10 + i },
	scouting: { lookEvery: 30 + i },
	micro: { unitsFlee: 0.1 + i / 100 },
	squads: { retreatAt: 0.2 + i / 100 },
	team: { helpOdds: 0.3 + i / 100 },
	waves: { groups: [{ id: `g${i}`, units: { soldier: 1 } }] },
	plans: { production: { research: [`r${i}`] }, build: { wants: [{ id: `w${i}`, type: 'tower' }] } },
	army: { firstAttack: 100 + i },
	heroes: { most: i },
	lanes: { lanes: [`l${i}`] },
	weights: { attack: 1 + i / 10 }
})

/** The melee brain seated with every layer up to `top` saying its own of every area */
async function seatedUpTo(top: number): Promise<Brain> {
	const at = (layer: (typeof LAYERS)[number]) => {
		const i = LAYERS.indexOf(layer)
		return i <= top ? said(i) : undefined
	}
	const brain = meleeBrain.with({ id: 'test.layered', settings: at('brain') })
	const fixture = fixtureGame()
	const game: Rules = {
		...fixture,
		brains: [brain],
		ai: {
			...(at('game') && { defaults: at('game') }),
			difficulties: { told: { ...at('difficulty') } },
			personalities: { leaning: { ...at('personality') } }
		}
	}
	const map = createMap({ width: 64, depth: 64, players: 2 })
	map.players[1].controller = 'computer'
	if (at('map')) map.players[1].data = { ai: { settings: at('map') } }
	const world = await createWorldFromMap({ map, rules: game, seed: 1 })
	return (
		world.computers.seat(ENEMY, { enemyBases: [], difficulty: 'told', personality: 'leaning', settings: at('seat'), brain }) as ComputerSystem<Brain>
	).computer
}

describe('the settings of a brain', () => {
	it('are layered, every layer over every area: the highest that says a value wins, and each area reads it', async () => {
		for (let top = 0; top < LAYERS.length; top++) {
			const ai = await seatedUpTo(top)
			const near = (value: number) => expect.closeTo(value, 6)
			// each area, as it reads its own
			expect(ai.area(Economy).options.workers, LAYERS[top]).toBe(1 + top)
			expect(ai.area(Defence).radius).toBe(10 + top)
			expect(ai.area(Scouting).lookEvery).toBe(30 + top)
			expect(ai.area(Micro).options.unitsFlee).toEqual(near(0.1 + top / 100))
			expect(ai.squads.defaults.retreatAt).toEqual(near(0.2 + top / 100))
			expect(ai.area(Team).options.helpOdds).toEqual(near(0.3 + top / 100))
			expect(ai.plans.production.settings.research).toEqual([`r${top}`])
			expect(meleeArmyOf(ai).firstAttack).toBe(100 + top)
			expect(ai.settings.heroes?.most).toBe(top)
			expect(ai.settings.lanes?.lanes).toEqual([`l${top}`])
			expect(ai.settings.weights?.attack).toEqual(near(1 + top / 10))
			// what adds to the layers under it: each layer's, lowest first
			const every = Array.from({ length: top + 1 }, (_, i) => i)
			expect(ai.area(Waves).options.groups?.map((group) => group.id)).toEqual(every.map((i) => `g${i}`))
			expect(ai.plans.build.settings.wants?.map((want) => want.id)).toEqual(every.map((i) => `w${i}`))
		}
	}, 30_000)

	it('take a flag into the area it names in its own layer, so that a higher layer’s word goes over it either way', () => {
		// a flag under, the area's own name over
		expect(resolveSettings([{ flags: { kite: true } }, { micro: { kite: false } }]).micro?.kite).toBe(false)
		// the area's own name under, a flag over
		expect(resolveSettings([{ micro: { kite: false } }, { flags: { kite: true } }]).micro?.kite).toBe(true)
		// in one layer, the area's own name
		expect(resolveSettings([{ micro: { kite: false }, flags: { kite: true } }]).micro?.kite).toBe(false)
		// a share: a number, never, or the share under it (the area's own where none is)
		expect(resolveSettings([{ flags: { unitsFlee: 0.4 } }]).micro?.unitsFlee).toBe(0.4)
		expect(resolveSettings([{ micro: { unitsFlee: 0.4 } }, { flags: { unitsFlee: false } }]).micro?.unitsFlee).toBe(false)
		expect(resolveSettings([{ micro: { unitsFlee: 0.4 } }, { flags: { unitsFlee: true } }]).micro?.unitsFlee).toBe(0.4)
		expect(resolveSettings([{ micro: { unitsFlee: false } }, { flags: { unitsFlee: true } }]).micro?.unitsFlee).toBeUndefined()
		// Groups Flee is the squads' retreat, Scout off the scouting's, Rebuild the build plan's
		expect(resolveSettings([{ flags: { groupsFlee: false, scout: false, rebuild: false } }])).toMatchObject({
			squads: { retreatAt: false },
			scouting: { scout: false },
			plans: { build: { rebuild: false } }
		})
		// a flag no area has a name for stays a flag
		expect(resolveSettings([{ flags: { noMercy: true } }])).toEqual({ flags: { noMercy: true } })
	})

	it('are over what a module was made with: the melee player’s one hall past its first, none on easy', async () => {
		const seated = async (difficulty: string) => {
			const map = createMap({ width: 64, depth: 64, players: 2 })
			const world = await createWorldFromMap({ map, rules: { ...fixtureGame(), brains: [meleeBrain] }, seed: 1 })
			return (world.computers.seat(ENEMY, { enemyBases: [], difficulty, brain: meleeBrain }) as ComputerSystem<Brain>).computer
		}
		expect((await seated('normal')).area(Economy).options.expansions).toBe(1)
		expect((await seated('easy')).area(Economy).options.expansions).toBe(0)
		expect((await seated('hard')).area(Economy).options.expansions).toBe(2)
	})
})
