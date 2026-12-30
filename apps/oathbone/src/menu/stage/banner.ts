/**
 * A banner of silk on a stage: a long cloth hung by rings from a crossbar on a pole, its foot cut to two tails, its hem
 * gold, words in gold on it. It is a cloth (`cloth.ts`): it hangs in the folds its weight gives it, the gusts go through it,
 * and a hand passed over it stirs it. Nothing to press: it is there to be read
 */
import { Cloth, type Wind } from './cloth'
import { Mesh } from './mesh'
import { CARVED, DARKWOOD, fontsReady, gild, patchOf, raise, sheet, wood, WRITTEN } from './paint'
import type { PlateLine } from './plate'
import type { Parts, Stage } from './stage'

export interface BannerDef {
	/** Where its pole stands */
	at: { x: number; z: number }
	/** Which way its face looks, as the maps say it */
	facing: number
	/** Its bar's height over the ground, the cloth's width and its length to the tails' ends, in metres */
	high: number
	width: number
	long: number
	/** The silk: its colour at the bar and at its foot */
	silk: [string, string]
	says: readonly PlateLine[]
	/** Its words and its hem worked in thread of this colour and not in gold: for a pale silk, on which gold cannot be read */
	ink?: string
	seed?: number
}

/** Pixels of the cloth's picture for each metre of it */
const DENSITY = 260

export async function banner(stage: Stage, { kit }: Parts, def: BannerDef): Promise<void> {
	await fontsReady()
	const [wide, tall] = [Math.round(def.width * DENSITY), Math.round(def.long * DENSITY)]
	const { canvas, g } = sheet(wide, tall + 64)
	const fall = g.createLinearGradient(0, 0, 0, tall)
	fall.addColorStop(0, def.silk[0])
	fall.addColorStop(1, def.silk[1])
	g.fillStyle = fall
	g.fillRect(0, 0, wide, tall)
	// the silk's sheen down its folds, and a woven border in gold
	for (let fold = 0; fold < 7; fold++) {
		const x = ((fold + 0.5) / 7) * wide
		const sheen = g.createLinearGradient(x - wide / 14, 0, x + wide / 14, 0)
		sheen.addColorStop(0, 'rgba(0,0,0,0.16)')
		sheen.addColorStop(0.5, 'rgba(255,255,255,0.14)')
		sheen.addColorStop(1, 'rgba(0,0,0,0.16)')
		g.fillStyle = sheen
		g.fillRect(x - wide / 14, 0, wide / 7, tall)
	}
	const hem = Math.round(wide * 0.045)
	g.strokeStyle = def.ink ?? '#e2b95a'
	g.lineWidth = hem * 0.5
	g.strokeRect(hem, hem, wide - hem * 2, tall - hem * 2)
	g.lineWidth = hem * 0.14
	g.strokeStyle = def.ink ?? '#fff0bc'
	g.strokeRect(hem * 1.6, hem * 1.6, wide - hem * 3.2, tall - hem * 3.2)
	// its words: the cloth's upper two thirds, the tails are below
	const lines = def.says
	const sizes = lines.map((line) => line.size * DENSITY)
	const gap = 0.3
	const block = sizes.reduce((sum, size) => sum + size * (1 + gap), 0)
	let y = tall * 0.4 - block / 2
	for (const [index, line] of lines.entries()) {
		y += sizes[index] * (0.5 + gap / 2)
		const look = { size: sizes[index], face: line.written ? WRITTEN : CARVED, fit: wide - hem * 5 }
		if (def.ink) {
			g.font = look.face.replace('%s', String(Math.round(look.size)))
			g.textAlign = 'center'
			g.textBaseline = 'middle'
			g.fillStyle = def.ink
			g.fillText(line.words, wide / 2, y, look.fit)
		} else if (line.written) gild(g, line.words, wide / 2, y, look)
		else raise(g, line.words, wide / 2, y, look)
		y += sizes[index] * (0.5 + gap / 2)
	}
	wood(g, 0, tall, wide, 64, { ...DARKWOOD, seed: def.seed ?? 3 })
	const picture = await kit.draw.picture(canvas)
	const [silk, timber] = [patchOf(canvas, 0, 0, wide, tall, 0), patchOf(canvas, 0, tall, wide, 64)]

	const pole = new Mesh()
	pole.rod([0, 0, 0.09], [0, def.high + 0.5, 0.09], 0.13, timber, 7, 0.75)
	pole.rod([-def.width / 2 - 0.2, def.high, 0], [def.width / 2 + 0.2, def.high, 0], 0.075, timber, 6)
	const ground = stage.ground(def.at.x, def.at.z)
	const yaw = def.facing + Math.PI
	const stands = kit.draw.once(pole.done(), { picture, casts: true })
	stands.add({ x: def.at.x, y: ground, z: def.at.z, yaw })
	const cloth = new Cloth({
		width: def.width,
		long: def.long,
		columns: 22,
		rows: 24,
		foot: (across) => 1 - 0.16 * (1 - Math.abs(across - 0.5) * 2),
		rings: 8,
		drawn: 0.93,
		pole: { behind: 0.09, radius: 0.08 }
	})
	const phase = def.at.x * 0.9 + (def.seed ?? 0)
	/** A breath that comes and goes, and gusts that run along the cloth and down it */
	const wind: Wind = (x, y, time) => {
		const swell = 0.5 + 0.5 * Math.sin(time * 0.37 + phase) * Math.sin(time * 0.23 + phase * 1.7)
		const runs = Math.sin(time * 2.3 - x * 2.1 + y * 1.3 + phase) + 0.6 * Math.sin(time * 3.7 + x * 3.3 + y * 2.2 + phase * 2)
		return { x: 3 * swell + runs * 1.4, z: -(1.5 + 4.5 * swell) - runs * (1.8 + 3 * swell) }
	}
	cloth.settle(2.5, wind)
	const uvs = cloth.uvs.map((share, i) => (i % 2 ? silk.v + silk.h * share : silk.u + silk.w * share))
	const { positions, normals, indices } = cloth
	const hangs = kit.draw.once({ positions, normals, indices, uvs }, { picture, casts: true, bothSides: true })
	const hung = hangs.add({ x: def.at.x, y: ground + def.high, z: def.at.z, yaw })
	let hand: { x: number; y: number } | undefined
	hung.on({
		move: ({ local }) => {
			if (hand && !stage.still) {
				const [x, y] = [local.x - hand.x, local.y - hand.y]
				const quick = Math.min(Math.hypot(x, y), 0.25)
				cloth.brush(local, { x: x * 0.05, y: 0, z: quick * 0.07 })
			}
			hand = { x: local.x, y: local.y }
		},
		leave: () => (hand = undefined)
	})
	stage.add({
		frame(dt) {
			if (stage.still) return
			cloth.run(dt, wind)
			hangs.reshape(positions, normals)
		},
		dispose() {
			stands.dispose()
			hangs.dispose()
			picture.dispose()
		}
	})
}
