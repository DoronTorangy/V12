---
'@v12-engine/client': minor
---

The HUD can be dressed in a game's own pictures. A key says its state (`data-key`: `disabled`, `cooling`, `unlearned`, `passive`, `autocast`, `charged`, `pending`, `picture`) and names its parts (`data-key-letter`, `data-key-sweep`, `data-key-seconds`). The tooltips of abilities, commands, items, buffs and resources are laid out alike, with the thing's picture, by a new piece, `TipCard`, whose parts are named too (`data-tip-card`, `data-tip-name`...); glyphs `mana`, `health`, `cooldown` and `range` are drawn in them and can be a game's own. `HudClient.freeze()` holds the picture still for a screen of the game's own over the world.
