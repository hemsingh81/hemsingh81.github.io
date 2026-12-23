LabFilm.kit("react-interview-tier2", `
# react-interview-tier2 | ✉️ | The slow letter / came last
@title ✉️ 🐌
- You send two letters. The second answer comes first. The first one comes last. Which one do you believe? {hop 2}
@stall
r: Kunal searched on a page of PulseStream. He typed "an", and then "anushka". {sign 🔎 an ... anushka}
r: He saw the right results. A moment later, wrong ones took their place. {sign 😕 Right, then wrong}
j: So the server made a mistake!
p: Two customers order. The second dish is ready first. Must I give it to the wrong table? {table 🍲🥗}
@map a 🔎 Search box > b 🗄️ Server > c 📱 Screen
- The search for "an" finds very many things. It takes 900 milliseconds. {a>b an} {num 900 | milliseconds for an}
- The search for "anushka" takes only 200. It's quicker, so it arrives first. {a>b anushka} {b>c anushka}
- Then the old answer arrives, and the screen simply takes it. {b>c an} {no c}
@place 1 | ✉️ Old answer | +📬 New answer | +🗑️ Not needed
- Both answers are correct. But one belongs to an old question. {bubble 1 an}
- So when a new question starts, we mark the old one. {show 2} {bubble 2 anushka}
- If its answer still comes, we don't look at it. {show 3} {no 1} {ok 2} {hot 3}
@decide "Old results appear. What do you do?" | 🎤
- Now you. The interviewer asks you this. What do you answer?
A* Ignore answers to old questions = Good choice! The order doesn't matter any more. Only the newest question counts.
B Make the server faster = It helps a little, but the order can still change. A is better: ignore old answers.
C Wait a bit before asking = Good for the server, but a slow answer can still come last. A is better: ignore it.
@compare ✍️ By hand | 📚 With a library
- By hand, it's a few lines. But you need them at every place. {left Only a few lines} {left Easy to forget}
- A data library keeps each answer under its question. That's one more tool to learn. {right Answer fits question} {right One more tool}
- Say this in the interview, and say why. {rule Answers can come in any order. | Only the newest question counts.}
@lesson ✉️ | Answers can overtake each other. | Ignore the answer to an old question. | Read the date on the letter
r: Answers can overtake each other. That's normal.
j: So I ignore the answer to an old question.
p: My uncle's letter took a year. He invited me to a wedding. Now they have a baby! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
