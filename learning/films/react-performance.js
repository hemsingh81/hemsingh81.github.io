LabFilm.kit("react-performance", `
# react-performance | 🍽️ | 5,000 plates / for 12 guests
@title 🍽️ 😅
- Twelve guests are coming. The cook puts 5,000 plates on the tables. Dinner is a little late. {hop 1}
@stall
r: In our live chat, each key press felt slow on a cheap phone. {sign 🐌 Slow typing}
r: It took about 700 milliseconds. You feel that. {sign ⏱️ 700 ms for one key}
j: Let's save every result, everywhere. Then it's fast!
p: How many guests do you have, and how many plates? {table 🍽️👥}
@map a ⌨️ Key press > b 💬 Chat > c 📜 5,000 rows
- So first we measured. A tool showed what the page draws again. {sign 🔎 Measure first}
- One letter was typed, and all 5,000 messages were drawn again. {a>b A} {b>c draw all} {hot c}
- But the phone shows only 12 of them. {num 12 | messages fit on the screen}
@place ⌨️ Typing | +👀 On screen | +💤 Others
- Step one: the typed text moves into its own small part. Now a key redraws only that. {ok 1}
- Step two: draw only the rows that people can see. {show 2} {bubble 2 12 rows}
- The others wait, until somebody scrolls. {show 3}
@decide A filter with a very big list | 🔎
- Now you. A user types in a filter, and a big list must change. What comes first?
A The whole list = Then the letters appear late, and typing feels broken. B is better: letters first.
B* The typed letter = Good choice! The letter appears at once, and the list may come a moment later.
C Both at the same time = The phone can do only one thing at a time here. B is better: letters first.
@compare ⚡ Fast again | 🧾 It costs
- Typing feels quick, even on a cheap phone. {left Quick typing} {left Less to draw}
- But such a list is harder to build. Scrolling must not jump. {right Harder to build} {right Scrolling needs care}
- Remember this. {rule Measure first. Then draw | only what people see.}
@lesson 🍽️ | Measure before you change. | Draw only what people see. | 12 guests, 12 plates
r: Measure, before you change something.
j: Then draw only what's on the screen.
p: And who washes the other plates? Nobody asked me! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
