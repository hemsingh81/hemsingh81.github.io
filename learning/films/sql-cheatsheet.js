LabFilm.kit("sql-cheatsheet", `
# sql-cheatsheet | 🔑 | I wrote down everything / except the question!
@title 🔑📄
- One sheet of paper. What would you write on it? {hop 1}
@stall
p: I have a drawer with forty keys. {table 🔑🔑🔑}
r: And which door is the green one for?
p: I don't know! I only wrote down the colours.
@scene station | Neha, junior developer ; Kavya, customer support
- The train leaves at ten past eight. Neha writes the first command on her sheet. {table 📄}
Kavya: Good. And when do you need that one? {look kavya}
Neha: When somebody ... hm. {shake neha}
- It's the same with her. She has forty keys, and she hasn't written down one door. {sign 🔑 And the door?}
@compare 🚪 Somebody asks | 🔑 You need
- "How much for each shop?" That's a group. {left Each shop} {right GROUP BY}
- "All orders, also those without a roll." That's a left join. {left Also without} {right LEFT JOIN}
- "Who has heard nothing from us?" That's not exists. {left Nothing, nobody} {right NOT EXISTS}
@decide "Show me the newest one of each person" | 👂
- Now you. Which tool opens this door?
A GROUP BY for each person = A group gives you the newest time, but not the whole row. C is better: it numbers the rows.
B Sort by time, and take the first = Then you get one row for everybody together. C is better: it numbers the rows of each person.
C* Number the rows of each person = Good choice! Each person begins again at one. Keep the ones, and you have the newest rows.
@map d 🚪 Question > k 🔑 Tool > c 🔎 Check
- So look at the door first, and then take the key. {hot d} {d>k choose}
- And then check with one thing that you know already. {hot c} {k>c compare}
@scene office | Nisha, database administrator ; Neha, junior developer
- Ten o'clock. The sheet lies on the desk, full up to the edge. {table 📄}
Nisha: And why haven't you looked at it once? {look nisha}
Neha: I haven't? {hop neha} {rule First the door, | then the key.}
@lesson 🔑 | Listen to the small words | Choose the tool | Check it with one thing you know
r: Each, also without, nobody. These words show you the door.
p: And my forty keys?
j: Write the doors on them!
- On the page, you find sixteen doors, and the key for each one.
`);
