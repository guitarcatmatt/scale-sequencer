# Scale Sequencer

Builds guitar scale sequences and shows them as standard notation, tab, fretboard diagrams and sound.

**To use it:** double-click `index.html`. Keep all the files together in the same folder.

## Files

- `index.html`: the page
- `style.css`: how it looks
- `theory.js`: the music logic (scales, tunings, CAGED / 3NPS / Berklee shapes, sequences, tab)
- `app.js`: controls, diagrams, playback, saved sequences
- `tests.html` and `theory.test.js`: open `tests.html` in a browser to check the music logic

## Decisions so far

- Diagram dots show note names or intervals only. No finger numbers or playing-order numbers.
- The small contour in the sequence editor shows up to four groups at a time and follows playback. The Contour section shows the whole sequence. "Same movement, different start" lists the sequences that make the same endless line (124, 131 and 312), an idea from a page of three-note diatonic patterns.
- With Direction set to Down, the app flips the number sequence: 1 2 4 is played as 4 3 1.
- The range starts out as every note in the fingering.
- In the CAGED E shape, rising groups start on the root, not on the scale note just below it. That low note still shows on the fretboard, and falling sequences still go down to it. The other shapes start on their lowest note.
- The rhythm starts out as quarter notes.
- Choosing a system starts on the pattern with its root on the 6th string: the CAGED E shape, 3NPS pattern 1, or Berklee position 1. Changing key or scale keeps the pattern in use.
- The shapes of the chosen system sit in a sideways-scrolling strip above the fretboard.
- The title is two dropdowns for key and scale.
- The sequence editor sits right under the title. Under it, one row of buttons opens More settings (tuning, fingering, shape, strings and range), My sequences, and the note names. There is no side panel, and each control appears once. (A version with a dropdown for each number was tried and dropped.)
- On a big screen the Play bar and fretboard stay in view while the notation and tab scroll under them, and Play brings up each new line of music as it is reached. Phones and short windows don't do this, because there isn't room.
- More settings, My sequences, Note names, Contour, and Same movement start folded away. Those sections, the shapes strip and Each group can all be folded, and the browser remembers which (`ss.folds`).
- Standard notation is written an octave above how the guitar sounds, as usual, in 4/4. Modes get the key signature that fits them (D Dorian has none); other scales get their root's major or minor signature plus accidentals. If the notes run out partway through the last bar, it is left short, with no rests. Copy tab copies only the tab.
- Groups stop when the next one would run past the top note of the range.
- CAGED and Berklee need standard tuning intervals. 3NPS needs a scale of seven or more notes.
- Berklee shapes are William Leavitt's, taken from two online charts and not checked against the book. Where two of his types start on the same note, the one with less stretching is used.
- Harmonic minor and similar scales adapt the major shapes by moving the changed notes on the same string.
- Saved sequences live in the browser that saved them, not in this folder.

- Copy link makes a link that holds the whole sequence: key, scale, pattern, movement, direction, tempo, rhythm, tuning, fingering, range and any hand-picked notes. Nothing is stored online. Viewing choices (note names or intervals, left-handed, arrows, loop, metronome) stay as each person has them. Links always open the public app, so it has to be up to date with this copy.
- Opening a link never touches saved sequences, and Back to mine returns to what was there before. A damaged link is refused rather than half-opened.
- On narrow screens the Play bar stays at the top.

## Not tested yet

- Printing and the Copy tab button
- The guitar sound, by ear

## Ideas for later

- Picking directions and rests
- String skipping
- Let groups continue past the top note, so every scale degree gets one
- Arrows on the main fretboard
- Save sequences to a file, to back them up or move them between browsers
