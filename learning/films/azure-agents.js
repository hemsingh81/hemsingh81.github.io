LabFilm.kit("azure-agents", `
# azure-agents | 💰 | The nephew / and the cash box
@title 👦 💰
- Your nephew helps in the shop. May he open the cash box? {hop 2}
@stall
r: A helper program wrote to Geeta: a replacement is on its way! {sign A replacement is on its way!}
r: She waited a week. There was no such order. {sign 📦 No such order}
j: So give it all the buttons. Then it can really send one!
p: My nephew counts the money. But he asks me before he gives any back. {table 👦💰}
@map a 🤖 Model > b 💻 Your code > c 📋 Orders
- A model can't do anything alone. It can only ask for a tool.
- A tool is a function, a small job in your code. {a>b please check}
- Your code decides, and then runs it. {hot b} {b>c check} {ok c}
- A model that uses tools like this is called an agent. {sign Model + tools = agent}
@place 1 | 👀 Look | +✍️ Prepare | +🙋 Person says yes
- Looking up an order changes nothing. The agent may do it alone. {ok 1}
- For a replacement, it only writes a draft. {show 2}
- Then a person reads it, and says yes or no. {show 3}
- And who the customer is comes from the login. {rule The model asks, | your code decides.}
@decide The agent wants to send a replacement | 📦
- Now you. The agent found the order, and it wants to send a new machine. What do you do?
A Let it send at once = It's fast, but a mistake would be real at once. B is better: a person approves first.
B* Ask a person first = Good choice! The agent prepares everything. A person needs only one look and one click.
C Take away all its tools = Then it can only talk again, like on the first day. B is better: a person approves.
@compare 👍 You get | 🧾 You pay
- Now a kind answer is also a true one. {left Real help}
- But a person must look, and that takes time. {right A person's time}
- And you test the way it took, not only the answer. {right More tests}
@lesson 💰 | Give an agent little freedom. | A person approves real changes. | He may count, but he must ask
r: Give an agent only the freedom that the job needs.
j: And when it changes something real, a person says yes.
p: My nephew may count the money. For the rest, he asks me! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
