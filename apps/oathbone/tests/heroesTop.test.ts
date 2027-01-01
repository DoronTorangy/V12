/** The heroes of the top place, one against one */
import { describe } from 'vitest'
import { top } from '../src/centuries/heroes/top'
import { everyAbilityWorks } from './centuriesMatch'

describe('The heroes of the top place', () => {
	everyAbilityWorks(top)
})
