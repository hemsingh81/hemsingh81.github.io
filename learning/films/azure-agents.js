LabFilm.kit("azure-agents", `
# azure-agents | 🔐 | The nephew / and the cash box
@title 👦 🔐
- Your nephew helps in the shop. May he open the cash box? {hop 2}
@scene home | Geeta, customer
- Geeta has a very friendly message on her phone. {table 📱}
Geeta: A replacement is on its way! How nice! {sign 💌 It's on its way!}
- A week later, she runs to the door. It's only the neighbour. {sign 🚪 One week later}
Geeta: And your page says, there's no such order? {sign 📦 No such order}
- Nobody ever sent a parcel. {dark}
@scene desk | Kavya, support lead ; Arjun, builds the copilot
Kavya: Who promised her that?
Arjun: Our bot. It can write. But it can't send anything. {look arjun}
Kavya: Then give it all the buttons! {sign 🔘🔘🔘 All the buttons?}
@stall
p: My nephew counts the money. But he asks me before he gives any back. {table 👦🔐}
@map a 🤖 Model > b 💻 Your code > c 📋 Orders
- A model that can use tools is called an agent. {sign Model + tools = agent}
- But it can only ask for a tool. {a>b please look}
- Your code decides, and then does the work. {b>c look} {ok c}
@decide The agent wants to send a new machine | 📦
- Now you. The agent found Geeta's order. Now it wants to send a replacement. What do you do?
A Let it send at once = It's fast, but every mistake is a real parcel. B is better: a person says yes first.
B* Ask a person first = Good choice! The agent prepares everything. A person looks at it and clicks.
C Take its tools away = Then it can only write nice letters again. B is better: a person says yes first.
@scene home | Geeta, customer
- This time, Pankaj reads the card. It takes him a minute. Then he clicks yes. {sign ✅ Pankaj says yes}
Geeta: Now there's a number in the message. And it's real! {table 📱🔢}
- And then, somebody rings. {table 📦} {hop geeta}
- Only now it was true. {rule The model asks, | a person says yes.}
@lesson 🔐 | It may look and prepare. | A person says yes to real changes. | He may count, but he must ask
r: An agent may look things up, and prepare.
j: And when something really changes, a person says yes.
p: My nephew may count. For the rest, he asks me! {hop thing}
- On the page, the card waits three hours, because Pankaj is at lunch.
`);
