LabFilm.kit("llmops-finops", `
# llmops-finops | 👞 | The cheap shoe repair, / every single week
@title 👞 🔨
- This shoe repair costs almost nothing. So why is it so expensive? {shake 1}
@stall
p: I know a very cheap shoe repair man. I know him well. I'm there every week! {table 👞🔨}
j: But cheap is good! Our chat helper gets a cheaper model, too.
r: Be careful. Say each answer costs less now. But fewer problems are solved. {sign Solved: from 68% to 60%}
j: And the other people?
r: They write again, or a person must help them. That costs, too. {sign 🔁 The same question again}
@map a 💬 Question > b 🤖 Model > c ✅ Solved ; b > d 🔁 Not solved
- A model is like a taxi. You pay for every word, in and out. {a>b words} {hot b}
- You also pay for an answer that doesn't help. {b>d words} {no d}
- So take all the costs, and divide by the solved problems. {ok c} {rule What does one answer cost? No: | what does one solved problem cost?}
@compare 🐣 Small model | 🐘 Large model
- An easy question goes to the small model. How do I freeze my card? {left Easy questions} {left Cheap}
- A difficult or risky one goes to the large model. {right Risky questions} {right Costs more}
- Does the small answer fail a check? Then the large model takes over. {sign Check fails? Go to the large one}
@decide A cheaper model is here | 🤖
- Now you. A new model costs much less for each word. What do you do?
A Use it for everything = Then hard questions come back, and cost twice. C is better: test it on easy ones.
B Never change anything = Then the large model answers even the easiest question. C is better: test it on easy ones.
C* Test it on easy questions = Good choice! You see the price, and also how many problems are solved.
@place ✅ It's done | 🤫 72 hours quiet | 👍 A thumb
- The price: you must know what solved means. The best sign is a finished job. {hot 1}
- Or nobody comes back for 72 hours. A thumb alone is a weak sign. {hot 2} {hot 3}
@lesson 👞 | Count the solved problems. | Easy to small, hard to large. | A good repair holds
r: Don't count the answers. Count the solved problems.
j: Easy questions to the small model, hard ones to the large.
p: I have a better repair man now. I never see him! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
