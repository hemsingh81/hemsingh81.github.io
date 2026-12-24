LabFilm.kit("de-interview-tier2", `
# de-interview-tier2 | 📚 | Nine carry cushions, / one carries the library
@title 🛋️ 📚 🥵
- Nine friends carry a cushion each. The tenth carries all the books. When are you ready? {hop 3}
@map a 🧾 Orders > b 🏪 Shop one ; a > c 🏪 Shop two ; a > d 🌐 Online shop
- Spark shares work between many computers. Orders of one shop stay together. {a>b a few} {a>c a few}
- But 38 percent of all orders are online. One computer gets them all. {a>d 38 percent} {no d}
@scene home night | Nisha, data platform lead
- 99 parts were ready in 2 minutes. The last one is still running. {sign 🐌 1 part: 45 minutes}
Nisha: I gave it twice the computers. Why is it still slow? {table 💻📱}
- At 06:20, the job stops. {alarm} {sign ❌ 06:20}
Nisha: Anita opens her dashboard at 7. {alarm off} {look nisha}
@scene office | Kavita, interviewer ; Neha, candidate
Neha: And then we bought a bigger cluster. That's my story! {hop neha}
Kavita: Did it help? {sign ❓ Did it help?}
- Neha opens her mouth, and closes it again. {look neha}
@stall
p: All the books are in one box. Why do you call more friends? {table 📚📦}
r: Exactly. When one part has too much, we call it skew. {sign Skew: one has too much}
@decide One part is far too big | 🐌
- Now you. One computer has too much, the others wait. What helps?
A Start it again = It stops again, at the same place. C is better: cut the big part.
B Twice as many computers = Nisha tried it. The big part stayed just as slow. C is better: cut it.
C* Cut the big part in pieces = Good choice! Many small boxes, and every friend can carry one.
@place 1 | 🌐 Online shop | +📦 Online A | +📦 Online B | +🧮 Total
- Each online order gets an extra mark. So the big box becomes small ones. {show 2} {show 3}
- This is called salting. At the end, you add the pieces. {show 4} {2>4 part A} {3>4 part B}
@scene office | Kavita, interviewer ; Neha, candidate
Neha: It's one more step. But now it needs about 6 minutes. {num 6 | minutes, not 45}
Kavita: And the bigger cluster?
Neha: We gave it back! {hop neha} {rule Find the part with too much, | then cut it.}
@lesson 📚 | Look who has the most work. | Cut that part. | Make smaller boxes
r: First, look who has the most work.
j: Then cut that part. And tell the story to its end!
p: And who comes late next time? That friend gets the library! {hop thing}
- On the page, the interviewer asks more: how many pieces are enough?
`);
