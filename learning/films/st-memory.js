LabFilm.kit("st-memory", `
# st-memory | 💌 | The letter / that came twice
@title 💌 💌 ❓
- One letter, sent twice. And a good box looks broken. {hop 1}
@scene office | Kiran, operations ; Rahul, data ; Babu, kulfi seller
- Tuesday morning. Babu's cart isn't allowed to leave the yard. {sign 🛠️ To the workshop!}
Kiran: Twenty-eight warm minutes in one hour. Your box is broken. {table 📋🍦}
Babu: At three, I must be somewhere else! {shake babu}
Kiran: Rahul, how many readings are in that hour?
Rahul: Eighty-two. Wait. An hour has sixty minutes! {look rahul}
@map s 📡 Sender > e 📥 Event Hubs > r 📋 Report
- The sender under the bridge sends its readings. {s>e 55}
- The answer is lost. The sender hears nothing. {no s}
- So it sends the same ones again. {s>e 55 again}
- And the report counts all of them. {hot r} {num 82 | minutes in an hour}
@stall
p: My aunt trusts no postman. She sends each letter twice!
j: How do you know that it's the same letter?
p: She writes a number on it. {sign 💌 Letter number 7}
r: That's it. A name for each one, and it stays the same.
@decide Your list of numbers gets longer every day | 📜
- Now you. How long do you keep a number?
A Forever = One day, your memory is full. B is better.
B* As long as a second one can come = Good choice! After that, you may forget it.
C Ten minutes, that sounds nice = And if the letter needs a day? B is better.
@scene office | Kiran, operations ; Sonu, ice van
Kiran: The box is fine. It was only counted twice! {sign ✅ 14, not 28}
- It's twenty to three. The engine is already running. {hop sonu}
- {rule Expect everything twice. | Give each thing a name.}
@lesson 💌 | It may come twice | Know it by its name | And forget it in time
r: Things may come twice. That's normal.
j: You know them by their name, and not by their looks.
p: And my aunt? She's coming on Sunday. Twice, I'm afraid. {hop thing}
- On the page, a boy comes twice for a free kulfi. Look closely.
`);
