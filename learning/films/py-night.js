LabFilm.kit("py-night", `
# py-night | ⏰ | The wrong button / at three
@title ⏰ 😴
- At three at night, an alarm clock rings. Rahul presses a button. {hop 1}
@time 03:00 ⏰ Alarm clock | +06:00 📭 No list | +08:00 📋 By hand
- It was the wrong one. {hot 1}
- At six, 38 rooms look at an empty screen. {show 2} {1>2 3 hours}
- At eight, he makes the list by hand. He's very sorry, and very tired. {show 3}
@scene desk | Nisha, data engineer ; Suresh, keeps the room
Suresh: So tonight, the program starts by itself. {sign ⏰ 03:00, each night}
Nisha: Yes. And if something breaks, we get a message.
Suresh: And if nothing starts at all? {shake suresh}
@time Fri 📋 A list | +Sat 📋 A list | +Sun 📭 Nothing
- For two nights, a list comes. {show 2}
- On Sunday, there's no list. And there's no message, either. {show 3} {hot 3}
@stall
p: My rooster crows at five, each day. Once, I came to the stall at nine. {table 🐓🍵}
j: Did he crow too late?
p: He didn't crow at all. The whole street was still asleep, and nobody told us. {sign Silence says nothing}
r: The same thing happens with a program that never started.
@decide Who notices the silence? | 🤫
- Now you. How do you find out that a program didn't start?
A The program tells us = It can't. A program that sleeps can't say that it's asleep. C is better: look from outside.
B We read the log each day = For a week, yes. After that, nobody does. C is better: look from outside.
C* Another program looks = Good choice! It runs in another place, and asks one question: is yesterday's list there?
@map a ⏰ 03:00 > b 📋 List ; c 💻 06:00 > b
- One program writes the list. {a>b writes}
- The other one starts later, on Suresh's own computer. It only looks. {c>b there?} {rule Don't wait for an error. | Look for the result.}
@scene desk | Suresh, keeps the room ; Nisha, data engineer
Suresh: The list is empty. It's broken! {sign 📋 0 new things}
Nisha: It isn't broken. Nobody has lost anything. {hop nisha}
@lesson ⏰ | Check the clock and the day | Make it safe to run twice | Somebody must notice the silence
r: The clock in the cloud isn't the clock on your wall.
j: And when it runs twice, the list must stay the same!
p: I've got two roosters now. {hop thing}
- Rahul has lost something, too. On the page, you find out what was in his green parcel.
`);
