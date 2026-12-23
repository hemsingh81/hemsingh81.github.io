LabFilm.kit("fin-rebalancing-risk", `
# fin-rebalancing-risk | 🚿 | Everybody showers / at seven
@title 🏢 🚿 💧
- At seven, the whole building takes a shower. And from every tap come three drops. {hop 3}
@stall
r: We look after the savings of many people. Each one has a promised mix. {sign 🥧 Shares, bonds, cash}
r: The mix moves a little every day. So once in three months we put it right.
j: All on the same day? That's nice and tidy!
r: At half past nine, 141,000 accounts sold the same thing. {sign 141,000 sell at 9:30}
p: And the price fell, like the water in my building! {table 🚿📉}
@map a 👥 Accounts > b 📈 Market ; a > +c 🔁 Swap inside
- All sell in one minute, and the price falls. We did that to ourselves. {a>b sell!} {no b}
- In the same minute, 41,000 other accounts of ours were buying it. {sign 41,000 were buying it!}
- So first swap inside the house. This is called netting. {show c} {a>c swap} {ok c}
@decide Many accounts must sell | 🚿
- Now you. The swap is done, and a big rest must still be sold. How?
A All at once, then it's done = The price falls again, and your customers lose. C is better: small pieces.
B Never sell at all = Then the promised mix is soon gone. C is better: small pieces.
C* Small pieces, over the day = Good choice! The market hardly feels it, and the price stays calm.
@place 1 | 📏 Too far off? | +🔁 Swap inside | +🧩 Small pieces
- Now we look every day. Only accounts that are too far off do something. {hop 1}
- They swap inside the house first. {show 2}
- The rest goes out in small pieces, at mixed times. {show 3} {rule Only who needs it, | and never all at once.}
@compare 🚿 All at seven | 🧩 Bit by bit
- All together is simple, but the price falls for everybody. {left Simple} {left The price falls}
- Bit by bit is calmer. But it takes the whole day, and somebody must watch it. {right A calm price} {right Takes the whole day}
@lesson 🚿 | Only who needs it. | Swap first, then small pieces. | Not everybody at seven!
r: Move only the accounts that really need it.
j: Swap inside first, then go out in small pieces.
p: I shower at five now. Lots of water, but I'm very tired! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
