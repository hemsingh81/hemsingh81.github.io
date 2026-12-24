LabFilm.kit("daily-difficult-conversations", `
# daily-difficult-conversations | 👖 | The burnt trousers / in the wardrobe
@title 👖 🔥 🚪
- You burnt his best trousers. You hide them in the wardrobe. And tomorrow is the wedding. {shake 1}
@scene control night | Arjun, developer ; Kavita, architect
Arjun: The morning report is wrong. Since six o'clock! {alarm}
Kavita: It's last night's version. Take it back. {sign ↩️ The old version again}
- At eight, the numbers are right again. {alarm off} {sign ✅ Repaired at 8}
Arjun: The client hasn't seen it. Do we have to tell them? {look arjun}
@time 6 am 📊 Wrong totals | 8 am ✅ Repaired | +08:20 📞 The call
- For two hours, every reader saw wrong totals. {hot 1}
- Now it's twenty past eight. The phone is in Kavita's hand. And nobody dials. {show 3} {shake 3}
@scene desk | Kavita, architect ; John, client
Kavita: Good morning, John! Nice weather today. {table 📞☀️}
John: Very nice. I'm just sending your report to my boss. {table 📞📤}
Kavita: Oh. Good. {look kavita}
- And then, nobody says anything. {dark}
@stall
j: Oh no. Why is it so hard?
p: The trousers were easy, too. Until my brother opened the wardrobe! {table 👖🚪}
@decide John wants to send the wrong numbers | 📤
- Now you. You're still on the phone. What do you say?
A* John, please wait a moment = Good choice! It's hard for a minute. But John can still do something.
B Nothing. It's repaired now = Then John's boss finds it, and John stands there alone. A is better: say it now.
C Bye! I'll write an email = The report is faster than your email. A is better: say it now.
@scene desk | Kavita, architect ; John, client
Kavita: John, please don't send it. From six to eight, the totals were wrong. {sign 📌 What happened}
Kavita: It was our mistake, and I'm sorry. The numbers are right now. {sign ✅ What we did}
- John is silent. And Kavita waits. {look john}
John: Good that I hear it from you. {rule Say it early. | Then wait.}
@lesson 👖 | Bad news gets worse in the dark. | Say what happened, and what's next. | Open the wardrobe
r: Bad news gets worse with every hour.
j: So I call first, and I don't start with the weather.
p: And I bought him new trousers. They're a bit short! {hop thing}
- On the page, five small steps carry you through the first minute.
`);
