/** The heroes of the middle place, one against one */
import { describe } from 'vitest'
import { middle } from '../src/centuries/heroes/middle'
import { everyAbilityWorks } from './centuriesMatch'

describe('The heroes of the middle place', () => {
	everyAbilityWorks(middle)
})
