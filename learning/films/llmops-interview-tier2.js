LabFilm.kit("llmops-interview-tier2", `
# llmops-interview-tier2 | 🎤 | The first singer / always wins
@title 🎤 🥇 ❓
- Two singers, one judge. The first one wins, every evening. Is she really better? {hop 2}
@bars One judge, 150 pairs | Answer A = 100 = 100 wins | Answer B = 50 = 50 wins
- Here, a model is the judge. It reads two answers, and it picks the better one. {hot 1}
- 100 to 50. What a clear winner! {sign 🥇 Answer A}
@scene office | Kavita, interviewer ; Neha, candidate
Kavita: Do you believe this number? {sign ❓ 100 to 50?}
Neha: Sure. The judge is a model. It has no friends! {hop neha}
Kavita: And which answer did it always read first? {look kavita}
- Neha looks at the paper again. Always A. {dark}
@scene lab | Swati, quality lead
Swati: Look, two answers. They're the same, word for word. {table 📄📄}
Swati: And my judge says: the first one is better! {shake swati}
- It took the first one 67 times out of 100. {num 67 | of 100 times: the first one}
@stall
p: When I'm hungry, the first samosa is always the best. {table 🥟🥇}
r: The judge has this habit too. It's called position bias. {sign The place wins}
@decide First, A wins. After the swap, B wins | 🔄
- Now you. Swati changes the order and asks again. A wins, then B wins. Who's better?
A* Nobody, it's a tie = Good choice! Only a win in both orders counts.
B Ask again until one wins = Then luck decides. A is better: nobody won clearly, so it's a tie.
C Answer A, it won first = Then the place decides, not the answer. A is better: call it a tie.
@bars Each pair, asked twice | Answer A = 67 = 67 wins | Answer B = 50 = 50 wins | +Nobody = 33 = 33 ties
- Now look again. 100 wins were really 67. {hot 1}
- For 33 pairs, the judge changed its mind. {show 3} {hot 3}
- You ask twice, so you pay twice. {rule Swap the order. | Count only the wins that stay.}
@lesson 🎤 | A judge has habits. | Ask twice, with the order swapped. | Let the second sing first
r: A judge has habits, also when it's a model.
j: So I ask twice, and I swap the order.
p: Now I eat the second samosa first. And that one is the best! {hop thing}
- On the page, the next beautiful number waits: 98 percent, and angry users.
`);
