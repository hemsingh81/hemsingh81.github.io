LabFilm.kit("hc-interop", `
# hc-interop | 🫒 | One extra olive, / and nobody gets dinner
@title 🫒 🍕
- One pizza has an extra olive. The waiter sends it back, again and again. All other dinners wait! {shake 2}
@stall
r: One Sunday night, a hospital upgraded its record system. By morning, the laboratory couldn't find a patient. {sign 🌙 Upgrade at 02:00}
j: Then something was red on the screen!
r: No. Every light was green. {sign 🟢 Every light is green}
p: My lamp is on. Does that mean the tea is ready? {table 💡☕}
@map a 🗄️ Records > b 📨 Engine > c 🔬 Laboratory
- In the middle stands the interface engine. It translates messages and passes them on. {a>b message} {b>c message}
- After the upgrade, one more field was filled. The receiver didn't know it, and refused. {b>c 1 new field} {no c}
- The engine sent the same message again and again. Behind it, about 2,800 others waited. {hot b} {num 2,800 | messages wait behind one}
@place 🟢 Connected | 📬 Oldest message
- Green only meant: the connection is up. It never meant: messages are moving. {hot 1} {bubble 1 I'm fine!}
- So now an alarm watches the oldest message. After 5 minutes, it calls somebody. {hot 2} {bubble 2 5 minutes!}
@decide The same message fails three times | 📨
- Now you. One field in it is wrong. All other messages wait behind it. What do you do?
A Send it until it works = A wrong field won't fix itself. B is better: a person must look.
B* Set it aside, tell a person = Good choice! Only later messages of the same patient wait too.
C Delete it, the others can go = Then the laboratory misses something. B is better: a person must look.
@compare 🙂 Relaxed receiver | 🧾 It costs
- 12 other receivers had no problem. They ignored the new field, and simply carried on. {left Ignores the unknown} {left Checks what it needs}
- Before each upgrade, the team now sends 2,560 test messages. But they show only known cases. {right 2,560 test messages} {right Only known cases}
- And one thing goes on the wall. {rule Connected is not the same | as working.}
@lesson 🫒 | Ignore what you don't know. | But check what you need. | Put the olive aside, and eat!
r: A good receiver ignores what it doesn't know.
j: But it checks what it needs.
p: An extra olive? Put it aside, and eat! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
