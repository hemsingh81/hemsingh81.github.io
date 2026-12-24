LabFilm.kit("hc-interop", `
# hc-interop | 🫒 | One extra olive, / and nobody gets dinner
@title 🫒 🍕
- One pizza has an extra olive. The waiter sends it back, again and again. All other dinners wait! {shake 2}
@time 02:00 🟢 All green | +02:03 🛑 Refused | +06:40 ☎️ A call
- Sunday night. A hospital upgrades its record system. Every light is green, and the team goes home. {hot 1}
- Three minutes later, something stops. Nobody sees it. {show 2}
- At twenty to seven, the phone rings. {show 3} {shake 3}
@scene control night | David, head of integration ; Kavita, staff engineer
David: The laboratory can't find a new patient. But all our lights are green! {sign 🟢 All green}
Kavita: One message was refused at 02:03. So we sent it again. And again. {sign 📨 Again, and again}
David: The same message? For more than four hours? {look david}
Kavita: Yes. And behind it, all others wait. {num 2,800 | messages wait behind one}
@map a 🗄️ Records > b 📨 Engine > c 🙂 12 receivers ; b > d 🔬 11 receivers
- The upgrade had filled one more field. 12 receivers ignored it, and simply worked on. {a>b 1 new field} {ok c}
- Eleven refused it. The laboratory was one of them. {hot d} {no d}
@stall
j: But why was the light green?
r: Green only meant: the connection is up. {sign 🟢 Connected}
p: My lamp is on too. Does that mean the tea is ready? {table 💡☕}
@decide The same message fails three times | 📨
- Now you. One field in it is wrong. All other messages wait behind it. What do you do?
A Send it until it works = A wrong field won't fix itself. B is better: a person must look.
B* Set it aside, tell a person = Good choice! Only later messages of the same patient wait too.
C Delete it, the others can go = Then the laboratory misses something. B is better: a person must look.
@scene control | John, head of IT ; David, head of integration
- Months later, two weeks before the next upgrade. {table 📨☕}
John: Everything green, David? {look john}
David: Green now means: messages move. If one waits 5 minutes, it calls us. {sign ⏰ 5 minutes}
David: And our test messages found three problems. Already repaired! {num 3 | found before the upgrade}
John: Now I like this green! {rule Connected is not the same | as working.}
@lesson 🫒 | Ignore what you don't know. | But check what you need. | Put the olive aside, and eat!
r: A good receiver ignores what it doesn't know.
j: But it checks what it needs.
p: An extra olive? Put it aside, and eat! {hop thing}
- On the page, you calculate how long the queues need to get empty.
`);
