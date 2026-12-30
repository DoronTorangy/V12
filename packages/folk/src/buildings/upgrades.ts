/**
 * What each race finds out in its place of upgrades: sharper and harder in three steps each, and two things of its own that make its
 * strength more of itself. What the two change is in `races.ts` (of the Dreadmarrow in `dead/`), which asks `knows` for them
 */
import type { Entity, UnitTypeDef, UpgradeDef, World } from '@v12-engine/engine'
import type { Race } from '../roster'
import { HALLS } from './table'

interface Study {
	attack: [id: string, name: string]
	armor: [id: string, name: string]
	own: [id: string, name: string, about: string][]
}

/** What each race can find out, by what it is for */
export const UPGRADES: Record<Race, Study> = {
	brinehold: {
		attack: ['whettedbarbs', 'Whetted Barbs'],
		armor: ['thickshell', 'Thick Shell'],
		own: [
			['deepshell', 'Deep Shell', 'Every shell holds half as much again'],
			['springtide', 'Spring Tide', 'Shells begin to grow back after 2 seconds unhurt in place of 5']
		]
	},
	coldforge: {
		attack: ['whitefire', 'White Fire'],
		armor: ['hardglaze', 'Hard Glaze'],
		own: [
			['longheat', 'Long Heat', 'Nobody cools for 8 seconds in place of 4'],
			['emberblood', 'Ember Blood', 'Two more blows count towards the heat: eight in all']
		]
	},
	windhollow: {
		attack: ['keenbronze', 'Keen Bronze'],
		armor: ['boiledhide', 'Boiled Hide'],
		own: [
			['longstride', 'Long Stride', 'The first blow after a run lands at 2.1 times in place of 1.7'],
			['closeherd', 'Close Herd', 'One of their own near is herd enough']
		]
	},
	mothveil: {
		attack: ['wormwood', 'Wormwood'],
		armor: ['tightweave', 'Tight Weave'],
		own: [
			['softstep', 'Soft Step', 'They fade after 0.7 seconds on the move in place of 1.4'],
			['moonsilk', 'Moonsilk', 'Magic burns them no worse than anyone']
		]
	},
	dreadmarrow: {
		attack: ['blackhooks', 'Black Hooks'],
		armor: ['charredhide', 'Charred Hide'],
		own: [
			['slowrot', 'Slow Rot', 'Who got up again rots little more than half as fast'],
			['earlygrave', 'Early Grave', 'A body stirs after 2 seconds in place of 3']
		]
	}
}

/** What each level of the two that go on for three adds */
const STEP = { damage: 0.1, armor: 8 } as const
const fighters = (race: Race) => (def: UnitTypeDef) => def.kind === 'unit' && def.race === race && !def.tags?.includes('worker')

/** The halls each level of a study needs: the first tier, the second, the third */
const byTier = (race: Race): string[][] => HALLS[race].map((hall, i) => (i ? [hall.id] : []))

export const upgrades: UpgradeDef[] = (Object.keys(UPGRADES) as Race[]).flatMap((race): UpgradeDef[] => {
	const { attack, armor, own } = UPGRADES[race]
	return [
		{
			id: attack[0],
			name: attack[1],
			race,
			description: `All who fight hit ${STEP.damage * 100}% harder`,
			cost: { gold: 125, lumber: 75 },
			researchTime: 45,
			maxLevel: 3,
			requires: byTier(race),
			hotkey: 'Q',
			effects: [{ units: fighters(race), percent: { attackDamage: STEP.damage } }]
		},
		{
			id: armor[0],
			name: armor[1],
			race,
			description: `All who fight have ${STEP.armor} more armor: every 100 halve a blow`,
			cost: { gold: 125, lumber: 75 },
			researchTime: 45,
			maxLevel: 3,
			requires: byTier(race),
			hotkey: 'W',
			effects: [{ units: fighters(race), stats: { armor: STEP.armor } }]
		},
		...own.map(([id, name, description], i) => ({
			id,
			name,
			race,
			description,
			cost: { gold: 150, lumber: 100 },
			researchTime: 50,
			requires: [[HALLS[race][1].id]],
			hotkey: 'ER'[i],
			effects: []
		}))
	]
})

/** What a race finds out, in the order of its card */
export const upgradesOf = (race: Race): string[] => upgrades.filter((upgrade) => upgrade.race === race).map(({ id }) => id)

/** Whether a unit's own player has found something out */
export const knows = (world: World, unit: Entity, upgrade: string): boolean => (world.players.get(unit.owner)?.upgrades.get(upgrade) ?? 0) > 0
