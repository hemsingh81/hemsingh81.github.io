LabFilm.kit("messaging-story", `
# messaging-story | 💊 | The medicine / before the illness
@title 💊 ❓
- Would you buy medicine first, and look for the illness later? Many teams choose software like that. {hop 1}
@stall
r: A small shop asked me: which message broker should we buy? {sign Which one should we buy?}
r: A broker is a program that keeps messages, and passes them on.
j: Easy. We compare all the features, and take the longest list!
p: Do you buy medicine because the box is big? {table 💊📦}
@map a 📱 Shop app > p 💳 Payment > s 📦 Stock > e 📧 Email
- So look at the illness first. One tap on Buy made three calls. {a>p buy}
- The app waited for every answer. Then the email got slow. {p>s next} {s>e next} {shake e}
- At 12:14, nobody could buy. Only because of a slow email. {no a} {sign 12:14, checkout stops}
@place | 📧 Slow email | +💬 Tell it | +📬 Keep it safe
- Now we know the illness. The app waits for something that can happen later. {hot 1}
- So it only tells: here's a new order. Then it goes on. {show 2} {cool 1}
- Somebody must keep that message safe. That's the job of a broker. {show 3}
@decide The team wants to choose a broker | 🤔
- Now you. Your team asks: which broker is the best? What do you ask first?
A Which one is the fastest? = Fast is nice. But maybe you don't need one at all. B is better: ask that first.
B* Do we need one at all? = Good choice! Sometimes a direct call or a simple table does the job.
C Which one do others use? = They may have another problem. B is better: first ask if you need one.
@compare 📞 Ask and wait | 📬 Tell and go on
- Ask and wait, when the customer needs the answer now. {left Is my card charged?}
- Tell and go on, when it can happen later. {right Send the email}
- But a broker is one more thing to look after. {right One more thing to run}
- So let the problem choose the tool. {rule First the problem, | then the product.}
@lesson 💊 | First find the problem. | Ask if you need a broker at all. | Then choose the medicine
r: First find the problem that somebody really has.
j: Then ask if we need a broker at all.
p: And don't take my cough medicine for your computer! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
