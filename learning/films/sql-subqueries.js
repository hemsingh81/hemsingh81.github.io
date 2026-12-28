LabFilm.kit("sql-subqueries", `
# sql-subqueries | 🪑 | Who isn't here? I asked. / Nobody said a word!
@title 🪑 🪑 🪑
- A list says "nobody". Is that good news, or a mistake? {hop 2}
@stall
p: At the wedding, I asked: who isn't here yet? Please raise your hand! {table 🪑🪑🪑}
j: And how many hands did you see?
p: None. So we began to eat. {sign Everybody is here!}
@scene desk | Kavya, customer support ; Neha, junior developer
- Wednesday. At six, the street closes for three days. {sign ⏳ Closed at six}
Neha: Who has no message yet? The list is empty. So everybody knows! {hop neha}
- The phone rings. It's Babu. His daughter gets married on Friday.
- He wants to fetch his suit at half past six. {table ☎️📋}
Kavya: But we wrote to you! {look kavya}
- "No," says Babu. "You didn't." {shake neha}
@map s 👔 Babu's suit > t ❓ Not in list > a 📋 Answer
- The question was: which garment is not in the list of messages? {hot s}
- But one message in that list has no number. It's the paper on the shop door. {s>t 105?}
- Is the empty number perhaps Babu's? The database can't know. {no t}
- So it leaves out every garment, and gives no error. {no a}
@decide Who has no message yet? | 📋
- Now you. One empty field spoils the list. What do you do?
A Delete the paper's row = But that row is right, and soon there's another one. C is better: ask for each garment if there's no message.
B Run it again tomorrow = You get the same empty list, and the street is closed. C is better: ask for each garment if there's no message.
C* Ask: is there no such message? = Good choice! Now an empty number does no harm. It's simply never found.
@bars Garments still in the shop | All = 4 = 4 | With a message = 2 = 2 | +Without one = 2 = 2
- Two have a message. So the empty list couldn't be right. {hot 2}
- Now two and two make four. {show 3} {rule No rows? | Then count the whole.}
@scene station | Babu, customer ; Pankaj, runs the shop
- Ten past seven. The suit is here before the train. {sign 👔 It fits}
Babu: And this message, did you send it to me? {look babu}
Pankaj: No. This time, we carried it! {hop pankaj}
@lesson 🪑 | Not in, with an empty field? | Ask: is there no such row? | Nobody? Then check
r: An empty chair can't raise its hand, my friend.
j: So first count the chairs.
p: My brother came at ten. There was no rice left! {hop thing}
- On the page, you find out who else was missing.
`);
