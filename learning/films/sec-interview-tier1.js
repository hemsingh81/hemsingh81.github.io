LabFilm.kit("sec-interview-tier1", `
# sec-interview-tier1 | 🌶️ | Nobody can / un-grind a chili
@title 🌶️ 🧂
- Grind a chili, and it's powder. Can you make a chili from it again? {shake 1}
@scene office | Kavita, interviewer ; Neha, candidate
Kavita: An easy one to start. How do you store a password? {table 📄☕}
Neha: In the database. And the database is locked!
Kavita: One night, somebody copies the whole list. And now? {look kavita}
- Suddenly, the easy question isn't easy. {dark}
@stall
j: Then the thief can read every password. What should I say?
p: Why do you keep the chili? Keep only the powder! {table 🌶️🧂}
@map a 🔑 Password > b 🧂 Salt > c ⚙️ Grinder > d 🗄️ Powder
- First comes salt: a bit of random text, new for each person. {a>b} {hot b}
- Then we grind it. That's hashing. Nobody can turn it back. {b>c} {c>d powder}
- At sign-in, we grind again, and compare. {cool b} {ok d} {sign Same powder? Come in!}
@compare ⚡ Fast grinder | 🐢 Slow grinder
- A fast grinder helps the thief: billions of guesses a second. {left Billions a second}
- A slow one, like Argon2id, makes every guess expensive. {right Every guess costs a lot}
@scene control night | Sanjay, head of security ; Vivek, identity engineer
Vivek: I found an old list. Fast grinder, no salt. {sign 🗄️ An old list}
Sanjay: How many people?
- 30,000 merchants. {num 30,000 | merchants on it}
@decide What do you do tonight? | 🗄️
- Now you. Nobody has copied the list. What do you do tonight?
A* Grind the powder again, slowly = Good choice! The list is much safer tonight, and nobody has to do anything.
B Send everybody a new password = 30,000 emails, and false ones hide between them. A is better: grind it again.
C Wait for the next sign-in = Then the weak list stays for months. A is better: grind it again.
@scene office | Kavita, interviewer ; Neha, candidate
Neha: Best is not to keep it. If I must: salt, and a slow grinder. {sign Best: don't keep it}
Kavita: One sentence! I've waited all day for that. {hop kavita}
- Best: don't keep it. If you must, grind it slowly. {rule Best: don't keep it. | If you must, grind it slowly.}
@lesson 🌶️ | Let a sign-in service do it. | Or salt, and a slow grinder. | Keep only the powder
r: The best password store is no store.
p: Salt and chili? Now you're in my kitchen! {hop thing}
- On the page, seventeen more easy questions wait for one good sentence.
`);
