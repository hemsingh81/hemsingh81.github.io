LabFilm.kit("dp-layered-hexagonal-clean", `
# dp-layered-hexagonal-clean | 🔌 | The lamp / with a plug
@title 💡 🔌 🏠
- You move house. Do you leave your best lamp in the wall? {hop 1}
@stall
p: I pull the plug, and my lamp comes with me. {table 💡🔌}
r: In our code, the lamp was built into the wall. {sign 💡 No plug}
@scene harbour | Geeta, paint supplier
- Friday afternoon. Geeta reads her sales report, twice. {sign 📄 3,400 tins sold}
Geeta: That's under my lowest price. On every tin! {shake geeta}
- She sold 3,400 tins, and lost money on each one. {dark}
@scene office | Seema, CFO ; Amit, lead developer
Seema: Three weeks of work for a 4% discount. And now a refund. Why? {sign 4% off, 3 weeks}
Amit: The discount came after the check for Geeta's lowest price. {hop amit}
Amit: And to test that, I need a whole database. It takes 11 minutes. {sign One test: 11 minutes}
Seema: So nobody tests it often. {look seema}
@map a 🗄️ Database > b 🔌 Adapter > c 📐 Rules ; d 💳 PayRail > e 🔌 Adapter > c
- Now they turn it around. The price rules sit in the middle. {hot c}
- They only say what they need. That's called a port. {cool c} {sign Port: "Is it paid?"}
- An adapter is the plug between a port and the outside. {hot b e}
- For a test, Amit pulls the plug. No database at all. {cut a>b} {num 1 | second for a test}
@decide A page that only saves an address | 📝
- Now you. This office page has no rules. How do you build it?
A* With simple layers = Good choice! There's nothing to protect, so simple is enough.
B With ports for everything = Then one small change can touch 11 files. A is better: simple layers.
C Without any order = It's quick, until the page grows. A is better: simple layers.
@bars PayRail changes some names | No plug = 40 = 40 files | +Plug = 3 = 3 files
- PayRail, the payment company, changes some names. That once meant 40 files. {hot 1}
- With a plug, it's three. {show 2} {hot 2}
- Because the rules don't know PayRail. {rule The details follow the rules, | not the other way.}
@lesson 🔌 | Rules in the middle. | Plugs at the edge. | A candle needs no plug
r: Put the rules in the middle, and the plugs at the edge.
j: And a simple page stays simple.
p: Like my candle. No plug, and it works! {hop thing}
- On the page, the old and the new price differ by one penny. Find out why.
`);
