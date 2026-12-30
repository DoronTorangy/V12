---
'@v12-engine/client': minor
---

A game can lay its settings out on pages: `GameView.hud.settings.pages`, each with an id, a label and the settings on it. The pause menu and the settings screen then show one page at a time with the names down the side, and whatever is on no page goes on a last one, "More". On pages, a choice of up to six is stepped through with an arrow on each side instead of opening a list, and the keys are shown a group at a time. A page is worded by the player's language as `setting.page.<id>`.
