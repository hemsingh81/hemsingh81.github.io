LabFilm.kit("og-projects", `
# og-projects | 👑 | The king is dead. / But he keeps talking
@title 👑 📜
- In the new script, the king dies early. But our king has the old script. He talks and talks! {hop 1}
@scene site | Robert, completions manager ; Arjun, architect ; Amit, senior developer
- A gas plant is being built. Two workers hold a drawing of the same pipe. {table 📄📄}
- One drawing has a valve. The other one doesn't. {sign One pipe, two drawings}
Arjun: But the system says: new drawing received.
Robert: And who told the crew? {look robert}
- Nobody answers.
Amit: Their folder is called Latest. The newest file is 16 days old. {sign 📁 Latest: 16 days old}
Robert: Then nobody welds until we know. {look robert}
- Outside, the crane stops. {sign ✋ No welding}
@bars 31 drawings with two versions | Not built yet = 9 = 9 | Built from the new one = 10 = 10 | Old one, but no harm = 7 = 7 | +Old one, must be changed = 5 = 5
- They compare two lists, and find 31 such drawings. Most of them do no harm. {hot 1 2 3}
- But five pipes are wrong. On paper, that's cheap. In steel, it's 300 hours. {cool 1 2 3} {show 4} {hot 4}
@map a 📐 Office > b 🗄️ Server > c 📁 Folder > d 👷 Crew
- Where did the new drawing stop? It reached the server. {a>b new} {ok b}
- But a person filled the folder by hand. And this person was on holiday. {cut b>c} {no c}
- So the crew had the old one. An old drawing still looks perfect. {c>d old} {hot d}
@decide A new drawing is on its way | 📐
- Now you. When do you say: it has arrived?
A When the server confirms it = The server doesn't build pipes. B is better: ask the crew.
B* When the crew has it = Good choice! And everybody with the old one gets a message.
C When it's in the folder = Nobody hears about a new file in a folder. B is better: ask the crew.
@scene site | Robert, completions manager ; Arjun, architect
- Two months later, each drawing has a code. {table 📱📄}
Arjun: Scan it. Green is valid, red is replaced. {sign 🟢🔴 Valid or replaced?}
Robert: And does everybody scan?
Arjun: In the first weeks, one crew in five didn't. {look arjun}
- But a new drawing now needs one day to the crew. Before, it was nine. {num 1 | day to the crew, not 9}
Robert: Now I believe the word received. {rule Received means: | the crew has it.}
@lesson 👑 | Only one drawing is valid. | Tell everyone who has the old one. | Somebody must tell the king
r: Only one drawing may be valid.
j: And whoever has the old one must hear about it.
p: Our dead king talked for ten more minutes. He got the biggest applause! {hop thing}
- On the page, one short query finds all 31 drawings.
`);
