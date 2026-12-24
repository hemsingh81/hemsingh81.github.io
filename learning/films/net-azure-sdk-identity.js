LabFilm.kit("net-azure-sdk-identity", `
# net-azure-sdk-identity | 📣 | Hey, you! / And the wrong man comes
@title 📣 🚶 🚶
- You shout "Hey, you!" Somebody comes, and he does the job. But who is he? {hop 3}
@map a 📦 Service > b 🪄 One line > c 🗄️ Database ; b > d 🗝️ Key Vault
- One new line of code, and a service can open everything it needs. {hot b} {b>c hello} {b>d hello}
- No keys in the settings any more. Soon, 23 services use it. {ok b} {num 23 | services use it}
@scene control | Kavita, staff engineer ; Neha, developer
Kavita: The new copies are running. But they don't answer. {sign ⏳ 44 seconds to start}
Neha: Last week, it was under 4! Is there an error? {look neha}
Kavita: No error. No red light. Nothing. {dark}
@scene office | Sanjay, security engineer ; Neha, developer
Sanjay: I asked the log who signs in. Read the name. {sign 🪪 An identity from 2024}
Neha: But that isn't our service!
Sanjay: No. It's an old one that nobody removed. {shake neha}
@stall
p: I shout "Hey, you, two boxes!" A stranger brings them. Very good boxes! {table 📣📦}
j: So everything works, and it's still wrong.
@place 📜 Old login | 🪪 App identity | 🧑‍💻 A person
- The line tries one after another. The first one that answers wins. {hop 1} {bubble 1 I'm here!}
- On a test machine, a person answered. And this person was on leave! {cool 1} {bubble 3 Me, on leave?}
@decide The service goes to production | 🚀
- Now you. How does it sign in?
A* Call one identity by its name = Good choice! Now the code decides who signs in, and not the machine.
B Delete the old login = Then the next one answers. Maybe a person. A is better: call one by its name.
C Go back to a password = A stored password can leak. A is better: one identity, by its name.
@bars Seconds until a new copy is ready | Before = 44 = 44 | +After = 4 = under 4
- This was a new copy with the wrong identity. {hot 1}
- And this is one that knows its name. {show 2} {hot 2}
- The price: somebody gives each identity its rights, before the start. {sign 🗝️ Rights first, then start}
- The helper is still fine on your laptop. {rule On a laptop, try. | In production, name it.}
@lesson 📣 | It works. But as whom? | Name the identity in production. | Call him by his name
r: When it works, ask one more question. As whom?
j: And in production, name the identity.
p: Now I call my helper by his name. Three strangers went home! {hop thing}
- On the page, you read the one log line that gave it away.
`);
