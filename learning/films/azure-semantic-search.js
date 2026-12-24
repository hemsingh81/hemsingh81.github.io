LabFilm.kit("azure-semantic-search", `
# azure-semantic-search | 🍅 | The red thing / for the salad
@title 🍅 🥗
- You forgot the word "tomato". Can anybody still help you? {hop 1}
@scene home night | Geeta, customer
Geeta: It sounds like a coffee grinder. I'll ask the help page. {table 📱}
- 20,000 articles. The box knows every word in them. {sign 🔎 like a coffee grinder}
- Nothing found. {num 0 | results}
Geeta: Did I say it wrong? {look geeta}
@scene control | Kavya, support lead ; Pankaj, support agent
Kavya: The new search is one week old. And look at this. {sign 👎👎👎}
Pankaj: Is it broken?
Kavya: No. It does exactly what we asked for. {dark}
@stall
p: People ask me for the red thing for the salad. I give them tomatoes. {table 🍅🥗}
j: So we search by meaning, and all is solved!
@compare 💭 By meaning | 🔤 By words
- By meaning, a coffee grinder is a loud noise. Found! {left Coffee grinder: yes}
- But the error code E07 means nothing to it. {left E07: no}
- Search by words is the other way round. {right E07: yes} {right Coffee grinder: no}
@map q 🙋 Question > w 🔤 Words > l 📋 One list > r 🧐 Second look ; q > m 💭 Meaning > l
- So both search, and their lists become one. {q>w} {q>m} {hot l}
- A second reader puts the best on top. That takes a little time. {l>r} {rule Words find the code, | meaning finds the noise.}
@decide Somebody types only "filter" | 🔎
- Now you. On top is an article about a model that nobody sells now. What do you do?
A Push newer articles up = It helps, but the old one can always come back. C is better: a fixed rule.
B Ask people to write more = Their word was clear. The old article is the problem. C is better: a fixed rule.
C* Take it out with a rule = Good choice! A push only changes the order. A rule decides who may enter.
@scene home night | Geeta, customer
Geeta: Again. Sounds like a coffee grinder. {sign 🔎 like a coffee grinder}
- One second. {sign 🥇 Rattling or grinding noise}
Geeta: That's it! {hop geeta}
@lesson 🍅 | Exact words for codes. | Meaning for everything else. | Tomato, or red thing?
r: Search by words for codes and names.
j: Search by meaning, when people use their own words.
p: Say tomato, or say red thing. You get your salad! {hop thing}
- On the page, you look for a home for all this. Perhaps you already have it.
`);
