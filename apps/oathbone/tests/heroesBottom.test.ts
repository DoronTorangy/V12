/** The heroes of the bottom place, one against one */
import { describe } from 'vitest'
import { bottom } from '../src/centuries/heroes/bottom'
import { everyAbilityWorks } from './centuriesMatch'

describe('The heroes of the bottom place', () => {
	everyAbilityWorks(bottom)
})
