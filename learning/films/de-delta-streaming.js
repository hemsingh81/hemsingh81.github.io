LabFilm.kit("de-delta-streaming", `
# de-delta-streaming | 📹 | The shop camera / forgets last month
@title 📹 🏪 ❓
- The camera in the shop sees everything. But ask it about last month! {hop 1}
@scene office | Nisha, platform lead ; Rahul, data engineer
- The auditor has come with one small wish. {sign 📅 The orders, 24 days ago}
Nisha: That's easy. Our tables can go back in time. {look nisha}
Rahul: Here's the day. It's on the list. {sign 📜 On the list: yes}
Rahul: But the files of that day are gone. {dark}
@stall
p: My camera does that, too. After a week, it records over the old film. {table 📹🏪}
j: Then it can't go back in time at all!
r: It can. A few days, for small mistakes. {sign ↩️ Undo, for a few days}
@time Day 0 📸 Quarter ends | +Day 2 🧹 Clean-up | +Day 24 🔎 Auditor asks
- Each night, a job writes new files. The old ones stay for a while. {hot 1}
- Then a script cleans up, to save space. Nobody told it about the auditor. {show 2} {no 1}
- So on day 24, there's nothing left to open. {show 3} {shake 3}
@scene office night | Rahul, data engineer ; Nisha, platform lead
Rahul: The raw data is still here. I can build that day again. {table 🧱💻}
Nisha: How long will it take?
Rahul: Three days. {sign 🧱 3 days for one number}
@decide The next quarter ends soon | 📅
- Now you. How do you keep that one day for the auditor?
A Never delete a file = Then you pay for every old night. B is better: one full copy on that day.
B* One full copy on that day = Good choice! It stands alone, and no clean-up touches it.
C Go back in time later = The table forgets too soon. B is better: one full copy on that day.
@place 1 | 📋 Live table | +↩️ Undo, 14 days | +🗄️ Full copy
- The orders table still changes every night. {hot 1}
- For mistakes, it can go back 14 days. {show 2} {ok 2}
- For the auditor, there's a copy. It costs the space of one more table. {show 3} {ok 3}
- So decide it before somebody asks. {rule Undo is for mistakes. | A copy is for the auditor.}
@lesson 📹 | Going back is only an undo. | For a day that counts, keep a copy. | Save the film
r: Going back in time is an undo, not an archive.
j: So for a day that counts, keep a full copy.
p: My camera forgot my best day. Now nobody believes me! {hop thing}
- On the page, two clocks decide how far back a table remembers.
`);
