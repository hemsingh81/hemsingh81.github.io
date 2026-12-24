LabFilm.kit("ea-cheatsheet", `
# ea-cheatsheet | 🛂 | Airport control / at the corner shop
@title 🛂 🥛
- You only want some milk. But at the shop door: shoes off, belt off, passport please! {shake 1}
@map a 👥 Team > b 🛂 Big meeting > c 🚀 Release ; a > +d 🚪 Side door
- A team wants to change one small thing. It could undo it tomorrow. {hot a}
- But first, it must wait for the big meeting. {a>b please?} {hot b}
- One evening, the team finds a side door. {show d} {a>d quietly}
- Nobody is a thief here. They only wanted their milk. {sign 🥛 Only some milk}
@scene office | Divya, VP Product ; Kavita, architect
- Two people stand in front of the lift. It's coming down. {sign 🛗 Ten seconds}
Divya: Quick, do we need the big review for this?
Kavita: Can you undo it, if it's wrong?
Divya: Yes. It's one team, and one small part. {look divya}
- The door opens. {sign 🛗 Ding!}
@decide Easy to undo, only one team | 🛗
- Now you. You are Kavita, with one foot in the lift. What do you say?
A Yes, the full review = That's a passport for milk. C is better: a short note is enough.
B Ask me next week = Then a team waits, and nobody knows why. C is better: a short note is enough.
C* No, a short note is enough = Good choice! One team can undo it. So one team can decide it.
@place 1 | 🥛 Easy to undo | +📝 Hard to undo | +👥 Many teams
- Easy to undo, and only one team? Then a short note. {bubble 1 A short note}
- Hard to undo? Then one page that says why. {show 2} {bubble 2 One page: why}
- Many teams? Ask them first, and answer within five days. {show 3} {bubble 3 Five days}
@scene office | Divya, VP Product ; Kavita, architect
Divya: And if my team is wrong one day?
Kavita: Then you undo it. That's the price. {sign ⚖️ The price: undo it}
Divya: And the old price?
Kavita: Nine weeks in the queue. For everybody. {num 9 | weeks in the queue}
- The lift has gone up without them. {hop divya} {rule Can we undo it? | And how many teams feel it?}
@lesson 🛂 | Can we undo it? | How many teams feel it? | No passport for the milk
r: Keep the big review for what is hard to undo.
j: And for the rest, I trust the team.
p: Shoes on, please! Here you only need a cup. {hop thing}
- On the page, five small trees help you decide. The next lift is coming.
`);
