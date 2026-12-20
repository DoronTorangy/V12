/**
 * The examples of effects of your own, on the client's side (`CategoryLooks`): each example's look and controls by its
 * id, and what they add to the game's look: their effects (`fx.defs`, every name starting `customFx.`) and the looks of
 * the units they add. A look of shapes drawn in code is the render kit's (`LiteRenderKit.draw`: its shapes, a material
 * kind of WGSL, `./kindLite.ts`)
 */
import type { CategoryLooks } from '../../shell/look'
import { GLAIVER } from './glaive'
import { glaiveLook, glaiverLook } from './glaive.look'
import { lightsLook } from './lights.look'
import { meteorFx, meteorLook } from './meteor.look'
import { partsFx, partsLook } from './parts.look'
import { portalFx, portalLook } from './portal.look'
import { rendererLook } from './renderer.look'
import { ribbonsFx, ribbonsLook } from './ribbons.look'
import { WARDEN } from './shield'
import { shieldLook, wardenLook } from './shield.look'

export const category: CategoryLooks = {
	view: (view) => ({
		...view,
		units: { ...view.units, looks: { ...view.units.looks, [WARDEN]: wardenLook, [GLAIVER]: glaiverLook } },
		fx: { ...view.fx, defs: { ...view.fx?.defs, ...partsFx, ...ribbonsFx, ...meteorFx, ...portalFx } }
	}),
	looks: {
		'custom-fx-parts': partsLook,
		'custom-fx-ribbons': ribbonsLook,
		'custom-fx-meteor': meteorLook,
		'custom-fx-shield': shieldLook,
		'custom-fx-portal': portalLook,
		'custom-fx-glaive': glaiveLook,
		'custom-fx-renderer': rendererLook,
		'custom-fx-lights': lightsLook
	}
}
