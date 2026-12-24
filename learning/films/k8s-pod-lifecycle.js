LabFilm.kit("k8s-pod-lifecycle", `
# k8s-pod-lifecycle | 🥛 | The milk is late, / so I break my stall
@title 🥛 🔨
- The milk comes late today. So you take your whole stall apart? {shake 2}
@time 14:05:00 🗄️ It's away | +14:05:20 🗄️ It's back | +14:28 🛒 Shop is back
- Tuesday, five past two. The database goes away. {hot 1}
- Twenty seconds later, it's back. {show 2} {1>2 20 seconds}
- The shop needs 23 minutes. {show 3} {2>3 23 minutes?!}
@scene office | Kiran, SRE ; Ritu, platform lead
- 212 copies of our apps start, fall over, and start again. {num 212 | copies fall over}
- The database expert is on the phone. It's back! I can connect from my desk. {clear} {sign 📞 I can connect!}
Kiran: He's right. So who is stopping our apps? {look kiran}
- Ritu reads one line, twice.
Ritu: We are. {dark}
@map c 👷 Checker > p 📦 App > d 🗄️ Database
- Every ten seconds, a checker asks each app: are you well? {c>p Well?}
- The app asks the database, and hears nothing. {p>d Hello?} {no d}
- Three bad answers, and the checker stops the app. But the app was fine! {no p} {sign It stops the wrong one}
@stall
j: But a new start helps with everything!
p: Does the milk come faster if I break my stall? {table 🥛🔨}
r: No. And later, all the new stalls shout for milk together. {sign 📣 All at once}
@decide What should the checker ask? | 👷
- Now you. The checker may stop an app and start it again. What should it ask?
A* Only: are you stuck? = Good choice! A new start helps a stuck app. It can't help a database.
B The database, but less often = Then a longer break still stops healthy apps. A is better: ask only about the app.
C Nothing at all = No wrong stops, but a stuck app stays stuck. A is better: ask only about the app.
@map c 👷 Checker > p 📦 App > d 🗄️ Database
- Now let the database go away again. {no d}
- Are you stuck? No, I'm only waiting. {c>p Stuck?} {ok p}
- Twenty seconds later, they simply go on. {ok d} {p>d Hello!}
- That's all. {rule Restart what is stuck, | wait for what is late.}
@lesson 🥛 | Ask the app about itself. | Don't stop it for a late friend. | Late milk? Keep the stall!
r: Ask an app only about itself.
j: And don't stop it because a friend is late.
p: The milk is here. And look, my stall is, too! {hop thing}
- That was Tuesday. On the page, the same week has three more surprises.
`);
