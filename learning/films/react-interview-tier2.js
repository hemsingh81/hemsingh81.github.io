LabFilm.kit("react-interview-tier2", `
# react-interview-tier2 | ✉️ | The slow letter / came last
@title ✉️ 🐌
- You send two letters. Which answer comes back first? Make a guess. {hop 2}
@map a 🔎 Search box > b 🗄️ Server > c 📱 Screen
- Raju types two letters, and the first question leaves. {a>b pr}
- He types the whole name. The second question leaves. {a>b priya}
- The second answer is back first. The screen is right! {b>c priya} {ok c}
- And then comes the slow one. {b>c pr} {no c}
@scene home night | Raju, viewer ; Geeta, viewer
Geeta: There! That's Priya's new bag. {sign 👜 priya}
Raju: Yes! Wait. Now it's something else. {sign 👟🧢🧦 pr}
Geeta: Did you touch anything?
- Nobody did. The phone lies on the table. {table 📱} {look raju}
@bars Milliseconds until the answer | priya = 200 = 200 | +pr = 900 = 900
- The full name finds few things, so it's quick. {hot 1}
- Two letters find very many. That answer needs 900. {show 2} {hot 2}
@stall
p: My uncle invited me to his wedding. The letter took a year. {table ✉️}
j: And did you go?
p: I went with flowers. They already had a baby! {sign 💐👶}
@decide "Old results appear. What do you do?" | 🎤
- Now you. The interviewer shows you this screen. What's your answer?
A* Ignore the old answer = Good choice! The order doesn't matter now. Only the newest question counts.
B Make the server faster = It helps a little, but the order can still change. A is better: ignore the old answer.
C Wait before you ask = Fewer questions, but an old answer can still come last. A is better: ignore it.
@scene office | Vivek, interviewer ; Pooja, candidate
Pooja: When a new question starts, I cancel the old one. {sign 🗑️ pr}
Vivek: And if its answer comes anyway?
Pooja: Then I don't look at it.
- Vivek types very fast. The bag stays. {table 👜} {rule Answers come in any order. | Only the newest question counts.}
@lesson ✉️ | Answers can overtake each other. | Ignore the one to an old question. | Read the date on the letter
r: Answers can overtake each other. That's normal.
j: So I ignore the answer to an old question.
p: And I read the date first. Then I buy flowers, or a small hat! {hop thing}
- On the page, guess what the screen shows. Then read why it shows something else.
`);
