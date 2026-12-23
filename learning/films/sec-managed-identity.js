LabFilm.kit("sec-managed-identity", `
# sec-managed-identity | 🐕 | You can lose a key, / but not your nose
@title 🔑 👃
- You can lose your key. But did you ever leave your nose on the bus? {hop 2}
@stall
r: A careful developer shared a small example. A real password was still inside. {sign 🔑 A password got out}
r: Then we counted. We had 140 secrets, in many places. {sign 140 secrets}
j: Everybody must be more careful!
p: My dog needs no key. He knows my family. {table 🐕🏠}
@map a ⚙️ App > b 🛂 Azure > c 🗄️ Database
- That's a managed identity. Azure knows the app, as the dog knows the family. {hot b}
- The app asks for a pass. It's good only for a short time. {a>b it's me} {b>a pass}
- With the pass, it opens the database. There's no password in the code. {a>b pass} {b>c pass} {ok c}
@place 🗑️ Remove | +🤝 Trust | +🔒 Lock up
- First, remove each secret that you don't need. {ok 1}
- Does code run outside Azure? Then Azure can trust the pass of that other system. {show 2} {bubble 2 I trust you}
- Only what's left goes into a locked store, called Key Vault. {show 3} {hot 3}
@decide A key was shared by mistake | 🔑
- Now you. A key is out in the open. What do you do first?
A* Cancel the key = Good choice! Then it opens nothing. After that, you can tidy up calmly.
B Delete the file = Somebody may have a copy already. A is better: cancel the key first.
C Look for the guilty one = That helps nobody, and time runs. A is better: cancel the key first.
@compare 🐕 No password | 🧾 It costs
- Nothing to lose, and nothing to change by hand. {left Nothing to lose} {left Azure changes it}
- But each app needs its own identity. And the old key login must be switched off! {right One identity per app} {right Switch off old keys}
- Remember this. {rule The safest secret | is the one you don't have.}
@lesson 🐕 | Remove secrets where you can. | Then switch off the old keys. | The dog knows you
r: Remove the secrets, and lock up only what's left.
j: And switch off the old keys, or they still open the door.
p: My dog knows everybody. Only when I sing, he isn't sure! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
