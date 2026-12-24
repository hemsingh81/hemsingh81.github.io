LabFilm.kit("sec-managed-identity", `
# sec-managed-identity | 🐕 | You can lose a key, / but not your nose
@title 🔑 👃
- You can lose your key. But did you ever leave your nose on the bus? {hop 2}
@time 10:12 📤 Amit shares | +7 min later 📧 A warning | +14 min later 📥 A copy
- Amit sends some helpful strangers a small example. Then he makes tea. {hot 1}
- Seven minutes later, an email warns the company. There's a password inside! {show 2}
- Seven more minutes, and somebody has a copy. {show 3} {shake 3}
@scene desk | Sanjay, head of security ; Amit, backend developer
- Nobody has read the email. The mailbox belongs to no one. {num 3,400 | unread emails}
Amit: I only wanted to show them the bug. {look amit}
Sanjay: You did what our template taught you. It has always had a password inside. {table 📄🔑}
Amit: Are there more of them?
- They look everywhere, and count. {num 140 | passwords and keys}
@stall
j: Then everybody must be more careful!
p: My dog needs no key. He knows my family. {table 🐕🏠}
@map a ⚙️ App > b 🛂 Azure > c 🗄️ Database
- That's a managed identity. Azure knows the app, as the dog knows the family. {hot b}
- The app gets a pass for about an hour. There's no password to copy. {a>b it's me} {b>a pass} {ok c}
@decide A key is out in the open | 🔑
- Now you. Somebody may have a copy of your key. What do you do first?
A* Cancel the key = Good choice! Now the copy opens nothing. Then you can tidy up.
B Delete the file = The copy is still out there. A is better: cancel the key first.
C Write a stricter rule = The key still works while you write. A is better: cancel the key first.
@scene office | Amit, backend developer ; Sanjay, head of security
Amit: They need another example. It's the same folder. {table 📁}
Sanjay: What's inside?
Amit: The name of a server. No password. {sign 📁 No password inside}
Sanjay: Then send it, and go and make tea! {hop amit}
- Moving was a lot of work, and 31 secrets had to stay, well locked. {rule The safest secret | is the one you don't have.}
@lesson 🐕 | Remove secrets where you can. | Lock up the rest. | The dog knows you
r: Remove the secrets, and lock up only what's left.
j: And switch off the old keys, or they still open the door.
p: My dog knows everybody. Only when I sing, he isn't sure! {hop thing}
- On the page, you decide for four secrets: remove, trust, lock up or delete.
`);
