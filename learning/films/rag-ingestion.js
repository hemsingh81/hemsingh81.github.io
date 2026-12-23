LabFilm.kit("rag-ingestion", `
# rag-ingestion | 🐐 | The goat called / Headmaster
@title 🐐 🏫
- Under an old school photo are the names. But they moved by one place. Now the goat is called Headmaster. {hop 1}
@stall
r: Our assistant gave a price, with a link to the real page. {sign 🔗 Real page, real link}
r: But the price belonged to another year. {sign ❌ Wrong year}
j: So the model made it up?
p: Or did somebody write the names under the wrong faces? {table 🐐📸}
@map a 📄 PDF > b 👓 Reader > c 🗂️ Index > d 🤖 Model
- Phoolchand is right. First, a reader program turns each file into text. {a>b page} {hot b}
- But a PDF is like a drawing. It only says where each letter stands. {sign PDF = a drawing of letters}
- So a table can lose its labels. The model gets numbers without years. {b>c numbers} {c>d which year?} {no b}
@place 📰 Headings | +📊 Tables | +🖼️ Scans
- A better reader looks at the layout first: what is a heading, what comes next? {ok 1}
- In a table, every row keeps its labels. {show 2} {bubble 2 Year and price}
- A scan is only a picture. There, a tool must read the letters first. {show 3} {bubble 3 Read me!}
@decide The program says: no error | 📄
- Now you. A file is loaded without an error, but it gave no text. What do you do?
A* Count it as failed = Good choice! No error isn't success. An empty file must go to a person or a second try.
B Count it as done = Then nobody can find that file, and nobody knows. A is better: empty means failed.
C Wait until a user complains = That can take months. A is better: check what comes out, every time.
@compare ✅ You check | 🧾 It costs
- Now you see mistakes before the users do. {left Mistakes show early} {left Rows keep labels}
- But good readers cost more. Use them for difficult files, not for simple text. {right Heavy tools cost more} {right Only for hard files}
- Remember this. {rule Search can't repair | what the reader broke.}
@lesson 🐐 | Look at the layout first. | Every row keeps its labels. | Check the names
r: Look at the layout, and keep the labels with the numbers.
j: Then check what comes out. No error isn't enough.
p: And please ask the headmaster, before you give him grass! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
