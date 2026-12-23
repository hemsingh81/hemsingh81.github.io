LabFilm.kit("llmops-interview-tier2", `
# llmops-interview-tier2 | 🎤 | The first singer / always wins
@title 🎤 🥇
- There are two singers and one judge. The first one wins. Every evening! Is she really better? {hop 2}
@stall
r: This is a question from interviews. Can you trust a model as a judge? {sign 🤖 A model is the judge}
j: Sure. It reads two answers, and it picks the better one.
r: Our judge often picked the first one. Only because it came first. {sign First place, first prize?}
p: When I'm hungry, the first samosa is always the best. {table 🥟🥇}
@place 1 | 🅰️ Answer A | 🅱️ Answer B
- How do you see it? Let the judge compare A with B. {hot 1} {sign The judge says: A}
- Now change the order, and ask again. {cool 1} {1>2 swap} {sign Now B comes first}
- If the winner changes too, it was only the place. {hot 2} {sign Now it says: B?!}
@map a ⚖️ 150 pairs > b 🤖 Judge > c 🔄 Swapped > d 📋 Result
- We did this with 150 pairs. {a>b first round} {b>c second round}
- For 33 of them, the judge changed its mind. {hot d} {num 33 | of 150 pairs changed}
@decide First A wins. After the swap, B wins | 🎤
- Now you. The judge says A, and after the swap it says B. Who wins?
A A, the first word counts = Then the place decides, not the answer. C is better: call it a tie.
B Ask until one wins = Then luck decides. C is better: nobody won clearly, so it's a tie.
C* Nobody, it's a tie = Good choice! Only a win in both orders counts.
@compare 🔄 With a swap | 🧾 It costs
- Now the better answer wins, not the better place. {left The answer counts} {left The place doesn't}
- But you ask twice, so you pay twice. And check the judge against people too. {right Two calls for each pair} {right People still check it}
- Swap the order. Count only the wins that stay. {rule Swap the order. | Count only the wins that stay.}
@lesson 🎤 | A judge has habits. | Ask twice, with the order swapped. | Let the second sing first
r: A judge has habits, also when it's a model.
j: So I ask twice, and I swap the order.
p: And I eat the second samosa first. Now both are the best! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
