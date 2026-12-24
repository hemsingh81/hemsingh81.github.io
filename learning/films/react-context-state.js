LabFilm.kit("react-context-state", `
# react-context-state | 📢 | The loudspeaker / in the street
@title 📢 😴
- A loudspeaker tells the whole street the time. Every second. {shake 1}
@stall
p: Each time, I stop, I listen, and I go on. {table 📢🍳}
j: But you don't need the time!
p: No. And look, my onions are black. {table 📢🧅}
@scene office night | Rohan, junior developer ; Karan, senior developer ; Meera, CTO
Rohan: A viewer writes: Buy ignores my first tap. {sign 💬 Buy ignores my first tap}
Karan: Look at the page. Everything flashes. Every second. {shake rohan meera}
Rohan: Even the last line at the bottom! It only needs the colours. {look rohan}
Meera: They all listen to my one big box. Everything is in it. {sign 📦 One box for everything}
@bars Parts that wake up every second | Need it = 4 = 4 | +Wake up = 1412 = 1,412
- One number changes: how many people watch. Four parts show it. {hot 1}
- And 1,412 parts wake up. {show 2}
@place 1 | 📍 Only here | +📢 For all | +📻 Own channel
- So sort first. Does only one part need it? Keep it there. {hot 1}
- Do many need it, and it rarely changes? The loudspeaker is fine. In React, it's called Context. {show 2} {bubble 2 Who is the user?}
- Does it change every second? Then use a small store. Each part hears only its own channel. {show 3} {bubble 3 Viewers}
- That's the whole trick. {rule Who must hear about it? | Tell only them.}
@scene office | Mohan, product manager ; Karan, senior developer
Mohan: It's one little menu for the currency. Why do you change eleven files? {sign 📄 × 11}
Karan: Because we carry it down through ten layers, by hand. {look karan}
Mohan: Ten? And eight of them only pass it on? {sign 🤲 Only passing it on}
@decide The currency on every chart | 🧾
- Now you. The currency rarely changes, but many labels need it. Where does it live?
A* On the loudspeaker = Good choice! It rarely speaks, and every label hears it. Mohan's next menu changes only two files.
B Carry it down by hand = Then the next menu costs eleven files again. A is better: the loudspeaker.
C A copy in each chart = Then one chart changes, and the next one doesn't. A is better: the loudspeaker.
@lesson 📢 | Sort the data first. | Fast changes need a quiet place. | Tell only who needs it
r: First ask how often it changes, and who needs it.
j: The user's name for all. The live number only for four.
p: And who turns off the loudspeaker? I know what time it is! {hop thing}
- On the page, 1,412 becomes 4, and you see every step.
`);
