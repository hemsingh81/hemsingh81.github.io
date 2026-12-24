LabFilm.kit("fin-risk-settlement", `
# fin-risk-settlement | 🧅 | Buy onions / at any price!
@title 🧅 🛒 😱
- Gopal sends his nephew to the market: buy onions, at any price! {hop 2}
@scene control | Sandeep, desk head ; Rohan, junior trader
Sandeep: 94,000 shares. 99,000. Stop it! {sign 📈 99,000 shares} {alarm}
Rohan: I'm trying! There's no button for all of it.
- The price has jumped. And who else is buying this share? {alarm off} {dark}
@scene home | Geeta, school teacher
- Six minutes earlier, a teacher taps Buy, "at market". {table 📱} {sign 👆 Buy at market}
Geeta: 190 shares, 50 dollars each. I have 10,000. That's enough.
- Then trading stops for 5 minutes. The app thinks that her order is finished. {sign ⏸️ 5 minutes}
- Your money is free, it says. So she spends it. {sign ✅ Your money is free}
- And then the last 130 shares arrive, at the new price. {num −7,490.20 | dollars in her account}
Geeta: How can I have less than nothing? {clear} {look geeta}
@stall
p: My nephew came back with a full truck! {table 🧅🚚}
j: But he only did what you said.
p: Yes. The mistake was in my sentence.
@decide The next tap on Buy | 👆
- Now you. The next customer taps Buy, "at market". How do you protect them?
A Hold back a bit more money = How much more? The price jumped by 18%. B is better: write a highest price on the order.
B* Set a highest price = Good choice! Now you know the worst case, before the order leaves.
C Tell people to be careful = She was careful. She counted first. B is better: write a highest price on the order.
@bars One share, in dollars | On her phone = 50.02 = 50.02 | +Her highest = 52.52 = 52.52 | +After the jump = 58.40 = 58.40
- The phone says 50.02. That's a hope, not a promise. {hot 1}
- So the order carries a highest price, and the app holds back that much. {show 2}
- At 58.40, the order simply waits. And her money waits with it. {show 3} {rule No order leaves | without a worst price.}
@scene home | Geeta, school teacher
- Another day, another jump. {table 📱} {sign ⏳ Waiting at 52.52}
Geeta: So I get no shares today? What a pity. {look geeta}
Geeta: But nobody owes anybody anything. Good night! {hop geeta}
@lesson 🧅 | Done is done. | A worst price on every order. | Never "at any price"
r: You can't take back a trade that is done.
j: So write down the worst price, before the order leaves.
p: Onions, anybody? I have them until next summer! {hop thing}
- On the page, this Thursday goes on until nine in the evening, and you're still needed.
`);
