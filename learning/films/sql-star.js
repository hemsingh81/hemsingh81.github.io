LabFilm.kit("sql-star", `
# sql-star | ⭐ | I made a list of everything. / It's three metres long!
@title ⭐📄
- One boss, and one question. How did the year go? {hop 1}
@scene desk | Sunita, shop owner ; Neha, junior developer ; Kavya, customer support
- Sunday. Tomorrow, the bank wants to see the whole year. On one sheet. {table 📦📦📦} {sign ⏳ By eight tonight}
Neha: I've added it up. 249,650!
Kavya: Me too. 254,700! {hop kavya}
Sunita: So which one do I take to the bank? {look sunita}
@map c 📄 Cards > p 🏷️ Prices > s ➕ Sum
- The answer is spread over many tables. So each question needs a long and difficult query. {hot c} {c>p join}
- Kavya forgot one rule. There was no message, only another number. {no p} {hot s}
@stall
p: At my stall, tea stands with tea, and sugar with sugar. {table 🫖🍬}
r: And what do I do when I want one cup?
p: Then I put everything on one small tray.
@decide How do you help everybody get the same number? | ⭐
- Now you. Tomorrow, there will be ten new questions. What do you build?
A One long query for each question = Then each query needs all the rules again, and one gets forgotten. C is better: use the rules once, and save the result.
B A rule that only Neha may ask = Then everybody waits for Neha. C is better: use the rules once, and save the result.
C* A small set of tables, only for questions = Good choice! The hard rules are used once. After that, each question is short.
@map w 📅 When > f 🧾 Facts > g 👔 What
- In the middle stands what happened, with the numbers. Around it stand the words. It looks like a star. {hot f}
- When, where and what. Each question is only one step away. {hot w} {w>f by month}
@bars The small shop at the station | June = 6550 = 6,550 | +July = 0 = 0 | +August = 7500 = 7,500
- And the calendar shows what nobody saw. {show 2} {hot 2} {sign July: nothing}
- In July, the rain came through the roof. {show 3}
@scene desk | Sunita, shop owner ; Kavya, customer support
Kavya: I've asked the star now. 249,650! {hop kavya}
Sunita: The same number, twice. Now I can go to the bank. {rule Use the hard rules once. | Then everybody counts the same.}
@lesson ⭐ | Numbers in the middle | Words around them | A calendar shows what's missing
r: And your three metres of paper?
j: I'll wrap my lunch in it.
p: Then your lunch will last until July! {hop thing}
- On the page, you build your first star.
`);
