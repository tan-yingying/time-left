---
active: true
iteration: 1
session_id: 7e9f1047-97d2-4530-bd8a-4644ebc143d8
max_iterations: 35
completion_promise: "node --test exits 0, node smoke.mjs exits 0"
started_at: "2026-06-25T01:42:08Z"
---

Read /Users/yingyingtan/Projects/youtube/apps/time-left/docs/superpowers/specs/2026-06-18-time-left-ralph-spec.md and implement Spec 3 (Module 2, four relationship tracks: kids/parents/friends/partner) in /Users/yingyingtan/Projects/youtube/apps/time-left. ALSO apply this UX change to Module 1: move the 'Your age now' and 'You expect to live to' sliders to the TOP of Module 1, ABOVE the life-grid canvas and headline, so people set themselves first and then watch everything react. Each track's hero = a concrete count (big) with '% already spent' as a small caption beneath. Kids track is repeatable with a presence toggle (stay-home/WFH/childcare) that swaps PRESETS and re-animates the hero count and dots; lead count = weekends left, toggle = % in-person used. Parents/friends/partner heroes use daysRemaining. Changing a lever must visibly move the hero count. Extend the locked URL schema ADDITIVELY only (do not rename existing keys k0../a/le/u); update state.test.mjs round-trip to cover multiple kids + all four tracks, still under the 1500-char cap. Spec 1 and Spec 2 are complete; do not break their tests, the locked oracle, or the smoke gate. Keep zero external network calls.
