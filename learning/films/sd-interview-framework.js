LabFilm.kit("sd-interview-framework", `
# sd-interview-framework | ✂️ | The tailor / who didn't ask
@title ✂️ 👔
- The tailor cuts at once. Then he asks: is it for you, or for your son? {hop 1}
@scene office | Meera, CTO ; Arjun, architect
Meera: A practice interview. Design the list of trending hashtags. {sign 45 minutes}
- Ten seconds later, Arjun draws the first box. {hop arjun}
Arjun: A database here, a cache there, and a queue. {table ✏️📦📦📦}
Meera: Is it one list for the world, or one for each country? {look arjun}
- He looks at his boxes. They don't know it either. {dark}
@time 0 min 🙋 Ask | +5 min 🔢 Estimate | +16 min ✏️ Draw | +24 min 🔍 Go deep
- So he starts again. Five minutes, and only questions. {hot 1}
- Then the size, in round numbers. {show 2} {hot 2}
- He draws after 16 minutes, not after ten seconds. {show 3} {hot 3}
- And the hard parts get the most time. {show 4} {num 15 | minutes for the hard parts}
@decide "Design the trending list," she says | #️⃣
- Now you. The clock starts. What's your first sentence?
A* "One list, or one per country?" = Good choice! The answer changes your design, and she sees how you think.
B "I'd take this database." = Maybe it fits, maybe not. You can't know yet. A is better: ask first.
C "What colour is the button?" = A question, but it changes nothing in your design. A is better: it changes everything.
@scene office | Meera, CTO ; Arjun, architect
Arjun: One user writes the same tag 500 times. Does that count once? {sign 1 user, 500 times}
Meera: Once. Good that you ask! {hop meera}
Arjun: Must the list be new every second?
Meera: Within a minute is fine. {sign Fresh within a minute}
@map a 🔢 Counters > b 📋 Ready list > c 📱 Phones
- Now each box has a reason. He counts minute by minute. {hot a}
- And the phones get a ready list. {a>b} {b>c}
- Nobody waits for the counting. {rule First you ask, | then you draw.}
@lesson ✂️ | Ask before you draw. | Watch the clock. | Measure first, then cut
r: Ask first. A good question changes the design.
j: And I keep the most time for the hard parts.
p: Measure first, then cut. Or you wear your son's jacket! {hop thing}
- On the page, you sit next to them for all 45 minutes.
`);
