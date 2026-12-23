LabFilm.kit("sec-interview-tier1", `
# sec-interview-tier1 | 🌶️ | Nobody can / un-grind a chili
@title 🌶️ 🧂
- Grind a chili, and it's powder. Can you make a chili from it again? {shake 1}
@stall
r: A question from many interviews: how do you store a password? {sign How to store a password?}
j: Lock it in the database, of course!
r: And if somebody copies the whole database one night? {sign 🗄️ The list is gone}
j: Then he can read every password.
p: Why do you keep the chili? Keep only the powder! {table 🌶️🧂}
@map a 🔑 Password > b 🧂 Add salt > c ⚙️ Grinder > d 🗄️ Powder
- Just like that. You put the password in a grinder. It's called hashing. {a>b} {b>c} {hot c}
- Only the powder is kept. Nobody can turn it back. {c>d powder} {ok d}
- And each person gets some other salt: a bit of random text. {hot b} {sign Other salt for each person}
- At sign-in, you grind again, and compare the two powders. {cool b} {sign Same powder? Come in!}
@compare ⚡ A fast grinder | 🐢 A slow grinder
- An old, fast one lets a thief try billions of words a second. {left Billions a second} {left Easy to guess}
- A slow one, like Argon2id, makes each try expensive. {right Each try costs a lot} {right Argon2id}
@decide A new rule for passwords | 🔑
- Now you. People sign in with only a password. Which rule helps most?
A A new one every month = People only change the last number. C is better: long, and not on a stolen list.
B One capital, one symbol = People put them in the same places. C is better: length helps more.
C* 15 letters, not a stolen one = Good choice! Long is strong, and known stolen passwords are not allowed.
@place 🗄️ Your own list | +🛂 Entra
- The slow grinder costs you time and memory at each sign-in too. {hot 1} {sign It costs you time too}
- So the best answer is: don't keep passwords at all. Let a sign-in service do it. {show 2} {ok 2}
- Best: don't keep it. If you must, grind it slowly. {rule Best: don't keep it. | If you must, grind it slowly.}
@lesson 🌶️ | Better not to keep passwords. | Salt for each person, slowly. | Keep only the powder
r: The best password store is no store.
j: And if I must, then salt for each one, and a slow grinder.
p: Salt and chili? Now you're talking about my kitchen! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
