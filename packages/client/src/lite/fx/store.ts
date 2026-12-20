/**
 * The systems of particles alive, in the order they were taken (the order they are drawn in, as Babylon drew its
 * scene's systems in the order they were made), and those put away for the next effect of their size: the client's
 * pool (`client/fx/pool.ts`: by how many a system holds, a power of two from 16; 64 put away of each at most).
 * Making a system is its arrays, a few hundred bytes a particle; a battle starts and ends hundreds a minute.
 */
import { POOLED } from '#client/client/fx/pool'
import { ParticleSystem } from './particles'

export class ParticleStore {
	/** Every system alive, in the order it is drawn */
	readonly live: ParticleSystem[] = []
	private readonly free = new Map<number, ParticleSystem[]>()
	/** Systems made new, and taken from those put away, since the store was made */
	made = 0
	reused = 0

	/** A system of a capacity, empty and as new: one put away if there is one */
	take(capacity: number): ParticleSystem {
		let system = this.free.get(capacity)?.pop()
		if (system) this.reused++
		else {
			this.made++
			system = new ParticleSystem(capacity)
		}
		this.live.push(system)
		return system
	}

	/** Puts a system away for the next of its size, emptied. Let go of when there are enough */
	give(system: ParticleSystem): void {
		this.disown(system)
		system.reset()
		let free = this.free.get(system.capacity)
		if (!free) this.free.set(system.capacity, (free = []))
		if (free.length < POOLED) free.push(system)
	}

	/** A system made elsewhere (one with emitters on its particles, and theirs) among those drawn, and out again */
	own(system: ParticleSystem): void {
		this.live.push(system)
	}
	disown(system: ParticleSystem): void {
		const { live } = this
		const at = live.indexOf(system)
		if (at < 0) return
		for (let k = at; k < live.length - 1; k++) live[k] = live[k + 1]
		live.length--
	}

	/** How many systems are put away */
	get size(): number {
		let size = 0
		for (const free of this.free.values()) size += free.length
		return size
	}

	/** Particles alive in every system */
	get particles(): number {
		let count = 0
		for (let k = 0; k < this.live.length; k++) count += this.live[k].count
		return count
	}
}
