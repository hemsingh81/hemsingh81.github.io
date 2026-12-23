LabFilm.kit("messaging-failures", `
# messaging-failures | 🧳 | The suitcase / that goes round and round
@title 🧳 🔄
- At the airport, one suitcase goes round and round. Its label is broken. Will one more round help? {hop 1}
@stall
r: On a busy evening, a worker program ran at 100 percent. And it finished nothing. {sign 100% busy, 0 done}
j: So much to do! Give it a bigger computer.
r: It had only one message, again and again. The number in it was broken. {sign The same one, again and again}
p: A bad coin stays bad. I can try it ten times. {table 🪙🤨}
@map q 📬 Queue > w 👷 Worker > d ✅ Done
- The worker takes the message, and can't read it. {q>w message} {no w}
- He puts it back, at the front of the queue. {w>q back} {shake q}
- So he gets the same one again. The others wait behind it. {q>w again} {sign The others wait}
@place | ⏳ Short trouble | +💔 Broken for ever | +🔑 Wrong setting
- So first ask: what kind of trouble is it? A service is busy for a moment? Wait, then try again. {hot 1}
- Is the message itself broken? Then trying again never helps. {cool 1} {show 2}
- Is a password too old? Then every message fails. Stop, and call somebody. {show 3}
@decide One message can never work | 🧳
- Now you. A message is broken, and a hundred good ones wait behind it. What do you do?
A Try it again, for ever = It fails for ever, and the others wait. C is better: put it on the side.
B Throw it away = Maybe it was somebody's order. C is better: keep it on the side.
C* Put it in a side queue = Good choice! The others go on, and somebody can look at it later.
@map q 📬 Queue > w 👷 Worker > d ✅ Done ; w > +s 🧳 Side queue
- This side queue is called a dead-letter queue. {show s} {w>s broken}
- Now the good messages move again. {q>w next} {w>d done} {ok d}
- But the price is some care. It needs an alarm, and a person who looks. {hot s} {sign Who looks at it?}
- If nobody looks, the orders are lost there too. {rule Sort the trouble first, | then try again.}
@lesson 🧳 | Short trouble: wait and try again. | Broken for ever: put it on the side. | And somebody must look
r: If the trouble is short, wait and try again.
j: If the message is broken, put it on the side.
p: And write your name on your suitcase! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
