# Review 3: implementation

## Target

Carried artwork in 837b8432, the extended grip check in c925c2bb, and the shared resource case in 3faafb75.

## Reviewers and coverage

The independent local artwork reviewer checked the two carriers, fog, replay and the minimap. A separate traffic reviewer examined the shipped queue and reviewed the correction against its parent.

## Reports

The art was visible exactly once. The stills from a saved game showed similar angles. The traffic review identified a second dispatch on the same worker when someone else gathered the last berry earlier in the pass.

## Findings and disposition

The grip test now runs with an actual saddle and through eight headings. A successful queued walk, construction order or garrison command owns the worker for the rest of the economy pass. Retain the original ordering for historical recordings.

## Verification

The arm and rider passed 576 combinations. All 20 full-resolution pairs had zero changed pixels outside the carrier and minimap. Four of eight mouse tests skipped the first waypoint before the change, then all eight passed. The tests with the workers in reverse order and both versions of a save passed too.

## Round outcome

No additional dispatch fault was found in the exact-revision review of 3faafb75. Check delivery range and manual release separately.
