/** How what is nobody's looks: the vein of gold, the stones that say whose the land is, the Meetstone and its heart */
import type { UnitLook } from '@v12-engine/client'
import { motes } from './effects'
import { builders } from './look'

const nobody = builders({ dust: '#b9ac96', chips: '#a59a88', rising: [1, 0.85, 0.5], lamp: [1, 0.75, 0.42] })

/** The four lights of the heart, one of each country */
const FOUR = ['#5ff0e6', '#ff8a36', '#ffe07a', '#c49bff'] as const
/** Bits of all four, from the bowls at the Meetstone's foot and round what is left of its heart */
const bowls = FOUR.map((color, i) => ({ fx: motes(color, 0.12, 2, 0.45), at: `bowl${i + 1}` }))
const roundHeart = (wide: number, rate: number) => FOUR.map((color) => ({ fx: motes(color, wide, rate), at: 'light1' }))

export const NOBODY: Record<string, UnitLook> = {
	goldvein: nobody('goldvein', {
		height: 3.9,
		cells: 4,
		lamps: ['light1'],
		gives: [{ fx: motes('#ffd86a', 0.5, 2, 0.8), at: ['glint1', 'glint2'] }]
	}),
	markstone: nobody('markstone', { height: 3.1, cells: 2, lamps: ['light1'], gives: [{ fx: motes('#ffe2a0', 0.15, 3), at: 'light1' }] }),
	meetstone: nobody('meetstone', {
		height: 7.2,
		cells: 3,
		lamps: [{ at: 'light1', color: [1, 0.92, 0.8], intensity: 2, range: 12 }],
		gives: [...bowls, ...roundHeart(0.5, 2)]
	}),
	meetstone_broken: nobody('meetstone_broken', { height: 6.7, cells: 3 }),
	// (the rules' `heartstone` is the first stone, under the mountain; the heart as it is carried is the model `heartstone.glb`)
	heartstone: nobody('firststone', {
		height: 2.8,
		cells: 3,
		lamps: [{ at: 'light1', color: [1, 0.6, 0.35], intensity: 2, range: 10 }],
		gives: roundHeart(0.4, 2)
	})
}
