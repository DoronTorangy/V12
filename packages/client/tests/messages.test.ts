/**
 * Words for messages: a game's function for a key is told who reads it (`MessageViewer`), so that a race is told what
 * its own buildings are called
 */
import { describe, expect, it } from 'vitest'
import type { Registry } from '@v12-engine/engine'
import { type MessageWords, wordsFor } from '#client/client/messages'

const registry = {} as Registry

describe('the words of a message', () => {
	const own: Record<string, MessageWords> = {
		supplyBlocked: (_params, _registry, { race }) => (race === 'undead' ? 'build bone spires' : 'build farms')
	}

	it('are the game’s function’s of the viewer’s race', () => {
		const message = { key: 'supplyBlocked' }
		expect(wordsFor(message, registry, own, { race: 'undead' })).toBe('build bone spires')
		expect(wordsFor(message, registry, own, { race: 'human' })).toBe('build farms')
		// a viewer left out, or a game without races: no race
		expect(wordsFor(message, registry, own)).toBe('build farms')
	})

	it('are plain text as before, whoever reads', () => {
		expect(wordsFor({ key: 'queueFull' }, registry, undefined, { race: 'undead' })).toBe('The queue is full')
	})
})
