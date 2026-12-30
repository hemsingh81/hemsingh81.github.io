LabFilm.kit("py-files", `
# py-files | 🥫 | Empty tin, / strange label
@title 🥫 ❓ 🚌
- Two tins stand on a shelf. One is empty. On the other, nobody can read the label. {hop 1}
@stall
p: My wife labels my tins. I can't read her writing. {table 🥫🥫}
j: So you throw them away?
p: No! I ask her. But an empty tin? There I can ask all day. {sign 🥫 Empty is empty}
@scene desk | Suresh, looks after lost things ; Nisha, data engineer
- A list has come from Kota. Half of it is question marks. {table 📄✏️}
Suresh: They ask so many questions. I've answered them all. {hop suresh}
Nisha: And how do you know that number 4 is a phone? {sign 4 · ????? · black}
Suresh: It's black, and it rings. Babu is in the bus already! {shake nisha}
- Nobody can call Babu. He's lost his phone. {dark}
@compare ❓ Question marks | 🔣 Strange letters
- A file holds only numbers. A table says which letter each number means.
- Question marks: the writer had no letter for it. The word is gone. {left Really lost} {left Ask for a new file}
- Strange letters: all the numbers are there. Only your table is wrong. {right Nothing lost} {right Read it again}
@map k 📄 New file > r 🐍 Program ; r > +t ✅ Seven known ; r > +u 📝 One to ask
- The new file is good, and the program knows seven things. {show t} {k>r}
- One word is new. It isn't thrown away. It goes on its own list. {show u} {hot u}
@decide A program meets a word that it doesn't know | 📝
- Now you. What should the program do with it?
A Go on and say nothing = Then a thing is missing, and nobody knows it. C is better.
B Stop the whole work = Then seven good lines have to wait for one. C is better.
C* Put it on a list = Good choice! The work goes on, and somebody can ask Suresh.
@scene warehouse night | Kavya, works in Kota ; Babu, has lost a phone
Kavya: Number 4 is a small bag. It's for Geeta. {sign 👜 Number 4}
Babu: And mine? {look babu}
Kavya: Number 7. The battery is empty. That one doesn't ring. {sign 📱 Number 7} {hop babu}
- He takes both home. {rule Look what's really there | before you answer.}
@lesson 🥫 | Question marks are empty | Strange letters need a new table | Lose nothing without a word
r: First find out if something is lost, or only badly read.
j: And what I don't know goes on a list.
p: I've opened the tin now. It's salt. Who had the last cup? {hop thing}
- On the page, you open both files yourself, and you read an error from the bottom.
`);
