/**
 * Who fights the player knows the land: their computers build, wander and look for what to take as if they had walked all of it, as people
 * who live there. The player's own side finds it as it goes (`rules.ts`, `fog`). Nothing to call: it is in the rules
 */
import type { GamePack } from '@v12-engine/engine'
import { PLAYER } from '../../ids'

export const knownLandPack: GamePack = {
	id: 'oathbone.knownLand',
	systems: [
		{
			name: 'oathbone.knownLand',
			phase: 'resolve',
			every: 1,
			update(world) {
				// (once: a team made later in a mission is one the first look missed, and is looked at again)
				const own = world.players.get(PLAYER)?.team
				for (const { team, neutral } of world.players.values())
					if (!neutral && team !== own && !world.fog.isExplored(team, 0, 0)) world.fog.exploreAll(team)
			}
		}
	]
}
