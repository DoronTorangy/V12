/** How who is on the field of the five stones alone looks (`game/missions/stones/types.ts`): the herds, and who carries the king's flag */
import type { ModelDef, UnitLook } from '@v12-engine/client'
import { hallLooks, looks } from 'folk/view'

const { model: piker, ...bearer } = looks.reefpiker

const cow = (file: string): ModelDef => ({
	src: `harrowfell/${file}.glb`,
	scale: 1.08,
	fileColours: true,
	animations: { idle: 'idle', walk: 'move', death: 'die' },
	stride: 1.9,
	clips: { graze: { scatter: true }, idle: { scatter: true } }
})

/**
 * The five stones here are older than the war: whose they are is cloth that has hung in four hundred winters; on dead land hardly that.
 * What is cut into them is dull, with an ember in it (`old`), and shines only while the player holds one (`held`)
 */
const { model: stone, ...standing } = hallLooks.markstone
const worn = (teamWorn: number, tint: [number, number, number], shines: number): ModelDef => ({
	...(stone as ModelDef),
	teamWorn,
	tint,
	glow: shines && shines * 0.8,
	lights: (stone as ModelDef).lights?.map((light) => ({ ...light, intensity: (light.intensity ?? 1) * shines }))
})

export const stonesLooks: Record<string, UnitLook> = {
	markstone: {
		...standing,
		looks: {
			usual: stone as ModelDef,
			old: { ...worn(1, [0.5, 0.48, 0.46], 0.12), team: [] },
			held: worn(0.8, [0.62, 0.6, 0.58], 0.9),
			dead: { ...worn(1, [0.34, 0.33, 0.35], 0), team: [] }
		},
		mix: ['usual']
	},
	// (thin, dun or grey: they feed wherever they are left to stand)
	herdcow: {
		height: 2.1,
		looks: { dun: cow('herd_cow_1'), grey: cow('herd_cow_2') },
		loop: (entity, { walking }) => (walking || entity.id % 4 === 0 ? undefined : 'graze'),
		shapes: [{ shape: 'box', size: [0.8, 1, 2.4], offset: [0, 1, 0], color: [0.42, 0.36, 0.28] }]
	},
	// (the king's flag on their back, over everybody's heads)
	standardbearer: {
		...bearer,
		model: {
			...(piker as ModelDef),
			scale: (piker as ModelDef).scale * 1.12,
			hold: [...((piker as ModelDef).hold ?? []), { src: 'harrowfell/banner_salt', at: 'chest' }]
		}
	}
}
