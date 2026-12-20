/**
 * The default items (items-and-spells plan, phase 5) as a set a game takes (`defaultItemSet`, with `useDefaults`), and
 * the pack of the effects their passives need beside the engine's (`defaultItemsPack`): a ward kept on allies near,
 * abilities made ready again, a hero spell that cools faster, speed out of fights, gold for a kill near, a wolf at
 * night. The set brings the pack, and the hero arena stats its items give (`mobaStatsPack`), to a game that has neither
 */
import { AURA_LINGER, applyBuff, removeBuff } from '#engine/abilities/buffs'
import { defineEffect } from '#engine/abilities/effects'
import { defineComponent } from '#engine/components'
import type { DefaultSet } from '#engine/defaultSets'
import type { ItemDef } from '#engine/defs'
import { type Entity, fighting } from '#engine/entity'
import type { World } from '#engine/world'
import { learnsOf } from '#engine/formState'
import type { GamePack } from '#engine/packs/pack'
import { earn } from '#engine/player'
import { summoned, summonsOf } from '#engine/summoned'
import { mobaStatsPack } from '../moba'
import { defaultItemAbilities, defaultItemBuffs, defaultItems, defaultItemTags, defaultItemUnits } from './defaults'

export { defaultItemAbilities, defaultItemBuffs, defaultItems, defaultItemTags, defaultItemUnits } from './defaults'

/**
 * The id of the pack of the default items' effects (`defaultItemsPack`), as `GamePack.id` has it
 *
 * @beta
 */
export const DEFAULT_ITEMS = 'core.defaultItems'

/** When a unit was last in a fight, in seconds of the game: hurt, or swinging at something (`outOfFights`) */
const foughtAt = defineComponent<number>({ id: 'core.defaultItems.foughtAt' })

/** Every living unit within `radius` of `of`, itself too */
function around(world: World, of: Entity, radius: number): Entity[] {
	return world.spatial.query(of.pos.x, of.pos.z, radius).filter((other) => other.alive && !other.hidden && other.isUnit)
}

/** The effects of the default items' passives, beside the engine's */
const effects = [
	defineEffect({
		type: 'allyWard',
		run: (context, effect) => {
			const { world, caster } = context
			if (!effect.buff || caster.buffs.some((instance) => instance.id === effect.spent)) return
			const radius = typeof effect.radius === 'number' ? effect.radius : 8
			for (const ally of around(world, caster, radius)) {
				if (ally === caster || world.areAllies(caster.owner, ally.owner)) applyBuff(world, ally, effect.buff, AURA_LINGER, caster)
			}
		},
		fields: [
			{ path: 'buff', kind: 'id', of: 'buffs', hint: 'The ward kept on the allies near: a buff whose trigger spends it (wardSpent)' },
			{ path: 'spent', kind: 'id', of: 'buffs', hint: 'While the carrier carries this buff, no ward is given' },
			{ path: 'radius', kind: 'number', min: 0, hint: 'How near the allies are: 8 when left out' }
		]
	}),
	defineEffect({
		type: 'wardSpent',
		run: (context, effect) => {
			const { world, caster } = context
			const ward = caster.buffs.find((instance) => instance.id === effect.buff)
			const giver = ward && world.get(ward.source)
			if (!giver) return
			const seconds = typeof effect.duration === 'number' ? effect.duration : undefined
			applyBuff(world, giver, effect.spent, seconds, giver)
			// one save for all: the ward comes off everyone it was given to
			for (const other of world.spatial.query(giver.pos.x, giver.pos.z, 40))
				if (other.buffs.some((instance) => instance.id === effect.buff && instance.source === giver.id)) removeBuff(world, other, effect.buff, giver)
		},
		fields: [
			{ path: 'buff', kind: 'id', of: 'buffs', hint: 'The ward that was spent' },
			{ path: 'spent', kind: 'id', of: 'buffs', hint: 'Put on whoever gave the ward: no ward while it lasts' },
			'duration'
		]
	}),
	defineEffect({
		type: 'refreshAbilities',
		run: ({ world, caster }, effect) => {
			const learned = learnsOf(caster)
			for (const state of caster.abilities) {
				if (!learned.includes(state.id) || !world.registry.abilities.has(state.id)) continue
				if (!effect.ultimate && world.registry.ability(state.id).ultimate) continue
				state.cooldown = 0
			}
		},
		fields: [{ path: 'ultimate', kind: 'boolean', hint: 'The ultimate too' }]
	}),
	defineEffect({
		type: 'quicken',
		run: ({ caster, interval = 0 }, effect) => {
			const state = caster.abilities.find((each) => each.id === effect.spell)
			if (state && state.cooldown > 0) state.cooldown = Math.max(state.cooldown - interval * effect.part, 0)
		},
		fields: [
			{ path: 'spell', kind: 'text', hint: 'The ability, by id, that cools down faster (a hero spell: reap)' },
			{ path: 'part', kind: 'number', min: 0, hint: 'How much faster: 0.5, half again' }
		]
	}),
	defineEffect({
		type: 'outOfFights',
		run: ({ world, caster }, effect) => {
			const combat = caster.get(fighting)
			const now = world.time
			if (combat && (combat.swing > 0 || combat.cooldown > 0)) caster.set(foughtAt, now)
			const last = Math.max(caster.hurtAt, caster.get(foughtAt) ?? -Infinity)
			if (now - last >= (effect.after ?? 5)) applyBuff(world, caster, effect.buff, AURA_LINGER, caster)
			else if (caster.buffs.some((instance) => instance.id === effect.buff)) removeBuff(world, caster, effect.buff)
		},
		fields: [
			{ path: 'buff', kind: 'id', of: 'buffs', hint: 'Kept on the carrier while it is out of fights' },
			{ path: 'after', kind: 'number', min: 0, hint: 'Seconds without being hurt or attacking: 5 when left out' }
		]
	}),
	defineEffect({
		type: 'reward',
		run: ({ world, caster }, effect) => {
			const currency = world.registry.currency
			const amount = typeof effect.amount === 'number' ? effect.amount : 0
			if (currency && amount > 0) earn(world.player(caster.owner).resources, currency, amount)
		},
		fields: ['amount']
	}),
	defineEffect({
		type: 'nightCompanion',
		run: (context, effect) => {
			const { world, caster } = context
			const mine = summonsOf(world, caster).filter((each) => each.def.id === effect.unit)
			if (world.night && caster.alive && !mine.length && world.registry.units.has(effect.unit)) {
				const wolf = world.spawn(effect.unit, caster.owner, { x: caster.pos.x + 1, z: caster.pos.z }, { facing: caster.facing })
				wolf.set(summoned, { by: caster.id, follow: true, aggro: 'mastersAttacker', diesWithMaster: true, at: world.time })
			} else if (!world.night) for (const wolf of mine) world.kill(wolf)
		},
		fields: [{ path: 'unit', kind: 'id', of: 'units', hint: 'The unit type at its side at night' }]
	})
]

/**
 * The pack of the default items' effects (`allyWard`, `wardSpent`, `refreshAbilities`, `quicken`, `outOfFights`,
 * `reward`, `nightCompanion`): what the default set brings to a game that takes it (`defaultItemSet`), and what a game
 * whose own items use them turns on
 *
 * @beta
 */
export function defaultItemsPack(): GamePack {
	return { id: DEFAULT_ITEMS, effects: [...effects], components: [foughtAt] }
}

/**
 * The engine's default items as a default set (`useDefaults`): its items, with the abilities, buffs, unit types and tags
 * they use, the pack of their effects (`defaultItemsPack`) and the hero arena stats (`mobaStatsPack`) where the game
 * has neither. `useDefaults(rules, [defaultItemSet], { items: { except: ['sightWard'] } })`; in a `data.json`,
 * `"defaults": { "items": "none" }`
 *
 * @beta
 */
export const defaultItemSet: DefaultSet<ItemDef> = {
	id: 'items',
	name: 'Items',
	description: 'The engine’s item tree: consumables, starters, basic and intermediate items, boots, twelve legendaries and three relics',
	kind: 'items',
	defs: defaultItems,
	uses: { abilities: defaultItemAbilities, buffs: defaultItemBuffs, units: defaultItemUnits, tags: defaultItemTags },
	packs: () => [mobaStatsPack(), defaultItemsPack()]
}
