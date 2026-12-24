LabFilm.kit("fin-interview-tier3", `
# fin-interview-tier3 | 🍌 | One banana, / a bill for a wedding
@title 🍌 🧾 👰
- You buy one banana. The bill wants money for a whole wedding. What do you do now? {shake 2}
@scene office night | Pankaj, operations ; Prakash, Chief Risk Officer
- 18:45. Payouts are running again, and Pankaj reaches for his jacket. {sign ✅ 18:45 Repaired}
Pankaj: The repair is done. All the balances look right.
Prakash: At two o'clock, they looked right too. {look prakash}
- And they were wrong. For three hours, for 12,400 customers. {num 12,400 | wrong balances}
Prakash: So now prove it. {dark}
@stall
p: One banana, and a wedding at the bottom! {table 🍌🧾}
j: Throw the bill away!
p: Why? The line says one banana. Only the total is wrong. {sign Line right, total wrong}
r: Like us. A new program took each fee twice, but only in the total.
@scene office | Prakash, Chief Risk Officer ; Kavita, candidate
- Today, it's an interview question. {hop kavita}
Prakash: How do you rebuild the balances?
Kavita: I load last night's backup. {sign 💾 Last night}
Kavita: No, wait. Then every real payment since midnight is gone too. {look kavita}
@map a 📒 Entries > b 🧮 Old total ; a > +c ✨ New total
- So she takes the book. Every payment is one line there, an entry. {hot a}
- She adds all the lines again, next to the old total. {show c} {a>c}
- Now she compares them, account by account. {no b} {ok c}
@decide 12,398 are explained, two are not | 🔍
- Now you. The double fee explains every account but two. What do you do?
A* Keep them open, and search = Good choice! There was an older mistake behind them. Now somebody looks for it.
B Quietly correct the two = Then nobody learns why, and the proof has a hole. A is better: keep them open.
C Two are too few = An auditor will ask about exactly those two. A is better: keep them open.
@scene office night | Seema, CFO ; Pankaj, operations
Pankaj: The lines are sealed. Nobody has changed one. {sign 🔒 Lines unchanged}
Seema: And our total matches the bank's own paper. {sign Our total = bank's total}
- She takes off the payments that are still on the way. Then she signs. {rule Add the lines again. | Let another paper agree.}
@lesson 🍌 | The lines are the truth. | Add again, explain every gap. | One banana, one price
r: The balance is only a total. The lines are the truth.
j: Add them again, and explain every single gap.
p: I paid for my banana. But I'd still like to see that wedding! {hop thing}
- On the page, Prakash asks the harder one: what if the lines are wrong too?
`);
