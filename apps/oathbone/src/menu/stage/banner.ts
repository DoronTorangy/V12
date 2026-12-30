/**
 * A banner of silk on a stage: a long cloth hung from a crossbar on a pole, in folds, its foot cut to two tails, its
 * hem gold, words in gold on it. It stirs about its bar in the wind. Nothing to press: it is there to be read
 */
import { Mesh } from './mesh'
import { type Point, Spring } from './motion'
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

	// the cloth, from its bar down: folds that deepen to its foot, two tails
	const cloth = new Mesh().grid(
		14,
		18,
		(u, v) => {
			const tails = 1 - 0.2 * (1 - Math.abs(u - 0.5) * 2) * Math.max(0, (v - 0.72) / 0.28)
			return [(u - 0.5) * def.width * (1 - v * 0.04), -v * def.long * tails, -0.03 - Math.sin(u * Math.PI * 5) * 0.07 * v]
		},
		(u, v) => [Math.cos(u * Math.PI * 5) * 0.5 * v, 0, -1],
		silk
	)
	const pole = new Mesh()
	pole.rod([0, 0, 0.09], [0, def.high + 0.5, 0.09], 0.13, timber, 7, 0.75)
	pole.rod([-def.width / 2 - 0.2, def.high, 0], [def.width / 2 + 0.2, def.high, 0], 0.075, timber, 6)
	const ground = stage.ground(def.at.x, def.at.z)
	const yaw = def.facing + Math.PI
	const stands = kit.draw.once(pole.done(), { picture, casts: true })
	stands.add({ x: def.at.x, y: ground, z: def.at.z, yaw })
	const hangs = kit.draw.once(cloth.done(), { picture, casts: true, bothSides: true })
	const bar: Point = { x: def.at.x, y: ground + def.high, z: def.at.z }
	const hung = hangs.add({ ...bar, yaw })
	const swing = new Spring(0, 14, 0.9)
	const phase = def.at.x * 0.9 + (def.seed ?? 0)
	stage.add({
		frame(dt) {
			if (stage.still) return
			// the wind lifts it from its bar and lets it fall again
			if (Math.sin(stage.time * 0.23 + phase) > 0.97) swing.kick(0.05)
			swing.to(0.035 + Math.sin(stage.time * 0.8 + phase) * 0.03, dt)
			hung.set({ ...bar, yaw, pitch: swing.value })
		},
		dispose() {
			stands.dispose()
			hangs.dispose()
			picture.dispose()
		}
	})
}
