LabFilm.kit("net-interview-tier1", `
# net-interview-tier1 | 🛍️ | The list / is not the shopping
@title 📝 🛍️
- You use this word every day. Then somebody asks what it means. {hop 1} {shake 2}
@scene office | Kavita, interviewer ; Neha, candidate
Kavita: You write queries in C# every day. When does a query run? {sign ❓ When does it run?}
Neha: When I write it. Of course! {hop neha}
- Kavita only looks at her. {look kavita}
Neha: Doesn't it? {look neha}
Kavita: Take a break. Then I'll ask you again. {table 📝☕}
@stall
p: My wife writes a list. The onions come when somebody goes to the market. {table 📝🧅}
r: That's it. A query is only the list. {sign 📝 A query is a list}
@map a 📝 Query > b 🚶 Read it > c 🗄️ Database
- Writing it does nothing yet. {hot a}
- You read the results, and somebody goes. {cool a} {a>b now go} {b>c 1 trip}
- Read them twice, and he walks twice. {b>c again} {num 2 | trips for one list}
@scene office night | Kavita, staff engineer ; Deepak, test lead
Deepak: One shop wants its parcels. My test was green, with 200 rows. {sign ✅ 200 rows}
Kavita: It's December now. Millions of rows are coming into our app. {alarm} {sign 📦📦📦 Every parcel, every shop}
- One shop asked. The whole market came. {dark}
@decide One shop wants only its own parcels | 📦
- Now you. Where do you choose the right rows?
A In a bigger app = Then even more parcels travel for nothing. C is better: let the database choose.
B In the app, after loading = Every parcel travels first. C is better: let the database choose.
C* In the database = Good choice! Only the parcels of this shop travel.
@compare 🗄️ IQueryable | 📦 IEnumerable
- With IQueryable, the database chooses. {left The database chooses} {left Few rows travel}
- With IEnumerable, your app chooses. So everything comes home first. {right Your app chooses} {right Everything travels}
@scene office | Kavita, interviewer ; Neha, candidate
Kavita: Once more. When does a query run? {sign ❓ When does it run?}
Neha: When I read it. And if I read twice, somebody walks twice! {hop neha}
- Kavita smiles, and writes something down. {rule It runs when you read it, | not when you write it.}
@lesson 🛍️ | A query is only a list. | Choose in the database. | Who goes to the market?
r: A query is a list. It runs when you read it.
j: And the database chooses, not my app.
p: The list is from yesterday. Oh! It was my turn to go. {hop thing}
- On the page, another everyday word waits: await. Can you explain it?
`);
