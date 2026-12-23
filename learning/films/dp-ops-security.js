LabFilm.kit("dp-ops-security", `
# dp-ops-security | 🛎️ | The front desk / without keys
@title 🛎️ 🔑
- The front desk checks every visitor. But it has no keys. Is that a mistake? {shake 2}
@stall
r: A customer with 640 stores wanted to join. First came a security test. {sign 🔍 A security test}
r: The test found a side door that nobody watched. {sign 🚪 One open side door}
j: So put one strong guard in front, and trust everybody inside!
p: In the big office, the desk asks my name. Upstairs, they ask again. {table 🏢🛎️}
@map a 🌍 Internet > c 📦 Orders ; a > +b 🛎️ Gatekeeper > c
- The orders service could be reached straight from the internet. {a>c request} {shake c}
- So they closed that way, and put a gatekeeper in front. {cut a>c} {show b}
- It checks every request. It keeps no data and no secrets. {a>b request} {hot b}
- And the service checks again. {b>c checked} {ok c}
- Check at the gate, and again inside. {rule Check at the gate, | and again inside.}
@place | 📦 New file | +🔍 Waiting room | +✅ In use
- Uploaded files are like parcels. Here, nobody looked inside them. {hot 1}
- Now each file waits in a separate place. That's called quarantine. {cool 1} {show 2}
- Only after the check may people use it. {show 3}
@decide The file check is broken today | 🔍
- Now you. The program that checks the files is down. New files are waiting. What do you do?
A* Keep them locked until checked = Good choice! It's slow for a day, but it stays safe.
B Let them in, just today = Then one bad file is enough. A is better: they wait.
C Let in only known customers = A known customer can send a bad file without knowing. A is better: they wait.
@compare 🛎️ It gives | 🧾 It costs
- The desk keeps strangers away from the services. {left One watched way in} {left No secrets in front}
- But each check takes a little time. And if the desk is closed, nobody gets in. {right A little time} {right Desk closed, all closed}
@lesson 🛎️ | Check at the gate. | Then check again inside. | No keys at the desk
r: Check at the gate, and again inside.
j: And never use a file before it's checked.
p: The desk may know my name. But it doesn't get my keys! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
