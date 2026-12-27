LabFilm.kit("sql-grouping", `
# sql-grouping | 👛 | I counted my money twice. / Now I'm twice as rich!
@title 👛 👛
- One sum can close a shop. What if nobody has checked it? {hop 1}
@scene desk | Sunita, shop owner ; Neha, junior developer
- Tuesday, ten o'clock. The landlord wants a yes or a no by six. {sign ⏳ Yes or no?}
Sunita: Our little shop at the station brings in almost nothing. Must I close it? {look sunita}
Neha: That's what my list says. I made it in ten minutes.
@stall
p: I counted the money in my purse this morning. Then I counted it again this evening. {table 👛👛}
j: And what did you do with the two numbers?
p: I added them up! Tonight, dinner is on me. {sign Twice as rich!}
@map o 📄 Orders > j 🔗 Join payments > s ➕ Sum
- Many people pay in two parts. First a little, and then the rest. {hot j}
- So one order has two payments, and the join makes two rows. {o>j twice}
- The sum adds the price of the same dress two times. {no s}
- There's no error. A sum doesn't show what is inside. {hot s}
@bars Lake Road, all orders added up | On Neha's list = 30050 = 30,050 | Added up right = 15350 = 15,350
- One shop looks twice as rich as it is. {num 2x | the same dress, paid in two parts}
@decide How do you test a sum? | ➕
- Now you. You have a sum for each shop. How do you test it?
A Run the query again = You get the same wrong number again. B is better: add up all orders without the join, and compare.
B* Compare it with the total of all orders = Good choice! The parts must add up to the whole. Here they don't.
C Leave out equal prices = Two dresses can cost the same, and both count. B is better: compare with the total of all orders.
@scene desk | Sunita, shop owner ; Neha, junior developer
Neha: Now I add up the payments first, one line for each order. Then I join. {table 📋➕}
Sunita: And our little shop? Is it really so weak?
Neha: Small, yes. But look what it brings in for each hour of work! {hop neha} {rule Add up first. | Then join.}
@lesson 👛 | Get the whole total first. | The parts must fit it. | Add up first, then join
r: So count your purse once, my friend.
j: And dinner is still on you.
p: Then we'll have half a dinner each. {hop thing}
- On the page, you find out which shop wins.
`);
