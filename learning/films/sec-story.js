LabFilm.kit("sec-story", `
# sec-story | 🪜 | The loose step / on the ladder
@title ✉️ 🔑 ❓
- Monday morning. A friendly stranger writes: "I think this is yours." {hop 1}
@scene desk | Amit, backend developer ; Sanjay, head of security ; Arjun, security architect
Sanjay: A stranger found this in public code. It opens all our receipt pictures. {sign 🔑 Found in public code}
Amit: But I deleted that file! Fourteen months ago, within the hour. {look amit}
Sanjay: I tried the key today. It still works. {dark}
Arjun: Amit, this isn't your fault. The system let it happen. {dark off} {look arjun}
@map a 💻 Laptop > b 🌍 Public code > +c 📄 A copy
- By mistake, a key goes into the public code. {a>b 🔑}
- And in that same hour, somebody copies the project. {show c} {b>c 🔑}
- Then the file is deleted here. But the copy keeps its old versions. {ok b} {hot c}
@decide 09:20, and the key still works | 🔑
- Now you. Everybody looks at you. What comes first?
A Delete the copy too = Do you know every copy? B is better: the old key must stop working.
B* Make a new key, stop the old = Good choice! Now all the copies are useless, wherever they are.
C Find out who did it = That stops nothing today. B is better: stop the key, then repair the system.
@stall
p: My ladder has a loose step. Shall I shout at everybody who falls? {table 🪜🔨}
j: No. Tell them to be careful!
p: For how many years? One new step is cheaper. 
@time 08:52 ✉️ The email | +11:00 🔑 A new key | +Friday 📝 The plan
- By eleven, there's a new key. The old one is dead. {show 2} {ok 2}
- But who stops the next one? That needs more than a morning. {show 3} {hot 3}
@scene office | Rekha, audit manager ; Sanjay, head of security ; Amit, backend developer
Rekha: The auditors come in six months. They don't want promises. {sign 📅 Six months left}
Sanjay: Amit didn't cause this. We did, because it was possible. {look sanjay}
Amit: Then let's make it impossible. {hop amit} {rule Don't blame the person. | Repair the system.}
@lesson 🪜 | A key people can read gets out. | Stop it first, then repair. | One new step
r: A key that people can read will get out one day.
j: So stop the key first. Then repair the system.
p: And now, who holds the ladder for me? {hop thing}
- On the page, a second surprise comes on Wednesday. It needs only one wrong digit.
`);
