# Plan: phone layout

Spec: [phone layout](../specs/2027-01-01-phone-layout.md).

1. **Nothing changes on the desktop, held by tests first.** Fingerprints of all cards and of the layouts of all games at four large window
   sizes, taken before the first change.
2. **Cards.** `artDeco` takes the height of the header. The picture shrinks towards the lower edge; the launch draws the picture as before.
3. **Table.** `src/app/view.ts` says which of three views a window gets: `table`, `upright`, `sideways`. `layOut` has one set of measures for
   each. The stylesheet has two variants with the same names and the same limits.
4. **Around the table.** Header and footer as columns on the side, symbols for undo and redo, notch, messages, dialogs, doors, win.
5. **Fingers.** One tap, forgiving targets, the held card above the finger, turning while a card is held. Needs the comfort round's one click.
6. **Launch** with eight towers in two rows when upright.
7. **Browser tests** with touch in both views, for all games; texts in five languages; README; pull request.
