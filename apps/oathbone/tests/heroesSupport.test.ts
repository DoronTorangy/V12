/** The heroes of the support place, one against one */
import { describe } from 'vitest'
import { support } from '../src/centuries/heroes/support'
import { everyAbilityWorks } from './centuriesMatch'

describe('The heroes of the support place', () => {
	everyAbilityWorks(support)
})
