LabFilm.kit("services-interview-junior", `
# services-interview-junior | 📰 | Yesterday's newspaper, / today's purse
@title 📰 👛
- Yesterday's newspaper is still nice to read. But can you pay with yesterday's money? {hop 2}
@stall
r: A good question for a junior interview: may data be a little old? {sign May data be old?}
j: No! Data must be right, everywhere, all the time.
r: Then every copy waits for all the others. That's slow. {sign 🐌 Everybody waits}
p: I read old newspapers happily. But my purse, I count today. {table 📰👛}
@map c 🍛 Menu > k 📋 Copy > a 📱 App
- The app doesn't read the main menu data. It reads a copy, because that's fast.
- A restaurant changes a price. The app still shows the old one. {hot c} {k>a old price}
- A moment later, the copy gets the news. {c>k new price} {ok k}
- Now both are the same again. {k>a new price} {ok a}
- The copies agree, only a little later. This is called eventual consistency. {sign Eventual consistency}
@compare 📰 May be old | 👛 Must be right
- So ask one question. Does a short delay do harm here?
- Menus, ratings, the rider on the map: no harm. {left Menus and ratings} {left Rider on the map}
- The price you pay, or the money in a wallet: that does harm. {right Price at checkout} {right Money in a wallet}
- So here's the rule. {rule Old data is fine to read, | but not to decide.}
@decide The app shows an old price. She taps order | 🛒
- Now you. The app shows an old price, and a customer taps order. What should the system do?
A Take the price on the screen = It's quick, but it may be wrong. B is better: ask the main data.
B* Ask the main data again = Good choice! When money moves, check the price where it's always right.
C Make all copies wait = Then the whole app gets slow, for one order. B is better: check only this price.
@place | 💬 Short answer | +🍛 Example | +⚖️ The price
- In the interview, start with a short answer. {hot 1}
- Then give an example, like the menu. {cool 1} {show 2}
- Then say what it costs. For a moment, somebody sees an old value. {show 3}
@lesson 📰 | Copies may be a little late. | Check again when it counts. | Count your purse today
r: Copies may be a little late, if it does no harm.
j: But when money moves, check again.
p: Good. The newspaper is from yesterday, but you pay me today! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
