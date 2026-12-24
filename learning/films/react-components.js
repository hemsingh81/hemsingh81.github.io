LabFilm.kit("react-components", `
# react-components | 💡 | The lamp with / 23 switches
@title 💡 🎛️
- You only want some light. But this lamp has 23 switches. Which one is it? {shake 2}
@scene office | Simran, product designer ; Karan, React developer
- Fourteen cards on a wall. From the door, they all look the same. {sign 🖼️🖼️🖼️ 14 cards}
Simran: Now come closer. Four different purples! {hop simran}
Simran: And how many cards can this one file draw? {table 🖼️}
Karan: 8,388,608. {num 8,388,608 | possible cards}
Simran: I drew six. {dark}
@place 1 | 🔘 One switch | +🔘 Two switches | +😵 23 switches
- The card has yes-or-no switches. One switch makes two cards. {bubble 1 2 cards}
- Each new switch doubles the number. {show 2} {bubble 2 4 cards}
- After 23, nobody can look at them all. {show 3} {bubble 3 8 million}
@scene home | Raju, viewer in Pune
Raju: Sold out. But here's a button: quick buy? {sign 🧥 Sold out + Quick buy}
- 41 people tap it. The shop says no to every one. {shake raju}
@stall
j: But every switch is so small!
p: Bright and dark at the same time. What does your lamp do? {table 💡🎛️}
@map a 🏷️ One name > c 🖼️ Card ; b ⏳ Extra > c
- So the card gets one name. Normal, or live sale. Never two together. {a>c live sale} {hot a}
- And it has empty places. The page puts something in. {b>c timer} {ok c}
@decide A big sale on Friday, with a timer | ⏳
- Now you. The boss wants a special card. What do you do?
A One more switch = Quick today, but the number doubles again. C is better: use the empty place.
B Copy the whole card = Then number fifteen hangs on the wall. C is better: use the empty place.
C* Put it in the empty place = Good choice! The timer goes in, and the card itself doesn't change.
@scene office | Simran, product designer ; Karan, React developer
Simran: And how many can it draw now?
Karan: Twelve at most. {num 12 | possible cards, at most}
Simran: Twelve, I can look at. {rule One name, not many switches. | An empty place for the rest.}
@lesson 💡 | One name, not many switches. | Empty places for extra things. | One lamp, one switch
r: Give it one clear name, not many switches.
j: And leave a place for the extra things.
p: My lamp has one switch. At night, my son can't find it! {hop thing}
- On the page, you find out who made the timer red.
`);
