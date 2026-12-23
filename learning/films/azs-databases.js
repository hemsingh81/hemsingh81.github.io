LabFilm.kit("azs-databases", `
# azs-databases | 🧺 | Soup / in a basket
@title 🍲 🧺
- A basket is good, and soup is good. But not together. {shake 2}
@stall
r: In the big spring sale at HorizonCloud, each order took more than 8 seconds, for 40 minutes. {sign 🛒 8 seconds per order}
r: Then came the next question. Which database do we take for each new product? {sign Which database?}
j: One big, modern database for everything!
p: I carry apples in a basket. Should I carry soup in it too? {table 🍎🧺🍲}
@place | 🔗 Linked rows | +📄 Documents | +⚡ Quick copies
- So look at the data first. An order belongs to a customer and a payment. {hot 1}
- Such linked rows go into a relational database, made of tables. Azure SQL, or PostgreSQL. {big 1}
- Huge numbers of documents, in many regions, suit Cosmos DB. {cool 1} {show 2}
- And values that you can build again go into a cache, a fast short memory. {show 3}
@map a 🛒 Shop > b ⚡ Cache ; a > c 🗄️ Orders
- In a shop, they work together. A price that many people read comes from the cache. {a>b price?}
- The order itself goes to the relational database. {a>c order} {hot c}
- If the cache is empty, nothing is lost. You fill it again. {no b} {ok c}
- The shape decides. {rule First the shape of the data, | then the database.}
@decide Orders, customers and payments | 🛒
- Now you. A new shop must save orders, with customers and payments. They must always fit together. Where do they go?
A Only in the cache = It's fast, but it can lose its content. C is better: a relational database keeps the truth.
B In Cosmos DB, for the future = It's strong for huge numbers of documents. But these are linked rows. C is better: a relational database.
C* In a relational database = Good choice! Linked rows that must change together belong there. A cache can help with reading.
@compare ✅ You gain | 🧾 You pay
- With the right shape, each database does what it's good at. {left Each does its best}
- But two databases are two things to look after. So write down why. {right More to look after} {right A written reason}
@lesson 🧺 | Look at the shape of the data. | A cache is never the only copy. | No soup in the basket
r: Look at the shape of the data first.
j: And never keep the only copy in a cache.
p: Apples in the basket, soup in the pot! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
