LabFilm.kit("llmops-golden-datasets", `
# llmops-golden-datasets | 🚘 | The driving test / on an empty road
@title 🚘 🛣️
- He passed his driving test without a mistake. The road was straight, and quite empty. {hop 1}
@place 🤖 1,000 questions | +📊 74% | +🎉 96%
- A machine writes 1,000 test questions for an AI assistant, in one night. {hop 1}
- Before, 74 percent of the answers were good. {show 2}
- And now it's 96! {show 3} {hop 3}
@scene office | Swati, evaluation lead ; Nikhil, AI engineer
- Everybody is happy. Only Swati reads the perfect answers. {table 📄📄}
Swati: Which examples did you put in its instructions? {look swati}
Nikhil: The twelve best ones. From your file.
Swati: They're in the exam, too. {dark}
@map a 📄 One file > b 📝 Examples > d 🤖 Assistant ; a > c 🧪 Exam > d
- One file did two jobs. {a>b same} {a>c same}
- For 140 questions, it knew the answer before the exam, or nearly. {hot b} {num 140 | of 1,000 already seen}
@stall
p: My cousin passed his test, too. In his own street! Then came the roundabout. {table 🚘🔄}
j: So ask real customers' questions. They're full of roundabouts!
@bars 120 real questions | Before = 74 = 74% | +Now = 78 = 78%
- Before: 74 percent. {hot 1}
- And now? Not 96. 78. {show 2} {hot 2}
@decide 50 attacks, and none worked | 🛡️
- Now you. You tested 50 attacks, and the assistant stopped them all. Is it safe?
A* Not yet, test many more = Good choice! With zero in 50, up to 6 percent could still get through.
B Yes, zero is zero = 50 are few, and a rare mistake can hide. A is better: test many more.
C Test the same 50 again = You learn very little that's new. A is better: more and different ones.
@scene office | Swati, evaluation lead ; Prakash, head of compliance
Swati: Now we have three boxes. One for practice, one for the exam, and one stays closed. {table 📦📦🔒}
Prakash: And my people check the answers? That's 12 minutes each! {sign ⏱️ 12 minutes each}
Swati: Yes. A real exam has a price. {rule Never test with a question | it has already seen.}
@lesson 🚘 | Real questions first. | Keep practice and exam apart. | Test with a roundabout
r: Take real questions first, easy ones and hard ones.
j: And keep practice and exam apart.
p: And please, a road with a roundabout. My cousin is still going round! {hop thing}
- On the page, 1,200 new questions go into a filter, and only 150 come out.
`);
