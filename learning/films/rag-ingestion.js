LabFilm.kit("rag-ingestion", `
# rag-ingestion | 🐐 | The goat called / Headmaster
@title 🐐 🏫
- Under an old school photo are the names. But they moved by one place. Now the goat is called Headmaster. {hop 1}
@scene desk | Pankaj, customer support ; Anjali, search engineer
- The bot answers a question about holidays. {table 💻📄}
Pankaj: Listen. "You may carry over five days claims within 30 of unused leave." {sign ❓ Five days claims?}
Anjali: Is that a language?
Pankaj: My team stopped asking it. That was weeks ago. {look pankaj}
- Weeks. And nobody told her. {dark}
@stall
j: So the model can't speak properly?
p: Or did somebody write the names under the wrong faces? {table 🐐📸}
@map a 📄 PDF > b 👓 Parser > c 🗂️ Index > d 🤖 Model
- A PDF is a drawing. It only knows where each letter stands. {hot a} {sign PDF = a drawing of letters}
- The parser, the program that reads it, went straight across two columns. {a>b mixed} {no b}
- In another file, a price lost its year. The model couldn't know. {b>c numbers} {c>d which year?}
@bars 500 files, checked by hand | No mistake = 252 = 252 | +With mistakes = 248 = 248
- Anjali compares 500 files with the real pages. It takes two days. {hot 1}
- Almost half have mistakes. And the log shows no error at all. {show 2} {sign Errors in the log: 0}
@decide A scan gave no text, and no error | 📄
- Now you. The log says: success. But the search has nothing from this file. What do you do?
A Count it as done = Then nobody can find it, and nobody knows. B is better: empty means failed.
B* Stop it and look = Good choice! No error isn't success. An empty file waits for a person.
C Wait for a complaint = That can take months. B is better: check what comes out, every time.
@scene desk | Pankaj, customer support ; Anjali, search engineer
Anjali: The new parser looks at the layout first. It costs something for every page. {sign 🧾 Paid by the page}
Pankaj: "Up to five days, with your manager's written approval." That's a sentence! {hop pankaj}
- {rule Search can't repair | what the parser broke.} So they check every file before it goes in.
@lesson 🐐 | Look at the layout first. | Keep the number with its label. | Check the names
r: First the layout: columns, headings, tables.
j: And every number keeps its label.
p: Please ask the headmaster, before you give him grass! {hop thing}
- On the page, you get nine prices without labels. Can you find the right one?
`);
