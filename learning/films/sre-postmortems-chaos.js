LabFilm.kit("sre-postmortems-chaos", `
# sre-postmortems-chaos | 🏺 | The broken vase / under the carpet
@title 🏺 🤫
- A child breaks a vase. Last time, somebody shouted. So where are the pieces now? {shake 1}
@scene home night | Anjali, on-call engineer
- 03:07. The shops wait for their money, and nothing moves. {sign 📟 Payouts have stopped}
Anjali: The worker says it's healthy. But it does nothing! {table 💻}
- She starts it again. An hour later, everything runs. {sign ✅ 04:10}
- She closes the page and writes one word. {sign ✍️ Restarted}
- No report. So nobody knows. {dark}
@scene office | Kiran, SRE lead ; Anjali, on-call engineer ; Pankaj, Head of Operations
- The next day, Pankaj writes about an older failure. {sign 📄 Cause: Amit}
Kiran: Anjali, what happened on Tuesday night? {clear} {look anjali}
Anjali: It stopped, and I don't know why. Then I read that report.
Anjali: I don't want to be the next name. {look anjali}
- Pankaj reads his own page again. Every word is true. {look pankaj}
@map a 📄 A name > b 😟 Fear > c 🤫 Silence > d 💥 Next time
- A name makes people afraid. And then the pieces go under the carpet. {a>b} {b>c} {hot d}
@decide Amit's one line stopped half the payments | 📝
- Now you. It was meant for a test system. What do you write as the action?
A* A check that stops it = Good choice! Now it doesn't matter who is tired at night.
B Training for Amit = Then somebody else makes the same mistake. A is better: build a check.
C No changes at night = Then the same line comes at noon. A is better: build a check.
@map q 📬 Payouts > w ⚙️ Worker > m 💳 Money
- Thursday, before lunch. Six people watch, and Manoj cuts the link on purpose. {cut q>w}
- The worker stops, just like on Tuesday. And still it says: I'm healthy! {no w} {sign 💚 I'm healthy!}
@scene control | Anjali, on-call engineer ; Kiran, SRE lead ; Pankaj, Head of Operations
Anjali: That's it! That was my Tuesday! {hop anjali}
Kiran: Good. Now we can repair it. {sign 🔧 A better health check}
Pankaj: And the new rules for our reports? Put my name there. {sign ✍️ Owner: Pankaj}
- Ask what, not who. Then test it by day. {rule Ask what, not who. | Then test it by day.}
@lesson 🏺 | A name brings silence. | Ask what made it easy. | Look under the carpet
r: A name in the report brings silence.
p: And break the next vase yourself. At noon, with a broom! {hop thing}
- On the page, you write the report that Pankaj's draft should have been.
`);
