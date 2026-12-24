LabFilm.kit("messaging-operations", `
# messaging-operations | 🛁 | The full bath / and the small bucket
@title 🛁 🪣
- A big bath runs empty. In the corner, a small bucket fills, drop by drop. Who looks there? {hop 2}
@scene control night | Suresh, SRE lead ; Nisha, data engineer ; Anjali, payments lead
Suresh: Two minutes to Black Friday. Anyone nervous? {sign 🕛 23:58}
- Nobody says a word. {look nisha}
Nisha: 2.1 million messages are waiting! {alarm} {num 2.1 million | messages are waiting}
Nisha: Wait. It's falling. In four minutes, it's done. {alarm off} {sign Big, but falling}
@stall
p: At five, my line is always long. I only ask: does it get shorter? {table 🧍🧍🧍}
@scene control night | Suresh, SRE lead ; Anjali, payments lead
- 02:13. A customer asks for her parcel. She ordered it three weeks ago. {sign 📦 3 weeks ago}
Suresh: Here's a side queue, with 12,000 messages. {num 12,000 | parcels never left}
Anjali: And who looks after it? {look anjali}
- Silence. {dark}
@time Week 1 🏷️ The first | +Week 2 📬 More | +Week 3 📬 12,000
- The delivery company changed one small thing. The first message failed, and went to the side. {hot 1}
- Then the next one, and the next one. No alarm, because this queue was new. {show 2}
- Three weeks. It wasn't a secret. It just had no owner. {show 3} {hot 3}
@decide A side queue is normally empty | 🔔
- Now you. When should its alarm ring?
A At 100 messages = Then 99 customers wait, and nobody knows. C is better: ring at the first one.
B When a customer calls = That was after three weeks. C is better: ring at the first one.
C* At the very first one = Good choice! The normal number is zero. So one is already news.
@map n 📬 New queue > +a 🔔 Alarm > +t 👥 One team
- Now every new queue gets its alarm by itself. {show a} {n>a 1}
- And the alarm goes to one team, with a name. {show t} {a>t yours} {ok t}
@scene control night | Meera, CTO ; Suresh, SRE lead
- One year later, 02:50. An alarm, for a queue that didn't exist last week. {sign 🔔 02:50}
Suresh: Twelve messages. Not 12,000. {num 12 | not 12,000}
Meera: And how often were we lucky tonight?
Suresh: Not once. The alarm was always first. {rule Don't ask how big it is. | Ask who looks at it.}
@lesson 🛁 | Big and falling is fine. | Small and rising needs you. | Put a name on the bucket
r: A big number that falls is fine.
j: A small number that grows needs somebody.
p: So who takes the bucket? Not me, I'm in the bath! {hop thing}
- On the page, the night isn't over: a disk is getting full, and messages disappear.
`);
