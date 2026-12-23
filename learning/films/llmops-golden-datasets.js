LabFilm.kit("llmops-golden-datasets", `
# llmops-golden-datasets | 🚘 | The driving test / on an empty road
@title 🚘 🛣️
- He passed his driving test without a mistake. The road was straight, and quite empty. {hop 1}
@stall
r: We needed test questions for our AI assistant. A model wrote 1,000 in one night. {sign 🤖 1,000 questions, one night}
j: Wonderful! And the score?
r: It jumped from 74 to 96 percent. {sign 74% → 96% 🎉}
p: My cousin drove well too, in his own street. Then came the roundabout. {table 🚘🔄}
@map a 📋 Questions > b 📝 Examples > d 🤖 Assistant ; a > c 🧪 Test > d
- What was wrong? Some test questions were also in the assistant's instructions. {a>b the same} {a>c the same}
- For 140 of them, it already knew the answer, or nearly. {hot b} {num 140 | of 1,000 already seen}
@place 1 | 🏋️ Practice | +🚦 Release test | +🔒 Sealed
- So keep three groups apart. One is for practice. {hot 1}
- One decides about the release. And one stays closed, for a last honest look. {show 2} {show 3}
- And start with real questions from customers, without their private details. {sign 🧑 Real questions first}
@decide 50 dangerous questions, zero mistakes | 🚦
- Now you. 50 dangerous questions, and no mistake. Are you safe?
A Yes, zero is zero = 50 are few, and a rare mistake can hide. B is better: ask many more.
B* Not yet, ask many more = Good choice! With zero in 50, up to 6 percent could still go wrong.
C Ask the same 50 again = You learn very little that's new. B is better: more and different questions.
@compare 🚘 A real test road | 🧾 It costs
- Now the score tells you something about real customers. {left A score you can trust} {left Hard questions too}
- But people must check the answers. One careful case takes about 12 minutes. {right 12 minutes for each case} {right New products, new cases}
- Never test with a question it has already seen. {rule Never test with a question | it has already seen.}
@lesson 🚘 | Real questions first. | Keep practice and test apart. | Test with a roundabout
r: Take real questions first, easy ones and hard ones.
j: And keep practice and test apart.
p: And please, a test road with a roundabout. My cousin is still going round! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
