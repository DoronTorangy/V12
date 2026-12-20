/**
 * The effects' examples on the client's side (`CategoryLooks`): each example's look and controls by its id, and what
 * they all need of the game's look: every ready-made effect (`presetFx`), the links (`linkFx`) and the marks laid on
 * the ground (`presetDecals`), taken into the game's effects for any example to play, and the looks of the units and
 * spells the examples add
 */
import { presetFx } from '@v12-engine/client/common'
import { linkFx, presetDecals } from '../common/drawn'
import type { CategoryLooks } from '../../shell/look'
import { SKELETON } from './blood'
import { bloodLook, skeletonLook } from './blood.look'
import { BRUTE } from './feel'
import { bruteLook, feelLook } from './feel.look'
import { floatsLook } from './floats.look'
import { galleryLook } from './gallery.look'
import { linksLook } from './links.look'
import { mapLook } from './map.look'
import { IDLE_SKELETON } from './marks'
import { marksLook } from './marks.look'
import { shooterLooks, shotsLook } from './shots.look'
import { CASTER } from './spells'
import { casterLook, spellLooks, spellsLook } from './spells.look'

export const category: CategoryLooks = {
	view: (view) => ({
		...view,
		units: {
			...view.units,
			looks: {
				...view.units.looks,
				...shooterLooks,
				[CASTER]: casterLook,
				[BRUTE]: bruteLook,
				[SKELETON]: skeletonLook,
				[IDLE_SKELETON]: skeletonLook
			}
		},
		fx: {
			...view.fx,
			defs: { ...presetFx(), ...linkFx(), ...view.fx?.defs },
			abilities: { ...view.fx?.abilities, looks: { ...view.fx?.abilities?.looks, ...spellLooks } }
		},
		ground: { ...view.ground, decals: { ...presetDecals(), ...view.ground?.decals } }
	}),
	looks: {
		'fx-gallery': galleryLook,
		'fx-shots': shotsLook,
		'fx-spell-styles': spellsLook,
		'fx-links': linksLook,
		'fx-hit-feel': feelLook,
		'fx-floats': floatsLook,
		'fx-blood': bloodLook,
		'fx-marks': marksLook,
		'fx-map': mapLook
	}
}
