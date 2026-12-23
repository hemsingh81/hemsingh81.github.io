LabFilm.kit("rag-llm-internals", `
# rag-llm-internals | 🎲 | One question, / three answers
@title 🎲 🎲 🎲
- You throw a dice three times. Do you get the same number? Not often. {hop 1 2 3}
@stall
r: At a demo, somebody asked about the notice period in a contract. The bot said 30 days. {sign 30 days}
r: They asked the same question again. Now it said 90 days. {sign 90 days}
j: So the bot is broken. Or somebody changed the contract?
p: Or it plays a game! My uncle also decides with a dice. {table 🎲🤔}
@map p 📝 Text > m 🤖 Model > d 🎲 Lucky draw > w 💬 Next piece
- Nothing is broken. A model writes one small piece of text after the other. {p>m text so far}
- For every possible piece, it gives a chance. {m>d chances}
- Then comes a lucky draw. Likely pieces have more tickets. {hot d} {d>w winner}
- One odd winner early, and the rest of the sentence follows it. {shake w}
@compare 🧊 Low setting | 🔥 High setting
- You can set how wild this draw is. The setting is called temperature.
- Low means the favourite nearly always wins. That's good for facts. {left Favourite wins} {left Good for facts}
- High means more surprises. In the demo, it was too high for facts. {right More surprises}
@decide A bot answers questions about contracts | 📜
- Now you. How do you make its answers steadier?
A* Low setting, and test several times = Good choice! The answers get steadier. And several tests show you what still changes.
B Low setting, and test once = One good answer can be luck. A is better: test several times.
C Ask it to be sure = The draw stays the same, only the tone changes. A is better: a low setting and several tests.
@place 1 | 🧪 First test | 🧪 Second test | 🧪 Third test
- Even with a low setting, nobody promises you the same words. {hot 1} {hot 2} {hot 3}
- So more tests cost time and money. But you know what you have. {ok 1 2 3} {rule One good answer | proves nothing.}
@lesson 🎲 | Every word is a small lucky draw. | For facts, use a low setting. | Test it several times
r: Every piece of the answer is a small lucky draw.
j: For facts, I turn the setting down, and test several times.
p: And my uncle may keep his dice. But not for my rent! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
