LabFilm.kit("sec-devsecops", `
# sec-devsecops | 🥜 | 31 sweet boxes, / one bad nut
@title 🎁 🥜 🎁
- One bad nut is in one of our 31 boxes. Which box is it? {shake 2}
@scene control | Sanjay, head of security ; Amit, backend developer
Sanjay: An alert from Monday. It only says "medium". {alarm} {sign ⚠️ Monday 14:40}
Amit: Which build? Which part? It doesn't say. {look amit}
Sanjay: And it went to a mailbox that nobody opens. {alarm off} {sign 📭 Nobody opens it}
@map a 👤 A stranger > b 📦 Tiny part > c 📊 Chart > d 🏭 Our build
- What happened? We only asked for a chart. {hot c}
- But the chart needs a tiny part from a stranger. And that part was bad. {a>b} {no b}
- It ran on our build computer. A key was lying there. {shake d} {sign 🔑 The key is gone}
@scene office | Rajesh, CEO ; Anjali, API team lead
Rajesh: A big merchant is on the phone. Is the bad part in our app? {table 📞}
Anjali: We don't know. 31 boxes, and no list of what's inside. {sign 31 boxes, no list}
- So they open every box, one by one. {dark}
- Thirty hours. {num 30 | hours of looking}
@decide A new version, one hour old | 📦
- Now you. A part that you use has a new version. It's one hour old. What do you do?
A Take it at once = Bad versions are often found in the first days. B is better: wait a little.
B* Wait a few days, then test = Good choice! Others often find a bad one by then.
C Never take new versions = Then old, known holes stay open. B is better: wait a little, then take it.
@place | 🔑 No keys | +🏷️ A label
- Keep the keys out of the build. Then a bad part finds nothing. {no 1}
- And put a label on every box: all the parts inside. It's called an SBOM. {show 2} {hot 2}
- No keys in the build. A label on every box. {rule No keys in the build. | A label on every box.}
@scene control | Anjali, API team lead ; Sanjay, head of security
- Two months later, there's a new warning, as a drill. {sign ⏰ 09:05}
Anjali: Two boxes matter. Their owners know already. {sign ⏰ 09:15}
Sanjay: Ten minutes? My coffee is still hot! {table ☕} {hop sanjay}
@lesson 🥜 | Keep the keys out. | Wait a little with new parts. | A label on every box
r: Keep the keys out of the build, and wait with new parts.
j: And put a label on every box.
p: Then I throw away one box, and not all 31! {hop thing}
- On the page, you read about the longest Wednesday of Rajesh's life.
`);
