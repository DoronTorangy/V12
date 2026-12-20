import { type UnitTypeDef, upgradesOf } from '#engine/defs'
import { Economy } from '../economy'
import { queueOf, upgradeOf } from '#engine/systems/productionQueue'
import type { Vec2 } from '#engine/math'
import { availableToPlayer } from '#engine/shared'
import { type Brain } from '#engine/ai/brain'
import { type AiModuleDef, defineModule } from '#engine/ai/module'
import type { Want } from '#engine/ai/plans/build'
import { flagOf } from '#engine/ai/profiles'
import type { AiRole } from '#engine/ai/roles'
import { type AiConditionData, evaluate } from '#engine/ai/rules'
import { HALL_REACH } from '../reach'

/*
 * What the melee player builds (AI plan, D3; the part of its turn that was `runConstruction`): a ladder of wants on
 * the brain's build plan (B3), most important first, as data (`MELEE_LADDER`) rather than code. Each rung names a
 * role (what the kit found the game's types are for, `roles.ts`) and how many of it, how important it is to the purse
 * (`priority`: a hall before a barracks before a workshop), what to keep spare for it, and when it holds. Two rungs
 * are worked out rather than looked up: `counter`, the building the best answer to their army needs (a blacksmith for
 * riflemen against flyers), and `tier`, the next tier of the hall. Supply is the production plan's (kept ahead of what
 * it trains), another hall by a free mine the economy's (`economy.expand`, 40), towers at a base raided often the
 * defence's. The plan works out the steps to each want (a blacksmith needs a barracks), the spots, the builders and
 * the purse, and builds anew what is lost. The wants stand (`keep`): they are set again each think with what it has
 * now in mind, and a game gives a ladder of its own (`build({ ladder })`) or leaves a rung out
 */

/**
 * One rung of the melee player's ladder of wants: what to have, by role, how many, how important, money to spare,
 * when. `counter` and `tier` are worked out each think (the file's comment); any other role is the first type of it
 * the player can make
 *
 * @beta
 */
export interface MeleeWant {
	/** The want's id on the build plan (`melee.barracks`): what the report shows, what `without` leaves out */
	id: string
	/**
	 * A role of the kit's (`hall`, `barracks`, `altar`, `workshop`, `tower`), or one worked out: `counter` (the
	 * building its best answer to their army needs), `tier` (the next tier of its hall), `expand` (another hall by a
	 * free mine once the mine at home runs low, FJ1)
	 */
	role: AiRole | 'counter' | 'tier' | 'expand'
	/** How many of it to have: 1 when left out */
	count?: number
	/** How important it is to the purse: a want of more goes first and may spend what is held for one of less */
	priority: number
	/** Money to keep spare before it is paid for (a luxury waits until there is this much over its price) */
	spare?: number
	/** Only while this holds (`AiConditionData`): `{ units: { role: 'barracks' } }` for the next tier */
	when?: AiConditionData
}

/**
 * The melee player's ladder as it stands: a hall, a barracks, another hall once the mine at home runs low, an altar,
 * the building its best answer needs, the next tier of its hall once a barracks stands (FJ1: before the workshop, so
 * that what the tier opens is trained while it matters), a workshop, a second barracks with money to spare
 *
 * @beta
 */
export const MELEE_LADDER: readonly MeleeWant[] = [
	{ id: 'melee.hall', role: 'hall', count: 1, priority: 100 },
	{ id: 'melee.barracks', role: 'barracks', count: 1, priority: 80 },
	// another hall by a free mine when the mine at home is running out (`expandAt`): past the economy's own expansion
	{ id: 'melee.expand', role: 'expand', priority: 70 },
	{ id: 'melee.altar', role: 'altar', count: 1, priority: 60 },
	{ id: 'melee.counter', role: 'counter', priority: 50, spare: 100 },
	{ id: 'melee.tier', role: 'tier', priority: 45, spare: 100, when: { units: { role: 'barracks' } } },
	// another hall by a free mine is the economy's want (`economy.expand`, priority 40)
	{ id: 'melee.workshop', role: 'workshop', count: 1, priority: 30, spare: 150 },
	{ id: 'melee.barracks2', role: 'barracks', count: 2, priority: 10, spare: 400 }
]

/**
 * How the melee brain builds (`build()` of the melee brain): its ladder of wants, and how much better an answer to
 * their army must be for its building to be put up
 *
 * @beta
 */
export interface MeleeBuildOptions {
	/** The ladder of wants, most important first: `MELEE_LADDER` when left out */
	ladder?: readonly MeleeWant[]
	/** How much better a type must answer their armies than what it can train now, for the building it needs to be put up: 1.2 when left out */
	counterMargin?: number
	/**
	 * The part of what it held left in the mine at home under which another hall by a free mine is wanted (the `expand`
	 * rung): 0.35 when left out. 0 for never
	 */
	expandAt?: number
}

/** What the module remembers: where home first stood (Allow Home Changes off) */
interface MeleeBuildMemory {
	v: 1
	homeAt?: Vec2
}

/** What fights: a worker that builds does not, one that only gathers (a ghoul) does */
const isSoldier = (def: UnitTypeDef) => def.kind === 'unit' && !!def.attacks?.length && !(def.harvester && def.builds?.length) && !def.hero

/**
 * The melee brain's build module: the ladder of wants set on the build plan each think, the counter and the tier
 * worked out, the plan thought. After the heroes, before the production and the picker, as the old turn had it;
 * `steps.construction` honoured
 *
 * @beta
 */
export const build = (options: MeleeBuildOptions = {}): AiModuleDef =>
	defineModule({ id: 'melee.build', make: (ai: Brain) => {
		const ladder = options.ladder ?? MELEE_LADDER
		const margin = options.counterMargin ?? 1.2
		const expandAt = options.expandAt ?? 0.35
		const module = {
			id: 'melee.build',
			phase: 'plan' as const,
			after: ['economy', 'melee.heroes'],
			before: ['melee.production'],
			/** Where its home first stood: where its hall is built again when lost, where it may not move home */
			homeAt: undefined as Vec2 | undefined,
			think: () => {
				if (ai.area(Economy).waiting) return
				wants(ai, ladder, margin, expandAt, module)
				ai.plans.build.think()
			},
			save: (): MeleeBuildMemory => ({ v: 1, ...(module.homeAt && { homeAt: { x: module.homeAt.x, z: module.homeAt.z } }) }),
			restore: (data: unknown) => {
				const given = data as MeleeBuildMemory | undefined
				if (given?.homeAt) module.homeAt = { x: given.homeAt.x, z: given.homeAt.z }
			}
		}
		return module
	} })

/** The ladder as wants on the plan, with what it has now in mind */
function wants(ai: Brain, ladder: readonly MeleeWant[], margin: number, expandAt: number, module: { homeAt: Vec2 | undefined }): void {
	const { view } = ai
	const plan = ai.plans.build
	const by = 'melee'
	// where home first stood: a hall lost there is built again there, where it may not move home (Allow Home Changes off)
	const home = view.home()
	if (home && !module.homeAt) module.homeAt = { x: home.x, z: home.z }
	const stays = flagOf(ai, 'allowHomeChanges') === false ? module.homeAt : undefined
	for (const rung of ladder) {
		const base: Omit<Want, 'type'> = { id: rung.id, priority: rung.priority, keep: true, by, ...(rung.spare !== undefined && { spare: rung.spare }) }
		switch (rung.role) {
			case 'counter': {
				// what answers the rivals' armies best, where it cannot be trained yet: the building it needs (a blacksmith for
				// riflemen against flyers), with a little to spare
				const wanted = counterNeeds(ai, margin)
				if (wanted) plan.want({ ...base, type: wanted.id, count: rung.count ?? 1, by: 'counters', ...(rung.when && { when: rung.when }) })
				else plan.drop(rung.id)
				break
			}
			case 'expand': {
				// another hall by a free mine once the mine at home runs low: one more than it has, where there is a mine to take
				const hall = view.typesOf('hall')[0]
				if (!hall || !mineLow(ai, expandAt)) {
					plan.drop(rung.id)
					break
				}
				plan.want({
					...base,
					type: hall.id,
					count: (brain) => brain.view.mine.buildings().withRole('hall').length + (rung.count ?? 1),
					by: 'expand',
					within: HALL_REACH - 1,
					near: () => ai.area(Economy).freeMine(),
					when: (brain) => !!brain.area(Economy).freeMine() && (!rung.when || evaluate(rung.when, brain))
				})
				break
			}
			case 'tier': {
				// the next tier of a hall, once there is an army to speak of
				const hall = view.typesOf('hall')[0]
				const tier =
					hall &&
					view.mine
						.ofType(hall.id)
						.finished()
						.find((each) => upgradesOf(view.def(each)).length && !queueOf(each).length && !upgradeOf(each)?.to)
				// the first of what it may turn into, where it may turn into several
				const next = tier && upgradesOf(view.def(tier))[0]
				if (next)
					plan.want({
						...base,
						type: next,
						count: view.mine.ofType(next).length + (rung.count ?? 1),
						by: 'tier',
						...(rung.when && { when: rung.when })
					})
				else plan.drop(rung.id)
				break
			}
			default: {
				const type = view.typesOf(rung.role)[0]
				if (!type) {
					plan.drop(rung.id)
					break
				}
				plan.want({
					...base,
					type: type.id,
					count: rung.count ?? 1,
					...(rung.when && { when: rung.when }),
					...(rung.role === 'hall' && stays && { near: stays })
				})
			}
		}
	}
}

/**
 * Whether the mine at home is running low: of the money's deposits by its home base in sight, what is left together
 * under `ratio` of what they held (the type's `resource.amount`). No while none is in sight
 */
function mineLow(ai: Brain, ratio: number): boolean {
	if (ratio <= 0) return false
	const { view } = ai
	const home = view.bases()[0]
	if (!home) return false
	const money = view.registry.currency ?? view.registry.resources[0]?.id
	if (!money) return false
	let held = 0
	let left = 0
	for (const deposit of view.resourcesNear(home)) {
		if (!deposit.visible || deposit.resource === undefined) continue
		const def = view.def(deposit)
		if (def.resource?.id !== money) continue
		held += def.resource.amount
		left += deposit.resource
	}
	return held > 0 && left < held * ratio
}

/**
 * A building it would put up for a better answer to its rivals' armies: what the best of the soldiers its barracks
 * train needs, where it answers them better than any it can train now, and its workers can build it. None otherwise
 */
function counterNeeds(ai: Brain, margin: number): UnitTypeDef | undefined {
	const { registry, view } = ai
	const { me } = view
	const builds = new Set(view.typesOf('worker')[0]?.builds ?? [])
	let best: { def: UnitTypeDef; score: number } | undefined
	let ready = 0
	for (const barracks of view.typesOf('barracks')) {
		if (!view.mine.ofType(barracks.id).length) continue
		for (const id of barracks.trains ?? []) {
			const def = registry.unit(id)
			if (!isSoldier(def) || !availableToPlayer(def, { race: me.race, availability: me.availability }, id)) continue
			const score = counters(ai, def)
			if (view.has(def.requires)) ready = Math.max(ready, score)
			else if (score > (best?.score ?? 0)) best = { def, score }
		}
	}
	if (!best || best.score <= ready * margin) return undefined
	// the first thing it lacks that its workers build: by its id, or what provides it
	for (const need of best.def.requires ?? []) {
		if (view.has([need])) continue
		const maker = registry.units.all().find((def) => builds.has(def.id) && (def.id === need || def.provides?.includes(need)))
		if (maker) return maker
	}
	return undefined
}

/**
 * How well a type it can train answers what it has seen of its rivals (`Strength.counterFor`: its strength against
 * them over its plain strength; one that hits the air against flyers, one whose damage gets through their armour).
 * 0 where it has seen nothing to answer
 */
function counters(ai: Brain, def: UnitTypeDef): number {
	const { registry } = ai
	// the most of each of its rivals' unit types seen at once, as its knowledge keeps them (not creeps, not buildings)
	const seen: Record<string, number> = {}
	for (const [type, { most }] of Object.entries(ai.knowledge.enemy.typesSeen())) {
		if (registry.units.has(type) && registry.unit(type).kind === 'unit') seen[type] = most
	}
	if (!Object.keys(seen).length) return 0
	return ai.view.strength.counterFor(seen, [def])[0].score
}
