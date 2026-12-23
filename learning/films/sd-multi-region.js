LabFilm.kit("sd-multi-region", `
# sd-multi-region | 🧤 | The second goalkeeper / is still at home
@title 🧤 ⚽
- The goalkeeper is hurt. Bring the second one! Oh. He's at home, asleep. {hop 1}
@stall
r: During a big sale, a whole region went silent. All its computers, together. {sign 🌩️ A region is silent}
r: There was a second region. But it needed 34 minutes to be ready. {sign ⏱️ 34 minutes}
j: Next time, both regions work all the time. For everything!
p: Two goalkeepers in every small game? Who pays them? {table 🧤🧤}
@map a 👥 Users > b 🚦 Front door > c 🏙️ Region 1 ; b > +d 🌆 Region 2
- Normally, the front door sends all users to region one. {a>b visit} {b>c visit}
- When region one fails, it sends them to region two. {no c} {show d} {b>d visit}
- But how ready is region two? That's the real question. {hot d}
@place 🏠 At home | +🪑 On the bench | +⚽ On the field
- Only a stored copy is cheap. But starting takes hours. {bubble 1 Hours}
- A small second system on the bench is ready much sooner. {show 2} {bubble 2 Minutes}
- Both on the field is the fastest, and the most difficult. {show 3} {bubble 3 Seconds}
@decide Payments, and counting views | 💳
- Now you. Your app takes payments and counts views. How safe must each one be?
A Both the same, the best = You pay a lot to save a few views. B is better: decide for each one.
B* Decide for each one = Good choice! No payment may be lost. A few views may.
C Both the same, the cheapest = Then payments can get lost. B is better: decide for each one.
@compare 🧤 Ready | 🧾 It costs
- Two questions help. How long can we wait? How much data can we lose? {left How long to wait?} {left How much to lose?}
- And practise the change, again and again. Without practice, it's only a hope. {right A second system} {right Regular practice}
- Remember this. {rule A plan without practice | is only a hope.}
@lesson 🧤 | How long? How much to lose? | Decide it for each part. | Wake up the goalkeeper
r: Ask how long you can wait, and how much you can lose.
j: Decide it for each part, and then practise.
p: And please call the goalkeeper before the game, not after the goal! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
