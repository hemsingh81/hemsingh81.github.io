LabFilm.kit("react-effects", `
# react-effects | 🕯️ | The candle / in the empty room
@title 🕯️ 🚪
- Somebody lights a candle and leaves the room. Who puts it out? {hop 1}
@scene office night | Amit, runs the servers ; Suresh, SRE lead
Amit: First the chat, now this. Is someone load-testing me? {look amit}
Suresh: Nobody is. It's Thursday evening, and people look at sneakers. {sign 👟 A normal evening}
- Then the line on the screen goes straight up. {alarm} {sign 📈 Straight up}
Suresh: Which page is broken?
Amit: None. They all look perfect. {alarm off} {dark}
@bars Questions in one second | Normal = 300 = 300 | +Now = 40000 = 40,000
- A normal second brings 300 questions. {hot 1}
- This second brings 40,000. {show 2}
@map a 📱 Phone > b 🕯️ Effect > c 🗄️ Server
- Raju only looks at Priya's page. He taps nothing. {hot a}
- But in the page there's an effect: code that talks to something outside. {hot b}
- It asks for the numbers. They come, and the page draws again. {b>c numbers?} {c>b numbers}
- Now the old question looks new. So it asks again, twenty times a second. {b>c numbers?} {shake b} {num 20 | times a second, on one phone}
@stall
j: Then we forbid these effects!
p: Do you forbid candles? Or do you look who is in the room? {table 🕯️🚪}
@decide The page is repaired. Is that enough? | 🛡️
- Now you. The page is repaired. But one day, somebody writes such a loop again. What helps?
A Forbid all effects = Then the chat can't connect any more. C is better: a limit on the server.
B Ask all to be careful = They were careful. A tool had warned them, but it was warning 87. C is better: a limit.
C* A limit on the server = Good choice! Each phone may ask only so often. One bad page can't hurt all the others.
@scene office night | Amit, runs the servers ; Suresh, SRE lead
Suresh: Same viewers, same sneakers. And a flat line. {sign 📉 Quiet again}
Amit: And how many candles did they find in the code? {look amit}
- 212. And 118 of them burned in an empty room. {num 118 | effects that nobody needed}
- So ask before you light one. {rule Nothing outside to talk to? | Then no effect.}
@lesson 🕯️ | Every start needs a stop. | Nothing outside? Then no effect. | Put out the candle
r: Every start needs a stop.
j: And if I can't say what's outside, I don't light it.
p: I've bought an electric candle. My wife still blows at it! {hop thing}
- On the page, you meet three more surprises from these two days.
`);
