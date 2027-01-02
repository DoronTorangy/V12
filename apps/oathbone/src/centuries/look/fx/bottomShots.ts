/**
 * The plain attacks of the bottom's five as this mode shows them, over the folk's own (`folk/view`): what flies, what it does as it goes in, and a
 * heavier blow every few. And the looks of what they set down. Their effects are beside the hero's others: `<hero>:shot…`
 */
import type { EntityView, ShotDef, UnitLook } from '@v12-engine/client'

export interface Plain {
	/** The usual blow, and what is different about the heavy one */
	usual: ShotDef
	heavy: Partial<ShotDef>
	/** Which of them are heavy: every so many (the third when left out), or as the shooter's state says */
	when?: number | ((shooter: EntityView | undefined, look: string | undefined) => boolean)
	/** At the weapon, as any of them leaves */
	launch?: string
}

const PLAIN: Record<string, Plain> = {
	whalebane: {
		usual: { model: 'folk/lance_shot.glb', size: 2.7, arc: 0.05, fx: 'whalebane:shot', impact: 'whalebane:shot-hits' },
		heavy: { size: 3.5, arc: 0, fx: 'whalebane:shot-heavy', impact: 'whalebane:shot-hits-heavy' },
		launch: 'whalebane:shot-leaves'
	},
	skyquiver: {
		usual: { model: 'folk/kite_shot.glb', size: 2.35, arc: 0.03, fx: 'skyquiver:shot', impact: 'skyquiver:shot-hits' },
		heavy: { size: 3.1, arc: 0, fx: 'skyquiver:shot-heavy', impact: 'skyquiver:shot-hits-heavy' },
		launch: 'skyquiver:shot-leaves'
	},
	slagbarrel: {
		usual: { fx: 'slagbarrel:shot', impact: 'slagbarrel:shot-hits' },
		heavy: {
			fx: 'slagbarrel:shot-heavy',
			impact: 'slagbarrel:shot-hits-heavy',
			whileBuff: { 'rc.keg': { fx: 'slagbarrel:shot-keg', impact: 'slagbarrel:molten-in' } }
		},
		// (the last one before he has to load: he loads as it leaves)
		when: (shooter) => !!shooter?.state.buffs?.some((buff) => buff === 'rc.loading' || buff === 'rc.keg'),
		launch: 'slagbarrel:shot-leaves'
	},
	hawkflint: {
		usual: { fx: 'hawkflint:shot', impact: 'hawkflint:shot-hits' },
		heavy: { fx: 'hawkflint:shot-heavy', impact: 'hawkflint:shot-hits-heavy' },
		// (the fourth, which hits twice as hard: the rules say which)
		when: (_shooter, look) => look === 'rc.fourth',
		launch: 'hawkflint:shot-leaves'
	},
	spitejaw: {
		usual: {
			arc: 0.06,
			fx: 'spitejaw:shot',
			impact: 'spitejaw:shot-hits',
			whileBuff: { 'rc.burningteeth': { fx: 'spitejaw:shot-lit' } }
		},
		heavy: {
			fx: 'spitejaw:shot-heavy',
			impact: 'spitejaw:shot-hits-heavy',
			whileBuff: { 'rc.burningteeth': { fx: 'spitejaw:shot-lit-heavy' } }
		},
		launch: 'spitejaw:shot-leaves'
	}
}

/** A look whose plain attack is the one above */
export function shooting(look: UnitLook, { usual, heavy, when = 3, launch }: Plain): UnitLook {
	const hard: ShotDef = { ...usual, ...heavy }
	// (for the eye alone: everybody's own count of each shooter's shots)
	const shots = new Map<number, number>()
	return {
		...look,
		attacks: look.attacks?.map((attack) => ({ ...attack, ...(launch && { launch }) })),
		shotFor: ({ source = -1, look: told }, shooter) => {
			if (typeof when === 'function') return when(shooter, told) ? hard : usual
			const count = (shots.get(source) ?? 0) + 1
			shots.set(source, count % when)
			return count === when ? hard : usual
		}
	}
}

/** What the five set down, over the looks of what it is drawn as */
const SET_DOWN: Record<string, Partial<UnitLook>> = {
	'rc.barrel': {
		model: { src: 'folk/powder_keg.glb', scale: 2.3 },
		damaged: [{ below: 2, fx: 'whalebane:barrel' }],
		death: { none: true, fx: 'whalebane:barrel-breaks' }
	}
}

/** Each look as this mode has it, by the unit's id: itself where there is nothing to say of it */
export function bottomLook(id: string, look: UnitLook): UnitLook {
	const plain = PLAIN[id]
	return { ...(plain ? shooting(look, plain) : look), ...SET_DOWN[id] }
}
