/**
 * How the joint of a model that aims (`AimLook`: a tower's gun, its bow) comes round to who its unit shoots at while the
 * rest stands still, and goes home again: how far it is turned from where its model has it, eased from frame to frame.
 * The turn is laid over what the clips made of the joint (`bones.ts`), so what hangs on it, a muzzle, goes along. A unit
 * is drawn with a skeleton of its own while its joint is turned, and as before once it is home
 */
import { angleDiff } from '@v12-engine/engine'
import type { AimLook } from '#client/client/looks'
import type { BoneHandle } from './bones'

/** A look with everything said */
export type AimResolved = Required<Omit<AimLook, 'stands'>>

const SPEED = 7
const HOLD = 3
/** The seconds it takes to get to its speed, and the share of what is left that it turns in a second as it arrives */
const GAINS = 0.12
const ARRIVES = 14
/** How fast it goes home, of its speed: nobody is waiting for it */
const HOMEWARD = 0.25
/** Seconds before the blow that it is there: the shot leaves a mouth that has come to rest */
const READY = 0.05
/** Turned by less than this it is there */
const THERE = 1e-3

/** What a look says of its aim, with the client's own for what it does not */
export const aimOf = ({ joint, speed = SPEED, pitch = 0, hold = HOLD }: AimLook): AimResolved | undefined =>
	joint ? { joint, speed, pitch, hold } : undefined

/** The aim of one unit */
export interface Aiming {
	/** How far its joint is turned now from where the model has it: about the vertical, and down (up where less than 0) */
	yaw: number
	pitch: number
	/** Radians a second it turned at last */
	rate: number
	/** Whom it shoots at, where that is known */
	target?: number
	/** The way to them in the world as last seen */
	toYaw: number
	toPitch: number
	/** Seconds it still aims, and seconds until the blow it has to be there for */
	left: number
	due: number
	/** The way its unit faced a frame ago */
	faced: number
}

/** An aim at home */
export const aimAtRest = (facing: number): Aiming => ({ yaw: 0, pitch: 0, rate: 0, toYaw: facing, toPitch: 0, left: 0, due: 0, faced: facing })

/** An attack began: at whom, and the seconds until its blow. The unit faces them (`facing`), seen or not */
export function aimAt(aim: Aiming, look: AimResolved, target: number | undefined, facing: number, swing: number): void {
	aim.target = target
	aim.toYaw = facing
	aim.left = swing + look.hold
	aim.due = Math.max(swing - READY, 0.001)
}

/** Whether its joint is anywhere but at home, or about to be */
export const isAiming = (aim: Aiming): boolean => aim.left > 0 || aim.yaw !== 0 || aim.pitch !== 0

/** A frame of the turn: on towards where it aims (`rest`: the way its joint points when it is home), or home */
export function stepAim(aim: Aiming, look: AimResolved, rest: number, dt: number): void {
	if (dt <= 0) return
	const aims = aim.left > 0
	const yaw = angleDiff(aim.yaw, aims ? aim.toYaw - rest : 0)
	const pitch = (aims ? Math.min(Math.max(aim.toPitch, -look.pitch), look.pitch) : 0) - aim.pitch
	const way = Math.hypot(yaw, pitch)
	const fastest = aims ? look.speed : look.speed * HOMEWARD
	const rate = Math.min(aim.rate + (fastest / GAINS) * dt, fastest, way * ARRIVES)
	// (there by the blow, however far that is)
	const share = way < THERE ? 1 : Math.min(Math.max((rate * dt) / way, aim.due > 0 ? dt / aim.due : 0), 1)
	aim.rate = (way * share) / dt
	aim.yaw = angleDiff(0, aim.yaw + yaw * share)
	aim.pitch += pitch * share
	aim.left = Math.max(aim.left - dt, 0)
	aim.due = Math.max(aim.due - dt, 0)
}

const UP = { x: 0, y: 1, z: 0 }
const SIDE = { x: 1, y: 0, z: 0 }

/** Turns the joint over what the clips made of it. `rest`: the way it points when it is home */
export function turnJoint(bones: BoneHandle, aim: Aiming, look: AimResolved, rest: number): void {
	const node = bones.find(look.joint)
	if (node < 0) return
	bones.rotateAboutRest(node, UP, aim.yaw)
	// tipped about what is now its side
	SIDE.x = Math.cos(rest + aim.yaw)
	SIDE.z = -Math.sin(rest + aim.yaw)
	bones.rotateAboutRest(node, SIDE, aim.pitch)
}
