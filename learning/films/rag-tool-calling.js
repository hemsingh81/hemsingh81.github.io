LabFilm.kit("rag-tool-calling", `
# rag-tool-calling | 🍽️ | The waiter / who never cooks
@title 🍽️ 📝
- A waiter writes down every order. But he never touches the stove. {hop 2}
@scene office | Nikhil, AI engineer ; Shweta, security lead
- Monday. A customer writes to the bot: please tidy up my reminders. {sign 🧹 Please tidy up!}
Nikhil: And the bot is polite. It tidies up. {hop nikhil}
- Wednesday. An important reminder doesn't come. {sign 🔔 No reminder}
Shweta: How many are gone? {look shweta}
Nikhil: 1,140. Most of them were still needed. {dark} {num 1,140 | reminders gone}
@map u 🙋 User > m 🤖 Model > c 👨‍🍳 Your code > d 🗄️ Data
- But the model deleted nothing. It can't. It only wrote an order slip. {u>m tidy up} {m>c slip}
- Our code read the slip, and cooked it. {hot c} {c>d delete}
- There was a check, but only of the first word. The delete came later. {no c}
@stall
p: If a guest orders my whole kitchen, the waiter writes that down too. {table 📝🍳}
r: So the kitchen must ask. Is this allowed? And whose data is it? {sign The kitchen asks}
@decide The bot should read, and never delete | 🗄️
- Now you. The bot answers questions about the data. How do you make sure that it can't delete?
A* A login that can only read = Good choice! Now a wrong order does no harm. The database itself says no.
B A strict rule in the prompt = The model can miss a rule. A is better: with a read-only login, it can't delete.
C Check more words = There's always one more trick with words. A is better: a login that can only read.
@compare 📖 Reading | ✏️ Changing
- Reading goes fast, after the check. {left Check, then go}
- A change waits. First the bot shows what will go. {right Show it first} {right A person says yes}
@scene office | Nikhil, AI engineer ; Shweta, security lead
- And again: please tidy up. {sign 🧹 Please tidy up!}
Nikhil: Now it shows a list, and waits for a yes. That's slow. {table 📋}
Shweta: When it deletes, I like slow. {rule The model asks. | Your code decides.}
@lesson 🍽️ | The model writes an order slip. | Your code checks it, then acts. | Reading is not changing
r: The model only writes the slip.
j: My code reads it, and my code can say no.
p: And my waiter stays away from the stove. The soup is safe! {hop thing}
- On the page, it's Tuesday. The bot asks the same thing 41 times.
`);
