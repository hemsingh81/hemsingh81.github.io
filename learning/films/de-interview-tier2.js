LabFilm.kit("de-interview-tier2", `
# de-interview-tier2 | 📚 | Nine carry cushions, / one carries the library
@title 🛋️ 📚 🥵
- Nine friends carry a cushion each. The tenth carries all the books. When are you ready? {hop 3}
@stall
r: A big job had 100 parts. 99 of them were ready in 2 minutes. {sign ✅ 99 parts: 2 minutes}
r: The last one ran for 45 minutes. Then it broke. {sign 🐌 1 part: 45 minutes}
j: So we need more computers!
p: If all the books are in one box, what do more friends carry? {table 📚📦}
@map a 🧾 Orders > b 🏪 Shop one ; a > c 🏪 Shop two ; a > d 🌐 Online shop
- The tool is Spark. It shares work between many computers.
- All orders of one shop go to the same computer. {a>b a few} {a>c a few}
- But the online shop has 38 percent of all orders. One computer gets them all. {a>d 38 percent} {no d}
- This is called skew: the work isn't shared evenly. {sign Skew: one has too much}
@decide One part is far too big | 🐌
- Now you. One computer has too much, the others wait. What helps?
A Twice as many computers = The team tried it. The big part stayed just as slow. C is better: cut it.
B Start it again = It breaks again, at the same place. C is better: cut it.
C* Cut the big part in pieces = Good choice! Many small boxes, and every friend can carry one.
@place 1 | 🌐 Online shop | +📦 Online A | +📦 Online B | +🧮 Total
- How do you cut it? Give each order of the big shop an extra mark. {show 2} {show 3}
- Other mark, other computer. This is called salting. {hot 2} {hot 3}
- At the end, add the pieces together. {show 4} {2>4 part A} {3>4 part B}
@compare 📦 It helps | 🧾 It costs
- Now all computers have work, and the job can finish. {left All have work} {left The job can finish}
- But it's one more step. So do it only for the big part. {right One more step} {right Only for the big part}
- And look first who has the most. {rule More friends can't share one box. | Make smaller boxes.}
@lesson 📚 | Look who has the most work. | Cut that part. | Make smaller boxes
r: First, look who has the most work.
j: Then cut that part, and don't just buy more computers.
p: And next time, give the library to the friend who comes late! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
