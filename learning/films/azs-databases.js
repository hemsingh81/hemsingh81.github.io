LabFilm.kit("azs-databases", `
# azs-databases | 🧺 | Soup / in a basket
@title 🍲 🧺
- A basket is good, and soup is good. But not together. {shake 2}
@bars Seconds for one order | At first = 1 = 1 second | +Then = 3 = 3 seconds | +Now = 8 = 8 seconds
- Saturday, 10:12. A big sale. One order takes one second. {hot 1}
- Then it takes three. {show 2}
- Then eight. {show 3} {hot 3}
@scene office | Ashok, cost analyst ; Amit, developer ; Ritu, platform lead
Ashok: The income goes up. And the waiting time goes up too. {sign 📈⏳ Two lines go up}
Amit: The database says one hundred percent. {num 100% | full}
Ritu: One hundred percent of what?
- Nobody knows. It's one number for everything. {dark}
Amit: Shall I make it bigger? {dark off}
Ritu: That cuts every connection. And people are paying right now. {sign ✋ Nobody presses the button}
@stall
j: They need one huge database for everything!
p: I carry apples in a basket. Do I carry soup in it too? {table 🍎🧺🍲}
@decide 2,000 product pages in a second | 📖
- Now you. The next sale. Buyers ask for 2,000 product pages every second. Who answers them all?
A The orders database = It can answer. But then the orders wait again. B is better: a fast copy.
B* A cache, with fast copies = Good choice! Then only about 100 of them reach the orders database.
C A cache, for pages and orders = Fast, but a cache can forget. B is better: only copies go there.
@map a 🛒 Shop > b ⚡ Cache ; a > c 🗄️ Orders
- A cache is a basket, quick and light. Good for copies of pages. {a>b page?} {hot b}
- An order is soup. It needs a pot: a database with linked tables. {a>c order} {hot c}
- One day, the cache is empty. No order is lost. {no b} {ok c}
- So ask this first. {rule What you can't lose, | goes into the pot.}
@scene office | Ashok, cost analyst ; Ritu, platform lead
Ashok: And if a price in the cache is old? {sign 🏷️ Old price?}
Ritu: For five minutes, maybe. But at the checkout, we ask the pot. {sign 🍲 The pot knows the price}
@lesson 🧺 | Ask what the data needs. | A cache holds only copies. | No soup in the basket
r: Don't ask for the best database. Ask what this data needs.
p: Apples in the basket, soup in the pot! {hop thing}
- And what was full at one hundred percent? The page tells you.
`);
