LabFilm.kit("services-security", `
# services-security | 👛 | The purse / without a name
@title 👛 🚶 🚶
- A purse lies in the street. Hundreds of people walk past, and nobody sees it. {hop 1}
@scene desk | Rohan, summer intern
- Tuesday, 09:14. Rohan puts his first small program on the internet. {table 💻☕}
Rohan: It's really clever. My friend will love it! {sign ☀️ A good morning}
- But one line in the folder isn't his. It's the password of the big database. {clear} {dark}
- Six minutes later, a stranger tries it. {num 6 | minutes}
@scene office | Ritu, platform lead ; Meera, CTO
Ritu: Somebody unknown is in our database. {alarm}
Meera: Change the password. Now!
Ritu: Three apps share it. If I change it, all three stop. {sign 🔑 1 password, 3 apps}
Meera: Then they stop. Do it. {look meera}
- For 22 minutes, there's no checkout. {num 22 | minutes without checkout}
@stall
p: Lost money works for everybody who finds it. My face works only for me. {table 👛🙂}
r: So the apps should show their face.
@map a 🛒 Orders > e 🛂 Azure > d 🗄️ Order data ; b 💳 Payments > e ; e > f 🧾 Pay data
- Now Azure knows each app by itself. This is called a managed identity. {hot e}
- Orders gets a short pass, only for its own data. {a>e it's me} {e>d pass} {ok d}
- Payments gets another one. {b>e it's me} {e>f pass} {ok f}
- What you don't have, you can't lose. {rule The best password | is no password.}
@decide A password was public | 🔓
- Now you. The file was public for some minutes, and it's deleted again. What now?
A* Change the password now = Good choice! Somebody may have a copy. A short stop is better than an open door.
B Nothing, it's deleted = But copies may be out there already. A is better: change it at once.
C Wait for a quiet evening = Then the stranger has the whole day. A is better: change it at once.
@scene desk | Sanjay, security engineer ; Rohan, summer intern
Rohan: It was my file. {shake rohan}
Sanjay: It was a missing check. Now the check is there, before anything leaves the laptop. {sign ✋ Stop: a password!}
@lesson 👛 | The best password is no password. | Each app gets only its own data. | Show your face
r: The best password is no password.
j: And each app gets only what it needs.
p: I still lose my purse. But I never lose my face! {hop thing}
- On the page, you learn what to do in the first hour after a leak.
`);
