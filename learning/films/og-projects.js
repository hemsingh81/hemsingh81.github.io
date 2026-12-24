LabFilm.kit("og-projects", `
# og-projects | 👑 | The king is dead. / But he keeps talking
@title 👑 📜
- In the new script, the king dies early. But our king has the old script. He talks and talks! {hop 1}
@stall
r: A gas plant is being built. Two people hold a drawing of the same pipe. Only one has a valve. {sign One pipe, two drawings}
j: But their folder was called Latest!
r: Its newest file was 16 days old. {sign 📁 Latest: 16 days old}
p: My new prices hang on the wall. My helper has the old ones in his pocket. {table 📋👖}
@map a 📐 Office > b 🗄️ Server > c 📁 Folder > d 👷 Crew
- The office sent the new drawing. The server said: received. {a>b new} {ok b}
- But a person filled the crew's folder by hand, and was on holiday. {cut b>c} {no c}
- So the crew worked with old drawings. An old drawing still looks perfect. {c>d old} {hot d}
@place 📋 Office list | 🗂️ Site list | 🔧 Pipes
- Robert stopped the welding. Then we compared two lists. {hot 1} {hot 2} {sign ✋ Welding waits}
- We found 31 drawings with two versions on site. {num 31 | drawings, two versions each}
- 5 pipes had to be changed. On paper that's cheap, but not in steel. {no 3} {bubble 3 5 to change}
@decide A new drawing is on its way | 📐
- Now you. When do you say that a new drawing has arrived?
A When the server confirms it = The server doesn't build pipes. B is better: ask the crew.
B* When the crew has it = Good choice! And everybody with the old one gets a message.
C When it's in the folder = Nobody hears about a new file in a folder. B is better: ask the crew.
@compare 📱 Scan the drawing | 🧾 It costs
- Now each drawing has a code. Green is valid, and red is replaced. {left Green: valid} {left Red: replaced}
- But it only helps if people scan. In the first weeks, some crews didn't. {right People must scan} {right It takes weeks}
- On average, a new drawing now reaches the crew in 1 day, not in 9. {rule Only one drawing is valid. | The crew must know which one.}
@lesson 👑 | Only one drawing is valid. | Tell everyone who has the old one. | Somebody must tell the king
r: Received means: the crew has it.
j: And whoever has the old one must hear about it.
p: The king is dead. Please, somebody tell the king! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
