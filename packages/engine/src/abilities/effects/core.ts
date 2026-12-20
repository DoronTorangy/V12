/**
 * The engine's kinds of effect, as the game is put together with them (`assembleGame`): a game's own of the same type
 * comes after and takes the place of one
 */
import type { EffectType } from '../effects'
import { auraEffect, buffEffect, cleanseEffect, toggleEffect } from './buff'
import { damageEffect } from './damage'
import { ifEffect } from './conditions'
import { healEffect, manaEffect } from './heal'
import { missileEffect } from './missile'
import { morphEffect } from './morph'
import { blinkEffect, dashEffect, knockbackEffect, pullEffect, teleportEffect } from './moves'
import {
	chargedEffect,
	onAbilityHitEffect,
	onCastEffect,
	onDamagedEffect,
	onHitEffect,
	onKillEffect,
	onFatalEffect,
	onLowHealthEffect,
	refreshEffect,
	removeBuffEffect,
	resetAttackEffect
} from './passives'
import { sendProxyEffect } from './proxy'
import { detectEffect, revealEffect } from './sight'
import { spawnEffect } from './spawn'
import { afterEffect, zoneEffect } from './timed'
import { exchangeEffect } from './trade'

/** @internal */
export const coreEffects: readonly EffectType[] = [
	damageEffect,
	healEffect,
	manaEffect,
	buffEffect,
	missileEffect,
	auraEffect,
	spawnEffect,
	toggleEffect,
	revealEffect,
	onHitEffect,
	resetAttackEffect,
	blinkEffect,
	teleportEffect,
	dashEffect,
	knockbackEffect,
	pullEffect,
	refreshEffect,
	onKillEffect,
	onCastEffect,
	chargedEffect,
	afterEffect,
	zoneEffect,
	detectEffect,
	exchangeEffect,
	morphEffect,
	onDamagedEffect,
	onAbilityHitEffect,
	onLowHealthEffect,
	onFatalEffect,
	removeBuffEffect,
	cleanseEffect,
	sendProxyEffect,
	ifEffect
]
