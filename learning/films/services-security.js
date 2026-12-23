LabFilm.kit("services-security", `
# services-security | 👛 | The purse / without a name
@title 👛 ❓
- You lose your purse in the street. Does the money know that it's yours? {hop 1}
@stall
r: By mistake, a database password of SwiftBite landed in a public place. {sign 🔓 A password in public}
r: After 6 minutes, somebody unknown was trying it. {sign ⏱️ 6 minutes later}
j: Then we must hide our passwords better!
p: Lost money works for everybody who finds it. My face works only for me. {table 👛🙂}
@map a 🛒 Orders > p 🔑 Password > d 🗄️ Database ; b 📊 Reports > p ; c 🏪 Partners > p
- Three apps used the same password.
- So it had to be changed, right now. {shake p} {hot p}
- But then all three stopped, until they got the new one. {no a b c}
- For 22 minutes, the checkout was down. {num 22 | minutes without checkout}
@map a 🛒 Orders > e 🛂 Azure > d 🗄️ Order data ; b 💳 Payments > e ; e > f 🧾 Pay data
- Today there's no password. Azure knows each app by itself. This is a managed identity. {hot e}
- Orders says who it is, and gets a short pass to its data. {a>e it's me} {e>d pass} {ok d}
- Payments gets a pass too, but only to its own data. {b>e it's me} {e>f pass} {ok f}
- What you don't have, you can't lose. {rule The best password | is no password.}
@decide Eight services need their data | 🗄️
- Now you. Eight services need a way to their data. How do you do it?
A One identity for all = Then one broken service can reach everything. C is better: one identity each.
B Full rights for everybody = That's quick today, but a mistake gets very big. C is better: only a few rights.
C* One each, with few rights = Good choice! If one service has trouble, the others stay safe.
@compare 🎁 You get | 🧾 You do
- This is more work at the start.
- No password can get lost, and the damage stays small. {left Nothing to lose} {left Small damage}
- But every service needs its own rights. {right Rights for each one}
- And a few secrets stay. They go into Key Vault, a locked store. {right Lock up the rest}
@lesson 👛 | The best password is no password. | Each service gets only its own. | Show your face
r: The best password is no password.
j: And every service gets only what it needs.
p: I still lose my purse. But I never lose my face! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
