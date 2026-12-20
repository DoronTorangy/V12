import { defaultItems, defaultItemSet, itemTier } from '@v12-engine/engine'

/*
 * The game's items are the engine's default set (`defaultItemSet`): a whole tree, from the draughts to the twelve
 * legendaries and the relics, with what they use. The game takes it in `index.ts` (`useDefaults`), all of it; to take
 * all but some, only some, some changed, items of its own besides, or none, say so there:
 *
 *     useDefaults(rules, [defaultItemSet], { items: { except: ['sightWard'], with: [myItem], change: { boots: { cost: { gold: 250 } } } } })
 *
 * or in `data.json` (the editor's Data panel writes it): `"defaults": { "items": { "except": ["sightWard"] } }`
 */
export { defaultItemSet }

/** Everything there is to buy, the way a shop lays it out: the set's items but the relics, which are found, never sold */
export const catalogue = defaultItems.filter((item) => itemTier(item) !== 'relic').map((item) => item.id)
