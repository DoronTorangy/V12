/**
 * The first place of the client: the Tithefield at night in the rain, seen from the ground. Who was played last stands before the Last Door,
 * turned to whoever looks. After a match it is the same field as it gets light, and a whole side stands there, whoever did most a step ahead
 */
import type { MapEnvironment } from '@v12-engine/engine'
import type { Shot } from '../../../menu/stage/camera'
import type { Place, Stage } from '../../../menu/stage/stage'
import { stageOf } from '../../../menu/stage/world'
import { kept } from '../kit'
import { clientSkies } from '../skies'
import { Company, levelled, type Stood } from './company'

export interface FieldPlace extends Place {
	/** Who stands before the Door, alone */
	alone(hero: string): void
	/** A side after its match, in the order of its seats, and which of them did most */
	side(heroes: readonly string[], best: number): void
	/** The camera for a page with something large on it: it looks away from who stands there */
	aside(on: boolean): void
}

/** Where a side stands, from its middle: the fourth and the fifth a little back */
const ROW = [-3.9, -1.95, 0, 1.95, 3.9]

export function fieldPlace(): FieldPlace {
	let company: Company | undefined
	let theStage: Stage | undefined
	let shots: { home: Shot; aside: Shot; row: Shot } | undefined
	let standing: Stood[] = []
	let asked = 0
	let shown: 'alone' | 'side' = 'alone'
	let away = false
	const turnSky = (look: Partial<MapEnvironment>) => {
		const { sky, light, fog, mist, wind, weather, horizon, picture } = look
		theStage?.parts?.cut.stage.env?.look({ sky, light, fog, mist, wind, weather, horizon, picture }, 0)
	}
	const stands = (next: (Stood | undefined)[]) => {
		const there = next.filter((each): each is Stood => !!each)
		for (const one of standing) if (!there.includes(one)) one.here = false
		for (const one of there) one.here = true
		standing = there
	}
	const go = (seconds: number) => {
		if (!theStage || !shots) return
		void theStage.camera.to(shown === 'side' ? shots.row : away ? shots.aside : shots.home, seconds)
	}
	const place: FieldPlace = {
		id: 'centuries-field',
		async build(stage, parts) {
			theStage = stage
			company = new Company(stage, parts)
			const [door, eye, hero, row] = ['door', 'camera', 'hero', 'row'].map((name) => stage.spot(name))
			const home: Shot = { eye: { ...eye, h: 1.25 }, look: { x: door.x - 0.9, z: door.z, h: 4.6 }, lens: 42 }
			shots = {
				home,
				aside: { ...home, eye: { ...eye, x: eye.x - 1.4, h: 1.5 }, look: { x: door.x - 5, z: door.z, h: 5.2 } },
				row: { eye: { x: row.x - 0.8, z: eye.z - 1.2, h: 1.9 }, look: { x: row.x - 0.8, z: row.z, h: -0.75 }, lens: 46 }
			}
			stage.camera.cut(home)
			// a cold edge on who stands there, from the Door's side, and a lantern's light on their face from behind the camera
			const ground = stage.ground(hero.x, hero.z)
			const lamps = [
				parts.kit.lamps.add({ x: hero.x + 1.7, y: ground + 3.6, z: hero.z + 2, color: [0.55, 0.72, 1], intensity: 2.6, range: 6, when: 'always' }),
				parts.kit.lamps.add({ x: hero.x - 2.2, y: ground + 2.4, z: hero.z - 1.6, color: [1, 0.62, 0.32], intensity: 1.6, range: 5, when: 'always' })
			]
			stage.add({
				// (they are for one alone: a whole side stands in the light of the morning)
				frame: () => lamps.forEach((lamp, i) => lamp.set({ intensity: shown === 'side' ? 0.9 : [2.6, 1.6][i] })),
				dispose: () => {
					company = undefined
					standing = []
					lamps.forEach((lamp) => lamp.dispose())
				}
			})
			const first = await company.bring(kept().hero, 'alone', postOf(stage, kept().hero))
			if (first) first.alpha = 1
			stands([first])
		},
		alone(hero) {
			if (!company || !theStage) return
			const mine = ++asked
			const was = shown
			shown = 'alone'
			if (was === 'side') {
				turnSky(clientSkies.night)
				for (const one of standing) one.pace = { comes: 0.3, goes: 0 }
				stands([])
				theStage.camera.cut(shots!.home)
			}
			void company.bring(hero, 'alone', postOf(theStage, hero)).then((one) => {
				if (mine !== asked) return
				if (was !== 'side' || one) stands([one])
				company!.clear((name) => name === `alone ${hero}`)
			})
			go(1.4)
		},
		side(heroes, best) {
			if (!company || !theStage || !shots) return
			const mine = ++asked
			const row = theStage.spot('row')
			const eye = shots.row.eye
			shown = 'side'
			turnSky(clientSkies.dawn)
			for (const one of standing) one.pace = { comes: 0.3, goes: 0 }
			stands([])
			theStage.camera.cut({ ...shots.row, eye: { ...eye, z: eye.z - 1.2, h: eye.h + 0.3 } })
			go(5)
			void Promise.all(
				heroes.map((hero, index) => {
					const at = { x: row.x + ROW[index], z: row.z + (index === best ? -1.5 : Math.abs(ROW[index]) * 0.14) }
					return company!.bring(hero, `row ${index} ${index === best}`, {
						at,
						facing: Math.atan2(eye.x - at.x, eye.z - at.z),
						scale: levelled(hero),
						watches: { x: eye.x, y: theStage!.ground(eye.x, eye.z) + eye.h, z: eye.z }
					})
				})
			).then((all) => {
				if (mine !== asked) return
				for (const one of all) if (one) one.pace = { comes: 0.6, goes: 0 }
				stands(all)
			})
		},
		aside(on) {
			if (away === on) return
			away = on
			go(1.6)
		}
	}
	return place
}

/** Before the Door, turned to the camera as their pose has it, as large as lets the sky be seen over them */
function postOf(stage: Stage, who: string) {
	const [hero, eye] = [stage.spot('hero'), stage.spot('camera')]
	return {
		at: hero,
		scale: levelled(who),
		facing: Math.atan2(eye.x - hero.x, eye.z - hero.z),
		watches: { x: eye.x, y: stage.ground(eye.x, eye.z) + 1.25, z: eye.z }
	}
}

export const field = fieldPlace()
export const fieldStage = stageOf(field, 'menu-centuries-night')
