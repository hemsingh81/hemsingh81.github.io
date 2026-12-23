LabFilm.kit("sd-replication-sharding", `
# sd-replication-sharding | 🎡 | Eight rides, / one giant wheel
@title 🎡 🎠 🎠
- A fair has eight rides, and everyone wants the same one. Now what? {hop 1}
@stall
r: One database couldn't keep up any more. So first, we made copies. {sign Copies for reading}
r: Then the writing became too much. So we split the data into 8 parts. {sign 8 parts for writing}
j: Now each part does a small share. So we're safe!
p: Eight rides at the fair, and still one queue. Do you know why? {table 🎡🎠}
@map a 📱 Users > b 🗄️ Part 5 ; a > c 🔥 Part 6 ; a > d 🗄️ Part 7
- A rule decides which part keeps each creator. The rule spreads the names well. {a>b write} {a>d write}
- But Anushka had 6 million followers. All her data was in part 6. {a>c likes} {hot c}
- She alone made 40 percent of the traffic. Part 6 was full, and the others slept. {num 40% | for one creator} {shake c}
@decide One star, one full part | 🌟🗄️
- Now you. The names are spread well, but one name is very big. What do you do?
A Add more parts = Her data still sits in one of them. B is better: split the star's work itself.
B* Split the star's own counts = Good choice! Her likes go to several places, and you add them up later.
C Make more copies for reading = Every copy must also do every write. That doesn't help here. B is better: split her counts.
@compare 📑 Copy it | ✂️ Split it
- So you have two tools. Copies share the reading, and they help if one breaks. {left Shares the reading}
- But a copy is a little late. You post, and you don't see it yet. {left A little late}
- Splitting shares the writing. But the rule for it is hard to change later. {right Shares the writing} {right Hard to change}
@place 1 | 🌟 The star | +🗃️ Many places
- Small creators stay as they are. Only the star gets special care. {show 2} {1>2 likes}
- Remember the difference. {rule Data spread evenly | is not work spread evenly.}
@lesson 🎡 | Copy for reading. | Split for writing. | Find the star early
r: Copy for reading, split for writing.
j: And I ask who the star is, before the star arrives.
p: One giant wheel is not enough. Build it three times! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
