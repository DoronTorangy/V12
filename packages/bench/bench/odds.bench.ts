/**
 * How good is `odds` (AI plan A4, calibrated in E3)? Twenty matchups of melee's units, each fought out on flat
 * ground from several seeds: the two sides set apart, told to attack-move into each other, and left to it (no brain
 * fights them: no focus fire, no spells cast, as the formula knows nothing of either) until one side is gone or two
 * minutes are up. The kit's prediction (`Strength.odds`, from the types alone) is set against what the fight implies.
 *
 * What a fight implies: Lanchester's square law, which `odds` is built on, says a side of strength A beating one of B
 * is left with √(A² − B²), so a winner left with the share r of its strength had odds of 1 / (2 − r²) (a mirror ends
 * near r = 0, odds 0.5; a rout near r = 1, odds 1). The same for the other side when it wins. Averaged over the seeds,
 * that is the observed odds the prediction is set against; off by more than 0.25 is a bug in the formula or a counter
 * the game should declare (`UnitTypeDef.ai`).
 *
 * Run with `npm run bench -- bench/odds.bench.ts` (`SEEDS=8` by default). Its estimate is summed up in `docs/ai/reference.md`
 */
import { it } from 'vitest'
import { createWorld, Rng, type World } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { defineBrain } from '@v12-engine/engine/ai'
import { brainOf, flatTerrain, thinkOnce } from '@v12-engine/engine/testing'
import { melee } from 'example/src/games/melee'

const SEEDS = Number(process.env.SEEDS ?? 8)
const A = 1
const B = 2
const FAR = 16

type Side = Record<string, number>
interface Matchup {
	name: string
	a: Side
	b: Side
}

const MATCHUPS: Matchup[] = [
	{ name: 'footmen mirror', a: { footman: 4 }, b: { footman: 4 } },
	{ name: 'riflemen mirror', a: { rifleman: 4 }, b: { rifleman: 4 } },
	{ name: 'footmen against riflemen', a: { footman: 4 }, b: { rifleman: 4 } },
	{ name: 'six footmen against four riflemen', a: { footman: 6 }, b: { rifleman: 4 } },
	{ name: 'footmen against ghouls', a: { footman: 4 }, b: { ghoul: 4 } },
	{ name: 'riflemen against crypt crawlers', a: { rifleman: 4 }, b: { cryptCrawler: 3 } },
	{ name: 'abominations against footmen', a: { abomination: 2 }, b: { footman: 5 } },
	{ name: 'gryphons against footmen (no anti-air)', a: { gryphon: 3 }, b: { footman: 4 } },
	{ name: 'gryphons against riflemen', a: { gryphon: 3 }, b: { rifleman: 4 } },
	{ name: 'gargoyles against riflemen', a: { gargoyle: 3 }, b: { rifleman: 4 } },
	{ name: 'gargoyles against ghouls (no anti-air)', a: { gargoyle: 3 }, b: { ghoul: 4 } },
	{ name: 'an Oathbreaker against three footmen', a: { oathbreaker: 1 }, b: { footman: 3 } },
	{ name: 'Stormcaller and footmen against Gravelord and ghouls', a: { stormcaller: 1, footman: 3 }, b: { gravelord: 1, ghoul: 3 } },
	{ name: 'Oathbreaker and footmen against Rime Witch and ghouls', a: { oathbreaker: 1, footman: 4 }, b: { rimeWitch: 1, ghoul: 4 } },
	{ name: 'priests and footmen against footmen', a: { priest: 2, footman: 4 }, b: { footman: 5 } },
	{ name: 'sorceresses and riflemen against riflemen', a: { sorceress: 2, rifleman: 3 }, b: { rifleman: 4 } },
	{ name: 'a catapult and footmen against footmen', a: { catapult: 1, footman: 4 }, b: { footman: 5 } },
	{ name: 'trolls against gnolls', a: { troll: 3 }, b: { gnoll: 3 } },
	{ name: 'ogres against footmen', a: { ogre: 2 }, b: { footman: 5 } },
	{ name: 'eight footmen against eight ghouls', a: { footman: 8 }, b: { ghoul: 8 } }
]

const players = [
	{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0] as [number, number, number], neutral: true },
	{ id: A, name: 'A', team: 1, color: [0, 0, 1] as [number, number, number] },
	{ id: B, name: 'B', team: 2, color: [1, 0, 0] as [number, number, number] }
]

/** A brain that only looks: what its view's strength says is the prediction */
const looker = defineBrain({ id: 'bench.looker', modules: [], knowledge: false })

/** Each side in a block around its point, a little moved by the seed */
function spawn(world: World, owner: number, side: Side, at: { x: number; z: number }, rng: Rng): number[] {
	const ids: number[] = []
	let i = 0
	for (const [type, count] of Object.entries(side))
		for (let n = 0; n < count; n++, i++)
			ids.push(world.spawn(type, owner, { x: at.x + (i % 3) * 1.6 + rng.next() - 0.5, z: at.z + Math.floor(i / 3) * 1.6 + rng.next() - 0.5 }).id)
	return ids
}

interface Fought {
	predicted: number
	observed: number
	aWon: boolean | null
	seconds: number
}

async function fight(matchup: Matchup, seed: number): Promise<Fought> {
	const world = await createWorld({
		terrain: flatTerrain(64),
		rules: { ...melee, brains: [looker] },
		seed,
		players: players.map((each) => ({ ...each }))
	})
	const rng = new Rng(seed * 7919)
	const a = spawn(world, A, matchup.a, { x: 32 - FAR / 2, z: 30 }, rng)
	const b = spawn(world, B, matchup.b, { x: 32 + FAR / 2, z: 30 }, rng)
	world.computers.seat(A, { brain: looker })
	thinkOnce(world, A)
	const strength = brainOf(world, A)!.view.strength
	const predicted = strength.odds(matchup.a, matchup.b)
	const worth = (ids: number[]) =>
		ids.reduce((sum, id) => {
			const entity = world.get(id)
			return entity?.alive ? sum + strength.of(entity.def.id) * Math.sqrt(Math.max(0, entity.health / entity.maxHealth)) : sum
		}, 0)
	const startA = worth(a)
	const startB = worth(b)
	world.issue({ type: 'order', player: A, entities: a, order: { type: 'attackMove', point: { x: 32 + FAR, z: 30 } } })
	world.issue({ type: 'order', player: B, entities: b, order: { type: 'attackMove', point: { x: 32 - FAR, z: 30 } } })
	const alive = (ids: number[]) => ids.some((id) => world.get(id)?.alive)
	let ticks = 0
	while (ticks < 120 * world.tickRate && alive(a) && alive(b)) {
		world.step()
		ticks++
	}
	const leftA = worth(a) / Math.max(1e-9, startA)
	const leftB = worth(b) / Math.max(1e-9, startB)
	const aStands = alive(a)
	const bStands = alive(b)
	world.dispose()
	// what the square law says the odds were, from what the winner kept; with both standing, their strengths left
	const observed = !aStands
		? 1 - 1 / (2 - leftB * leftB)
		: !bStands
			? 1 / (2 - leftA * leftA)
			: (leftA * startA) ** 2 / ((leftA * startA) ** 2 + (leftB * startB) ** 2)
	return { predicted, observed, aWon: aStands && !bStands ? true : bStands && !aStands ? false : null, seconds: ticks / 30 }
}

it('odds against fights: twenty matchups of melee', async () => {
	setDebugChecks(false)
	const rows: string[] = ['| Matchup | Predicted | Observed | A won | Off |', '| --- | --- | --- | --- | --- |']
	let off = 0
	for (const matchup of MATCHUPS) {
		const fought: Fought[] = []
		for (let seed = 1; seed <= SEEDS; seed++) fought.push(await fight(matchup, seed))
		const predicted = fought[0].predicted
		const observed = fought.reduce((sum, each) => sum + each.observed, 0) / fought.length
		const won = fought.filter((each) => each.aWon === true).length
		const miss = Math.abs(predicted - observed)
		if (miss > 0.25) off++
		rows.push(
			`| ${matchup.name} | ${predicted.toFixed(2)} | ${observed.toFixed(2)} | ${won} of ${fought.length} | ${miss.toFixed(2)}${miss > 0.25 ? ' ⚠' : ''} |`
		)
	}
	process.stdout.write(`${rows.join('\n')}\n${off} of ${MATCHUPS.length} off by more than 0.25\n`)
}, 600_000)
