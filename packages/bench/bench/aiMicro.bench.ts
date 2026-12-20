/**
 * Does the micro win (AI plan C2)? The melee brain with the micro module as it is, against the melee player as it was
 * before C2 (focus fire on the casters and then the weakest, spells, potions, nothing else: the module with every new
 * knob off), on maps of melee's generator for two, each seed played twice with the sides swapped, so that a start
 * that favours one side counts for both. A game ends with a winner, or at the time cap as a draw, where the side with
 * more left standing (its units' and buildings' strength and health) is said to lead.
 *
 * Printed: the wins of each, the draws, how long the games took. Run with `npm run bench -- bench/aiMicro.bench.ts`;
 * `SEEDS=10` for fewer games, `CAP=600` for a shorter cap (seconds of the game)
 */
import { it } from 'vitest'
import { createRegistry, createWorldFromMap, generateMap } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { type BrainDef, meleeBrain } from '@v12-engine/engine/ai'
import { melee } from 'example/src/games/melee'

const SIZE = 128
const SEEDS = Number(process.env.SEEDS ?? 20)
const CAP = Number(process.env.CAP ?? 1800)

/** The melee player as it was before C2: the module kept to what the legacy player did by itself */
const before: BrainDef = meleeBrain.with!({
	id: 'core.meleeBeforeC2',
	settings: {
		micro: { targets: [{ match: 'caster', weight: 2 }], kite: false, unitsFlee: false, heroesFlee: false, smartArtillery: false, buyItems: false }
	}
})

async function game(seed: number, swapped: boolean): Promise<{ winner: 'micro' | 'before' | 'draw'; leads?: 'micro' | 'before'; seconds: number }> {
	const registry = createRegistry(melee)
	const map = generateMap(melee.generator!, { seed, width: SIZE, depth: SIZE, players: 2 }, registry).map
	const world = await createWorldFromMap({ map, rules: { ...melee, brains: [meleeBrain, before] }, seed, onError: 'end' })
	const starts = map.players.filter((player) => player.start)
	const brains = swapped ? [before, meleeBrain] : [meleeBrain, before]
	starts.forEach((player, i) => {
		const enemyBases = starts.filter((other) => other.id !== player.id).map((other) => other.start!)
		world.computers.seat(player.id, { enemyBases, difficulty: 'normal', brain: brains[i] })
	})
	const ticks = CAP * world.tickRate
	let tick = 0
	while (tick < ticks && world.winner === null && !world.failure) {
		world.step()
		tick++
	}
	const winner = world.winner
	const seconds = tick / world.tickRate
	if (world.failure) throw world.failure
	const name = (side: number) => (brains[side] === meleeBrain ? 'micro' : 'before') as 'micro' | 'before'
	if (winner !== null) {
		world.dispose()
		return { winner: name(starts.findIndex((player) => player.team === winner)), seconds }
	}
	// a draw: who has more left standing, by health
	const standing = starts.map((player) =>
		[...world.entities.values()].filter((entity) => entity.owner === player.id && entity.alive).reduce((sum, entity) => sum + entity.health, 0)
	)
	world.dispose()
	return { winner: 'draw', leads: standing[0] === standing[1] ? undefined : name(standing[0] > standing[1] ? 0 : 1), seconds }
}

it('the micro against the melee player before it, paired seeds', async () => {
	setDebugChecks(false)
	const tally = { micro: 0, before: 0, draw: 0 }
	const leads = { micro: 0, before: 0 }
	const lengths: number[] = []
	const lines: string[] = []
	for (let seed = 1; seed <= SEEDS; seed++) {
		for (const swapped of [false, true]) {
			const began = performance.now()
			const result = await game(seed, swapped)
			tally[result.winner]++
			if (result.leads) leads[result.leads]++
			lengths.push(result.seconds)
			lines.push(
				`seed ${seed}${swapped ? ' swapped' : ''}: ${result.winner}${result.leads ? `, ${result.leads} leads` : ''} in ${Math.round(result.seconds)} s (${((performance.now() - began) / 1000).toFixed(0)} s here)`
			)
			process.stdout.write(lines.at(-1)! + '\n')
		}
	}
	const mean = lengths.reduce((sum, value) => sum + value, 0) / lengths.length
	process.stdout.write(
		`AI micro vs before: micro ${tally.micro}, before ${tally.before}, draws ${tally.draw} (micro leads ${leads.micro}, before leads ${leads.before}) of ${lengths.length} games; a game ${Math.round(mean)} s of the game on average\n`
	)
}, 7_200_000)

/**
 * And the fight alone: two armies alike (six footmen, four riflemen, a priest, an Oathbreaker of level three) sent at each
 * other on a flat map, each side's hall behind it to run to, the micro on one side and the player as it was before C2
 * on the other; neither squad falls back as a whole (that is the squads', not the micro's). The seed jitters where
 * each unit stands. Who has fighters left wins; printed with what each side had left on average
 */
it('the micro against the melee player before it, the fight alone', async () => {
	setDebugChecks(false)
	const { createWorld, Rng, setHeroLevel } = await import('@v12-engine/engine')
	const { defineBrain, micro, squads } = await import('@v12-engine/engine/ai')
	const { flatTerrain } = await import('@v12-engine/engine/testing')
	// `MICRO='{"kite":false}'` tries the micro with some of it off: what each part is worth
	const tried = process.env.MICRO ? (JSON.parse(process.env.MICRO) as Record<string, unknown>) : {}
	const withMicro = defineBrain({ id: 'bench.micro', modules: [squads(), micro(tried)] })
	const asBefore = defineBrain({
		id: 'bench.before',
		modules: [
			squads(),
			micro({ targets: [{ match: 'caster', weight: 2 }], kite: false, unitsFlee: false, heroesFlee: false, smartArtillery: false, buyItems: false })
		]
	})
	const players = [
		{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0] as [number, number, number], neutral: true },
		{ id: 1, name: 'A', team: 1, color: [0, 0, 1] as [number, number, number] },
		{ id: 2, name: 'B', team: 2, color: [1, 0, 0] as [number, number, number] }
	]
	const tally = { micro: 0, before: 0, draw: 0 }
	const leads = { micro: 0, before: 0 }
	const left = { micro: 0, before: 0 }
	for (let seed = 1; seed <= SEEDS; seed++) {
		for (const swapped of [false, true]) {
			const world = await createWorld({ terrain: flatTerrain(96), rules: { ...melee, brains: [withMicro, asBefore] }, seed, players })
			const rng = new Rng(seed)
			const sides = [
				{ player: 1, home: { x: 14, z: 14 }, at: { x: 36, z: 36 } },
				{ player: 2, home: { x: 82, z: 82 }, at: { x: 60, z: 60 } }
			]
			const brains = swapped ? [asBefore, withMicro] : [withMicro, asBefore]
			const armies = sides.map(({ player, home, at }) => {
				world.spawn('townhall', player, home)
				const ids: number[] = []
				const put = (type: string, n: number) => {
					for (let i = 0; i < n; i++) ids.push(world.spawn(type, player, { x: at.x + rng.range(-4, 4), z: at.z + rng.range(-4, 4) }).id)
				}
				put('footman', 6)
				put('rifleman', 4)
				put('priest', 1)
				const hero = world.spawn('oathbreaker', player, at)
				setHeroLevel(world, hero, 3)
				ids.push(hero.id)
				return ids
			})
			const seats = sides.map((side, i) => world.computers.seat(side.player, { every: 0.5, brain: brains[i] }))
			for (let i = 0; i < 30; i++) world.step()
			seats.forEach((seat, i) => {
				const ai = (seat as unknown as { computer: import('@v12-engine/engine/ai').Brain }).computer
				ai.squads.make('army', armies[i], { retreatAt: false }).attack(sides[1 - i].at)
			})
			// alive and in the fight: what fled and lives at home is not fighting
			const fled = (i: number) =>
				(seats[i] as unknown as { computer: import('@v12-engine/engine/ai').Brain }).computer.squads.named('fleeing')?.data.units ?? []
			const fighters = (i: number) => armies[i].filter((id) => world.get(id)?.alive && !fled(i).includes(id)).length
			let tick = 0
			while (tick < 150 * world.tickRate && fighters(0) > 0 && fighters(1) > 0) {
				world.step()
				tick++
			}
			const name = (i: number) => (brains[i] === withMicro ? 'micro' : 'before') as 'micro' | 'before'
			const standing = [0, 1].map((i) => armies[i].reduce((sum, id) => sum + (world.get(id)?.alive ? world.get(id)!.health : 0), 0))
			left[name(0)] += standing[0]
			left[name(1)] += standing[1]
			const winner = fighters(0) && !fighters(1) ? name(0) : fighters(1) && !fighters(0) ? name(1) : 'draw'
			tally[winner]++
			// a fight that stalled: who has more health left leads it
			if (winner === 'draw' && standing[0] !== standing[1]) leads[name(standing[0] > standing[1] ? 0 : 1)]++
			process.stdout.write(
				`fight seed ${seed}${swapped ? ' swapped' : ''}: ${winner} in ${Math.round(tick / world.tickRate)} s, left ${name(0)} ${fighters(0)} (${Math.round(standing[0])} hp), ${name(1)} ${fighters(1)} (${Math.round(standing[1])} hp)\n`
			)
			world.dispose()
		}
	}
	const games = SEEDS * 2
	process.stdout.write(
		`AI micro vs before, the fight alone: micro ${tally.micro}, before ${tally.before}, draws ${tally.draw} (micro leads ${leads.micro}, before leads ${leads.before}) of ${games}; health left on average micro ${Math.round(left.micro / games)}, before ${Math.round(left.before / games)}\n`
	)
}, 1_800_000)
