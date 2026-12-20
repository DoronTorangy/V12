---
'@v12-engine/client': patch
---

The sun's shadows draw less with the same pixels: a part of them (cascade) that no pixel can read this frame is not drawn (everything that receives shadows is farther along the view than the part's end: from far, the two nearer parts of three), and drawn again the frame one can; and a part whose cache already holds, with nothing that moves drawn into it now nor the last time, is left as it is instead of cleared and written back. `StaticShadowCache.skipUnread` and `holdUnchanged` turn each off; `StaticShadowStats.unread` and `held` count them
