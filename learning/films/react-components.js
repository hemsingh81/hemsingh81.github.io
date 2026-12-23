LabFilm.kit("react-components", `
# react-components | 💡 | The lamp with / 23 switches
@title 💡 🎛️
- You only want some light. But this lamp has 23 switches. Which one do you press first? {shake 2}
@stall
r: PulseStream had one card for its products. Every new wish added one more switch. {sign 🎛️ On sale? Sold out? Big?}
r: In the end, it had 23 of these yes-or-no switches. {num 23 | switches on one card}
j: But every switch is so small!
p: And if I press sold out and on sale together? What do I see? {table 🎛️💡}
@place 1 | 🔘 One switch | +🔘 Two switches | +😵 23 switches
- One switch makes two versions of the card. {bubble 1 2 versions}
- Every new switch doubles that number. {show 2} {bubble 2 twice as many}
- With 23, there are about 8 million cards. Nobody can test them all. {show 3} {num 8 million | possible cards}
@map a 📋 One list > d 🃏 Card ; b 🧩 Your piece > d
- So take the switches away. Give the card one list with names, like normal, deal or sold out. {hot a} {a>d deal}
- Only one name is true at a time. Strange mixes can't happen any more. {ok d}
- For extra things, leave an empty place. Whoever uses the card puts a piece in. {hot b} {b>d a button}
@decide The shop wants a badge on some cards | 🏅
- Now you. Next week, some cards need a small badge. What do you do with the card?
A* Leave a place for it = Good choice! The page puts the badge in, and the card itself stays small.
B Add one more switch = It's quick today, but the versions double again. A is better: leave an empty place.
C Copy the whole card = Then you must repair every mistake twice. A is better: leave an empty place.
@compare 🃏 A small card | 🧾 It costs
- The card stays easy to read and to test. {left Easy to read} {left Easy to test}
- But the page must say a little more itself. And you must choose good names. {right More words in the page} {right Good names needed}
- That's a fair price. {rule One list with names | is better than many switches.}
@lesson 💡 | One list, not many switches. | Leave a place for extra pieces. | One lamp, one switch
r: Use one list with clear names, not many switches.
j: And leave an empty place for extra pieces.
p: My lamp has one switch. And even that one, my son can't find at night! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
