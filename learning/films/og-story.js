LabFilm.kit("og-story", `
# og-story | 🩴 | Looking for the pool, / found the whole hotel
@title 🩴 🚪
- A hotel guest in slippers looks for the pool. Wrong door! Behind it, they cook, wash and iron. {hop 1}
@scene rig | John, operations director ; Rohan, junior developer
- A platform in the sea. Rohan builds software, and sees an oil field for the first time.
John: We produce 90,000 barrels a day. {sign 90,000 barrels a day}
Rohan: So you can sell 90,000?
John: No. 66,000 are ours. {sign Ours: 66,000}
Rohan: And who has the rest?
- John smiles, and says nothing. {look john}
@stall
j: Does somebody steal it?
r: No, both numbers are honest. But I was like you. I only knew the petrol station. {sign ⛽ All I knew}
p: You drink my tea in two minutes. Have you ever seen where it grows? {table 🍵🌱}
@map a 🪨 Rock > b 🛢️ Wells > c 🚢 Terminal > d 🏭 Refinery > e ⛽ Station
- Behind the petrol station, there's a very long way. {hot e} {a>b oil} {b>c oil}
- And several companies often own one field. One runs it, and all check the numbers. {cool e} {hot b}
@place 📏 Two meters | 📋 14 lists | 🛰️ Satellite
- Then the numbers begin to fight. Between two meters, 2,300 barrels are missing. {hot 1} {bubble 1 A leak?}
- How many wells do we have? 14 lists, and no two are equal. {hot 2} {shake 2}
- A satellite sees a cloud of gas. The report of that day says almost nothing. {hot 3} {bubble 3 Who's right?}
@decide John says: 90,000 a day | 🛢️
- Now you're on the platform. What do you ask first?
A* What does this number count? = Good choice! John has waited for this question.
B Which colour for the screen? = It'll be a beautiful screen, and nobody trusts it. A is better: what does it count?
C Nothing. I nod = Then you'll nod for a whole year. A is better: what does it count?
@scene rig | John, operations director ; Rohan, junior developer
Rohan: What do the 90,000 count?
John: Everything that we run. But partners own a part of this field. {sign Partners own a part}
Rohan: So both numbers are right! {rule Two numbers can both be right. | First ask what they count.}
@lesson 🩴 | First see the whole way. | Then ask: what does it count? | Wrong door, best part of the hotel
r: Look at the whole way, from the rock to the customer.
j: And ask what a number counts.
p: And the guest in slippers? He never found the pool. He's ironing shirts! {hop thing}
- Chapter 1 starts in a meeting room. Rohan asks one question, and gets nine answers.
`);
