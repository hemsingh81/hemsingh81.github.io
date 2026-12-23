LabFilm.kit("react-effects", `
# react-effects | 🕯️ | The candle / in the empty room
@title 🕯️ 🚪
- Somebody lights a candle, and leaves the room. Who puts it out? {hop 1}
@stall
r: One evening, a small piece of code asked our server again and again. {sign 🔁 Again and again}
r: 40,000 times in one second! Normal is 300. {sign 🔥 40,000 a second}
j: So these effects are bad. Can we forbid them?
p: Do you forbid candles? Or do you put them out? {table 🕯️🚪}
@map a 🖥️ Screen > b 🕯️ Effect > c 💬 Chat room
- In React, an effect connects your screen to something outside. {hot b}
- For example, a chat room. You open it, and the effect joins. {a>b open} {b>c join}
- You leave, and the effect must leave too. That's the cleanup. {b>c leave} {sign Every start needs a stop}
@place 🕯️ Start | +🔁 Changed | +💨 Stop
- An effect starts again when a value that it reads has changed. {hop 1}
- But an object made while drawing looks new each time. So it starts again, and again. {show 2} {shake 2}
- Use simple values, like the number of the room. And always write the stop. {show 3} {ok 3}
@decide First name + last name = full name | 🏷️
- Now you. You have a first name and a last name. How do you show the full name?
A With an effect = That works, but it draws the screen twice. C is better: work it out while drawing.
B Ask the server = It would only send back what you know already. C is better: work it out while drawing.
C* Work it out while drawing = Good choice! Nothing outside is needed here, so you need no effect.
@compare 🕯️ With an effect | ☀️ Without
- Take one for things outside: a chat, a timer. {left A chat} {left A timer}
- For sums and clicks, you don't need one. {right Sums and names} {right Clicks}
- Remember this. {rule No outside thing? | Then no effect.}
@lesson 🕯️ | Every start needs a stop. | Nothing outside? Then no effect. | Put out the candle
r: Every start needs a stop.
j: And if I can't name the outside thing, I delete the effect.
p: Right. Who lights a candle at noon, in the sun? {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
