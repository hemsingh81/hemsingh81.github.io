LabFilm.kit("fin-payments", `
# fin-payments | 👦 | The boy with the money / isn't back yet
@title 👦 👛 🥛
- You send a boy to the milkman with the money. He isn't back. Do you send a second boy? {hop 1}
@scene desk | Pankaj, operations
- Monday, ten past eight. Pankaj still has his coat on. {sign Monday, 08:10}
- The screen on the wall turns red. {alarm}
Pankaj: All in capital letters: you took my rent money twice. {sign MY RENT MONEY TWICE}
Pankaj: And the next one says the same. And the next. {shake pankaj}
- 1,240 tickets, and all of them say: charged twice. {num 1240 | tickets, one problem}
@map a 📱 Our app > b 🚪 Gateway > c 🏦 Her bank
- On Friday evening, our app asked for the money. {a>b take 100} {b>c take 100}
- No answer came. So the app asked again. {a>b take 100} {b>c take 100} {sign ⏳ No answer}
- But the first one had worked. {no c} {sign Paid, and paid again}
@bars Seconds on Friday evening | We waited = 10 = 10 | +The answer took = 11 = 11
- We waited 10 seconds, and then we thought: it failed. {hot 1}
- The answer took 11. {show 2} {sign One second too late}
@decide You asked, and nobody answers | ⏳
- Now you. You sent a payment, and there's only silence. What do you do?
A* Ask about the same payment = Good choice! If it worked, you get the old answer. Nobody pays twice.
B Send a new payment = Perhaps the first one worked. A is better: ask about the same one.
C Say that it failed = Then the customer tries again, and may pay twice. A is better: ask first.
@stall
p: So I ask the milkman: was my boy already here? {table 🥛👛}
r: Yes. And every payment has a key, so he knows which boy you mean. {sign 🔑 One payment, one key}
@scene desk | Amit, developer ; Pankaj, operations
- Another evening, and the gateway is slow again. {sign ⏳ Slow again}
Amit: These payments now say: unknown. We're asking. {table ❓❓❓}
Pankaj: Unknown? No customer likes that word.
Amit: No. But nobody pays the rent twice. {rule Silence is not a no. | Ask again with the same key.}
@lesson 👦 | Silence is not a no. | One payment, one key. | First ask the milkman
r: Silence doesn't mean that it failed.
j: Ask again, with the same key.
p: The boy was at the cricket ground. But the milk was paid! {hop thing}
- On the page, 100 dollars leave, and 97.30 arrive. You'll see who keeps the rest.
`);
