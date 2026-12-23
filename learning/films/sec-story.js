LabFilm.kit("sec-story", `
# sec-story | 🪜 | The loose step / on the ladder
@title 🪜 🤕
- One man falls from the ladder. Do you scold him, or repair the step? {shake 1}
@stall
r: It was the first morning in a new job at VaultPay. A friendly stranger wrote: {sign ✉️ I think this is yours}
r: He had found our key. It opened all the receipt pictures. {sign 🔑 A key, for all to read}
j: Who did that? He must be more careful!
r: A developer. He deleted it within the hour. But a copy was already made. {sign Deleted, but a copy stayed}
p: On my ladder, one step is loose. Shall I shout at everybody who falls? {table 🪜🔨}
@map a 💻 Developer > b 🌍 Public code > c 📄 A copy
- Look at the way of the key. It went into the public code by mistake. {a>b 🔑}
- The code remembers every old version. And others can copy it. {b>c 🔑} {hot c}
- So deleting isn't enough. A key that was public is lost. {no c} {sign Once public, always public}
@decide The key was public | 🔑
- Now you. It's Monday morning, and the key still works. What comes first?
A* Make a new key, stop the old = Good choice! Now the copies are useless, wherever they are.
B Delete the file again = The copies still have it. A is better: the old key must stop working.
C Talk to the developer = That stops nothing today. A is better: stop the key, then repair the system.
@place +🔍 A checker | +🪪 No key at all | +📒 Proof
- Next, a checker stops a key before it leaves the computer. {show 1}
- Even better, programs sign in as themselves. Then there's no key to lose. {show 2} {ok 2}
- And you keep proof, because an auditor comes in six months. {show 3}
@compare 🔨 Repair the system | 🧾 It costs
- The next person can't make the same mistake. But the repair takes months. {left The next one is safe} {right Months of work}
- Don't blame the person. Repair the system. {rule Don't blame the person. | Repair the system.}
@lesson 🪜 | A key people can read gets out. | Stop it first, then repair. | Repair the step
r: A key that people can read will get out one day.
j: So stop the key, and repair the system. No shouting!
p: Right. Now, who holds the ladder for me? {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
