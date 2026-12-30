/** The WGSL of everything the water is drawn with, by name: for the tests, and for whoever has a card to try it on */
import { FLOOD_FRONT } from './floodFront'
import { OVERWASH } from './overwash'
import { seaShader, seaVelocity } from './seaShader'
import { COARSE, FINE } from './seaSheet'
import { SPRAY } from './seaSpray'
import { BANK } from './water'
import { WRECK } from './wreckage'

export const KINDS: Record<string, string> = {
	fine: seaShader(FINE.half, FINE.spacing, true),
	coarse: seaShader(COARSE.half, COARSE.spacing, false),
	velocity: seaVelocity(FINE.half, FINE.spacing),
	bank: BANK,
	front: FLOOD_FRONT,
	overwash: OVERWASH,
	spray: SPRAY,
	wreckage: WRECK
}
