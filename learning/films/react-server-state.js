LabFilm.kit("react-server-state", `
# react-server-state | 🚆 | The old photo of / the train times
@title 📷 🚆
- You took a photo of the train times last month. Is your train still at ten past nine? {hop 1}
@scene home | Priya, creator
- A hotel room. A laptop on a suitcase. {table 🧳💻}
Priya: Just one number, please. They call me in twenty minutes! {sign 📞 In 20 minutes}
- A card appears, and the page jumps. Another card. It jumps again. {shake priya}
Priya: Stand still! {look priya}
- 6.2 seconds. That's long, when somebody waits. {num 6.2 | seconds for one page}
@scene office | Nisha, data engineer ; Amit, runs the servers
Nisha: One page, and I calculate the same sum six times. {sign 🧮 🧮 🧮 🧮 🧮 🧮}
Amit: Six cards, and each one asks for itself. {look amit}
@map a 💰 Money > d 📋 One copy ; b 👀 Views > d ; c 📈 Chart > d ; d > e 🗄️ Server
- So let them share one copy. All cards look there. {a>d sales?} {b>d sales?} {c>d sales?}
- Only one question goes to the server. {d>e sales?} {ok d}
- But a copy is a photo. The truth stays on the server, and it moves on. {hot e} {sign 📷 Only a photo}
@scene home | Priya, creator
Priya: I've made it cheaper. It says: saved. {sign ✅ Saved}
- One card further down still shows the old price. {sign ✅ Saved · 📷 Old price}
Priya: Did it work or not? {dark}
@decide The new price is saved. What now? | 🏷️
- Now you. The server has the new price. The page still holds old copies. What do you do?
A* Mark them old, ask again = Good choice! The word saved and the new price appear together.
B Show the word saved = That's what Priya saw, and she didn't believe it. A is better: ask again.
C Ask every second = Then all dashboards ask all day, mostly for nothing. A is better: ask when something changed.
@scene home | Priya, creator
- Another suitcase, another call. 1.6 seconds, and nothing jumps. {sign ⏱️ 1.6 seconds}
Priya: There it is! And I still have time for my hair. {hop priya}
- One copy for all, and a rule for its age. {rule Server data is a copy. | Know how old it may be.}
@lesson 🚆 | Server data is only a copy. | Share one, and renew it. | Look at the date of the photo
r: What comes from the server is only a copy.
j: So we share one, and we ask again when it's old.
p: On the photo in my passport, I have a lot of hair! {hop thing}
- On the page, 23 questions become 9. You see which ones go away.
`);
