import { type UnitTypeDef, upgradesOf } from '#engine/defs'
import { availableToPlayer } from '#engine/shared'
import type { AiView } from '#engine/ai/view'

/*
 * The tech path (AI plan, B3): how a computer player gets from what it has to what it wants. "I want gryphons" is,
 * to the definitions, "gryphons are trained at an aviary, which needs a keep and a lumber mill; a keep is what a town
 * hall turns into". Nothing here knows those names: it reads `requires` (what must stand finished), `trains` and
 * `builds` (who makes what), `upgradesTo` (what turns into what, one or several) and `provides` (what counts as what: a keep is a town
 * hall too) and walks them back from the wanted type to the player's tech, giving the steps in the order they can be
 * taken. `requires` is a list that must all hold; there is no "either" form. A cycle in a game's definitions (a
 * building that requires what it provides) is refused with a message naming it, rather than walked for ever
 */

/**
 * One step towards a type: a building to build (by a worker), a building to turn another into (`morph`, from the
 * type that turns into it), or a unit to train (at the type that trains it). `for` is what the step is on the way to
 *
 * @beta
 */
export interface TechStep {
	/** The unit type id the step is on */
	type: string
	/** How it is made: built by a worker, turned into from another type (`morph`) or trained at a building */
	how: 'build' | 'morph' | 'train'
	/** For a `morph`, the type that turns into it; for a `train`, the type that trains it; for a `build`, the type that builds it */
	from: string
	/** The type the step is on the way to */
	for: string
}

/**
 * The steps from what the player has to being able to make a type (`techPath`): the prerequisites, the producer, in
 * the order they can be taken; the type itself is not among them. `cycle` names the definitions that go round in a
 * circle where they do, `impossible` the type nothing of the player's can make, and the steps are then as far as the
 * walk got
 *
 * @beta
 */
export interface TechPath {
	/** The steps in the order they can be taken, the type itself not among them */
	steps: TechStep[]
	/** The definitions that go round in a circle, where they do */
	cycle?: string[]
	/** The type nothing of the player's can make, where there is one */
	impossible?: string
}

/**
 * How a type is made, by the player's definitions: built by a worker type, turned into from another type, or trained
 * at a building type; nothing for a type nothing of the player's race makes (a creep's hut). Of the makers, one the
 * player has first, then the first in the game's order
 *
 * @internal
 */
export function makerOf(view: AiView, type: string): Pick<TechStep, 'how' | 'from'> | undefined {
	const { registry, me } = view
	if (!registry.units.has(type)) return undefined
	const def = registry.unit(type)
	const may = (maker: UnitTypeDef) => availableToPlayer(maker, { race: me.race, availability: me.availability }, maker.id)
	const owned = (maker: UnitTypeDef) => view.mine.ofType(maker.id).length > 0
	const pick = (makers: UnitTypeDef[]) => makers.find(owned) ?? makers[0]
	const all = registry.units.all().filter(may)
	if (def.kind === 'building') {
		const builders = all.filter((maker) => maker.kind === 'unit' && maker.builds?.includes(type))
		if (builders.length) return { how: 'build', from: pick(builders).id }
		const befores = all.filter((maker) => upgradesOf(maker).includes(type))
		if (befores.length) return { how: 'morph', from: pick(befores).id }
		return undefined
	}
	if (def.kind === 'unit') {
		const trainers = all.filter((maker) => maker.kind === 'building' && maker.trains?.includes(type))
		if (trainers.length) return { how: 'train', from: pick(trainers).id }
	}
	return undefined
}

/**
 * The steps from what the player has to being able to make a type: what it requires that it lacks, each of those in
 * turn, and the type's maker where it has none (the hall that trains the worker, the worker that builds the barracks,
 * the hall that turns into the keep). What stands finished (`view.me.tech`, with what it counts as) or is on its way
 * (`onItsWay`: under construction, a builder sent, a morph queued) is had already. A requirement no type has as its
 * id is met by a type that provides it
 *
 * @beta
 */
export function techPath(view: AiView, target: string, onItsWay: (type: string) => boolean = () => false): TechPath {
	const { registry, me } = view
	const steps: TechStep[] = []
	const planned = new Set<string>()
	const visiting = new Set<string>()
	const path: TechPath = { steps }
	const may = (def: UnitTypeDef) => availableToPlayer(def, { race: me.race, availability: me.availability }, def.id)
	const have = (id: string) => me.tech.includes(id) || view.mine.ofType(id).length > 0 || onItsWay(id)
	/** Whether a requirement is met, or will be by a step planned already (a planned keep provides the town hall) */
	const covered = (id: string) =>
		have(id) || planned.has(id) || [...planned].some((type) => registry.units.has(type) && registry.unit(type).provides?.includes(id))

	/** What is to be made for a requirement: the type itself, or the first type the player may make that provides it */
	const typeFor = (id: string): string | undefined => {
		if (registry.units.has(id) && makerOf(view, id)) return id
		const provider = registry.units.all().find((def) => may(def) && def.provides?.includes(id) && makerOf(view, def.id))
		return provider?.id
	}

	const need = (id: string, forWhat: string): boolean => {
		if (covered(id)) return true
		const type = typeFor(id)
		if (type === undefined) {
			path.impossible = id
			return false
		}
		if (type !== id && covered(type)) return true
		if (visiting.has(type)) {
			path.cycle = [...visiting, type]
			return false
		}
		visiting.add(type)
		const def = registry.unit(type)
		for (const required of def.requires ?? []) if (!need(required, type)) return false
		const maker = makerOf(view, type)!
		// a morph turns what the player has (or will have) into it; a build needs a builder; a train a trainer
		if (!have(maker.from) && !need(maker.from, type)) return false
		visiting.delete(type)
		planned.add(type)
		steps.push({ type, ...maker, for: forWhat })
		return true
	}

	if (!registry.units.has(target)) {
		path.impossible = target
		return path
	}
	const def = registry.unit(target)
	for (const required of def.requires ?? []) if (!need(required, target)) return path
	const maker = makerOf(view, target)
	if (!maker) {
		path.impossible = target
		return path
	}
	if (!have(maker.from)) need(maker.from, target)
	return path
}

/**
 * A tech path's trouble in words, for the report and the log: nothing for a path with none
 *
 * @internal
 */
export function techTrouble(path: TechPath): string | undefined {
	if (path.cycle)
		return `each needs another it does not have, so nothing can start it: ${path.cycle.join(' → ')} (a game whose definitions go round like this needs one of them to start with; a player that lost them all cannot make them again)`
	if (path.impossible !== undefined) return `nothing of its own makes ${path.impossible}`
	return undefined
}
