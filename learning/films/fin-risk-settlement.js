LabFilm.kit("fin-risk-settlement", `
# fin-risk-settlement | 🧅 | Buy onions / at any price!
@title 🧅 🛒 😱
- Phoolchand sends his nephew to the market: buy onions, at any price! That was a mistake. {hop 2}
@stall
p: He came back with a full truck. And I only wanted a bag! {table 🧅🚚}
r: The same thing happened to us. Somebody wanted 1,000 shares. {sign 📝 1,000 shares}
r: But a switch on the screen still said: thousands. {sign 😱 1,000,000 shares}
j: And no computer asked: are you sure?
@map a 🧑‍💻 Trader > b 🖥️ Our system > c 🏛️ Market
- The order went through our system without a stop. {a>b 1,000,000} {b>c 1,000,000}
- And in the market, a trade is a promise. You can't take it back. {no b} {hot c} {sign Done is done}
- So the check must stand before the door, not behind it. {cool c} {hot b} {sign 🚧 Check before the door}
@decide The next order comes | 📝
- Now you. How do you protect the next order?
A Tell people to be careful = Everybody is tired one day. B is better: limits before the door.
B* Limits before the order leaves = Good choice! A wrong order stops here, and nothing has happened yet.
C Look at it in the evening = By then everything is bought. B is better: limits before the door.
@place 1 | 🛑 Stop button | +⚖️ Most pieces | +🏷️ Worst price
- First there is one button that stops everything. {hop 1}
- Then a limit: how many pieces at most? {show 2} {bubble 2 Too many!}
- And how much may one cost at most? {show 3}
- These checks cost a tiny bit of time, for every order. {rule Say how many and how much, | before the order leaves.}
@compare 🚧 Too tight | 🕳️ Too wide
- If the limits are too tight, good orders are stopped too. {left Good orders stop} {left People get angry}
- If they're too wide, they stop nothing. Our old limit was too wide. {right Nothing is stopped} {right Our old limit}
@lesson 🧅 | Done is done. | Limits before the door. | Never "at any price"
r: You can't take back a trade that is done.
j: So say how many and how much, before it leaves.
p: Would you like some onions? I have them until next summer! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
