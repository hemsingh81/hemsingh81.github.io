LabFilm.kit("azure-rag-patterns", `
# azure-rag-patterns | 🚲 | Thirty tools / for one flat tyre
@title 🚲 🧰
- Your bicycle doesn't roll. Do you change every part? {shake 1}
@scene desk | Pankaj, support agent ; Kavya, support lead
- On Monday, the demo was perfect. Today, the real customers are here. {sign 👏 A perfect demo}
Pankaj: "It's doing that thing again." And our helper says: I couldn't find that. {sign 🤷 I couldn't find that}
Pankaj: Here's another one. And another one. {table 💬💬💬}
Kavya: It isn't wrong. It's lost. {look kavya}
@scene office | Arjun, builds the copilot ; Kavya, support lead
Arjun: There are about 30 ways to make it better. {sign 🧰 About 30 patterns}
Kavya: Then let's take them all! {hop kavya}
@bars The cost of one answer | Simple = 1 = 1 time | +All at once = 4 = 4 times
- One simple answer costs this much. {hot 1}
- With everything at once, it's four times as much. {show 2}
- And nobody knows which tool helped. {sign Which one helped?}
@stall
p: My tyre was flat. The man wanted to sell me a new bell! {table 🚲🔔}
j: So first, we look for the hole.
@map q 💬 Question > s 🔎 Search > p 📄 Pages > a 🤖 Answer
- Which station failed? The search got the words "that thing". {q>s that thing?} {hot q}
- It never saw the messages before. So the question failed. {no q}
- Write it again, with the name of the thing. Then search. {ok q} {q>s rattling fan}
- One hole, one repair. {rule First find the hole, | then take one tool.}
@decide The helper misses codes like E07 | 🔤
- Now you. The test shows it: the search never finds error codes. What do you do?
A Add five clever methods = You'd pay for all five, and not know which one helped. C is better.
B Take a bigger model = It still doesn't get the right page. C is better: repair the search.
C* Add exact word search = Good choice! One problem, one repair. Then you measure again.
@scene desk | Pankaj, support agent ; Kavya, support lead
Pankaj: "Does the warranty cover that?" And look, it knows what "that" is! {sign ✅ The rattling fan}
Kavya: How many of the 30 did we need? {look kavya}
Pankaj: For this one? One. {sign 1 of 30}
@lesson 🚲 | Find the station that fails. | One change, then measure. | A flat tyre needs no bell
r: Find the station that fails.
j: Then one change, and measure again.
p: My bicycle has a good tyre now, and the old bell! {hop thing}
- On the page, every tool has a label with the problem it repairs.
`);
