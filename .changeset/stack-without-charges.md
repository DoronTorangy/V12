---
'@v12-engine/engine': patch
---

An item that says it stacks (`ItemDef.stack`) and has no charges no longer vanishes as a second one is bought, picked up or handed over: it went into the stack of the first with its 0 charges added, paid for and gone. What stacks is an item's charges, as the rules' check says: one without them takes a slot of its own
