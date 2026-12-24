LabFilm.kit("daily-meetings-updates", `
# daily-meetings-updates | 🚌 | The bus with no name / on the front
@title 🚌 ❓
- Eight people get on a bus. There's no name on the front. They drive for an hour. {hop 1}
@scene office | Arjun, architect ; Amit, developer ; Anjali, developer
- They must choose a message queue. That's the place where orders wait. {sign 📬 Which message queue?}
Anjali: And where do we keep our logs? {table 📬📝}
Amit: Good question! And who's on holiday next week? {table 📬📝🌴}
Arjun: The hour is over. So, what did we decide? {look arjun}
- Nobody says a word. {dark}
Anjali: Let's continue next week! {dark off} {hop anjali}
@bars After one hour | People = 8 = 8 | +Answers = 5 = 5 | +Don't know = 3 = 3
- Eight people leave the room. You ask each of them what was decided. {hot 1}
- You get five different answers. {show 2} {shake 2}
- And three people only say: I don't know. {show 3} {sign 🤷 And no decision}
@decide 25 of 30 minutes are gone | ⏰
- Now you. Another meeting, and only five minutes are left. You still can't decide. What do you do?
A Stay one hour longer = Everybody is tired, and the number that you need is still missing. B is better: say what's missing.
B* Say what's missing, and by when = Good choice! One person brings the missing number by Thursday. Then you decide.
C Let the loudest person decide = That's quick, but the others won't follow. B is better: say what's missing.
@scene office | Arjun, architect ; Amit, developer ; Anjali, developer
Arjun: Today we choose the queue. We have 30 minutes. {sign 🎯 Today: one queue}
Anjali: And the logs? {table 📬📝}
Arjun: Good point. They get their own meeting on Thursday. {table 📬} {sign 📝 Logs: Thursday}
Arjun: So we take Service Bus. Any strong objections? {look arjun}
- Silence again. But this time, it means yes. {sign ✅ One decision}
Amit: I'll write it down by Wednesday. {rule First: what do we decide? | Last: who does what, and when?}
@stall
j: So a meeting needs a name on the front, like a bus?
p: Yes. And if it goes nowhere, leave it in the garage! {table 🚌🪧}
@lesson 🚌 | Say the goal in the first minute. | Write who, what and when today. | Put a name on the front
r: In the first minute, say what we decide today.
j: And before we go, who does what, and by when.
p: One man took the wrong bus here. He's my best customer now! {hop thing}
- On the page, an angry email arrives at 11 at night. You'll read the calm answer.
`);
