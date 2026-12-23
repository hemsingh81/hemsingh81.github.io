LabFilm.kit("sd-interview-tier1", `
# sd-interview-tier1 | 🏦 | The counter / that knew too much
@title 🏦 🤔
- At one bank, only one counter knows your name. What if it closes? {hop 1}
@stall
r: This is a favourite question in interviews: what does stateless mean?
j: State is what a server remembers. So stateless means it forgets everything?
r: Half right! Here's what happened to us. A video became popular. {sign A popular video}
r: New servers started. And users were logged out while they were reading. {sign Please log in again!}
p: At my bank, any counter can help me. Why not at yours? {table 🏦📒}
@map a 🙂 User > b 🖥️ Server 1 ; a > +c 🖥️ Server 2 ; b > +d 📒 Shared list ; c > d
- The first server kept the login in its own memory. {a>b login} {hot b}
- Then a second one came to help. It had never heard of this user. {show c} {a>c hello?} {no c}
@decide The new server doesn't know the user | 🖥️🤷
- Now you. You want to add servers, and nobody should be logged out. What do you do?
A Tie each user to one server = We tried. The old server was too full, and the new ones slept. C is better: share the logins.
B Never add a server = Then the next popular video stops the app. C is better: put the logins in a shared place.
C* Keep logins in a shared place = Good choice! Now any server can help any user, and you can simply add more.
@place 1 | 📒 Shared logins | +🖥️ Any server | +➕ One more
- The login moves to a shared store. {hot 1}
- Every server can read it there. {show 2} {1>2 login}
- One server stops? The next one goes on. You need more? Add one. {show 3} {hop 2 3}
@compare 🎁 You get | 🧾 You pay
- You can grow easily. But each request must look in the shared place. {left Easy to grow} {right One more look}
- So this is your short answer in the interview. {rule The server forgets, | the shared store remembers.}
@lesson 🏦 | Short answer first. | Keep user data off the server. | Any counter can help you
r: Give the short answer first. Add more if they ask.
j: A stateless server keeps no user data. So any server can help.
p: Any counter, one book. And no one asks me my name again! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
