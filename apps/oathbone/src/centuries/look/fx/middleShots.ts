/** The plain attacks of the middle's five as this mode shows them: what flies, what it does as it goes in, and a heavier one every third time */
import type { UnitLook } from '@v12-engine/client'
import { type Plain, shooting } from './bottomShots'

/** Nothing but effects: the five of each are `<hero>:shot`, `-heavy`, `-hits`, `-hits-heavy` and `-leaves` */
const all = (hero: string, usual: Plain['usual'] = {}, heavy: Plain['heavy'] = {}): Plain => ({
	usual: { arc: 0.03, ...usual, fx: `${hero}:shot`, impact: `${hero}:shot-hits` },
	heavy: { ...heavy, fx: `${hero}:shot-heavy`, impact: `${hero}:shot-hits-heavy` },
	launch: `${hero}:shot-leaves`
})
const PLAIN: Record<string, Plain> = {
	krakenbride: all('krakenbride', { arc: 0.08 }),
	stormshepherd: all('stormshepherd'),
	duskregent: all('duskregent'),
	skarneth: all('skarneth', { arc: 0.05 }),
	// (the fourth of whatever he does drops a charge, abilities too: this is for the eye, and close enough)
	fusewick: { ...all('fusewick', { model: 'folk/rocket_shot.glb', size: 1.7, arc: 0.3, spin: { roll: 0.8 } }, { size: 2.6, arc: 0.4 }), when: 4 }
}

/** Each look as this mode has it, by the unit's id: itself where there is nothing to say of it */
export function middleLook(id: string, look: UnitLook): UnitLook {
	const plain = PLAIN[id]
	return plain ? shooting(look, plain) : look
}
