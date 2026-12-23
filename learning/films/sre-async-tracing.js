LabFilm.kit("sre-async-tracing", `
# sre-async-tracing | 🧦 | All washed, / one sock missing
@title 🧺 🧦
- The laundry comes back. The paper says: all done. But one sock is missing. Who saw it last? {hop 2}
@stall
r: A flower shop waited for its money. For three days, nothing came. {sign 🌷 Where is our money?}
j: Look at the screens!
r: Every screen was green. Sent, said one. Completed, said the next. {sign 🟢 Sent · 🟢 Completed}
p: My washerman puts a tag on every piece. Where was your tag? {table 🧦🏷️}
@map a 🌐 Website > b 📨 Queue > c 👷 Worker
- The website puts a message in a queue, a waiting line for work. {a>b message}
- The worker takes it later. But where did it come from? {b>c from whom?} {no c}
- So write the trace ID, the number of this trail, on the message itself. {a>b 🏷️ ID}
- The worker reads it, and the trail goes on. {b>c 🏷️ ID} {ok c}
@place 📨 First | 📨 Second | 📨 Third
- But there was a second problem. The worker took 50 messages at once.
- One of them had a bank number that it didn't accept. {no 2} {bubble 2 Not accepted}
- Then it marked all 50 as done. So that message was deleted. {hide 2} {sign All 50 done?}
@decide 50 messages arrive together | 📨
- Now you. The worker takes 50 messages in one go. How should it sign them off?
A All together at the end = That's quick, but a failed one disappears. B is better: sign each one alone.
B* Each message alone = Good choice! Now the one that failed stays, and everybody can see it.
C Only count them = The count was right here too, and the money was missing. B is better: sign each one.
@compare 🏷️ A tag on each | 🧾 It costs
- You can follow each piece of work, even hours later. {left Follow every payout} {left Failures stay visible}
- But a lost tag gives no error. So you must test the trail. {right Tags get lost silently} {right Test the trail}
- Write the tag on the work, and sign for each piece alone. {rule Write the tag on the work, | and sign for each piece alone.}
@lesson 🧦 | A tag on every message. | Sign for each one alone. | All done? Count the socks!
r: Put a tag on every message, because the next worker starts later.
j: And sign for each one alone, not for the whole basket.
p: My washerman still says: all done. I'm wearing one sock! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
