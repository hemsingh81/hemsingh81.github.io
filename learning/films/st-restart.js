LabFilm.kit("st-restart", `
# st-restart | 🐈 | The cat that had / four dinners
@title 🐈 🥣 ❓
- This cat has already had her dinner. Or hasn't she? {hop 1}
@stall
p: My cat got four dinners yesterday. {table 🐈🥣}
j: Four? Why?
p: My wife fed her. Then my son, my mother, and me. {sign 🥣🥣🥣🥣 In one evening}
j: Didn't anybody ask the cat?
p: Of course. She said that she was very hungry!
@scene office night | Rahul, data ; Kiran, operations
- Saturday evening. All the lights go out, for eleven seconds. {dark}
- The computer starts again. And Kiran's phone rings. {dark off} {table 📱}
Kiran: Cart 14, nobody has answered? I called her half an hour ago! {sign 20:53 again}
Rahul: The program did call you. It only doesn't know it any more. {look rahul}
@map l 📚 Log > p ⚙️ Program > k 📱 Kiran ; p > +n 📝 Note
- First, the program calls. Then it writes down: done. {p>k call} {show n}
- And if it goes dark between the two? {cut p>n} {no n}
- Then it calls again, after the restart. That's at least once. {p>k again}
@compare 📱 First call | 📝 First write
- One way, a call comes twice. {left Perhaps twice}
- The other way, it may never come. {right Perhaps never}
- {rule You can't close the gap. | You can make it harmless.}
@decide The phone rings, and you can't undo it | 📱
- Now you. How do you stop the second call?
A Save more often = Then the gap is smaller. But it's still there. B is better.
B* Send the alarm's number along = Good choice! The phone company sees the same number, and it stays quiet.
C First write, then call = Then one day, nobody calls at all. B is better.
@scene home | Rahul, data ; Kiran, operations
- On Thursday, they stop the job on purpose, after each step, one after the other. {table 🔌}
Rahul: Sixteen tries. {num 16 | tries}
Kiran: And each time, my phone rang once. {hop kiran}
@lesson 🐈 | Expect a second time | Give each thing a number | Then twice does no harm
r: Exactly once is about the result, and not about the way there.
j: So the cat needs a sign: I've already eaten!
p: She's hidden it under the sofa. {hop thing}
- On the page, a boss isn't sure if he's already said something nice.
`);
