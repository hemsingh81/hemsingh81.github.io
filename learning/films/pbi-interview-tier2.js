LabFilm.kit("pbi-interview-tier2", `
# pbi-interview-tier2 | 🚿 | 91 percent / and one cold shower
@title 🚿 💻 ❓
- A computer knows who will leave the gym next. It's 91 percent sure. But it doesn't know why. {hop 1} {hop 2}
@scene office | Sonu, wants the job ; Rohan, asks today ; Kavya, counts questions
- Sonu knows everything about Power BI. Kavya makes a line for each question that he asks. {table 📄✏️}
Rohan: The number says minus 26 percent. What do you tell the owner?
Sonu: October was bad! {hop sonu}
- He didn't ask about the festival. Kavya's paper stays empty. {look kavya} {sign 0 lines}
@stall
j: But he was quick! Isn't that good in an interview?
p: A man wanted tea. I was very quick. He wanted it without milk! {table ☕🥛}
r: One short question, and then the answer. That's quick enough. {sign 1. Ask  2. Answer}
@map a 🗓️ How old? > d 💬 Answer ; b 👀 Who reads? > d ; c 🔒 Who may see? > d ; d > +e ✅ Check
- How old may the number be? {hot a} {a>d}
- Who reads it, and what happens then? {hot b} {b>d}
- And who may see it? Sonu forgets this one, too. {hot c} {c>d}
- Take the one that changes your answer. Then say how you'd check it. {show e} {hot e}
@scene office | Sonu, wants the job ; Kavya, counts questions
Sonu: Now I'll show you my best page! It's from the gym where I work. {table 💻}
- It's a beautiful page. At the top, there's a name, and a telephone number. {sign Will leave: 91 % probable}
Kavya: That's me. {look kavya}
- Nobody says anything. {shake sonu}
@decide Real people are on your screen | 💻
- Now you. You're in an interview, and you notice your mistake. What do you do?
A Close it, and talk about something else = Everybody has seen it. B is better.
B* Close it, and say it = Good choice! And today, tell the owner of the data.
C Hide the names, and go on = The numbers can still tell who it is. B is better.
@scene office | Sonu, wants the job ; Kavya, counts questions
Sonu: Why don't you come any more? {look sonu}
- It's his first question today. Kavya makes a line. {sign 1 line} {hop kavya}
Kavya: Because the shower is cold!
- {rule A number tells you whom to ask. | It can't ask for you.}
@lesson 🚿 | Ask one short question first | Show only invented people | Then ask what the number can't know
r: An example for an interview needs invented people. Always.
j: And before I answer, I ask one thing back.
p: With milk, or without? You see, I've learned it, too! {hop thing}
- On the page, you'll see who gets the job.
`);
