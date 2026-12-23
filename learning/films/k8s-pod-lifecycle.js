LabFilm.kit("k8s-pod-lifecycle", `
# k8s-pod-lifecycle | 💈 | Closed! And I have / half a moustache
@title 💈 ✂️ 🥸
- The barber closes his shop. But one customer is still in the chair! {shake 3}
@stall
r: With every new version of our app, customers saw errors. For about 15 seconds. {sign ❌ Errors for 15 seconds}
j: So the new version was bad.
r: No, the new one was healthy. The errors came from the old one. {sign New: fine. Old: errors}
p: Like my barber! At six he put out the light. I had half a moustache. {table 💈✂️}
j: And the next customer was already on his way?
@map a 👥 Users > b 🚦 Traffic > c 📦 Old copy ; b > d ✨ New copy
- The old copy hears: please stop. And it stops at once. {no c}
- But for some seconds, the traffic list still has its address. {hot b}
- So people are sent to a closed door. {a>b hello} {b>c hello} {sign 502: nobody is there}
@place ⏳ Wait | ✂️ Finish | 🔒 Close
- Better: first wait about 10 seconds, with the door open. Now everybody hears the news. {hot 1}
- Nobody new comes. So finish the open work. {hot 2}
- And only then, close the door. {hot 3} {rule Wait, finish, | and only then close.}
@decide The work needs more time | ⏱️
- Now you. After 30 seconds, the old copy is cut off. But waiting and finishing take longer. What do you do?
A* Allow more time = Good choice! Here they allowed 45 seconds, and nobody was cut off.
B Leave out the waiting = Then people come to a closed door again. A is better: allow more time.
C Cut it off = Then somebody loses his work in the middle. A is better: allow more time.
@compare ✅ You get | 🧾 It costs
- No errors, and you can bring a new version in the daytime. {left No errors} {left New versions by day}
- But each change takes longer, and both versions need room. {right It takes longer} {right Room for both}
@lesson 💈 | First wait, with the door open. | Finish the open work. | First the moustache, then the key
r: First wait a moment, with the door open.
j: Then finish the open work, and close.
p: First the moustache, then the key. Now I have both sides again! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
