LabFilm.kit("react-security", `
# react-security | 🔑 | The key under / the doormat
@title 🏠 🔑
- You lock your door with a very good lock. And then you put the key under the doormat. Is the house safe? {hop 2}
@stall
r: When you sign in, you get a login key. Whoever holds it can act as you. {sign 🔑 The key acts as you}
r: PulseStream kept these keys in the browser's storage. Then a bad package came into the page. {sign 📦 A package read the keys}
j: But we wrote every line of our code ourselves!
p: And the painter, the plumber, the cleaner? Don't they walk over your doormat, too? {table 🎨🔧🧹}
@map a 📝 Your code > d 🔑 Storage ; b 📦 A package > d ; c 📊 A counter > d
- Many scripts run in your page. Some are yours, others come from outside. {hot a b c}
- And every script in the page can read what's in this storage. {a>d read} {b>d read} {c>d read} {no d}
@map a 📱 Browser > b 🏢 Own server > c 🗄️ Data
- So keep the key on a small server that you own. {hot b} {sign 🔑 The key stays here}
- The browser only gets a special cookie, a small note that scripts can't read. {a>b cookie} {ok a}
- Your server opens the door, with the real key. {b>c with the key} {ok b}
@decide A button calls the server: change the profile | ✏️
- Now you. Only the signed-in page shows this button. What should the server do?
A Trust it, the button is hidden = But anybody can call the server without the button. B is better: check every time.
B* Check every call = Good choice! Who is asking, what did they send, and may they change this profile?
C Check in the browser only = That's kind to the user, but it's no lock. B is better: check on the server, too.
@compare 🧱 More walls | 🧾 It costs
- React shows text as words, not as code. Leave that protection on. {left Text stays text} {left Keys stay hidden}
- But you look after one more server. And packages need quick updates, again and again. {right One more server} {right Quick updates}
- No single wall is enough. {rule Keep keys away from scripts, | and check every call.}
@lesson 🔑 | Keep keys away from scripts. | Check every call on the server. | Nothing under the doormat
r: Keep login keys where no script can read them.
j: And check every call on the server.
p: My key was under the doormat, too. Now even the doormat is gone! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
