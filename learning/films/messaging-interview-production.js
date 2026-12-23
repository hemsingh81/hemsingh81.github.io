LabFilm.kit("messaging-interview-production", `
# messaging-interview-production | 🚲 | New air / in a broken tyre
@title 🚲 💨
- The tyre is flat. You pump it up, and ride off. After ten metres, it's flat again. Why? {hop 1}
@stall
r: Here's an interview question. Many failed messages lie in a side queue. How do you send them again? {sign Send them again. But how?}
j: There's a button for that. Press it, and all go back!
r: And if the mistake is still there? {sign Is the mistake still there?}
p: Then you pump, and there's a hole in the tyre. {table 🚲🕳️}
@map s 🧳 Side queue > q 📬 Queue > w 👷 Worker > d 🗄️ Database
- Let's press the button. All messages go back at once. {s>q all} {q>w all}
- The worker still has the old mistake. So they all fail again. {no w} {sign All fail again}
- And the database gets everything at once. {w>d all} {shake d}
@place | 🔍 Find why | +🔧 Repair it | +🔟 Try 10 | +🐢 Then slowly
- So do it in four steps. First, sort them. Why did they fail? {hot 1}
- Then repair the cause. That's the hole in the tyre. {show 2}
- Now send only 10, and look at the result. {show 3}
- If that's fine, send the rest in small groups. {show 4}
@decide A failed order is two days old | 📦
- Now you. The mistake is repaired. One message says: send this parcel. It's two days old. What do you do?
A* Check if it's still wanted = Good choice! Maybe the customer cancelled the order. So ask before you send it.
B Send it at once = Maybe she cancelled, and gets a parcel anyway. A is better: check first.
C Delete it, it's old = Maybe she's still waiting for it. A is better: check if it's wanted.
@compare 🐢 Slow and careful | 🔘 One button
- The careful way costs time, and somebody must watch. {left It takes time} {left Few surprises}
- The button is quick. But it can do the harm a second time. {right Quick} {right Harm, twice}
- At the end, write down what you sent, and who said yes. {left Write it down}
- In the interview, say the order of the steps. {rule First repair the cause, | then send again.}
@lesson 🚲 | Repair the cause first. | Try 10, then the rest, slowly. | First the hole, then the air
r: Repair the cause, before you send again.
j: Then try 10, and send the rest slowly.
p: And I walk. My feet never get a hole! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
