/**
 * The sound of a blow is scheduled for when the swing lands (`AudioDirector.hear`, an `attack` event): a swing called off
 * before its blow (`attackCancelled`) leaves no hit sound, whether the sound was still waiting for its file or had been
 * scheduled already; a swing that lands is heard
 */
import { fake } from '#client/api/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameSession, SessionEvent } from '@v12-engine/engine'
import type { Assets } from '#client/client/assets'
import type { EntityView, GameState } from '#client/client/GameState'
import type { SoundSet } from '#client/client/sounds'
import { AudioDirector } from '#client/client/game/audio'

class Param {
	value = 1
}

class Node {
	started?: number
	stopped = false
	gain = new Param()
	pan = new Param()
	playbackRate = new Param()
	onended: (() => void) | null = null
	connect(to: Node) {
		return to
	}
	disconnect() {}
	start(at: number) {
		this.started = at
	}
	stop() {
		this.stopped = true
	}
}

let sources: Node[] = []
class FakeContext {
	currentTime = 0
	sampleRate = 48000
	state = 'running'
	destination = new Node()
	createGain = () => new Node()
	createDynamicsCompressor = () =>
		Object.assign(new Node(), { threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 0 }, attack: { value: 0 }, release: { value: 0 } })
	createStereoPanner = () => new Node()
	createBiquadFilter = () => new Node()
	createBufferSource = () => {
		const source = new Node()
		sources.push(source)
		return source
	}
	createBuffer = () => ({ duration: 1, getChannelData: () => new Float32Array(1), numberOfChannels: 1 })
	resume = () => Promise.resolve()
	suspend = () => Promise.resolve()
	close = () => Promise.resolve()
	decodeAudioData = () => Promise.resolve({ duration: 1 })
}

const assets = fake<Assets>({
	ready: Promise.resolve(),
	soundCount: () => 1,
	soundUrl: (name: string) => `/sounds/${name}.mp3`,
	musicUrl: (name: string) => `/music/${name}.mp3`,
	fetchFile: () => Promise.resolve({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) })
})

const settle = async () => {
	for (let i = 0; i < 8; i++) await Promise.resolve()
	await new Promise((resolve) => setTimeout(resolve, 0))
}

/** A footman at the middle of the map whose swing takes `swing` seconds to land */
const footman = fake<EntityView>({
	id: 7,
	owner: 1,
	pos: { x: 0, z: 0 },
	isUnit: true,
	def: { id: 'footman', attacks: [{}] },
	attackTiming: () => ({ swing: 0.4, period: 1, recovery: 0 })
})

function director() {
	const state = { get: (id: number) => (id === footman.id ? footman : undefined) } as unknown as GameState
	const session = { playerId: 1 } as unknown as GameSession
	const set = { unit: { hit: 'thud' }, types: {}, abilities: {}, music: [] } as unknown as SoundSet
	const audio = new AudioDirector(session, state, set, () => ({ x: 0, z: 0, yaw: 0 }), assets)
	window.dispatchEvent(new Event('pointerdown'))
	return audio
}

beforeEach(() => {
	sources = []
	vi.stubGlobal('AudioContext', FakeContext)
})
afterEach(() => vi.unstubAllGlobals())

describe('the sound of a blow', () => {
	const attack: SessionEvent = { type: 'attack', id: 7 } as SessionEvent
	const cancelled: SessionEvent = { type: 'attackCancelled', id: 7 }

	it('is heard when the swing lands', async () => {
		const audio = director()
		await settle()
		audio.hear(attack, [])
		await settle()
		expect(sources.filter((source) => source.started !== undefined)).toHaveLength(1)
		expect(sources[0].stopped).toBe(false)
		audio.dispose()
	})

	it('is not heard when the swing is cancelled before its file is there', async () => {
		const audio = director()
		await settle()
		audio.hear(attack, [])
		audio.hear(cancelled, [])
		await settle()
		expect(sources).toHaveLength(0)
		audio.dispose()
	})

	it('is cut when the swing is cancelled after it was scheduled', async () => {
		const audio = director()
		await settle()
		audio.hear(attack, [])
		await settle()
		audio.hear(cancelled, [])
		expect(sources).toHaveLength(1)
		expect(sources[0].stopped).toBe(true)
		audio.dispose()
	})

	it('is left to the clip’s hit mark where the screen has claimed it: the clock does not sound it as well', async () => {
		const audio = director()
		await settle()
		audio.claimBlow(7)
		audio.hear(attack, [])
		await settle()
		expect(sources.filter((source) => source.started !== undefined)).toHaveLength(0)
		// the mark is reached: it sounds the blow, once
		expect(audio.takeBlow(7)).toBe(true)
		expect(audio.takeBlow(7)).toBe(false)
		// the next swing, not claimed, is heard by the clock
		audio.hear(attack, [])
		await settle()
		expect(sources.filter((source) => source.started !== undefined)).toHaveLength(1)
		audio.dispose()
	})

	it('is the game’s alone where its soundFor answers the attack: the mark does not sound it as well', async () => {
		const state = { get: (id: number) => (id === footman.id ? footman : undefined) } as unknown as GameState
		const session = { playerId: 1 } as unknown as GameSession
		const set = { unit: { hit: 'thud' }, types: {}, abilities: {}, music: [], soundFor: () => 'clang' } as unknown as SoundSet
		const audio = new AudioDirector(session, state, set, () => ({ x: 0, z: 0, yaw: 0 }), assets)
		window.dispatchEvent(new Event('pointerdown'))
		await settle()
		audio.claimBlow(7)
		audio.hear(attack, [])
		await settle()
		// its own sound, once; the mark's blow is not to be sounded
		expect(sources.filter((source) => source.started !== undefined)).toHaveLength(1)
		expect(audio.takeBlow(7)).toBe(false)
		audio.dispose()
	})

	it('is not sounded by the mark of a swing called off', async () => {
		const audio = director()
		await settle()
		audio.claimBlow(7)
		audio.hear(attack, [])
		audio.hear(cancelled, [])
		expect(audio.takeBlow(7)).toBe(false)
		audio.dispose()
	})
})
