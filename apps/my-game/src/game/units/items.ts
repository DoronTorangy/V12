import { type AbilityDef, areaShapeOf, defineEffect, defineHook, type EffectType, type ItemDef, type TagDef } from '@v12-engine/engine'
import { MSG } from '../../ids'
import { hearthsOf, lightHearth } from '../systems/hearth'

/*
 * What is carried in Book I: the Hearth-pot (`assets.md` §8), the clay pot Halvan carried south with the Hearth's coal in
 * it. Whoever has it sets the Hearth down: on the hummock, where a map has one (I.2), once
 */

declare module '@v12-engine/engine' {
	interface EffectTypes {
		'warden.setHearth': object
	}
}

/** Where a map says the Hearth goes, if it says: its `hummock` region */
const HUMMOCK = 'hummock'

/**
 * The tags of the game's items (`Rules.tags`): what the inventory's tooltips and a search say of them. All of them are
 * carried for what the story asks, not bought
 */
export const itemTags: TagDef[] = [{ id: 'quest', name: 'Quest', description: 'Carried for what the story asks', color: '#c8a070' }]

export const items: ItemDef[] = [
	{
		id: 'hearthPot',
		name: 'Hearth-pot',
		description: 'A clay pot with a lid, glowing at the seams: the Hearth of the Mere, carried from the north',
		cost: {},
		charges: 1,
		ability: 'setHearth',
		tags: ['quest']
	}
]

export const itemAbilities: AbilityDef[] = [
	{
		id: 'setHearth',
		name: 'Set down the Hearth',
		description: 'The coal from the pot on a flat stone: the Hearth lit, and the settlement’s heart',
		hotkey: 'H',
		target: 'point',
		range: 3,
		castTime: 1.5,
		effects: [{ type: 'warden.setHearth' }]
	}
]

export const itemEffects: EffectType[] = [
	/** The Hearth lit where the pot is set down, on a whole cell */
	defineEffect({ type: 'warden.setHearth', run: ({ world, caster, point }) => {
		lightHearth(world, caster.owner, { x: Math.round(point.x), z: Math.round(point.z) })
	} })
]

/** The Hearth goes on the hummock, where there is one; and once */
export const hearthWhereItGoes = defineHook({
	hook: 'beforeCast',
	id: 'warden.hearthWhereItGoes',
	run(world, event) {
		if (event.ability.id !== 'setHearth' || event.cancelled) return
		if (hearthsOf(world, event.caster.owner).length) {
			event.cancelled = true
			event.reason = MSG['warden.hearthLitAlready']
			return
		}
		const hummock = areaShapeOf({ region: HUMMOCK }, world.map.regions)
		if (!hummock) return
		const { point } = event
		const inside =
			hummock.kind === 'circle'
				? Math.hypot(point.x - hummock.x, point.z - hummock.z) <= hummock.radius
				: hummock.kind === 'rect'
					? Math.abs(point.x - hummock.x) <= hummock.width / 2 && Math.abs(point.z - hummock.z) <= hummock.depth / 2
					: true
		if (inside) return
		event.cancelled = true
		event.reason = MSG['warden.hearthOnHummock']
	}
})
