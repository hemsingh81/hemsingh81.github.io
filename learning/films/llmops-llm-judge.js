LabFilm.kit("llmops-llm-judge", `
# llmops-llm-judge | 🐩 | Nice dog, eight points! / But for what?
@title 🐩 🏆
- A dog show. The judge says: eight points! But for what? For the hair? {hop 1}
@stall
r: At FinPulse, one model wrote answers. A second model was the judge, and gave points. {sign Points from 1 to 10}
j: Wonderful! A judge that never gets tired.
r: The new version got 8.1 points. Then the rule experts read 200 answers. {sign 🏆 8.1 points}
r: They said no to 80. The judge said no to only 39. {sign Experts: 80 no. Judge: 39 no}
p: Like our dog show! The judge loved long hair. Then the winner ate his hat. {table 🐩🎩}
@compare 🤔 How nice is it? | ✅ Yes or no?
- How good, from 1 to 10? That's a feeling. So long, friendly answers won. {left Only a feeling} {left Long answers win}
- Better ask clear questions. Is it right? Is the notice there? {right Is it right?} {right Is the notice there?}
- And show the judge examples, also bad ones. {sign 4 questions, yes or no}
@map a 💬 Answers > b 🤖 Judge > d 🔍 Compare ; a > c 👩 Experts > d
- Then test the judge. It reads the same answers as the experts. {a>b read} {a>c read}
- Do they agree? Kappa is a score for that, without the luck. {b>d yes or no} {c>d yes or no}
- After the change, it went from 0.31 up to 0.72. {before 0.31} {after 0.72}
@decide They agree on 139 of 200 | 🤖
- Now you. Judge and experts agree on 139 of 200 answers. Can you trust this judge?
A Yes, that's most of them = Some of that is only luck. B is better: first take the luck out.
B* No, first take the luck out = Good choice! Without the luck, the score was 0.31. That's too weak.
C No, never use a judge = Then people must read thousands of answers. B is better: measure it, and repair it.
@compare ✅ It helps | 🧾 It costs
- A good judge reads thousands of answers for you. {left Thousands of answers} {left The same rules for all}
- But experts must check a part of them every month. {right Experts check monthly} {right Test after each change}
- So first the questions, then the test. {rule Ask clear questions. | Then test the judge.}
@lesson 🐩 | Yes or no, not a feeling. | Test the judge with experts. | Eight points? For what?
r: Ask yes or no, not for a feeling.
j: And test the judge, before you trust it.
p: My dog got no points. But the judge still has his hat! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
