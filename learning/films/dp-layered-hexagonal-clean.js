LabFilm.kit("dp-layered-hexagonal-clean", `
# dp-layered-hexagonal-clean | 🔌 | The lamp / with a plug
@title 💡 🔌
- You move to a new house. Do you need a new lamp? {hop 2}
@stall
r: At NexusCommerce, a payment company changed a few names in its code. {sign 💳 New names}
r: Our team had to change 40 files. {sign 💳 New names, 40 files}
j: Then we should never use code from other companies!
p: My lamp isn't built into the wall. It has a plug. {table 💡🔌}
@map a 🖥️ Screen > b 📐 Rules > c 🗄️ Database
- The oldest style is layers. Each one uses the layer below. {a>b price?} {b>c read}
- It's simple. But the business rules lean on the database. {hot b c}
- To test one discount, they needed a whole database. {num 11 | minutes for one test}
@map a 💳 Payment > b 🔌 Adapter > c 📐 Rules ; d 🗄️ Database > e 🔌 Adapter > c
- Now turn it around. The rules sit in the middle. {hot c}
- They only say what they need. Such an opening is called a port. {sign Port: "I need a payment"}
- An adapter is the plug. It connects the outside world. {cool c} {hot b e}
- New names at the payment company? Now only three files change. {shake a} {num 3 | files instead of 40}
- The details follow the rules, not the other way. {rule The details follow the rules, | not the other way.}
@decide A page that only saves a note | 📝
- Now you. An office page only saves a short note. It has no rules. How do you build it?
A With ports and adapters everywhere = That's many files for one small note. C is better: simple layers.
B Without any order = Small pages grow, and then nobody finds anything. C is better: simple layers.
C* With simple layers = Good choice! There are no rules to protect, so simple is enough.
@compare 🔌 With ports | 🧱 Simple layers
- One system can use both. Choose on purpose, and write it down.
- Ports are for rich rules that change often. They cost extra code. {left Rules that change often} {left More code to write}
- Layers are for simple pages. {right Simple pages} {right Quick to build}
@lesson 🔌 | Rules in the middle. | Plugs at the edge. | A candle needs no plug
r: Put the rules in the middle, and plugs at the edge.
j: And keep simple parts simple.
p: A lamp needs a plug. My candle doesn't! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
