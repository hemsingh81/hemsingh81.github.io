LabFilm.kit("k8s-interview-tier2", `
# k8s-interview-tier2 | 🐈 | Who locked / the cat out?
@title 🐈 🚪
- One evening you lock every door. Very safe! Then something cries outside. {shake 1}
@stall
r: An interviewer asks: in your cluster, who can talk to whom? {sign Who can talk to whom?}
j: Only the services that need it, I hope.
r: No. At the start, every pod can talk to every pod. {sign Everybody with everybody}
p: So all doors are open? Lock them tonight! But my cat comes home late. {table 🚪🐈}
@map b 🧺 Basket > c 💳 Checkout > n 📒 Name service ; i 🖼️ Pictures > c
- The basket talks to checkout. That's right. {b>c order}
- But the picture service can reach checkout too. Why? It never needs it. {i>c hello?} {hot i}
- So we want a rule: everything is closed, except what we allow. {cut i>c} {sign Closed, except what we allow}
- And who is the cat? The name service. Without it, nobody finds an address. {hot n}
@place 1 | 👀 Watch | +📝 Allow | +🧪 Test | +🔒 Close
- So we go in steps. First, watch who really talks to whom. {hot 1}
- Then write down what's allowed. The name service is always on the list. {show 2} {hot 2}
- Try it in a test area. {show 3} {hot 3}
- And then close, one area at a time. {show 4} {ok 4}
@decide 30 services. Nobody knows all the connections | 🕸️
- Now you. The interviewer asks how you would close them. What do you say?
A Close all tonight = Tomorrow you find connections that nobody knew. C is better: one area after the other.
B Leave all open = Then one hacked pod can reach every other one. C is better: one area after the other.
C* One area after the other = Good choice! If something breaks, it's small. You allow it, and you go on.
@compare 👍 You get | 🧾 You pay
- Now a hacked pod can't walk around freely. {left Fewer open ways}
- But each new connection needs a new line in the list. {right A list to look after}
- And going in steps takes longer than one evening. {right More time}
- In the interview, say this price too. {rule Watch first, | then close step by step.}
@lesson 🐈 | At the start, all doors are open. | Watch, allow, test, then close. | One area at a time
r: At the start, every pod can talk to every pod.
j: So watch, allow, test, and then close. One area at a time.
p: And before you lock the door, count the cats! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
