LabFilm.kit("react-server-state", `
# react-server-state | 🚆 | The old photo of / the train times
@title 📷 🚆
- You took a photo of the train times last month. It's a very good photo. Is the train still at ten past nine? {hop 1}
@stall
r: Anushka opened her dashboard. She needed one number, for a call in twenty minutes. {sign 📞 One number, please}
r: The page asked the server 23 times. It jumped, and it took 6.2 seconds. {num 6.2 | seconds for one page}
j: Then every part should keep its own copy!
p: If everybody has his own photo, who has the newest one? {table 📷📷}
@map a 💰 Money > d 📋 One cache ; b 👀 Views > d ; c 📈 Chart > d ; d > e 🗄️ Server
- Data from a server isn't yours. It's a copy, and it gets old. {hot e} {sign 📷 A copy gets old}
- So all parts look at one shared place, the cache. {cool e} {hot d} {a>d sales?} {b>d sales?} {c>d sales?}
- Three parts ask the same thing. But only one request goes to the server. {d>e sales?} {ok d}
@place 🔄 Ask again | 🧹 Throw away
- Now set two clocks. The first says when a copy is too old, and we ask again. {hot 1}
- The second says when we throw away a copy that nobody needs. {cool 1} {hot 2}
@decide You tap a heart, and the server is slow | ❤️
- Now you. The answer from the server takes a moment. What does the heart do?
A Wait for the server = It's correct, but it feels slow, and people tap again. B is better: show it, and be ready.
B* Light up, but be ready = Good choice! It shows at once. If saving fails, it goes back.
C Light up, and forget it = If saving fails, the heart tells a lie. B is better: be ready to go back.
@compare 📋 One shared cache | 🧾 It costs
- The number is there quickly, and every part shows the same one. {left Fewer requests} {left One number for all}
- But you decide how old a copy may be. And after a change, you tell the cache. {right How old is too old?} {right Tell it what changed}
- So never forget what you have in your hand. {rule Server data is a copy. | Keep one, and renew it.}
@lesson 🚆 | Server data is only a copy. | Share one copy, and renew it. | Look at the date of the photo
r: Data from the server is only a copy.
j: So we share one copy, and we ask again in time.
p: On the photo in my passport, I have a lot of hair. An old copy, too! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
