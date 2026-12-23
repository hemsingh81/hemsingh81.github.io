LabFilm.kit("agentic-interview-tier1", `
# agentic-interview-tier1 | 🎂 | Please don't / eat the cake
@title 🎂 👀
- On the cake there's a note: please don't eat me. And the children are alone at home. {hop 1}
@stall
r: In the interview they ask about AI agents. And always: what stops it when it goes wrong? {sign What stops it?}
j: I'll write: please don't delete any files. In big letters! {sign PLEASE DON'T DELETE}
r: It reads that. And most of the time, it does it. {sign Most of the time}
p: My sweets have a note, too: please don't take. Every evening, two are gone! {table 🍬📝}
@map m 🧠 Model > p 🛂 Program > f 📁 Files
- The AI model touches nothing itself. It only asks: may I? {m>p may I?}
- A program looks at the rules, and then does it. {hot p} {p>f change}
- The result goes back, and the model plans the next step. {p>m result} {ok m}
- Round after round. That's an agent. {sign Ask, do, look, again}
@place | ✅ Allowed | ✋ Ask first | ⛔ Blocked
- The rules have three answers. Some things are allowed. {ok 1}
- For others, it must ask you first. {hot 2}
- And some are blocked, whatever the model wants. {no 3}
@decide It must never delete your files | 🗑️
- Now you. The agent must never delete your files. What do you do?
A Write it in big letters = It's still only a note. B is better: a rule that blocks.
B* Block it with a rule = Good choice! Now it can't, even if it wants to.
C Watch it all day = Then you could do the work yourself. B is better: a rule that blocks.
@compare 📝 A note | 🔒 A lock
- A note is good for habits and advice. {left Good for advice} {left Can be ignored}
- A lock is for things that must never happen. {right Never means never}
- And for big steps, a person holds the key. {right A person has the key} {rule A note asks, | a lock decides.}
@lesson 🎂 | An agent acts, looks, acts again. | A request can be ignored. | Lock up the cake
r: An agent acts, looks, and acts again.
j: And a request isn't a lock.
p: So the cake is in the cupboard. And the key is in my pocket! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
