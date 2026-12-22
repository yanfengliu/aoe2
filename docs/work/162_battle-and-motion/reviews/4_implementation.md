# Review 4: implementation

## Target

The match and presentation changes through 2e95a4f1, the Ford control recording and the routing follow-up before the 0.4.137 integration check.

## Reviewers and coverage

Independent technical review of the code, separate inspection of the recorded movement warnings and late Fortress investigation. The coordinator reran saved and live cases and inspected actual keyboard and pointer input. The visual gallery curator verified the unscaled originals offline.

## Reports

Of 37 medium movement reports in the original Ford recording, 34 covered useful work, assembly or a completed order. One trapped scout and two blocked attackers were genuine. In Fortress 82 wall orders persisted at 70,000 ticks. The original continuation finished by conquest at tick 73,408.

## Findings and disposition

An outbound leg could disable its own return. Early melee routing made the same mistake farther around a corner. A visible building could pull a unit away from a breach it needed to open. Requiring a visible walk for a detour protects that attack. The trade and ram priorities now count the final reachable Market before spare walls. An old queue preview had used the current cap. The corrected preview reads the playback rules without writing to the recording.

## Verification

The three technical follow-up cases first failed against a six-step hook, a hidden gap and a 62-tick wall order. All 296 focused cases passed after corrections. Replayed the public build in 23 segments across three recordings without a mismatch. The rebuilt normal production cards have zero changed pixels at 640 by 600 and 1920 by 1080. All 21 command and queue browser checks passed. The latest mouse and keyboard replay ended by conquest for player two at tick 21,015. The 22 segments cover all transitions. All 467 submissions matched, including 45 rejections. No severe oracle warnings occurred. Reports still include idle units and short walks. An extra stationary Scout experiment showed a separate weakness. Food stayed at 23 from tick 14,000 through 17,000 even as gold rose from 250 to 470. With the rider moved away and otherwise identical inputs the settlement was in Castle Age by tick 17,000. Check target choice under visible mobile threats separately from patrols.

## Round outcome

Recheck the complete verification gate after the integrated gameplay corrections. Continue with the visibility and control of a miner beside the forest.
