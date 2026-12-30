/** Who is who in the moth wood, by the names of the map (`scripts/maps/mothwood.ts`) */
import { type Entity, type World } from '@v12-engine/engine'
import type { Folk } from 'folk'
import { PLAYER } from '../../../ids'
import { away, type Band, isSomeone, placeOf } from '../../lib/index'

/** The five lampkeepers, each by the name of her cocoon: who comes along with her, and who goes ahead to wait for the turn */
export const HELD = {
	nettle: { along: 'gloomstitch', ahead: { gloomstitch: 2 } },
	fennel: { along: 'duskneedle', ahead: { duskneedle: 2 } },
	quill: { along: 'veildancer', ahead: { veildancer: 1, duskneedle: 1 } },
	tansy: { along: 'gloomstitch', ahead: { gloomstitch: 1, veildancer: 1 } },
	sconce: { along: 'veildancer', ahead: { duskneedle: 2 } }
} satisfies Record<string, { along: Folk; ahead: Band }>
export type Keeper = keyof typeof HELD
export const KEEPERS = Object.keys(HELD) as Keeper[]
/** So many lamps open the gate of wings */
export const LAMPS = 3
export const WEBS = ['webRoots', 'webTunnel', 'webRow', 'stagWeb']

export const sylieOf = (world: World): Entity | undefined => world.named('sylie')
export const mine = (world: World): Entity[] => world.query({ owner: PLAYER, kinds: ['unit'] }).filter(isSomeone)
export const keepersOf = (world: World): Entity[] => mine(world).filter((one) => one.def.id === 'lampkeeper')

/** Whether Sylie is somewhere: a region of the map, or within so many cells of a place */
export const sylieIn =
	(region: string) =>
	(world: World): boolean => {
		const sylie = sylieOf(world)
		return !!sylie?.alive && world.query({ area: region, owner: PLAYER }).includes(sylie)
	}
export const sylieNear =
	(place: string, within: number) =>
	(world: World): boolean => {
		const sylie = sylieOf(world)
		return !!sylie?.alive && away(sylie.pos, placeOf(world, place)) <= within
	}
