LabFilm.kit("st-time", `
# st-time | 🕰️ | The phone / that didn't ring
@title 📱 🔇 🍦
- A cart full of kulfi gets warm. A program must call for help. {hop 1}
@scene office | Lata, seller ; Kiran, operations ; Rahul, data
- Tuesday, four o'clock. {sign 🍦 110 kulfis are soft}
Kiran: Why didn't you call me?
Lata: Why didn't you call me? You said I don't have to look. {look lata}
- The alarm did come, at 14:14. A second rule stopped it. {sign 🗒️ 26 years old. Not sent}
Rahul: The clock in the lid says it's the year 2000. {shake rahul}
@compare 📡 Lid clock | 📖 Log clock
- Whom do you believe? The lid was wrong by 26 years. {left Lata: year 2000}
- But without a signal, readings wait. Then the log is wrong. {right Babu: too late}
@scene home | Rajesh, founder ; Rahul, data
- The next morning, milk is on the fire. The old kitchen clock is ten minutes fast. {sign 🕰️ 10 minutes fast}
Rajesh: How long has the milk been there? {table 🥛🔥}
Rahul: By that clock, forty minutes. And that's right! {hop rahul}
- {rule A wrong clock | can still measure.}
@map a 🌡️ Lid > b 📖 Log > c ⚙️ Program
- So the lid says only how long the reading waited. {a>b 11 min}
- The log says when it came in. Together, they know when it happened. {b>c 15:12} {ok c}
@decide A reading says: tomorrow, 5 o'clock | ⏰
- Now you. What does the screen do with it?
A Show it, it's the newest = Then it stays there until tomorrow. B is better.
B* Mark it, don't trust it = Good choice! Newer than now is always wrong.
C Throw the cart away = The box is fine. Only its clock is wrong. B is better.
@place 🕰️ Fast clock | +🔧 Put right | +🚚 Van is late
- Rahul puts the kitchen clock right. {show 2}
- The next day, everybody's late. They had always subtracted ten minutes. {show 3} {no 3}
@lesson 🕰️ | Two times from the same clock | Correct it once, in one place | Keep the original
r: Take two times from the same clock.
j: And correct it only once!
p: My clock stopped in March. Twice a day, I'm proud of it. {hop thing}
- On the page, you find out who made that clock fast, and why.
`);
