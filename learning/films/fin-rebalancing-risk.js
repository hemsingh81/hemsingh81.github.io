LabFilm.kit("fin-rebalancing-risk", `
# fin-rebalancing-risk | 🚿 | Everybody showers / at seven
@title 🏢 🚿 💧
- At seven, the whole building takes a shower. And from every tap come three drops. {hop 3}
@time Before ➖ Flat | +09:30 📉 One minute | +10:15 ➖ Flat again
- Monday morning. The price of a share runs flat. {hot 1}
- Then comes one red bar, like a cliff. {show 2} {shake 2}
- Forty-five minutes later, it's almost as if nothing happened. {show 3}
@scene office | Vikram, trading tech ; Anita, asset management
- Tuesday, eleven o'clock. Vikram puts his coffee down. {table ☕📉}
Anita: What happened to the market there?
Vikram: That's not the market. {look vikram}
Vikram: That's us. We're the cliff. {dark}
@map a 👥 Accounts > b 📈 Market ; +c 👛 Deposits > b
- Every customer has a promised mix. The rule said: put it right, everybody at 09:30. {hot a}
- So 141,000 accounts sold the same thing in one minute. {a>b sell!} {no b}
- And 41,000 of our own accounts were buying it! {show c} {c>b buy!}
@stall
p: In my building, everybody showers at seven. Nobody does anything wrong. {table 🚿💧}
j: Then you need a bigger pipe!
p: Or a neighbour who gets up at five.
@decide Many accounts must sell | 🚿
- Now you. Tomorrow, many accounts must sell again. How do you do it?
A* Swap inside, then small pieces = Good choice! Your own buyers and sellers meet first. The rest goes out slowly.
B All together, but at noon = Then the cliff is at noon. A is better: swap first, then small pieces.
C Nobody sells any more = Then the promised mix is soon gone. A is better: swap first, then small pieces.
@scene office | Vikram, trading tech ; Anita, asset management
- Another Monday, 09:30. The line stays flat. {sign 09:30, and quiet}
Anita: And we don't sell anything?
Vikram: From ten, in small pieces. It takes until the afternoon. {table 🧩🧩🧩}
Anita: And if the price falls while we wait?
Vikram: Then that's the price of slow. {rule Only who needs it, | and never all at once.}
@lesson 🚿 | Only who needs it. | Swap first, then small pieces. | Not everybody at seven!
r: Move only the accounts that really need it.
j: Swap inside first, then go out in small pieces.
p: I shower at five now. Lots of water, but I'm very tired! {hop thing}
- On the page, you turn one account's drift into three orders.
`);
