/**
 * The volumes of the sound (item 59): one for everything and one for each bus, kept between games, and music and
 * ambience turned down while someone speaks. Worked out apart from Web Audio, which only plays what this says
 */
import { describe, expect, it } from 'vitest'
import { AudioMix, DEFAULT_MIX, DUCKED } from '#client/client/mix'

describe('the mix', () => {
	it('starts as loud as the game always was, and keeps what the player sets', () => {
		const mix = new AudioMix()
		expect(mix.level('music')).toBe(DEFAULT_MIX.buses.music)
		mix.setLevel('effects', 0.3)
		mix.setMaster(0.5)
		mix.setMuted(true)
		const again = new AudioMix(mix.serialize())
		expect(again.level('effects')).toBe(0.3)
		expect(again.master).toBe(0.5)
		expect(again.muted).toBe(true)
		expect(again.masterGain()).toBe(0)
	})

	it('keeps volumes between nothing and full, and makes the best of what was kept wrong', () => {
		const mix = new AudioMix('{"master": 3, "buses": {"voice": -1, "music": "loud"}}')
		expect(mix.master).toBe(1)
		expect(mix.level('voice')).toBe(0)
		expect(mix.level('music')).toBe(DEFAULT_MIX.buses.music)
		expect(new AudioMix('not json').level('effects')).toBe(DEFAULT_MIX.buses.effects)
	})

	it('turns music and ambience down while anyone speaks, and back up when nobody does', () => {
		const mix = new AudioMix()
		mix.setLevel('music', 0.8)
		mix.speak(true)
		mix.speak(true)
		expect(mix.gain('music')).toBeCloseTo(0.8 * DUCKED)
		expect(mix.gain('ambience')).toBeCloseTo(DEFAULT_MIX.buses.ambience * DUCKED)
		// the others stay as they are
		expect(mix.gain('effects')).toBe(DEFAULT_MIX.buses.effects)
		expect(mix.gain('voice')).toBe(DEFAULT_MIX.buses.voice)
		mix.speak(false)
		expect(mix.isSpeaking).toBe(true)
		mix.speak(false)
		mix.speak(false)
		expect(mix.gain('music')).toBe(0.8)
	})

	it('has a game’s own buses beside the five: kept, declared at a level only where the player set none', () => {
		const mix = new AudioMix()
		mix.declare('radio', 0.6, true)
		expect(mix.buses).toContain('radio')
		expect(mix.level('radio')).toBeCloseTo(0.6)
		mix.setLevel('radio', 0.2)
		const again = new AudioMix(mix.serialize())
		expect(again.level('radio')).toBeCloseTo(0.2)
		again.declare('radio', 0.9, false)
		expect(again.level('radio')).toBeCloseTo(0.2)
		expect(again.ducksUnderVoice('radio')).toBe(false)
	})

	it('ducks as deep as it is told, the buses that say so', () => {
		const mix = new AudioMix()
		mix.declare('radio', 1, true)
		mix.duckTo(0.1)
		mix.speak(true)
		expect(mix.gain('radio')).toBeCloseTo(0.1)
		expect(mix.gain('music')).toBeCloseTo(DEFAULT_MIX.buses.music * 0.1)
		expect(mix.gain('effects')).toBeCloseTo(DEFAULT_MIX.buses.effects)
	})
})
