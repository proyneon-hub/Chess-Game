# Standard and Court Decisions playtest

**Status — unrun.** The sheet is intentionally empty. The following is a proposed moderated session. No one has been recruited. Actual people are required to assess understanding, agency, pacing and enjoyment.

## What prompted it

The repository records one comeback game, with an unverified deployed revision and incomplete history. In the reconstruction a 2 HP White king survives while a queen on c7 attacks the Black king on b8. Its HP falls through 15, 12, 8, 3 and 0. From b8, a8 was the only safe immediate retreat. From a8 every exit allowed another attack. The pawn tie at 8 cost the attacker 1 HP. These examples motivate questions about odds and inevitability. They cannot estimate prevalence or establish a player's reaction. See [the fixture notes](../docs/endgame-baseline.md).

## Run a session

1. Use the same reviewed build throughout. With Node 24 and installed dependencies run `npm run build && npm run start -- -p 3101`. Open http://localhost:3101 in a clean browser profile per session. Keep browser size, device, input method, motion settings and difficulty fixed for the pair. No database or online invite is needed.
2. Plan 45 minutes per person. Aim initially for eight participants with a mix of chess familiarity, alternating order within experience level. Odd assigned numbers start standard, even start pilot. Use anonymous IDs. Explain note taking, obtain consent, allow stopping at any point and omit identifying details. Do not record audio or video by default.
3. Read aloud “We're testing the game. You can stop at any time. Play to win. Tell me the first time you feel you know how the game will end, even if you later change your mind.” Give the same introduction in both games. Explain how to select a piece and cancel a preview. Avoid explaining combat math or suggesting strategies.
4. Use **Play computer**, Normal, human White. Start from the opening. Leave Court Decisions unchecked for standard and check it for pilot. Allow up to 15 minutes per game, pausing the clock during questions. Keep natural dice and AI variation. Avoid undo. Record deviations. Mark a time stop as unfinished. Use **Choose opponent** between games, confirm discard if needed, then verify difficulty and checkbox again.
5. Use the prompts below once per game at the stated moment. Record the exact words before giving any hints. Mark absent opportunities NA. Record the first inevitability call immediately with elapsed time, ply, predicted winner and reason. If reversed, retain both observations.
6. After both games ask “Which would you choose to play again, if either, and why?” Record order effects and technical problems separately. Thank the participant and close the temporary profile.

## Prompts and scoring

- At the first preview, before confirmation, ask “Can this target be defeated on this attack? How do you know?” Record target HP, displayed defeat probability and prediction. Score possible if probability exceeds zero. Distinguish possible from certain.
- After the first failed attack, ask “Explain what happened. Why did the attack fail, and what changed?” Note rolls, totals, HP and movement. Score against the log. Separate a repel or tie from a wound that left the defender alive.
- After two battles, hide the history and ask “Pick a piece. What has happened to it so far?” Record unaided recall, verify one specific event from the log, then let them inspect history and note corrections.
- After the first choice and following move, or at game end if none, ask “Name a choice that changed your next move. What would you have done otherwise?” Allow ordinary moves in either game. Record the alternative, whether a court was involved and whether a decision was ignored or felt forced.
- At game end ask “When, if ever, did you first feel the result was inevitable? What led you to think that?” Distinguish retrospective answers from spontaneous calls. Record never explicitly.
- Ask separately “How enjoyable was this game from 1 to 5?” and “Did it feel too slow, about right or too fast? Where?” Anchor 1 at no enjoyment and 5 at very enjoyable.

## Analysis

Use [one row per game](results.csv). Score explanations and recall as correct, partial, incorrect or NA. Keep missed opportunities and interventions visible. Compare within-person differences, counts and exact denominators, split by order. Inspect cases where a choice changed a plan and cases with no effect. Compare time from first call to finish for completed games only. Report unfinished games, reversals and missing calls separately. Separate strength, clarity, pace and enjoyment. Use small-sample disagreements to design the next test. Do not infer preferences from bot wins.
