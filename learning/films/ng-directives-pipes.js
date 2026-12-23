LabFilm.kit("ng-directives-pipes", `
# ng-directives-pipes | 🐟 | Take the bones / out first
@title 🐟 🦴
- A fish is good food. But you don't give it to a child with the bones. {shake 2}
@stall
r: A good customer read about a product in our shop. The text asked for her password. {sign 🔑 Password, please?}
j: How can a text ask for something?
r: A stranger wrote it, and there was code hidden in it.
j: Then we never show texts from other people!
p: I still eat fish. But first I take the bones out. {table 🐟🦴}
@map a ✍️ Stranger > b 🧼 Cleaner > c 📱 Page
- A text from outside can carry code, and a browser would run it. {a>b text + code}
- Angular has a cleaner for this, the sanitiser. It's always on. {hot b} {sign Sanitiser: takes the code out}
- The words go through. The code stays out. {b>c only words} {ok c}
@place 🧼 Cleaner | 📱 Page
- So what went wrong? Somebody had told Angular: trust this text. {no 1} {sign Trust this text}
- The cleaner was off, and the bones were still in the fish. {1>2 text + code} {shake 2}
@decide The text loses its nice colours | 🎨
- Now you. The cleaner also takes out some nice design. A seller complains. What do you do?
A* Show plain text only = Good choice! The safest page code is no page code at all.
B Switch the cleaner off = Then the next stranger can put code on your page. A is better: plain text.
C Off for good sellers = You can't see from outside who is good. A is better: the same rule for all.
@compare 🧼 Cleaner on | 🧾 It costs
- The cleaner works by itself, on every page. {left Works by itself} {left Protects customers}
- The price is small: some design is lost, and sometimes you say no. {right Less nice design} {right You must say no}
- This rule has no exception. {rule Never switch the cleaner off | for other people's words.}
@lesson 🐟 | Keep the cleaner on. | Plain text is the safest. | First the bones
r: Keep the cleaner on, always.
j: Other people's words are welcome. Their code isn't.
p: Enjoy the fish. But never trust one that says: no bones, I promise! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
