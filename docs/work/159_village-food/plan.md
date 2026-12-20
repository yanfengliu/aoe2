# Town Center gather points, animal harvests and Mill crews

Status: active
Owner: Codex
Created: 2026-12-20
Updated: 2026-12-20

## Problem and outcome

The owner could not see where new Villagers would go, saw fruit baskets and restless workers around sheep and saw rough arrows from an empty Town Center. Mill builders should find local food.

## Scope

Audit the commands, production, post-build gathering, animal life, delivery, work poses, movement and defensive fire involved in those reports. Keep the engine unchanged.

## Approach

Use the existing recorded rally and automatic gather orders. Compare live movement with displayed feet. Check the projection, HUD, save and replay behaviour with real orders.

## Acceptance criteria

- [ ] A visible rally point on ground or a resource directs new Villagers.
- [ ] Animals die before meat is collected. Workers stay planted and show the right equipment.
- [ ] A Mill crew finds nearby eligible food without overriding orders.
- [ ] Only garrisoned Villagers arm a Town Center. Its arrows follow their flight paths.

## Implementation steps

- [ ] Test admission, consequences and presentation, then review the changes against the owner reports.

## Outcome

Town Center tests first failed on the empty attack, the base shot and military occupants. The live all-AI hit feed showed a garrisoned volley at tick 2553, so the census checks that incursion and retains its later 6000-tick combat window.

The opening trace put six workers on one side of a sheep. Their simulation positions held while they gathered. The display moved their feet as crew membership changed.
