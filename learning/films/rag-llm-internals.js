LabFilm.kit("rag-llm-internals", `
# rag-llm-internals | 🎲 | One question, / three answers
@title 🎲 🎲 🎲
- Throw a dice three times. Will you get the same number? Probably not. {hop 1 2 3}
@scene desk | Pankaj, head of support ; Nikhil, AI engineer
Pankaj: My agents asked the bot one question. Three times. {table 📄📄📄}
Pankaj: Here it says 90 days. And here, 30 days! {sign 90 days? 30 days?}
Pankaj: Nikhil, what do I tell the customer? {look pankaj}
- They both look at the paper. Nobody says a word. {dark}
Nikhil: But it's the same contract. Nothing has changed. {dark off} {sign Nothing has changed}
@map p 📝 Text > m 🤖 Model > d 🎲 Lucky draw > w 💬 Next word
- So what happened? The bot writes one small piece after the other. {p>m text so far}
- For each next piece, it knows the chances. {m>d chances}
- Then comes a lucky draw. {hot d} {d>w 90}
- One odd winner, and the rest of the sentence follows it. {d>w 30} {shake w}
@stall
j: Then I'll just tell it: be sure!
p: My uncle is always sure. And he decides with a dice! {table 🎲🤔}
@bars Chance of three equal answers | High = 0.25 = 0.25 | +Low = 0.97 = 0.97
- The draw has a setting: the temperature. At a high one, you get three equal answers one time in four. {hot 1}
- At a low one, they come nearly always. {show 2} {hot 2}
- Nearly. {rule Nearly always | is not always.}
@decide A bot answers questions about contracts | 📜
- Now you. How do you get steady answers?
A Tell it to be sure = Now it sounds sure, and it still draws. C is better: a low setting and many tests.
B Low setting, test once = One good answer can be luck. C is better: test it many times.
C* Low setting, test many times = Good choice! And where the answers still change, you look closer.
@scene desk | Nikhil, AI engineer ; Pankaj, head of support
Nikhil: Now each test question runs five times, before you see it. {table ✅✅✅✅✅}
Pankaj: Five times the work? {look pankaj}
Nikhil: For us, yes. But not for your agents. {hop pankaj}
@lesson 🎲 | Every word is a lucky draw. | For facts, use a low setting. | Test it many times
r: Every piece of the answer is a small lucky draw.
j: For facts, I turn the setting down, and I test many times.
p: And my uncle may keep his dice. But not for my rent! {hop thing}
- On the page, a whole demo goes wrong in 20 minutes. Count the mistakes.
`);
