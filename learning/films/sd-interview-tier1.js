LabFilm.kit("sd-interview-tier1", `
# sd-interview-tier1 | 🏛️ | The counter / that knew too much
@title 🏛️ 🤔
- At your bank, only one counter knows your name. And today it's closed. {hop 1}
@stall
p: At my bank, every counter knows me. How do they do that? {table 🏛️📒}
j: One big book for all of them?
r: Yes. And one evening, we didn't have that book. {sign No book for all}
@scene home night | Raju, student
- A video goes viral. Raju is in the middle of it. {sign 🔥 Everybody's watching}
Raju: Log in again? But I am logged in! {sign 🔒 Please log in again}
- He types his password. One more tap, and the same page is back. {shake raju}
Raju: I didn't go away. You did! {dark}
@map a 🙂 Raju > b 🖥️ Server 1 ; a > +c 🖥️ Server 2
- His login lies in the memory of the first server. {a>b login} {hot b}
- Then more servers come to help. And the new one asks: who are you? {show c} {a>c hello?} {no c}
@decide The new server doesn't know Raju | 🖥️🤷
- Now you. More servers, and nobody is logged out. How?
A Tie each user to one server = We tried. The old server was too full, and the new ones had nothing to do. C is better: share the logins.
B Never add a server = Then the next popular video stops the app. C is better: share the logins.
C* One shared place for logins = Good choice! Now any server can help any user.
@place 1 | 📒 Shared logins | +🖥️ Any server | +➕ One more
- The logins move to one shared place. {hot 1}
- Each server reads them there. {show 2} {1>2 login}
- One server stops? The next one goes on. {show 3} {hop 3}
@scene office | Meera, CTO ; Arjun, architect
Meera: What does stateless mean? {sign 🎤 In the interview}
Arjun: The server keeps no user data. So any server can help.
Meera: And what do we pay? {look meera}
Arjun: One more look, for each request. {rule The server forgets, | the shared place remembers.}
@lesson 🏛️ | Short answer first. | The server keeps no user data. | Any counter can help you
r: Give the short answer first. Then wait for the next question.
j: The server forgets, and the shared place remembers.
p: So my bank can close one counter. But please, not the book! {hop thing}
- On the page, 17 more questions wait for your short answer.
`);
