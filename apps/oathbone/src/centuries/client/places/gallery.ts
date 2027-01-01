/** One hero in the dark on wet stone, under one hard light: turned by a drag, come close to by the wheel, doing what they can when asked */
import type { Place, Stage } from '../../../menu/stage/stage'
import { clamp, ease, mix } from '../../../menu/stage/motion'
import { stageOf } from '../../../menu/stage/world'
import { kept } from '../kit'
import { Company, levelled, type Stood } from './company'

export interface GalleryPlace extends Place {
	/** Who stands there; those beside them are fetched ahead */
	shows(hero: string, next?: readonly string[]): void
	/** What is seen of one of their abilities */
	performs(ability: string | undefined): void
	/** The screen is left: nothing of what was shown goes on, or is there when it is come back to */
	leaves(): void
	turns(by: number): void
	nearer(by: number): void
}

/** How far the camera is from who stands there, whole and as near as it goes, in cells */
const FAR = 8.6
const NEAR = 3.1
/** How far to the left of the picture they stand, in cells at the far end: the words are on the right */
const ASIDE = 1.45
const LIGHT: [number, number, number] = [1, 0.95, 0.86]

export function galleryPlace(): GalleryPlace {
	let company: Company | undefined
	let theStage: Stage | undefined
	let one: Stood | undefined
	let wanted = kept().hero
	let asked = 0
	const want = { turn: 0, zoom: 0 }
	const now = { turn: 0, zoom: 0 }
	const bring = (stage: Stage, hero: string) => company!.bring(hero, 'here', { at: stage.spot('hero'), facing: Math.PI, scale: levelled(hero) })
	return {
		id: 'centuries-gallery',
		fights: true,
		async build(stage, parts) {
			theStage = stage
			company = new Company(stage, parts)
			const { kit } = parts
			const spot = stage.spot('hero')
			const ground = stage.ground(spot.x, spot.z)
			const lamps = [
				// (hard, from above and a little before them; and a thin cold edge from behind on either side)
				kit.lamps.add({ x: spot.x - 0.9, y: ground + 5, z: spot.z - 1.9, color: LIGHT, intensity: 2.2, range: 7.5, when: 'always' }),
				kit.lamps.add({ x: spot.x + 2.1, y: ground + 3, z: spot.z + 1.9, color: [0.5, 0.66, 1], intensity: 1.3, range: 5.5, when: 'always' }),
				kit.lamps.add({ x: spot.x - 2.3, y: ground + 1.8, z: spot.z + 1.5, color: [0.5, 0.66, 1], intensity: 0.8, range: 5, when: 'always' })
			]
			const look = () => {
				const tall = one?.tall ?? 2.7
				const zoom = now.zoom ** 0.85
				const back = mix(FAR * Math.max(1, tall / 2.9), NEAR, zoom)
				const aside = ASIDE * (back / FAR)
				stage.camera.cut({
					eye: { x: spot.x + aside, z: spot.z - back, h: mix(1.7, tall * 0.86, zoom) },
					look: { x: spot.x + aside, z: spot.z, h: mix(tall * 0.42, tall * 0.84, zoom) },
					lens: 30,
					near: 0.2
				})
			}
			look()
			let held: { id: number; x: number } | undefined
			const down = (event: PointerEvent) => {
				if (stage.alive && event.button === 0) held = { id: event.pointerId, x: event.clientX }
			}
			const moved = (event: PointerEvent) => {
				if (held?.id !== event.pointerId) return
				want.turn -= (event.clientX - held.x) * 0.011
				held.x = event.clientX
			}
			const up = () => (held = undefined)
			const wheel = (event: WheelEvent) => {
				if (!stage.alive) return
				event.preventDefault()
				want.zoom = clamp(want.zoom - event.deltaY * 0.0012)
			}
			kit.root.addEventListener('pointerdown', down)
			addEventListener('pointermove', moved)
			addEventListener('pointerup', up)
			addEventListener('pointercancel', up)
			kit.root.addEventListener('wheel', wheel, { passive: false })
			stage.add({
				frame(dt) {
					now.turn = ease(now.turn, want.turn, 12, dt)
					now.zoom = ease(now.zoom, want.zoom, 7, dt)
					if (one) one.facing = Math.PI + 0.32 + now.turn
					look()
				},
				dispose() {
					company = undefined
					kit.root.removeEventListener('pointerdown', down)
					removeEventListener('pointermove', moved)
					removeEventListener('pointerup', up)
					removeEventListener('pointercancel', up)
					kit.root.removeEventListener('wheel', wheel)
					for (const lamp of lamps) lamp.dispose()
					one = undefined
				}
			})
			const mine = ++asked
			const first = await bring(stage, wanted)
			if (first && mine === asked) {
				one = first
				one.here = true
				one.alpha = 1
			}
		},
		shows(hero, next = []) {
			wanted = hero
			if (!company || !theStage) return
			const stage = theStage
			const mine = ++asked
			if (one?.hero !== hero) one?.settles()
			void bring(stage, hero).then(async (came) => {
				if (mine !== asked || !came) return
				if (came !== one) {
					if (one) one.here = false
					one = came
					want.turn = now.turn = 0
					want.zoom = Math.min(want.zoom, 0.25)
				}
				one.here = true
				for (const each of next) if (mine === asked) await bring(stage, each)
				if (mine === asked) company?.clear((name) => [hero, ...next].some((each) => name === `here ${each}`))
			})
		},
		// (not by who is on their way out, while the next is fetched)
		performs: (ability) => void (one?.hero === wanted && one.performs(ability, 3.2)),
		leaves: () => one?.settles(),
		turns: (by) => void (want.turn += by),
		nearer: (by) => void (want.zoom = clamp(want.zoom + by))
	}
}

export const gallery = galleryPlace()
export const galleryStage = stageOf(gallery, 'menu-centuries-dark')
