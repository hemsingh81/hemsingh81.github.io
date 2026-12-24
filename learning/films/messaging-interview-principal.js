LabFilm.kit("messaging-interview-principal", `
# messaging-interview-principal | 🍪 | Don't sweep up / the crumbs yet
@title 🍪 🧹
- Every night, somebody eats the biscuits. And every morning, Gopal sweeps the floor first. {hop 2}
@scene home night | Suresh, SRE lead
- It's Saturday night, and the pager rings. {sign 📟 02:40} {alarm}
Suresh: The program that reserves our stock is far behind.
- One command restarts everything. {table 💻} {alarm off}
- And Suresh takes his hands off the keys. {look suresh}
@scene desk | Meera, CTO ; Kavita, architect
- Months later, it's an interview question. Kavita plays the candidate. {hop kavita}
Meera: Why didn't he restart it? {sign Why no restart?}
Kavita: I would. In two minutes, it's quiet again.
Meera: And when it rings the next night?
Kavita: Then I know as little as today. {look kavita}
@stall
p: My biscuits! I always swept first. One day I followed the crumbs. {table 🍪🧹}
j: And where did they go?
p: To Arjun's chair. {table 🍪🪑}
r: It was a long night at work.
@decide 02:40, the shop still takes orders | 📟
- Now you. The shop still takes orders, so there's time to look. What does Suresh do first?
A* Look twice, 30 seconds apart = Good choice! Now he sees if it's slow, or if it stands still. Those need opposite repairs.
B Restart everything = Then the traces are gone, and it may ring again. A is better: look first, twice.
C Start more workers = That can help if it's slow. If it stands still, they stand there too. A is better: look twice first.
@map q 📬 Lane 7 > w 👷 Worker > s 📦 Stock
- He looks twice. All the lanes move, only lane 7 doesn't. {hot q} {sign Lane 7 stands still}
- One message there can't be read. It fails, and it comes again. {q>w bad one} {no w}
- Everything behind it waits. {shake q}
- So he saves this one message. Only then does he step over it. {clear} {ok w} {w>s next}
@scene home night | Suresh, SRE lead
Suresh: It's moving again. And I still have the message that did it. {table 💻📄}
- It took longer than a restart. But the next alarm comes much earlier. {sign ⏰ A lane stands still: ring}
Suresh: 5 minutes without movement, and it rings. Good night! {rule First follow the crumbs, | then sweep.}
@lesson 🍪 | Is it slow, or does it stand still? | Save the bad message first. | Crumbs first, broom second
r: Look first. Is it slow, or does it stand still?
j: And save the bad message, before you step over it.
p: Now the biscuits live in a box. And I have the key! {hop thing}
- On the page, you get the five steps of this night, with every command.
`);
