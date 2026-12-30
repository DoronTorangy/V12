/**
 * Fusewick's powder, stacked before the harbour gate. A stack stands there for nobody (`ignored`) until something breaks it: then its fuse
 * runs for a moment, a ring on the ground says how far to run, and it hurts everyone within, whoever they are, and sets off the next.
 * He himself wears a coat against powder of his own measure; a whole stack burns it off him for a while
 */
import { applyBuff, defineEffect, hasBuff } from '@v12-engine/engine'
import { rules } from '../../rules'

declare module '@v12-engine/engine' {
	interface EffectTypes {
		/** The mark on the ground of what goes off there in a moment */
		powdermark: object
		/** The bang, which burns the coat off whoever wears one near */
		powderbang: object
	}
}

export const POWDER = { radius: 3.2, fuse: 1.1, damage: 170 }

rules.effect(
	defineEffect({
		type: 'powdermark',
		run: ({ world, point }) => {
			world.fx('marks-of-it', { at: { x: point.x, z: point.z }, params: { time: POWDER.fuse } })
			world.fx('crate-lit', { at: { x: point.x, z: point.z }, params: { time: POWDER.fuse } })
		}
	})
)
rules.effect(
	defineEffect({
		type: 'powderbang',
		run: ({ world, point }) => {
			for (const bang of ['rockethop', 'kegburst']) world.fx(bang, { at: { x: point.x, z: point.z } })
			for (const one of world.query({ near: { x: point.x, z: point.z }, radius: POWDER.radius, kinds: ['unit'] }))
				if (hasBuff(one, 'blastcoat')) applyBuff(world, one, 'singed')
		}
	})
)

rules.ability({
	id: 'powderblast',
	name: 'Powder',
	description: 'Goes off',
	target: 'none',
	effects: [
		{ type: 'powdermark' },
		{
			type: 'after',
			delay: POWDER.fuse,
			effects: [
				{ type: 'damage', amount: POWDER.damage, damageType: 'true', radius: POWDER.radius, affects: 'all' },
				{ type: 'knockback', distance: 2.5, speed: 11, radius: POWDER.radius, affects: 'all', layers: ['ground'] },
				{ type: 'powderbang' }
			]
		}
	]
})
rules.buff({
	id: 'blastcoat',
	name: 'Blast coat',
	description: 'Blades do little to him. A whole stack of powder burns it off',
	stats: { armor: 14 },
	minHealth: 1
})
rules.buff({
	id: 'singed',
	name: 'Singed',
	description: 'His coat is on fire',
	harmful: true,
	duration: 8,
	stacking: 'refresh',
	stats: { armor: -17 }
})

rules.buff({
	id: 'under-canvas',
	name: 'Under canvas',
	description: 'Nothing sets it off yet: the fight has not begun',
	stats: { armor: 100 },
	minHealth: 20
})

rules.unit({
	id: 'powderstack',
	race: 'coldforge',
	name: 'Powder stack',
	kind: 'unit',
	radius: 0.7,
	tags: ['thing'],
	stats: { health: 40, moveSpeed: 0 },
	sight: 0,
	ignored: true,
	burst: { ability: 'powderblast', chain: 4.5 }
})
