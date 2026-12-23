LabFilm.kit("net-interview-tier1", `
# net-interview-tier1 | 🛍️ | The list / is not the shopping
@title 📝 🛍️
- You write a shopping list. Then you look in the kitchen. Still no onions! {hop 1} {shake 2}
@stall
j: In an interview they asked me: when does a LINQ query run? {sign ❓ When does it run?}
r: LINQ is how we write questions about data in C#. And what did you say?
j: When I write it, of course! {sign When I write it?}
p: My wife writes a list. The onions come when somebody goes to the market. {table 📝🧅}
r: He has the job. A query is only the list. {sign 📝 A query is a list}
@map a 📝 Query > b 🚶 Read it > c 🗄️ Database
- Writing the query does nothing yet. It only describes the work. {hot a}
- When you read the results, somebody goes. {cool a} {a>b now go} {b>c 1 trip}
- Read them twice, and he walks twice. {b>c again} {num 2 | trips for one list}
@compare 🗄️ In the database | 📦 In your app
- There's a second question: where does the choosing happen? With IQueryable, in the database. {left IQueryable} {left Only what you need comes}
- With IEnumerable, in your app. So the whole market comes home first! {right IEnumerable} {right Everything comes first}
@decide One shop wants to see its parcels | 📦
- Now you. The table has millions of parcels. Where do you choose?
A* In the database = Good choice! Only the parcels of this shop travel.
B In the app, after loading = Every parcel travels first. A is better: let the database choose.
C In the app, it passed the test = The test had only 200 rows. A is better: let the database choose.
@place 1 | 📝 The list | +🛍️ The bag
- ToList means: go now, and bring everything on the list. {hot 1}
- The bag is full now, and you can look twice. But it uses memory. {show 2} {bubble 2 Memory!}
- A query runs when you read it, not when you write it. {rule It runs when you read it, | not when you write it.}
@lesson 🛍️ | A query is only a list. | Choose in the database. | Who goes to the market?
r: A query is a list. It runs when you read it.
j: And let the database choose, not your app.
p: My wife wrote the list yesterday. Oh! I think it was my turn to go. {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
