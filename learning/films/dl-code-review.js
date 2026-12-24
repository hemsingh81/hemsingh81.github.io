LabFilm.kit("dl-code-review", `
# dl-code-review | 🐍 | 46 bags in six minutes. / Who saw the snake?
@title 🧳 🐍
- At the airport, a tired man checks 46 bags in six minutes. All good! And the snake? {shake 2}
@scene office night | Neha, junior developer ; Amit, senior developer
- Thursday, 21:40. The new version goes out tomorrow. {sign 🌙 21:40}
Neha: My change has been waiting since Monday. It's 46 files. {table 📄📄📄📄📄📄}
Amit: I know. I'll look at it now.
- Amit scrolls for six minutes, and writes: looks good to me. {sign 👍 Looks good to me}
@scene office | David, client's CTO ; Arjun, architect
David: I can read a patient's visit in our log file. The full text! {sign 📞 David calls on Tuesday}
- A log is the diary of the software. Many people can open it. {table 📖}
David: Who reviewed this? {look david}
Arjun: One of us approved it. But I think nobody reviewed it. {look arjun}
- It was one line, in file 31. {num 31 | of 46 files}
@stall
j: But Amit has so much experience!
p: 46 bags at night? I wouldn't even see an elephant! {table 🧳🐘}
@decide How do we find the snake? | 🔎
- Now you. A review means: somebody really reads the change. What helps most?
A* Cut the big change into five = Good choice! Each part has one purpose. And somebody can really read it.
B Add two more reviewers = Then three tired people scroll. A is better: make it small.
C Ask Amit to try harder = 1,900 lines are too many for anybody. A is better: make it small.
@compare 👍 Before | 🔎 Now
- Before, there were 1,900 lines and six minutes. {left 1,900 lines} {left 6 minutes}
- Now, one part has ten lines, and gets 25 minutes. {right 10 lines} {right 25 minutes}
@scene office | Neha, junior developer ; Amit, senior developer
Amit: Three things must change. The snake is one of them! {sign 🛑 3 things must change}
Neha: Five parts are more work for me. But now you really read them! {look neha}
- One week later, both sleep better. {rule Make it small enough to read, | or nobody will read it.}
@lesson 🐍 | Cut the change into small parts. | Say clearly what must change. | One bag, and I see the snake
r: Cut a big change into small parts.
j: And say clearly what must change, and what is only an idea.
p: They checked my bag slowly. The snake was a cucumber! {hop thing}
- On the page, ten lines of code wait for you. Can you find the three problems?
`);
