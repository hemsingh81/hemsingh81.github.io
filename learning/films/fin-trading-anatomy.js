LabFilm.kit("fin-trading-anatomy", `
# fin-trading-anatomy | 🏔️ | The echo / orders a soup too
@title 🏔️ 🗣️ 🍲
- In a mountain hut, somebody shouts: one soup, please! And the mountain shouts it too. {hop 1}
@scene control | Vikram, trading technology ; Kavita, architect
- 09:40. The second day of trading. {sign 🟢🟢🟢🟢 All green}
Vikram: Boring is good. Boring is what we built. {table ☕}
Kavita: Then why don't you drink your coffee? {look vikram}
@time 09:40 🟢 All green | +10:14 🔄 Restart | +10:19 🛑 Stop
- At 10:14, one small part starts again. It has forgotten the whole morning. {show 2}
- Five minutes later, everything is stopped. What happened in between? {show 3} {hot 3}
@map a 🏢 Client > b 🚪 Our door > c 📒 Orders
- That small part asked, very politely: please send me everything again. {b>a all again?}
- And 46 old orders came back. {a>b 46 orders} {sign 📨 46 old orders}
- Each one said: you may already have this. But our program didn't look. {b>c buy!} {hot c}
@scene control | Vikram, trading technology ; Kavita, architect
Vikram: Who is buying all this? {alarm}
Kavita: Nobody. That's this morning, a second time. {num 31 | orders done twice}
- Vikram presses the big button. Everything stops. {alarm off} {dark}
@stall
p: The cook heard the echo too. He made two soups! {table 🍲🍲}
j: So he must stop listening?
@decide An order comes a second time | 📨
- Now you. Perhaps it's an echo, perhaps it's new. What does the system do?
A* Look up its number = Good choice! The number is already in the book, so nothing is done twice.
B Do it, an order is an order = Then the client has everything twice. A is better: look up the number.
C Never ask for anything again = Then a lost order stays lost. A is better: look up the number.
@scene control | Vikram, trading technology ; Kavita, architect
- Another restart. The old orders come again. {table ☕} {sign 📨 46 old orders}
Vikram: I know you. And you. And you. {sign 🔢 46 known, 0 done twice}
Kavita: So we keep every number, even through a restart?
- That's the price. Vikram picks up his cup. {rule Hear it twice, | but do it only once.}
@lesson 🏔️ | Messages can come twice. | Look at the number first. | One soup for the echo
r: A message can come twice. Look at its number first.
p: And the echo never pays. I know that kind of customer! {hop thing}
- At 09:42, a price stopped and still said: Live. That one waits on the page.
`);
