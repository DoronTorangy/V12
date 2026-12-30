/**
 * How what stands at Gallowmere alone looks (`game/missions/gallowmere/types.ts`). The walls, gates, towers and houses are the scenery's own. The
 * rules' thing under each is a dark core within them that nobody sees: by it they are clicked, and its height says where the bar of health is
 */
import type { UnitLook } from '@v12-engine/client'

type Core = [wide: number, high: number, deep: number, aside?: number]
/** `face`: the scenery it stands for, which is what its portrait shows */
const core = (face: string, height: number, ...cores: Core[]): UnitLook => ({
	height,
	portrait: { model: { src: `harrowfell/${face}.glb`, scale: 1 } },
	shapes: cores.map(([wide, high, deep, aside = 0]) => ({
		shape: 'box',
		size: [wide, high, deep],
		offset: [aside, high / 2, 0],
		color: [0.05, 0.05, 0.06]
	})),
	death: 'none'
})

export const gallowmereLooks: Record<string, UnitLook> = {
	gallowwall: core('gallow_wall', 6.4, [5.6, 5, 0.8]),
	gallowcurtain: core('gallow_wall', 6.4, [5.6, 5, 0.8]),
	// (one in each of its two towers: between them one goes through)
	gallowgate: core('gallow_gate', 7.4, [1.6, 6, 1.6, -3.3], [1.6, 6, 1.6, 3.3]),
	gallowgreatgate: core('gallow_gate', 7.4, [1.6, 6, 1.6, -3.3], [1.6, 6, 1.6, 3.3]),
	gallowhouse: core('gallow_house_1', 6.4, [3.4, 3, 2.6]),
	gallowbarracks: core('gallow_hall', 8.4, [4, 5, 8]),
	gallowtower: { ...core('gallow_tower_1', 12, [2.6, 9.5, 2.6]), shot: { model: 'folk/lance_shot.glb', size: 2.4, arc: 0.04, impact: 'iron-hit' } }
}
