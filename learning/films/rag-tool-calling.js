LabFilm.kit("rag-tool-calling", `
# rag-tool-calling | 🍽️ | The waiter / who never cooks
@title 🍽️ 📝
- The waiter writes down your order. But he never touches the stove. {hop 2}
@stall
r: A customer asked a bot to tidy up his reminders. The bot deleted 1,140 rows. {sign 1,140 rows gone}
r: Most of them were still needed.
j: Then we tell the bot: please, never delete anything!
p: And if a guest orders the whole kitchen? My waiter writes that down, too. {table 📝🍳}
@map u 🙋 User > m 🤖 Model > c 👨‍🍳 Your code > d 🗄️ Data
- The model is the waiter. It can't do anything itself. It only writes an order slip. {u>m tidy up} {m>c slip}
- Your code is the kitchen. It reads the slip, and decides. {hot c}
- Then the code does it, or it says no. The model gets that answer, too. {c>d yes} {c>m done}
@place | 🛂 Allowed? | 👤 Whose data? | ✋ How often?
- The kitchen asks three things. Is this allowed? {hot 1}
- Does the data belong to this customer? {hot 2}
- And did the bot ask the same thing again and again? Then the code stops it. {hot 3}
@decide The bot answers questions about a database | 🗄️
- Now you. The bot should only read. How do you make sure it can't delete?
A* A login that can only read = Good choice! Then a wrong order can't do any harm. The database itself says no.
B A clear rule in the prompt = The model can miss a rule. A is better: a login that can only read.
C Check the first word = That's what the team did. The delete came later in the text. A is better: a login that can only read.
@compare 📖 Reading | ✏️ Changing
- Reading can go quickly, after the check. {left Check, then go}
- For changes, a person says yes first. {right A person says yes}
- And doing it twice must do no harm. {right Safe to do twice}
- All this is more work, and some orders wait for a person. {rule The model suggests, | your code decides.}
@lesson 🍽️ | The model writes the order slip. | Your code checks it, then acts. | Reading is not changing
r: The model only writes the order slip.
j: My code checks it, and decides.
p: So the waiter stays out of the kitchen. My cook is happy! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
