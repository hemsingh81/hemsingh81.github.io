LabFilm.kit("services-interview-junior", `
# services-interview-junior | 📰 | Yesterday's newspaper, / today's purse
@title 📰 👛
- Yesterday's newspaper is still nice to read. But can you pay with yesterday's money? {hop 2}
@scene desk | Anita, Head of Engineering ; Neha, junior developer
Anita: First question. May data be a little old? {sign May data be old?}
- One second. Two seconds. You can hear the clock. {look neha}
Neha: No! Data must be right. Always, and everywhere.
Anita: Always? Then every guest waits for the main database. {sign 🐌 Everybody waits}
- Neha knows that something is missing. But what? {dark}
@map o 🍛 Menu > c 📋 Copy > a 📱 App
- The app doesn't read the main menu. It reads a copy, and that's fast. {c>a menu}
- Now the restaurant changes a price. For a moment, the copy is old. {hot o} {no c}
- Then the news arrives, and both are the same again. {o>c new price} {ok c}
@stall
p: I read an old newspaper happily. But my purse, I count today. {table 📰👛}
j: So one question is enough. Does a short delay hurt anybody?
@decide The app shows an old price. She taps order | 🛒
- Now you. The price in the app is old, and Geeta taps order. What should happen?
A Take the price on the screen = It's quick, but it may be wrong. B is better: ask the main menu.
B* Ask the main menu again = Good choice! When somebody pays, look where the price is always right.
C Make all copies wait = Then the whole app gets slow, for one order. B is better: check only this price.
@scene desk | Anita, Head of Engineering ; Neha, junior developer
Anita: Once more. May data be a little old? {sign May data be old?}
Neha: A menu or a star, yes. Nobody gets hurt. {sign ⭐ May be old}
Neha: But the price at the checkout, never. {sign 🛒 Must be right}
- This time, the silence is a good one. {look anita}
- Anita writes one sentence. {rule Old data is fine to read, | but not to decide.}
@lesson 📰 | Give a short answer. | Then say where it's not true. | Count your purse today
r: Give a short answer, and one example.
j: Then say where it's not true. That's the strong part.
p: The newspaper is from yesterday. But please pay me today! {hop thing}
- On the page, 19 more questions wait after the silence.
`);
