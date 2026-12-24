LabFilm.kit("k8s-interview-tier2", `
# k8s-interview-tier2 | 🐈 | Who locked / the cat out?
@title 🚪 🐈
- You lock every door. Very safe! And then, something cries outside. {shake 2}
@stall
r: In a new cluster, every program can talk to every other one. {sign Everybody with everybody}
p: All doors are open? Lock them tonight! {table 🚪🔒}
p: But my cat comes home late. {table 🚪🐈}
@scene control night | Sanjay, security engineer ; Kiran, on-call lead
Sanjay: Checkout is closed now. Only the ways on our list are open. {sign 🔒 Only our list}
Kiran: The basket works. The prices work. {sign ✅ All fine inside}
Kiran: And nobody can pay. {alarm} {sign 💳 Nobody can pay}
Sanjay: We watched the traffic for two days. Nobody used another door. {look sanjay}
@map b 🧺 Basket > c 🛒 Checkout > p 💳 Payment
- The basket reaches checkout. That way is on the list. {b>c order} {ok c}
- But the payment company isn't in the cluster. It stands outside. {cut c>p} {hot p}
- Our list only had the ways inside. {sign 📋 Only the ways inside}
@decide 30 services, and nobody knows every connection | 🕸️
- Now you. How do you close the doors?
A Close all tonight = Tomorrow, many things stand outside at the same time. C is better: one area after the other.
B Leave all open = Then one hacked program can reach all the others. C is better: one area after the other.
C* One area after the other = Good choice! If something breaks, it's small. And you can open that area again.
@place 1 | 👀 Watch | +📝 Allow | +🧪 Test | +🔒 Close
- First, watch who talks to whom. Not for two days. For two weeks. {hot 1} {sign Two weeks}
- Write the ways down, and try the list in a test area. {show 2 3}
- And then, close the door. {show 4} {ok 4}
@scene control night | Sanjay, security engineer ; Kiran, on-call lead
Kiran: Two weeks is long. {table 📋}
Sanjay: Yes. And every new connection needs a new line. {sign 📋 One more line}
Kiran: And who is outside tonight?
Sanjay: Nobody. I looked. {rule Watch first, | then close step by step.}
@lesson 🐈 | At first, all doors are open. | Watch, allow, test, then close. | Count the cats first
r: At first, everybody can talk to everybody.
j: So I watch, and then I close one area at a time.
p: And before I lock the door, I count the cats. {hop thing}
- On the page, 256 addresses are enough for only eight machines.
`);
