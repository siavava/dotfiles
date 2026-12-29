# Texts in `detail`

## Fixed names

| Use | Do not use |
| --- | --- |
| Daily notification | the envelope |
| Deleted text | cuttings |
| Duplicates | Coalesce |
| Zoom out | Altitude |
| Record, recording | Tape |
| Pending asides | parked or unsorted asides |
| Note alerts | tripwires |
| Related passages | resonance |
| Fork ("when the fork was created") | copy, take a fork |
| Hide from connected apps | close to connected apps |
| Web access | web lookups |
| Save (in Thoughts) | Keep |
| Disputed, Suggested, Replaced, Removed from note | contested, proposed, superseded, historical |
| Accept, Reject | adopt; discard, decline, or dismiss for a suggested change |
| Suggestion | proposal, proposed change, rewrite |
| Memory graph | memory web |
| AI limit | allowance, ceiling, budget |
| Snapshot | checkpoint |
| Image (but "profile picture") | picture |
| Hands | standing instructions |
| Analysis | insights |
| the Assistant | the model, the AI |

"Dismiss" stays where it only closes something: a review card, the writing
card, or an error.

## Where texts live

- `labels/**/*.yml` in `platform` holds the migrated texts. Its README gives the
  format. Add new texts there, not in the code.
- `MoreInfo.vue` is the info button. `Notice.vue` and the toasts draw it when
  `messageDetail` (`app/utils/ai/message-details.ts`) has a detail for the
  message.
- `useConfirm().confirmDanger` asks before a deletion.
- `note not found` from the service is a code that the app compares. Do not
  reword it.
- When you rename a feature, keep the old name as a search word in the command
  palette.
- Past changelog entries keep their wording.
