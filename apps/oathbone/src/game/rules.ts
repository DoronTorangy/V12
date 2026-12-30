/** The rules of Oathbone: the four races (`packages/folk`), and what a campaign of missions needs beside them */
import { createGame, foliagePack, hotGame, objectiveVictory } from '@v12-engine/engine'
import { folkRules } from 'folk'
import { HEROES } from '../cast'
import { COVER, coverLayer, missionPacks, witheredBuff, witheringLayer } from './lib/index'
import { GRASS, grassLayer } from './plants'
import { tiles } from './tiles'

const { units, packs, ...theirs } = folkRules

export const rules = createGame({
	id: 'oathbone',
	name: 'Oathbone',
	checkView: 'throw',
	tiles,
	cellLayers: [grassLayer, coverLayer, witheringLayer],
	packs: [foliagePack({ layer: GRASS }), ...packs(), ...missionPacks],
	...theirs,
	buffs: [...theirs.buffs, witheredBuff],
	settings: {
		combat: { corpseTime: 4 },
		// the player finds the land as they go. The screen knows its woods all the same: none grows as one walks up to it, and films show it whole
		// And they see along the open ground: a wood, a wall or a tall rock (`lib/sightline.ts`) hides what is behind it, so a road through
		// the trees is lit as a road
		fog: { startKnown: true, sightStops: { layer: COVER }, sightGap: 5 }
	},
	victory: objectiveVictory
})
const people: Partial<Record<string, { name: string }>> = HEROES
for (const unit of units) rules.unit({ ...unit, name: people[unit.id]?.name ?? unit.name })

if (import.meta.hot) import.meta.hot.accept((module) => hotGame(import.meta.hot, rules, module?.rules))
