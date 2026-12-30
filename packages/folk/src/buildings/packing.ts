/**
 * Windhollow's camp on the move: any building of theirs but the hall comes down onto a wain, walks, and is pitched again where there is
 * room for it. On the wain it can do nothing, and takes blows badly
 *
 *     const wain = packUp(world, world.named('skyburial'))
 *     pitchAt(world, wain, { x: 30, z: 40 })
 */
import {
	type AbilityDef,
	type BuffDef,
	canPlaceStructure,
	defineComponent,
	defineEffect,
	defineHook,
	type Entity,
	type HookDef,
	productionOf,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { BASE_RULE } from './rule'
import { FEEDS } from './feeds'

declare module '@v12-engine/engine' {
	interface EffectTypes {
		/** The caster, a building, comes down onto a wain */
		packUp: object
		/** The caster, a wain, becomes the building it carries, at the spot it is cast at */
		pitch: object
	}
}

/** What a wain carries: the building, and how whole it was */
export const PACKED = defineComponent<{ type: string; whole: number } | null>({ id: 'folk.packed', default: () => null, replicate: 'everyone' })
export const packedIn = (wain: Entity) => wain.get(PACKED) ?? undefined

export const packwain: UnitTypeDef = {
	id: 'packwain',
	race: 'windhollow',
	name: 'Packwain',
	description: 'A building of theirs, packed up: pitch it where there is room.',
	kind: 'unit',
	tags: ['packed'],
	radius: 0.9,
	stats: { health: 520, moveSpeed: 3 },
	sight: 9,
	supply: 0,
	abilities: ['pitch']
}

/** Brings a building down onto a wain, at once. What it trains or finds out has to be over */
export function packUp(world: World, building: Entity): Entity {
	const whole = building.health / building.maxHealth
	const { owner, def, facing } = building
	const at = { x: building.pos.x, z: building.pos.z }
	world.kill(building, undefined, false, 'removed')
	const wain = world.spawn(packwain.id, { at, owner, facing, data: { [PACKED.id]: { type: def.id, whole } } })
	wain.health = wain.maxHealth * whole
	return wain
}

/** Pitches what a wain carries, at once: nothing where there is no room for it */
export function pitchAt(world: World, wain: Entity, point: Vec2): Entity | undefined {
	const packed = packedIn(wain)
	if (!packed) return undefined
	const def = world.registry.unit(packed.type)
	// (the wain itself is on that ground, and walks nobody down: it is gone before the building stands)
	if (!canPlaceStructure(world, def, point, wain.owner)) return undefined
	const { owner } = wain
	const whole = wain.health / wain.maxHealth
	world.kill(wain, undefined, false, 'removed')
	const building = world.spawn(def.id, { at: point, owner })
	building.health = building.maxHealth * Math.min(whole, 1)
	return building
}

export const effects = [
	defineEffect({ type: 'packUp', run: ({ world, caster }) => void packUp(world, caster) }),
	defineEffect({
		type: 'pitch',
		run: ({ world, caster, point }) => {
			if (!pitchAt(world, caster, point)) world.message(caster.owner, 'There is no room to pitch it there')
		}
	})
]

export const abilities: AbilityDef[] = [
	{
		id: 'packup',
		name: 'Pack Up',
		description: `Comes down onto a wain in ${BASE_RULE.pack.packs} seconds, to walk somewhere else and be pitched again`,
		target: 'none',
		castTime: BASE_RULE.pack.packs,
		cooldown: 5,
		hotkey: 'D',
		// (a computer has nothing to gain by it in a fight, which is when it would think of it)
		ai: () => null,
		effects: [{ type: 'packUp' }]
	},
	{
		id: 'pitch',
		name: 'Pitch',
		description: `Goes up here in ${BASE_RULE.pack.pitches} seconds, as whole as it was`,
		target: 'point',
		range: 1.5,
		castTime: BASE_RULE.pack.pitches,
		hotkey: 'Q',
		// (nor by this, with a wain it was given: it would pitch it where it is struck)
		ai: () => null,
		effects: [{ type: 'pitch' }]
	},
	{
		id: 'fairwind',
		name: 'Fair Wind',
		description: `Their own within ${BASE_RULE.howlingmast.reach} walk ${BASE_RULE.howlingmast.faster * 100}% faster, and are of the herd however few they are`,
		target: 'passive',
		effects: [{ type: 'aura', buff: 'fairwind', radius: BASE_RULE.howlingmast.reach }]
	}
]

export const buffs: BuffDef[] = [
	// (that they are of the herd by it is in `races.ts`)
	{
		id: 'fairwind',
		name: 'Fair Wind',
		description: 'Walks faster, and is of the herd wherever it is',
		percent: { moveSpeed: BASE_RULE.howlingmast.faster }
	}
]

export const defs: Record<string, Partial<UnitTypeDef>> = {
	howlingmast: { abilities: ['packup', 'fairwind'] }
}

export const hooks: HookDef[] = [
	defineHook({
		hook: 'canCast',
		id: 'folk.pack',
		run(_world, event) {
			if (event.ability.id === 'packup' && productionOf(event.caster)?.queue.length) event.cancel('It has work to finish first')
		}
	}),
	defineHook({
		// a Carrion Cart feeds on the move too
		hook: 'supplyCap',
		id: 'folk.carrioncart',
		run(world, event) {
			if (event.pool !== 'supply') return
			for (const one of world.index.ownedBy(event.player)) if (one.alive && packedIn(one)?.type === 'carrioncart') event.cap += FEEDS.store
		}
	})
]
