# Review 1: implementation

## Target

Work 161, knife contact in 6c36c587, readability through ladders and roofs at 3a5ae567, approach movement at d0d6d490 and seeking to the cutting pose at 7bf1f19e.

## Reviewers and coverage

The local artwork reviewer inspected positioning, equipment, selection and coverage. The main agent ran the geometry, input and image comparisons.

## Reports

Solo approaches could reuse the same few places at a carcass. The reviewer asked for the occupied crew, including positions a lone Villager rarely uses. The later review of the seek correction found no remaining blocker in scope.

## Findings and disposition

dc3ef330 adds a full crew to the solo matrix. Check cutting and lifting against the real mesh on three animals at two zoom levels with all three workers. Reset the renderer when switching between unrelated scenes at the same time.

## Verification

All 576 contact combinations passed. The geometry shortcut and full triangle distances agreed within 1e-10. The late arrivals reached their own places. A replay seek to tick 92 matched a fresh load pixel for pixel. The [plan](../plan.md) records the position, roof and bar comparisons.

## Round outcome

The reported coverage gap is closed. The eight-person ring is the measured case. Larger groups may share crowded approaches.
