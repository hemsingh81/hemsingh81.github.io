LabFilm.kit("og-emissions", `
# og-emissions | 🎙️ | A great concert! / The microphone was off
@title 🎙️ 👏
- The report says: a loud and wonderful concert! But the microphone was off all evening. {shake 1}
@scene office | Lisa, emissions lead ; Amit, senior developer
Lisa: A satellite saw a cloud of methane over one of our stations. {sign 🛰️ A cloud of methane}
Amit: Our report says almost nothing. So the satellite is wrong?
Lisa: That's the comfortable answer. {look lisa}
@bars Tonnes of methane in one hour | Our report = 0.06 = 0.06 | +The satellite = 3.2 = 3.2
- Methane is a strong climate gas. This is our number. {hot 1}
- And this is what the satellite saw. {show 2} {sign 50 times more}
@stall
j: But we calculated it! With a formula!
r: That day, a machine stopped, and the gas went to a safety flame. The formula says: it burns. {sign 🔥 98% is burned}
p: My neighbour slept through the great concert. I'd ask him! {table 😴🎙️}
@scene control | David, control systems lead ; Arjun, architect
Arjun: I don't ask the report. Who saw the flame?
- David looks through 340 alarms of that night. One line is enough. {sign 340 alarms}
David: Two o'clock. No flame. {dark}
Arjun: And nobody told our software. {dark off} {sign Flame signal: not connected}
@decide 3.2 tonnes, seen once | 🛰️
- Now you. The satellite passed only once. What goes into the report?
A This number, times a year = It saw only one moment. C is better: find the start and the end.
B Nothing, we have a formula = The formula describes a normal day. C is better: find the start and the end.
C* First the start and the end = Good choice! The plant data knows both.
@time 02:00 💨 Flame out | +10:40 🛰️ Satellite | +21:00 🔥 Lit again
- Strong wind blows out the small flame. Now the gas goes into the air. {hot 1}
- The satellite passes. {show 2} {1>2 methane}
- In the evening, the repair team lights it again. {show 3} {num 19 | hours without a flame}
@scene plant | Lisa, emissions lead ; Linda, head of process safety
Lisa: We send version 2 of the report, and say why. {sign 📄 Version 2}
Linda: And this alarm gets a higher priority. Such a cloud is dangerous for people, too. {sign 🚨 Higher priority}
Lisa: Good that we didn't blame the satellite. {rule A gap between two numbers | is a finding, not a failure.}
@lesson 🎙️ | Ask what the formula assumes. | A gap is a clue. Follow it. | And ask the neighbour, too
r: Ask what your number takes for granted.
j: And when two numbers don't fit, look for the reason.
p: The neighbour loved this concert. He wants the same one tomorrow! {hop thing}
- On the page, the team checks the whole year. And finds five more such times.
`);
