LabFilm.kit("dp-saga", `
# dp-saga | 💍 | First the tattoo, / then: marry me?
@title 💪 💍 💔
- Her name is on his arm already. Now he asks her. She says no. {hop 3}
@scene desk | Mary, buying manager ; Divya, head of product
- Tuesday morning. Mary is on the phone. {sign 📞 Where's my order?}
Mary: You took our money yesterday. The order still says "Processing". {look mary}
Mary: And 140 stores can't buy one single tin today! {sign 🏪 140 stores can't buy}
@time 08:46 🪣 Last tins | +08:47 💳 Money taken | +3 sec later 📭 No paint
- Monday. Another buyer gets the last tins of one paint. {hot 1}
- A minute later, Mary's card pays. {show 2} {hot 2}
- Three seconds after that: not enough paint. {show 3} {no 3}
- That message goes out. And nobody is listening. {shake 3}
@scene office | Rohan, junior developer ; Amit, lead developer ; Vikram, CTO
Rohan: Sorry if this is basic. Who decides that an order has failed? {look rohan}
- Four services. Each one looks at the next. {dark}
Amit: None of them. {dark off}
@stall
p: The flowers, he can give to his mother. The tattoo stays. {table 🌹💪}
@map a 💳 Hold money > b 📦 Keep goods > c 🪙 Take money
- So they build a saga: a chain of small steps. Each early step has a way back. {a>b} {hot a}
- No paint? Then the money is set free again. {no b} {b>a let go}
- Taking the money comes late. After that, they only go forward. {hot c} {rule First what can go back. | Then what can't.}
@decide The paint may be short | 🪙
- Now you. When do you take Mary's money?
A First, to be safe = Then it's gone, and the paint may be missing. C is better: take it late.
B Together with the goods = One can still fail alone. C is better: take it late.
C* When the paint is kept = Good choice! Until then, you only hold it, and that's easy to undo.
@scene desk | Mary, buying manager ; Divya, head of product
Mary: No paint this time. But no money gone, and my stores can buy. {sign ✅ Credit is free}
Divya: And you knew it at once. {hop divya}
@lesson 💍 | First the steps with a way back. | What can't go back comes late. | First ask her!
r: First come the steps with a way back.
j: And what can't go back comes late.
p: First the question. Then the tattoo! {hop thing}
- On the page, one small loop sends 1,412 messages in six minutes.
`);
