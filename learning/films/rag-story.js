LabFilm.kit("rag-story", `
# rag-story | 🍛 | Five new spices / in one pot
@title 🌶️ 🍛
- The curry tastes better today. Wonderful! But what did you change? {hop 2}
@stall
r: A small team built a bot in one weekend. In front of a customer, it went wrong. {sign The demo went wrong}
r: It lost a clause, counted wrongly, and froze. {sign Lost, wrong, frozen}
j: Then we repair everything at once, tonight!
p: I once put five new spices into one pot. It was better. I could never cook it again! {table 🌶️🍛}
@map d 📄 Papers > s 🔍 Search > m 🤖 Model > a 💬 Answer
- A bot like this has several steps. It finds a text, reads it, and answers. {d>s find} {s>m text} {m>a answer}
- The mistake can be in any step. From outside, you see only a bad answer. {no a}
- So first, measure each step. How often does the search find the right text? {hot s}
@place | 📏 Measure | 🔧 Change one | 📏 Measure again
- Then change one thing. Only one. {hot 2}
- And measure again, with the same questions. {ok 1} {ok 3}
- Is it better? Keep it. Is it worse? Take it back.
@decide The bot is slow. The team has three ideas | 🐢
- Now you. The bot is slow, and there are three good ideas. How do you start?
A All three at once = Maybe it's faster, but you don't know why. C is better: measure, then one idea.
B The newest idea first = It may repair a step that was never slow. C is better: measure, then one idea.
C* Measure, then one idea = Good choice! You see where the time goes. Then you know which idea helps.
@compare 👍 You get | 🧾 You pay
- This way, you know what helped. {left You know what helped}
- You can also go back, if something gets worse. {left You can go back}
- But it's slower than changing everything tonight. {right Slower} {rule Measure, change one thing, | measure again.}
@lesson 🍛 | A good demo isn't a product yet. | Measure before you change. | One thing at a time
r: A demo that works isn't a safe product yet.
j: So I measure, change one thing, and measure again.
p: One new spice each day! And my customers tell me. {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
