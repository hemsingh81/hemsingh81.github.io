LabFilm.kit("sd-scaling", `
# sd-scaling | ⌚ | The watchmaker is ill. / Whose watch is this?
@title ⌚ 🤒
- The watchmaker is ill. Only he knows which watch is whose. {hop 1}
@time 19:02 🎬 Video | +19:14 🔥 Too full | +19:18 🟢 All green | +19:20 📱 Phone
- Priya shows new sneakers, and her followers share the video. {hot 1}
- Four servers are too full. {show 2}
- So six new ones start by themselves. Everything is green! {show 3} {hot 3}
- Two minutes later, the phone doesn't stop. {show 4} {shake 4}
@scene home night | Raju, student in Pune
Raju: Sneakers in the cart. For the third time! {table 📱👟🛒}
Raju: Now I only refresh the page. {look raju}
- He's logged out again. And the cart is empty. {sign 🛒 Empty again} {shake raju}
@stall
j: They added servers, and it got worse?
p: Six new watchmakers! But who tells them whose watch it is? {table ⌚🤒}
@map a 📱 Raju > b 🚦 Balancer > c 🖥️ Server 2 ; b > d 🖥️ Server 7
- Server 2 knows Raju. It keeps his cart in its own memory. {b>c login} {ok c}
- His next click goes to server 7. It has never seen him. {b>d click} {no d}
@decide Each server knows only its own users | 🧠
- Now you. Raju is logged out again and again. What do you do?
A Always send him to server 2 = It helps tonight. But the new servers stay empty, and server 2 gets too full. B is better: share the memory.
B* Put the carts in one shared place = Good choice! Now each server can find his cart.
C Add even more servers = Then even more servers don't know him. B is better: share the memory.
@place 1 | 🖥️ Server 2 | 🖥️ Server 7 | +📒 Shared book
- One fast store for all servers. {show 3} {hot 3}
- Server 2 may stop now. Raju doesn't notice. {no 1} {3>2 cart} {ok 2}
@scene desk | Rajesh, CEO ; Arjun, architect
Rajesh: Next month, Priya sells live. Three times as many people! Will we survive? {look rajesh}
Arjun: Yes. We start 40 servers half an hour before. {sign 📅 40 servers, early}
Arjun: Add fast, and remove slowly. {rule No server knows something | that the others don't.}
@lesson ⌚ | Keep nothing in one head. | Add fast, remove slowly. | A name on each watch
j: Nothing important lives in only one server. So any of them can help me.
p: And this gold watch is mine! Almost sure. {hop thing}
- On the page, you look for ten places where a server secretly remembers.
`);
