LabFilm.kit("sec-tokens", `
# sec-tokens | 🎟️ | The ticket that worked / after goodbye
@title 🎟️ 👋
- You say goodbye and go home. But your ticket stays a little longer. {hop 1}
@stall
p: At the fair, I once lost my ticket. Somebody else had a lovely evening! {table 🎟️🎡}
j: And the man at the gate?
p: He looked at the ticket. Not at the face.
@scene office | Sanjay, head of security ; Vivek, identity engineer
Sanjay: Somebody used the support screen on Saturday. With the name of a colleague who left on Friday. {sign Saturday: a visit}
Vivek: That can't be. I closed the account within the hour! {look vivek}
Sanjay: I know. The door opened anyway. {dark}
@map a 🛂 Sign-in > b 🎟️ Token > c 🚪 Support
- Look why. You sign in once, and get a token, a signed note. {a>b here you are}
- The door reads the note and the date. It never asks if you still work here. {b>c let me in} {hot c}
- This one was good for 24 more days. {num 24 | more days}
- And a stranger had found a copy. {clear} {rule The account is closed. | The token doesn't know it.}
@decide How long should a token live? | 🎟️
- Now you. You make the rules for the tokens. How long do they work?
A 30 days, that's easy = Then a lost one opens the door for weeks. C is better: about an hour.
B For ever, but keep it secret = Notes get copied, and you can't call them back. C is better: about an hour.
C* About an hour, then a new one = Good choice! A lost one is soon useless. And a closed account gets no new one.
@bars How long a lost token works | Before = 480 = 30 days | +After = 1 = 90 minutes
- Before, it was thirty days. {hot 1}
- Now it's ninety minutes, at the very worst. {show 2} {sign 480 times shorter}
@scene office | Rekha, audit manager ; Vivek, identity engineer
Rekha: Somebody leaves today. How long does the old token work?
Vivek: Up to 90 minutes. I can't promise you zero. {look vivek}
Rekha: I don't need zero. I need a number that's true. {hop rekha}
@lesson 🎟️ | Check every token. | Keep its life short. | A ticket for one evening
r: Check every token before you trust it.
j: And keep its life short.
p: One evening, one ticket. Tomorrow I pay again! {hop thing}
- On the page, twelve small checks wait for you. Which one would you forget?
`);
