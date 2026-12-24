LabFilm.kit("rag-interview-tier2", `
# rag-interview-tier2 | 📬 | The letter for / the other Sharma
@title 📬 🙎
- Our postman is the fastest in town. He gives every letter to the first Sharma. {hop 1}
@compare 📄 Acme MSA | 📄 Acme DPA
- Two contracts. Both have the name Acme on them. {hot left} {hot right}
- What's the notice period? You can ask that about both. {left Notice period?} {right Notice period?}
- For a computer, the two questions sound almost the same. {sign Almost the same}
@scene office | Kavita, interviewer ; Neha, candidate
Neha: We save each answer, and use it again. Fast and cheap! {sign 🗃️ Saved answers}
Kavita: And how did you measure that?
Neha: Very many questions get a saved answer! {hop neha}
Kavita: And how many get the right one? {look kavita}
- Neha has an answer to everything. But not to this. {dark}
@scene desk | Rekha, legal expert
Rekha: I asked about the MSA. Why do I read about the DPA? {table 📄💻}
- The bot was very fast. It took the letter for the other Sharma. {sign ❌ The other contract}
@stall
p: Two Sharmas live above my stall. One opened the other's letter! {table 📬😳}
r: Same house, same name. And still another person. {sign Almost the same isn't the same}
@decide Support hears the same questions daily | 🗃️
- Now you. For contracts, they stop it. But support questions come again and again. What do you do?
A Save them, and hope = Then a quick answer can be the wrong one. C is better: compare first.
B Save nothing at all = That's safe, but you pay for the same answer every time. C is better: compare first.
C* Compare names and people = Good choice! Same names, same codes, same rights? Only then use it again.
@map q 🙋 Question > c 🏷️ Compare > s 🗃️ Saved ; c > +n ✍️ New answer
- Code compares the names, the codes, and who asks. {q>c who? what?} {hot c}
- All the same? Then the saved answer is fine. {c>s yes} {ok s}
- One thing is different? Then the bot searches again. {show n} {c>n no}
@scene office | Kavita, interviewer ; Neha, candidate
Kavita: So, how do you measure it now? {sign ❓ How do you measure it?}
Neha: I read some of the saved answers. Was each one right? {table 📄🔍}
- This time, Kavita writes something down. {rule Don't count the quick answers. | Count the right ones.}
@lesson 📬 | Almost the same isn't the same. | Check the names, and who asks. | Read the first name, too
r: Almost the same isn't the same.
j: So check the names, and who asks. Then measure it!
p: Now the postman reads the first name, too. The second Sharma finally gets letters! {hop thing}
- On the page, 22 answers wait, and each one needs its number.
`);
