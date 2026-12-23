LabFilm.kit("net-hosting-aot", `
# net-hosting-aot | 🎹 | The new helper / brings his piano
@title 🏃 🎹
- The shop is full. You call a helper. He comes, slowly, with his piano. {hop 2}
@stall
r: We practised our busiest day. The system called for more copies of the service. {sign 📈 More copies, please!}
r: Each new copy needed 25 seconds before it could help. {sign ⏳ 25 seconds each}
j: So we need a faster computer!
p: On festival days my cousin helps me. But first he unpacks for an hour. {table 🧳🎹}
r: Exactly. So first we looked into the bags.
@map a 📦 Image > b 🖥️ Machine > c 🔥 Warm up > d ✅ Ready
- An image is the packed box with your app. The machine must download it first. {a>b 900 MB}
- This box was 900 MB. That alone took 11 seconds. {num 11 | seconds only to download}
@place 1 | 🎹 900 MB | +🎒 120 MB
- Most of it was build tools. Nobody needs them to run the app. {hot 1} {bubble 1 Build tools}
- Pack only the app, on a small base. Now it's about 120 MB. {show 2} {ok 2}
@decide The new copy has started | 🚦
- Now you. When may it say: I'm ready?
A As soon as it starts = The first users wait, because it's still cold. C is better: warm up first.
B After a fixed long wait = Then a warm copy stands there doing nothing. C is better: ready means warm.
C* After a real warm-up = Good choice! Its first real user gets a quick answer.
@compare 🎒 Travel light | 🧾 It costs
- Copies arrive sooner, and there's less inside to protect. {left Sooner here} {left Fewer tools inside}
- But a small box has no repair tools. And for a rush you know, start copies early. {right No repair tools inside} {right Plan copies early}
- Pack light, and say ready only when you're warm. {rule Pack light. | Ready means warm.}
@lesson 🎹 | Measure the whole wait. | Pack light, and warm up first. | Leave the piano!
r: Measure the whole wait, until a copy really helps.
j: Pack light, and say ready only when it's warm.
p: My cousin comes tomorrow. I told him: bring hands, not the piano! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
