/**
 * The films' place (`scripts/maps/menu-films.ts`): every film of the game as a picture on a chapel's wall, those of a chapter
 * under its number, each with its name under it. One pressed is played, live, and comes back here. Skarneth stands before
 * them in the candlelight: he keeps such things
 */
import type { KitPicture } from '@v12-engine/client'
import { FILMS, type FilmEntry } from '../../cinematics/films'
import { figure, type Habit } from '../stage/figure'
import { Mesh } from '../stage/mesh'
import { mix } from '../stage/motion'
import { CHARRED, fontsReady, nail, patchOf, sheet, wood } from '../stage/paint'
import { wayBack } from '../stage/sign'
import type { Parts, Place, Stage } from '../stage/stage'
import { Touch } from '../stage/touch'

/** The wall in cells: how wide a column of it is and how high a row, the row of the chapters' numbers over them, how far its foot is off the ground */
const COLUMN = 1.5
const ROW = 1.1
const HEADS = 0.36
const FOOT = 0.5
const ROWS = Math.max(...FILMS.map((column) => column.films.length))
const WIDE = COLUMN * FILMS.length + 0.24
const HIGH = ROW * ROWS + HEADS + 0.14
/** A picture in its frame, with the strip its name is on: its size in cells, and pixels for each */
const CARD = { wide: 1.4, high: 1.02, name: 0.21, rim: 0.045 }
const DENSITY = 420

const HABITS: Habit[] = [
	{
		name: 'bends nearer to a picture',
		turns: [
			{ bone: 'chest', about: 'side', angle: 0.12 },
			{ bone: 'neck', about: 'side', angle: 0.12 }
		],
		into: 1.8,
		held: 3.2,
		out: 2
	},
	{
		name: 'tilts his head at it',
		turns: [{ bone: 'head', about: 'front', angle: 0.24 }],
		into: 1.1,
		held: 2.6,
		out: 1.4
	}
]

const stillOf = async (film: FilmEntry): Promise<HTMLImageElement | undefined> => {
	const image = new Image()
	image.src = `${import.meta.env.BASE_URL}images/films/${film.id}.jpg`
	return image.decode().then(
		() => image,
		() => undefined
	)
}

const LETTERS = (size: number) => `700 ${Math.round(size)}px Alegreya, Georgia, serif`

/** A film's picture: a frame of black wood, the still deep in it, its name in bone on the strip under it */
function paintCard(film: FilmEntry, still: HTMLImageElement | undefined, seed: number): HTMLCanvasElement {
	const [w, h, name, rim] = [CARD.wide, CARD.high, CARD.name, CARD.rim].map((cells) => Math.round(cells * DENSITY))
	const { canvas, g } = sheet(w, h + 24)
	wood(g, 0, 0, w, h, { ...CHARRED, light: '#4a3a2e', planks: 1, seed })
	const [pw, ph] = [w - rim * 2, h - rim - name]
	g.fillStyle = '#0a0807'
	g.fillRect(rim, rim, pw, ph)
	// (as much of the still as the frame has room for, from its middle)
	if (still) {
		const across = (still.naturalHeight * pw) / ph
		g.drawImage(still, (still.naturalWidth - across) / 2, 0, across, still.naturalHeight, rim, rim, pw, ph)
	}
	const deep = g.createLinearGradient(0, rim, 0, rim + ph)
	deep.addColorStop(0, 'rgba(0,0,0,0.55)')
	deep.addColorStop(0.16, 'rgba(0,0,0,0)')
	deep.addColorStop(0.8, 'rgba(0,0,0,0)')
	deep.addColorStop(1, 'rgba(0,0,0,0.4)')
	g.fillStyle = deep
	g.fillRect(rim, rim, pw, ph)
	g.textAlign = 'center'
	g.textBaseline = 'middle'
	g.font = LETTERS(name * 0.66)
	g.fillStyle = 'rgba(0,0,0,0.8)'
	g.fillText(film.name, w / 2 + 2, h - name * 0.47 + 2, pw)
	g.fillStyle = '#f0e2c2'
	g.fillText(film.name, w / 2, h - name * 0.47, pw)
	for (const x of [rim * 0.5, w - rim * 0.5]) nail(g, x, rim * 0.5, rim * 0.28)
	wood(g, 0, h, w, 24, { ...CHARRED, planks: 1, seed: seed + 1 })
	return canvas
}

/** The boards they hang on, the chapters' numbers burnt in over them */
function paintBoards(): HTMLCanvasElement {
	const density = 260
	const { canvas, g } = sheet(Math.round(WIDE * density), Math.round(HIGH * density))
	wood(g, 0, 0, canvas.width, canvas.height, { ...CHARRED, light: '#3a2d28', dark: '#15100e', planks: 9, seed: 21 })
	g.textAlign = 'center'
	g.textBaseline = 'middle'
	g.font = LETTERS(0.23 * density)
	for (const [index, column] of FILMS.entries()) {
		const x = (0.12 + COLUMN * (index + 0.5)) * density
		const y = (HEADS * 0.56 + 0.02) * density
		g.fillStyle = 'rgba(0,0,0,0.85)'
		g.fillText(column.name, x + 3, y + 3)
		g.fillStyle = '#e0a070'
		g.fillText(column.name, x, y)
	}
	return canvas
}

async function hang(
	stage: Stage,
	{ kit }: Parts,
	film: FilmEntry,
	still: HTMLImageElement | undefined,
	at: { x: number; y: number; z: number },
	seed: number
) {
	const canvas = paintCard(film, still, seed)
	const picture: KitPicture = await kit.draw.picture(canvas)
	const [w, h] = [canvas.width, canvas.height - 24]
	// (it hangs from its upper edge: that is its shape's own middle)
	const shape = new Mesh().block([0, -CARD.high / 2, 0], [CARD.wide, CARD.high, 0.07], patchOf(canvas, 0, 0, w, h, 0), patchOf(canvas, 0, h, w, 24))
	const set = kit.draw.once(shape.done(), { picture, casts: true })
	const copy = set.add(at)
	const touch = new Touch(stage, film.id, { stuff: 'wood', delay: 0.12 })
	touch.listen(copy)
	stage.add({
		id: film.id,
		focus: (on: boolean) => touch.focus(on),
		press: () => touch.press(),
		middle: () => ({ x: at.x, y: at.y - CARD.high / 2, z: at.z }),
		frame(dt: number) {
			touch.frame(dt)
			if (touch.lit) stage.noticed = this
			const { glow, sink } = touch
			// it comes off the wall towards the hand, larger and lit; dimmer the rest of the time
			copy.set({ ...at, z: at.z - glow * 0.16 + sink * 0.1, y: at.y + glow * 0.03, pitch: glow * 0.03, scale: 1 + glow * 0.06 - sink * 0.02 })
			const light = mix(1, 1.3, glow)
			copy.paint({ colour: [light, light, light], glow: [glow * 0.07, glow * 0.045, glow * 0.02] })
		},
		dispose() {
			set.dispose()
			picture.dispose()
		}
	})
}

export const filmsPlace: Place = {
	id: 'cinematics',
	async build(stage, parts) {
		const { kit } = parts
		const [wall, hero, eye, back] = ['wall', 'hero', 'camera', 'back'].map((name) => stage.spot(name))
		stage.camera.cut({ eye: { ...eye, h: 2.1 }, look: { x: eye.x, z: wall.z, h: 2.35 }, lens: 40.5 })
		const [stills] = await Promise.all([Promise.all(FILMS.flatMap((column) => column.films).map(stillOf)), fontsReady()])
		const ground = stage.ground(wall.x, wall.z)
		const boards = await kit.draw.picture(paintBoards())
		const whole = { u: 0, v: 0, w: 1, h: 1 }
		const edge = { u: 0.02, v: 0.02, w: 0.2, h: 0.04 }
		const shape = new Mesh().block([0, 0, 0], [WIDE, HIGH, 0.12], whole, edge)
		for (const side of [-1, 1])
			shape.rod([side * (WIDE / 2 - 0.3), -HIGH / 2 - FOOT - 0.4, 0.1], [side * (WIDE / 2 - 0.3), -HIGH / 2, 0.1], 0.2, edge, 6)
		const set = kit.draw.once(shape.done(), { picture: boards, casts: true })
		const middle = ground + FOOT + HIGH / 2
		set.add({ x: wall.x, y: middle, z: wall.z })
		stage.add({
			dispose() {
				set.dispose()
				boards.dispose()
			}
		})
		let index = 0
		for (const [across, column] of FILMS.entries())
			for (const [down, film] of column.films.entries())
				await hang(
					stage,
					parts,
					film,
					stills[index],
					{
						x: wall.x - WIDE / 2 + 0.12 + COLUMN * (across + 0.5),
						y: middle + HIGH / 2 - HEADS - 0.02 - ROW * down,
						z: wall.z - 0.12
					},
					50 + index++
				)
		// the candles' light on the pictures, from below and before them: even from end to end
		for (const aside of [-2.6, 0, 2.6]) {
			const lamp = kit.lamps.add({
				x: wall.x + aside,
				y: middle + 0.1,
				z: wall.z - 2.6,
				color: [1, 0.93, 0.84],
				intensity: 0.6,
				range: 5,
				when: 'always',
				flicker: { amount: 0.07, speed: 1.2 }
			})
			stage.add({ dispose: () => lamp.dispose() })
		}
		await wayBack(stage, parts, back, eye, CHARRED, 'Back', true)
		// a cold light behind him, off his own fire: he stands out from the wall
		const rim = kit.lamps.add({ x: hero.x - 0.9, y: ground + 3.1, z: hero.z + 0.9, color: [0.6, 0.76, 1], intensity: 1.5, range: 4, when: 'always' })
		stage.add({ dispose: () => rim.dispose() })
		const { looks } = await import('folk/view')
		await figure(stage, parts, {
			model: looks.skarneth.model as never,
			at: hero,
			facing: Math.atan2(wall.x - 1 - hero.x, 1.1),
			owner: 0,
			// (he is twice as tall as anybody: here he has to fit under the pictures' upper edge)
			scale: 0.5,
			watches: () => {
				const on = stage.interest?.middle()
				return on ?? { x: wall.x - 1.8, y: middle, z: wall.z }
			},
			habits: HABITS,
			every: [6, 11],
			seed: 31
		})
	}
}
