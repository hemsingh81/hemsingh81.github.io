LabFilm.kit("why-events", `
# why-events | 🐘 | Elephants on Sunday! / And I was in the bath
@title 🐘 🎺 🛁
- On Sunday, elephants came through our street. And Gopal sat in the bath. {hop 1}
@stall
p: My neighbour knocked and knocked. But I was full of soap! {table 🐘🧼}
j: And now they're gone.
r: But somebody filmed them, Gopal. {sign 🎥 The film is still here}
@scene office | Rohan, junior ; Rahul, data
Rohan: 9,000 riders send their position every 5 seconds. I'll take Event Grid! {sign 🛵 1,800 a second}
Rahul: My program was down on Sunday. What does it read on Monday? {look rahul}
Rohan: Event Grid tries again. For 24 hours. {sign 🔁 24 hours}
Rahul: And I need last month, too. {look rahul}
- Rohan says nothing. {dark}
@place 📣 News | 🧰 A job | 🌊 A stream
- So what is the message? News: a photo has arrived. {hot 1}
- A job: pack this order. Somebody must finish it. {cool 1} {hot 2}
- Or a stream: I'm here, now here, now here. {cool 2} {hot 3}
@decide 9,000 riders, three teams | 🛵
- Now you. Where do the positions go?
A To Event Grid = It knocks at your door. That's great for news, but soon it gives up. C is better: it keeps the stream.
B To Service Bus = It's great for jobs. But when a job is done, the message is gone. C is better: it keeps the stream.
C* To Event Hubs = Good choice! It keeps the stream, like a film. Each team watches it when it has time.
@time Sunday 🛵 Riders | +Monday 👀 Rahul | +Day 8 🗑️ Gone
- On Sunday, Rahul's program is down. The positions are kept. {hot 1}
- On Monday, he reads all of Sunday. {show 2} {hop 2}
- But in our plan, nothing stays longer than seven days. {show 3} {no 1}
@scene office | Rahul, data ; Rohan, junior
Rahul: And last month? {look rahul}
Rohan: We also save the stream as files. That costs extra. {sign 📁📁📁 Last month}
- Now Rahul is happy. {rule News knocks at the door. | A stream must be kept.}
@lesson 🐘 | News: Event Grid. | A job: Service Bus | A stream: Event Hubs
r: First ask: is it news, a job, or a stream?
j: News knocks. A job gets done. And a stream stays for a while.
p: Next Sunday, I'll have my bath on Saturday! {hop thing}
- On the page, you find out why Event Hubs is so fast.
`);
