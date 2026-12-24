LabFilm.kit("win-story", `
# win-story | 🍱 | The written order / and the long sigh
@title 🍱 📩 😮‍💨
- One office orders lunch in writing. Next door, somebody only sighs. {hop 2} {shake 3}
@scene desk | Radha, catering firm ; Susan, office manager
- Radha brings the food for a party. The order came by mail. {table 🍱🍱🍱📩}
Susan: Lovely! Our own lunch was cold again. As always. {look susan}
- Susan sighs. Radha smiles, and packs the empty boxes. {table 📦} {sign 😮‍💨 Cold again}
- Two months later, another cook brings Susan a warm lunch every day. {num 2 | months later: another cook}
@scene office | Sandeep, head of sales ; Neha, junior developer
- NeemTree, an IT company. A pile of paper has arrived. {table 📩📄📄📄}
Sandeep: A city wrote to us. Seven files! That's new work. {sign 📩 A request: 7 files}
Neha: My client only sighed today. Month end is painful, again. {sign 😮‍💨 Only a sigh}
Sandeep: And where did you write that down? {look sandeep}
- It's very quiet. {look neha}
@map a 📩 Request > b ⚖️ Decide > c 📝 Answer > d 🏷️ Price
- The first way to new work is loud. A client writes, and you decide if you want it. {a>b 7 files}
- You answer, and you name a price. Other firms do the same. {b>c yes} {c>d days} {hot d}
@decide Month end is painful, again | 😮‍💨
- Now you. You're a developer, and a client sighs in a call. What do you do?
A* Ask how big it is = Good choice! One question, one note, and then you tell Sandeep.
B Offer a new tool at once = You don't know the problem yet. A is better: ask first.
C Wait for a written request = Perhaps another firm hears the sigh. A is better: ask now.
@place 👂 Hear it | 📏 Size it | 🧪 Small test
- The second way is quiet. You hear a problem before anybody writes it down. {hot 1} {bubble 1 Again?}
- You ask how big it is. Then you offer one small test. {hot 2} {hot 3}
@scene desk | Radha, catering firm ; Susan, office manager
Radha: You sighed last time. How many of you eat cold lunch? {look radha}
Susan: All of us! Nobody ever asked. {rule Answer the letters with care. | And write down the sighs.}
@lesson 🍱 | Read what they write. | Hear what they don't write. | A sigh is an order without paper
r: Answer a request with care.
j: And write down what people only say.
p: A sigh is an order too. It just has no paper! {hop thing}
- On the page, 15 troubles stand in one table. Which one did you see last year?
`);
