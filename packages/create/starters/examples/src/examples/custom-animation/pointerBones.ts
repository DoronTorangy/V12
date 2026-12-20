/**
 * The knight's head and chest turned to the ground
 * under the pointer, its sword arm aimed at an orb, each frame once the clips have posed them. A unit's bones are handed
 * to the game between its clips and its pose drawn (`client.renderer.kit.afterClips(id, turn)`, `LiteBones`: a node by
 * its name, where it is, a turn about a way of the world), turned a step at a time (`turnBone`, `aimBone`). The orb is a
 * sphere of the kit's (`kitDraw`), unlit in its colour
 */
import type { GameClientApi } from '@v12-engine/client'
import { type BonePoint, type KitLook, type KitShape, type KitShapeSet, type LiteBones, sphere } from '@v12-engine/client/lite'
import type { Vec2 } from '@v12-engine/engine'
import { MOVE } from './index'
import { approach } from './posed'

/** What of the lite client these reach past `GameClientApi`: its kit's turns, its frames, its canvas, the ground under a pixel, its shapes */
interface LiteParts {
	renderer: {
		kit: {
			afterClips(id: number, turn: (bones: LiteBones, dt: number) => void): () => void
			drawn(id: number): { x: number; y: number; z: number } | undefined
		}
	}
	lite: { onFrame(callback: (deltaMs: number) => void): () => void }
	layers: { scene: HTMLCanvasElement }
	groundAt(x: number, y: number): Vec2 | null
	kitDraw: { shape(key: string, make: () => KitShape, look?: KitLook): KitShapeSet }
}
const liteOf = (client: GameClientApi) => client as unknown as LiteParts

/** The one unit of a type the client knows, if it does */
const one = (client: GameClientApi, type: string) => [...client.state.entities.values()].find((each) => each.def.id === type && each.health > 0)

/**
 * Turns the knight's bones each frame after its clips with `turn`, the knight it is now: handed again to another that
 * takes its place, and asked again each frame until its bones are first handed over (its model not drawn yet). Until
 * what it gives back is called
 */
function turnKnight(client: GameClientApi, turn: (bones: LiteBones, dt: number) => void): () => void {
	const lite = liteOf(client)
	let id: number | undefined
	let handed = false
	let off: (() => void) | undefined
	const stopFrames = lite.lite.onFrame(() => {
		const knight = one(client, MOVE.customAnimationKnight)
		if (knight?.id === id && handed) return
		off?.()
		id = knight?.id
		handed = false
		off = knight ? lite.renderer.kit.afterClips(knight.id, (bones, dt) => ((handed = true), turn(bones, dt))) : undefined
	})
	return () => {
		stopFrames()
		off?.()
	}
}

/** Where the pointer is over the canvas, in its CSS pixels, kept as it moves (the window hears it over the HUD too) */
function trackPointer(client: GameClientApi): { at?: { x: number; y: number }; stop(): void } {
	const canvas = liteOf(client).layers?.scene
	const tracked: { at?: { x: number; y: number }; stop(): void } = { stop: () => window.removeEventListener('pointermove', moved) }
	const moved = (event: PointerEvent) => {
		const box = canvas?.getBoundingClientRect()
		if (box) tracked.at = { x: event.clientX - box.left, y: event.clientY - box.top }
	}
	window.addEventListener('pointermove', moved)
	return tracked
}

const UP: BonePoint = { x: 0, y: 1, z: 0 }

/** A bone turned about the world's up by `yaw`, then about the line to its right by `pitch` */
function turnBone(bones: LiteBones, node: number, yaw: number, pitch: number, facing: number): void {
	if (yaw) bones.rotate(node, UP, yaw)
	if (pitch) bones.rotate(node, { x: Math.cos(facing + yaw), y: 0, z: -Math.sin(facing + yaw) }, pitch)
}

/** A bone aimed: the way from the node to `along` turned toward `target`, by at most `most`, `share` of the way */
function aimBone(bones: LiteBones, node: number, along: BonePoint, target: BonePoint, share = 1, most = Math.PI): void {
	const from = bones.worldOf(node)
	const norm = (x: number, y: number, z: number) => {
		const length = Math.hypot(x, y, z) || 1
		return { x: x / length, y: y / length, z: z / length }
	}
	const now = norm(along.x - from.x, along.y - from.y, along.z - from.z)
	const want = norm(target.x - from.x, target.y - from.y, target.z - from.z)
	const axis = { x: now.y * want.z - now.z * want.y, y: now.z * want.x - now.x * want.z, z: now.x * want.y - now.y * want.x }
	const length = Math.hypot(axis.x, axis.y, axis.z)
	if (length < 1e-5) return
	const angle = Math.min(Math.acos(Math.max(-1, Math.min(1, now.x * want.x + now.y * want.y + now.z * want.z))), most) * share
	bones.rotate(node, { x: axis.x / length, y: axis.y / length, z: axis.z / length }, angle)
}

/** Every frame once the clips have posed the knight: its chest turned a third of the way to the point, its head the rest, eased */
export function lookAtPointer(client: GameClientApi, looking: { on: boolean; most: number }): () => void {
	const now = { yaw: 0, pitch: 0 }
	const pointer = trackPointer(client)
	const at: BonePoint = { x: 0, y: 0, z: 0 }
	const stop = turnKnight(client, (bones, dt) => {
		const head = bones.find('head')
		const chest = bones.find('chest')
		if (head < 0 || chest < 0) return
		const { facing } = bones
		bones.worldOf(head, at)
		const target = looking.on && pointer.at ? liteOf(client).groundAt(pointer.at.x, pointer.at.y) : undefined
		let yaw = 0
		let pitch = 0
		if (target) {
			const dx = target.x - at.x
			const dz = target.z - at.z
			const away = Math.atan2(dx, dz) - facing
			yaw = Math.max(-looking.most, Math.min(looking.most, Math.atan2(Math.sin(away), Math.cos(away))))
			pitch = Math.min(0.7, Math.atan2(at.y, Math.hypot(dx, dz)) * 0.8)
		}
		now.yaw = approach(now.yaw, yaw, 8, dt)
		now.pitch = approach(now.pitch, pitch, 8, dt)
		turnBone(bones, chest, now.yaw * 0.35, 0, facing)
		turnBone(bones, head, now.yaw * 0.65, now.pitch, facing + now.yaw * 0.35)
	})
	return () => {
		stop()
		pointer.stop()
	}
}

/** The sword arm aimed at an orb that wanders before the knight, or follows the pointer: the lower arm then the upper, twice over */
export function reachForOrb(client: GameClientApi, _looking: unknown, reaching: { pointer: boolean; on: boolean }): () => void {
	const lite = liteOf(client)
	const orbs = lite.kitDraw.shape('examples.orb', () => sphere({ diameter: 0.22, segments: 12 }), { unlit: true })
	const orb = orbs.add({ x: 0, y: -100, z: 0 }, { colour: [0.4, 0.85, 1] })
	const pointer = trackPointer(client)
	const hand: BonePoint = { x: 0, y: 0, z: 0 }
	let time = 0
	const stop = turnKnight(client, (bones, dt) => {
		time += dt
		const knight = one(client, MOVE.customAnimationKnight)
		const shoulder = bones.find('upperarm.r')
		const elbow = bones.find('lowerarm.r')
		const wrist = bones.find('hand.r')
		if (!knight || shoulder < 0 || elbow < 0 || wrist < 0) return
		// (where the knight stands)
		const base = lite.renderer.kit.drawn(knight.id)
		if (!base) return
		let target: BonePoint = {
			x: base.x + Math.sin(time * 0.9) * 0.9,
			y: base.y + 1.05 + Math.sin(time * 1.7) * 0.45,
			z: base.z - 0.75 + Math.cos(time * 0.6) * 0.35
		}
		const under = reaching.pointer && pointer.at ? lite.groundAt(pointer.at.x, pointer.at.y) : undefined
		if (under) {
			const dx = under.x - base.x
			const dz = under.z - base.z
			const far = Math.hypot(dx, dz)
			const k = far > 1.6 ? 1.6 / far : 1
			target = { x: base.x + dx * k, y: base.y + 1.1, z: base.z + dz * k }
		}
		orb.set({ x: target.x, y: target.y, z: target.z })
		if (!reaching.on) return
		for (let pass = 0; pass < 2; pass++) {
			aimBone(bones, elbow, bones.worldOf(wrist, hand), target, 0.8)
			aimBone(bones, shoulder, bones.worldOf(wrist, hand), target, 0.8)
		}
	})
	return () => {
		stop()
		pointer.stop()
		orb.remove()
	}
}
