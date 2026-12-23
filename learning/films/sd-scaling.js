LabFilm.kit("sd-scaling", `
# sd-scaling | ⌚ | The watchmaker is ill. / Whose watch is this?
@title ⌚ 🤒
- The watchmaker is ill. Fifty watches lie there, and only he knows whose they are. {hop 1}
@stall
r: Our app got busy, so we added servers. Then users were logged out, again and again. {sign 🚪 Logged out again!}
j: More servers, and it got worse? That can't be.
r: Each server kept its own users in its own memory. {sign 🧠 Only I know you}
p: Like the watchmaker. Nobody else can help his customers! {table ⌚🤒}
@map a 🧑 User > b 🚦 Divider > c 🖥️ Server 1 ; b > d 🖥️ Server 2
- You log in at server one. It remembers you. {a>b login} {b>c login} {ok c}
- Your next click goes to server two. It has never seen you. {b>d click} {no d}
- So nothing important may live in only one server. {sign Stateless: nothing kept inside}
@place 1 | 🖥️ Server 1 | 🖥️ Server 2 | +📒 Shared book
- Write it into one shared book. That's a fast store for all servers. {show 3} {hot 3}
- Now each server can help each user. {ok 1} {ok 2}
- One may stop, and nobody is logged out. {no 1} {1>3 user} {2>3 user}
@decide The evening rush comes and goes | 📈
- Now you. Many users come in the evening, and then they go. How do you add and remove servers?
A* Add fast, remove slowly = Good choice! Users don't wait, and a second wave finds you ready.
B Add slowly, remove fast = Then users wait in the rush. A is better: add fast, remove slowly.
C Always run the most = That's safe, but you pay all night. A is better: add fast, remove slowly.
@compare 📒 Shared book | 🧾 It costs
- Any server can help, and you can replace each one. {left Any server can help} {left Easy to replace}
- But the shared store and the database have limits too. So set a highest number of servers. {right The store has limits} {right Set a highest number}
- Remember this. {rule Share everything | that you would miss.}
@lesson ⌚ | Keep nothing in one head. | Add fast, remove slowly. | A name on each watch
r: Keep nothing important in only one server.
j: Add servers fast, and remove them slowly.
p: And I take this gold watch. I'm sure it's mine! Almost sure. {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
