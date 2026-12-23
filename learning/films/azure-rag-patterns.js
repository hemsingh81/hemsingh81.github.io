LabFilm.kit("azure-rag-patterns", `
# azure-rag-patterns | 🚲 | Thirty tools / for one flat tyre
@title 🚲 🧰
- Your bicycle doesn't roll. Do you change every part? {shake 1}
@stall
r: A support helper was perfect in its demo. On Tuesday, the real customers came. {sign 👏 A perfect demo}
r: Again and again it said: I couldn't find that. {sign 🤷 I couldn't find that}
j: There are about 30 ways to make it better. Let's add them all!
p: My tyre was flat. The man wanted to sell me a new bell. {table 🚲🔔}
@map a 💬 Question > b 🔎 Search > c 📄 Pages > d 🤖 Answer
- The helper first searches your documents, then it answers. This is called RAG.
- It can go wrong at every station. {sign Which station fails?}
- So look at the pages that the search found. Is the right one there? {a>b find} {b>c pages} {hot c}
- If not, the search failed. If yes, look at the answer. {no b}
@place 1 | ✏️ Clear question | +🔤 Exact words | +🔢 Database
- Is the question unclear? Then write it again before you search. {hot 1}
- Are part codes missing? Then add a search for exact words. {cool 1} {show 2}
- And how many did we send in March? That's a job for a database. {show 3}
- Each tool repairs one problem. {rule First find the hole, | then take one tool.}
@decide The helper can't find part codes | 🔤
- Now you. The test shows it: the search never finds part codes. What do you do?
A Add five clever methods = You'd pay for all five, and not know which one helped. B is better.
B* Add exact word search only = Good choice! One problem, one repair. Then you measure again.
C Take a bigger model = It still doesn't get the right page. B is better: repair the search.
@compare 👍 One tool | 🧾 All the tools
- One change is cheap, and you see if it helps. {left Cheap} {left You see what helped}
- Every extra step costs time and money, at each question. {right Slower} {right Costs every time}
- So sometimes the simple version is enough. {hot left}
@lesson 🚲 | Start with the simple version. | Find the station that fails. | A flat tyre needs no bell
r: Start simple, and find the station that fails.
j: Then one change, and measure again.
p: My bicycle has a good tyre now, and the old bell! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
