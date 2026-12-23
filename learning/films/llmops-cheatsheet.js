LabFilm.kit("llmops-cheatsheet", `
# llmops-cheatsheet | ⚖️ | Who weighs / the scale?
@title ⚖️ ❓
- A scale tells you the weight of everything. But who tells you if the scale is right? {hop 1}
@stall
r: We had too many answers to read. So a model gave the marks: pass or fail. {sign 🤖 The model is the judge}
j: Great! It's quick, and it never gets tired.
r: But it liked long answers, even weak ones. {sign Long answer? Pass!}
p: My old scale liked everybody too. I put a known weight on it. {table ⚖️🧱}
@map a 💬 200 answers > b 🤖 Judge > d 🤝 Compare ; a > c 🧑 Person > d
- Here is the known weight. A judge and a person mark the same 200 answers. {a>b mark} {a>c mark}
- They agreed on nearly 70 percent. That sounds fine. {b>d pass} {c>d pass} {sign Nearly 70% the same}
- But two people who often say pass also agree by luck. {hot d} {sign How much is only luck?}
@decide Judge and person agree on nearly 70% | ⚖️
- Now you. May this judge decide what goes to customers?
A Yes, 70 percent is enough = Much of it can be luck. C is better: take the luck out first.
B Let the judge check itself = It has the same habits both times. C is better: compare it with people, without luck.
C* First take out the luck = Good choice! The number for that is called kappa. 1 is perfect.
@place 📏 First judge | +📋 With checklist
- Without luck, the first judge had only 0.31. That's weak. {num 0.31 | kappa, first judge} {no 1}
- Then it got a checklist and clear examples. Now it had 0.72. {show 2} {num 0.72 | kappa, with a checklist} {ok 2}
@compare ✅ You get | 🧾 It costs
- Now the marks mean something, and the judge can work for you. {left Marks you can trust} {left Many answers, quickly}
- But people must mark answers by hand first. That takes their time. {right People mark by hand} {right Time for a checklist}
- Before you trust the judge, test the judge. {rule Before you trust the judge, | test the judge.}
@lesson ⚖️ | A judge is a measuring tool. | Compare it with people, without luck. | Weigh the scale first
r: A judge is only a measuring tool.
j: So I compare it with people, and I take out the luck.
p: And I weigh my scale first. Since then, my customers count their potatoes less! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
