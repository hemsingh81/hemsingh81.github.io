LabFilm.kit("react-performance", `
# react-performance | 🍽️ | 5,000 plates / for 12 guests
@title 🍽️ 😅
- Twelve guests are coming. The cook puts 5,000 plates on the tables. Dinner is a little late. {hop 1}
@scene home | Geeta, viewer
- A small town, a cheap phone. Geeta wants the new shoes. {table 📱👟}
Geeta: I tap Size 7. And... nothing. {look geeta}
- Two seconds. She taps again. {sign 👆 Size 7?} {shake geeta}
- Then the page wakes up. Size 7 is sold out. {sign ❌ Size 7: sold out} {dark}
@bars Who is slow? | Server = 38 = 38 ms | +Phones = 690 = 690 ms
- Is it the server? No. It answers in 38 thousandths of a second. {hot 1}
- It's the phones. They need 690 for one tap. {show 2} {shake 2}
@map a ⌨️ One letter > b 💬 Chat > c 📜 5,000 rows
- So we make a recording. Somebody types one letter in the chat. {a>b s}
- And the phone draws all 5,000 messages again. {b>c all again} {hot c}
- On the screen, you see about twelve. {num 12 | messages fit on the screen}
@stall
j: Then let's remember every result, everywhere!
r: That was the first quick repair, too. It got a little slower. {sign 🐌 690, then 710}
p: Because you polish all the plates. How many guests are there? {table 🍽️👥}
@decide Geeta taps, and 480 cards must change | 👟
- Now you. What does her phone do first?
A Draw all 480 cards = Then nothing moves for almost two seconds, and she taps again. C is better: her button first.
B Wait for a second tap = She'll do that, and she'll be angry. C is better: her button first.
C* Light up her button = Good choice! She sees that her tap worked. The cards come a moment later.
@scene home | Geeta, viewer
- The next big sale. The same small town, the same phone. {table 📱👟}
Geeta: I tap, and it answers. Is this really my phone? {hop geeta}
- Only the rows near her screen are drawn now. About 30. {sign 30 rows, not 5,000}
- {rule Measure first. Then draw | only what people see.}
@lesson 🍽️ | Measure before you change. | Draw only what people see. | 12 guests, 12 plates
r: Measure, before you change anything.
j: Then draw only what people can see.
p: Twelve guests, twelve plates. And I'm home before midnight! {hop thing}
- On the page, one small move saves more time than all the others.
`);
