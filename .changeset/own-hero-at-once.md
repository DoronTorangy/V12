---
'@v12-engine/engine': minor
'@v12-engine/client': minor
---

A player's own units can answer at once over a line: `connect(transport, { predict: (unit, def) => !!def.hero })` shows the units it names where they will be, walking on from the server's last word through the orders it has not answered yet. The server decides as before, and what it says otherwise is eased back to. Without the option nothing changes.
