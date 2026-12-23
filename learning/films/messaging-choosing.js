LabFilm.kit("messaging-choosing", `
# messaging-choosing | 🎬 | Everybody saw the film. / Who washed the plates?
@title 🎬 🍽️
- Forty people can watch one film. But forty people can't wash one plate. {hop 1}
@stall
r: QuickCart has too many systems that carry messages. Now the team must choose. {sign ✉️ Which one is the best?}
j: Let's take the most famous one. For everything!
r: And which job must it do? Nobody had asked that. {sign What must it promise?}
p: After my sister's wedding, everybody watched the film. Again and again! {table 🎬🍿}
p: But the plates? One person had to wash them. Once! {table 🍽️🧽}
@map a 🛒 Order > b 📜 Log > c 📊 Reports ; b > d 🔎 Search
- Some messages are like the film. They say what happened. {a>b order placed}
- A log keeps them. Many can read, today or next month. {b>c read} {b>d read again}
@map a 🛒 Order > b 📥 Queue > c 👷 Worker ; b > +d 🧑 Person
- Others are like the plates. They're a job: take the payment. {a>b take payment}
- A queue gives each job to one worker. {b>c one job}
- And if it fails again and again, a person looks at it. {show d} {b>d help} {rule What happened? Into the log. | A job to do? Into the queue.}
@decide A new message: pay the money back | 💶
- Now you. A customer gets money back. Where do you put this message?
A Into the log, for everybody = If it's read again, the money goes out twice. B is better: the queue.
B* Into the queue, for one worker = Good choice! One worker does it, and a problem doesn't get lost.
C Into both, to be safe = Then two places do one job. B is better: the queue, with one owner.
@compare ✅ You get | 🧾 It costs
- Each message has the right home. {left The right promise} {left Nothing gets lost}
- But two systems need two kinds of care. For a small load, a database table is enough. {right Care for two systems} {right Small load? Use a table}
@lesson 🎬 | First the promise, then the name. | Log for facts, queue for jobs. | Watch together, wash alone
r: First ask for the promise, then for the product.
j: What happened goes to the log. A job goes to the queue.
p: The film is still running. And the plates are waiting for me! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
