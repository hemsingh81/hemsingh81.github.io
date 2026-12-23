LabFilm.kit("lock-scenarios", `
# lock-scenarios | 📔 | My whole diary / for one small question
@title 📔 ❓
- A friend asks for the date of your party. Do you give him your whole diary? {hop 1}
@stall
r: A company with many cinemas has 240,000 members. {sign 🎬 240,000 members}
r: At 10:20, marketing writes: we need the complete file by noon! {sign ✉️ The complete file, by noon!}
r: Names, birthdays, all visits. It's for a partner company. {sign Names, birthdays, visits}
j: That takes three minutes. And with a password, it's safe!
p: People ask how much milk I need. I say a number. My notebook stays here. {table 🥛📒}
@map a 🎬 Cinema > b 🔒 Road > c 🏢 Partner
- Jyotsna is half right. A password protects the file on the road. {a>b file} {ok b}
- But then the partner opens it. Next year, it's still there. {b>c open} {hot c}
- What you don't send can't get lost. {sign Not sent, not lost}
@decide It's 10:20, and noon is near | ⏰
- Now you. The file is ready, and your colleagues are waiting. What do you do?
A Say no, and stop there = That's safe today. Next time, they won't ask you. C is better: ask one question.
B Send it with a password = The road is safe, but the file stays there. C is better: ask one question.
C* Ask what they want to know = Good choice! One call, five minutes. Then you know what they really need.
@place 💬 Question | +📊 Small table
- The partner plans something for families. How many are there, and in which cities? {bubble 1 How many?}
- A small table can answer that. There isn't one name in it. {show 2} {bubble 2 No names}
@compare 📊 Small table | 🧾 It costs
- Send it before noon. So the good way is also the fast way. {left Ready before noon} {left No names inside}
- It costs one call. If they need names later, first agree on a delete date. {right One call, 5 minutes} {right Names? A delete date}
- And that's the whole trick. {rule Send the answer, | not the whole file.}
@lesson 📔 | Ask which question it answers. | What you don't send can't get lost. | Keep your diary
r: First ask which question the file should answer.
j: Then send only the answer. What I don't send can't get lost.
p: The party is on Sunday. The rest of my diary is boring anyway! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
