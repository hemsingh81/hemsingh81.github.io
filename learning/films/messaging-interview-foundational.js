LabFilm.kit("messaging-interview-foundational", `
# messaging-interview-foundational | ✍️ | Signed for a box / on the van
@title ✍️ 🚚
- You sign for a parcel, and your hands are still empty. What did you just say? {hop 1}
@stall
p: This morning I signed. The box is still in the van, the postman said. {table ✍️🚚}
j: And then? Did it come?
p: No. But on his paper, I have it since nine o'clock! {sign On paper: delivered}
@scene desk | Meera, CTO ; Rohan, candidate
Meera: Your program gets an order from the queue. When does it say done? {sign When do you say done?}
Rohan: At once! Then the queue is always short.
Meera: It says done, and one second later it stops. Where's the order? {look rohan}
@map b 📬 Broker > w 👷 Worker > s 📦 Shipping
- Let's look. The broker keeps the orders. It gives one to the worker. {b>w order}
- The worker says done, before the work. So the broker deletes the order. {w>b done} {no b}
- Then the worker restarts. No parcel, no error, nothing. {no w} {cut w>s}
- That really happened. One line stood in the wrong place. {num 1,100 | orders disappeared}
@decide Geeta's payment is in the queue | 🧾
- Now you. Geeta's payment is next in the queue. When does the worker say done?
A Before the work = Then a crash can lose it, and nobody notices. C is better: after the work, with a check.
B Never, to be safe = Then it comes again and again. C is better: after the work, with a check.
C* After it, and check for repeats = Good choice! It can't get lost. And if it comes twice, the check stops the second charge.
@scene desk | Meera, CTO ; Rohan, candidate
Rohan: Then I say done after the work. {sign ✅ After the work}
Meera: And if it stops just before it says done?
Rohan: Then the order comes twice. So I keep a list of numbers. {table 📋}
- That list costs time with every message. Meera likes that he says it. {look meera}
Rohan: It's cheaper than a lost order. {rule First the work, | then the signature.}
@lesson ✍️ | Say done after the work. | Expect some messages twice. | First the box, then the pen
r: Say done after the work, never before.
j: Then some messages come twice. So check the number.
p: And I sign when I hold the box. With both hands! {hop thing}
- On the page, 17 more questions want a second sentence from you.
`);
