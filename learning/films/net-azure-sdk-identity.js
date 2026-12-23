LabFilm.kit("net-azure-sdk-identity", `
# net-azure-sdk-identity | 📣 | Hey, you! / And the wrong man comes
@title 📣 🚶 🚶
- You shout "Hey, you!" in a busy street. Somebody comes. But is it the right one? {hop 1} {shake 3}
@stall
r: New copies of our service needed 44 seconds to start. Before, it was under 4. {sign ⏳ 44 seconds to start}
r: And they signed in with an old identity from 2024. {sign 🪪 Signed in as the wrong one}
j: But the sign-in worked!
p: I shout "Boy, two boxes!", and a stranger brings them. That also works. {table 📣📦}
@place 📜 Old settings | 🪪 App identity | 🧑‍💻 Dev login
- Azure code has a handy helper. It tries several ways to sign in, one after another. {hop 1 2 3}
- It stops at the first one that works. {hot 1} {bubble 1 I'm here!}
- Three old settings were still there. So the right identity was never asked. {no 2}
@map a 📦 Service > b 🪪 Its identity > c 🗝️ Key Vault ; b > d 🗄️ Database
- In production, name the exact identity. Azure manages it, so there's no password to store. {hot b} {a>b by name}
- Then the owners give it only the roles it needs. {b>c may read} {b>d may read}
@decide On your laptop, the helper is handy | 💻
- Now you. The same code goes to production. How does it sign in?
A With the same helper = It takes whatever it finds first. C is better: name the identity.
B With a password in settings = A stored password can leak. C is better: name the identity, with no password.
C* With one named identity = Good choice! Now you know who signs in, every time.
@compare 🪪 It helps | 🧾 It costs
- No stored passwords. And when old keys are switched off, a leaked key is useless. {left No stored password} {left Leaked keys are useless}
- But new roles take time to work. So give them early. {right Roles need time} {right So plan them early}
- On the laptop, try. In production, name the identity. {rule On a laptop, try. | In production, name it.}
@lesson 📣 | Name the identity. | Build it once, and share it. | Call him by his name
r: In production, name the exact identity.
j: Build it once, share it, and switch the old keys off.
p: Now I call my helper by his full name. The strangers can go home! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
