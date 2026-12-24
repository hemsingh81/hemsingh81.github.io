LabFilm.kit("azure-prompt-engineering", `
# azure-prompt-engineering | 💇 | A little shorter, / please
@title 💇 ✂️
- You tell the barber: a little shorter, please. How much is a little? {hop 2}
@stall
j: A little is a little. Everybody knows that word!
p: My barber knows it, too. I wore a hat for a month! {table 💇✂️🧢}
@scene office | Kavya, support lead ; Arjun, builds the copilot
- Friday, 5:15. Two prompts have sorted the same 10,000 tickets. {sign 🎫 10,000 tickets}
Kavya: Same model, same tickets. Why does one of them pay twice?
Arjun: That one says: classify this ticket. Nothing more. {sign Classify this ticket.}
Kavya: Classify it how? {look kavya}
Arjun: The model didn't ask. It guessed, 10,000 times. {num 10,000 | guesses}
@compare 🤷 First prompt | 🎯 Second prompt
- The first one got long, polite sentences back. No program can use them. {left Long sentences}
- So a second call had to find the label in there. {left Pays twice}
- The other one offered five choices, and got one label. {right Choose 1 of 5} {right One label back}
- And if nothing fits? Then say: other. {right A way out: Other}
@decide Some labels are still wrong | 🏷️
- Now you. Some answers are still wrong, and you have four ideas. What do you do?
A Try all four together = Maybe it gets better, but you don't know why. C is better: one at a time.
B Write it in BIG LETTERS = It's louder, but not clearer. C is better: one change, then measure.
C* One change, then measure = Good choice! You see what really helped, and you keep only that.
@map a ✏️ Change > b 📏 Measure > c 💾 Keep ; b > +d ↩️ Undo
- Change one thing, and only one. {hot a}
- Then measure, always with the same tickets. {a>b test} {hot b}
- If it's better, keep it. If not, take it back. {b>c better} {show d}
- It's slow, and it works. {rule What you don't say, | the model must guess.}
@lesson 💇 | Leave no small word open. | Change one thing, then measure. | Two fingers, not a little
r: Say exactly what you want, and what's allowed.
j: Then change one thing, and measure it.
p: Now I tell him: two fingers. Look, no hat! {hop thing}
- On the page, a customer hates the website font. How urgent is that?
`);
